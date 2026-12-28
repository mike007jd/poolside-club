'use strict';
const assert=require('node:assert/strict');
const {createAnalytics,dateInt,THRESHOLDS,MAX_PENDING}=require('../src/platform/analytics.js');
const {createAds}=require('../src/platform/ads.js');
const {dayOf}=require('../src/meta/calendar.js');
const {validate}=require('../tools/tap-events.cjs');
const {fresh}=require('../tools/economy.cjs');
const next=()=>new Promise(resolve=>setImmediate(resolve));
const bjTime=(y,m,d,h=12,min=0)=>Date.UTC(y,m-1,d,h,min)-8*3600000;

function memStore(seed={}){
  const map=new Map(Object.entries(seed).map(([k,v])=>[k,typeof v==='string'?v:JSON.stringify(v)]));
  return {
    map,
    getItem:k=>map.has(k)?map.get(k):null,
    setItem:(k,v)=>{map.set(k,String(v));},
    removeItem:k=>{map.delete(k);}
  };
}

async function verify(){
  // 1. Beijing calendar dateInt boundary checks (23:55 vs 00:05 Beijing time).
  assert.equal(dateInt(dayOf(bjTime(2026,12,18,23,55))),20261218);
  assert.equal(dateInt(dayOf(bjTime(2026,12,19,0,5))),20261219);

  // 2. Opt-out & PC H5 / unsupported host silent degradation.
  let reads=0,initOpts=null,ack=null,rej=null;
  const logged=[];
  const makeTap=()=>({
    getTapDBDataAnalysisManager(){
      reads++;
      return {
        initialize(opts){initOpts=opts;ack=opts.success;rej=opts.fail;},
        logEvent({eventName,properties}){logged.push([eventName,properties]);}
      };
    }
  });
  // enabled=false never touches TapDB.
  createAnalytics({tap:makeTap(),enabled:false,storage:memStore()});
  assert.equal(reads,0);
  // Saved settings.analytics === false in poolside.club.v1 prevents initialize() before boot.
  const optOutStore=memStore({'poolside.club.v1':{v:4,settings:{analytics:false}}});
  const optedOut=createAnalytics({tap:makeTap(),enabled:true,storage:optOutStore,version:'1.0.0'});
  assert.equal(reads,0);
  assert.equal(optOutStore.map.has('poolside.analytics.v1'),false,'opted-out boot must not persist analytics state');
  optedOut.event('game_cover',{cover_ms:100,returning:false,screen:'new',video:true});
  assert.equal(logged.length,0);
  // Re-enabling at runtime initializes TapDB cleanly.
  optedOut.setEnabled(true);
  assert.equal(reads,1);
  assert.equal(optOutStore.map.has('poolside.analytics.v1'),true,'enabling persists analytics state');
  assert.equal(initOpts.channel,'taptap_h5');
  assert.equal(initOpts.gameVersion,'1.0.0');
  ack();
  assert.equal(logged.length,1);
  assert.equal(logged[0][0],'game_day');
  // Missing / PC H5 / throwing TapDB degrades silently with zero errors.
  for(const badTap of [undefined,{},{getTapDBDataAnalysisManager(){throw Error('pc h5');}},
    {getTapDBDataAnalysisManager:()=>({initialize(){throw Error('boom');},logEvent(){}})}]){
    const a=createAnalytics({tap:badTap,enabled:true,storage:memStore(),version:'1.0.0'});
    a.markActive();a.tick(.5,true);a.event('game_cover',{cover_ms:50,returning:false,screen:'new',video:false});a.checkDay('resume');a.close();
  }

  // 3. Callback + Promise initialize, once-guarded, FIFO pre-init queue (max 64) & strict sanitization.
  logged.length=0;reads=0;
  let clockMs=bjTime(2026,12,19,10,0);
  const st1=memStore();
  const a=createAnalytics({tap:makeTap(),enabled:true,version:'1.0.0',storage:st1,now:()=>clockMs});
  assert.equal(reads,1);
  assert.equal(initOpts.channel,'taptap_h5');
  assert.equal(initOpts.gameVersion,'1.0.0');
  assert.equal(logged.length,0,'events queue until initialize succeeds');
  // Queue 1 sanitized event + 70 more (64 pre-init buffer + game_day emitted on onSuccess).
  a.event('enter',{
    venue:'sunset',mode:'free',style:'crawl',seek:false,goal:'none',level:1,
    nested:{a:1},arr:[1,2],undef:undefined,nil:null,badNaN:NaN,badInf:Infinity,badNeg:-Infinity,
    fn:()=>{},tapdb_taptap_id:'spoofed',BadKey:'drop','#reserved':'drop',long_note:'x'.repeat(300)
  });
  for(let i=0;i<70;i++)a.event('load',{stage:'s'+i,ms:i});
  ack();ack(); // second ack is a no-op
  assert.equal(logged.length,1+MAX_PENDING,'emits game_day + 64 FIFO buffered events');
  assert.equal(logged[0][0],'game_day');
  assert.equal(logged[1][0],'pool_enter');
  assert.equal(logged[2][0],'pool_load');
  assert.equal(logged[2][1].ms,0);
  assert.equal(logged[64][1].ms,62,'drops 65th+ buffered caller events in FIFO order');
  // Verify sanitization + common properties on pool_enter.
  const enterProps=logged[1][1];
  assert.equal(enterProps.long_note.length,256,'truncates strings to 256 chars');
  assert(!('BadKey' in enterProps)&&!('#reserved' in enterProps));
  delete enterProps.long_note;
  assert.deepEqual(enterProps,{
    venue:'sunset',mode:'free',style:'crawl',seek:false,goal:'none',level:1,
    cohort_day:20261219,return_day:0,session_index:1,seconds_in_session:0
  });
  assert(!('tapdb_taptap_id' in enterProps));
  validate(logged[0][0],logged[0][1]);
  validate(logged[1][0],logged[1][1]);
  validate(logged[2][0],logged[2][1]);
  // Critical event evicts oldest non-critical item when pre-init queue is full.
  {
    const critLogged=[];
    let critAck;
    const critTap={getTapDBDataAnalysisManager:()=>({
      initialize({success}){critAck=success;},
      logEvent({eventName,properties}){critLogged.push([eventName,properties]);}
    })};
    const crit=createAnalytics({tap:critTap,enabled:true,version:'1.0.0',storage:memStore(),now:()=>clockMs});
    for(let i=0;i<MAX_PENDING;i++)crit.event('load',{stage:'s'+i,ms:i});
    crit.event('game_error',{source:'boot',reason:'network',fatal:true});
    critAck();
    assert(critLogged.some(([n])=>n==='game_error'),'critical event survives full queue');
    assert.equal(critLogged.length,1+MAX_PENDING);
  }

  // Promise-only initialize (resolving without calling success callback).
  const promLogged=[];
  const promTap={getTapDBDataAnalysisManager:()=>({
    initialize(opts){assert.equal(opts.channel,'taptap_h5');assert.equal(opts.gameVersion,'1.0.0');return Promise.resolve();},
    logEvent({eventName,properties}){promLogged.push([eventName,properties]);}
  })};
  const prom=createAnalytics({tap:promTap,enabled:true,version:'1.0.0',storage:memStore(),now:()=>clockMs});
  prom.event('game_cover',{cover_ms:210,returning:false,screen:'new',video:true});
  await next();
  assert.deepEqual(promLogged.map(x=>x[0]),['game_day','game_cover']);
  for(const [n,p] of promLogged)validate(n,p);

  // Async initialize failure on D1 degrades silently, drops buffer, and MUST NOT persist lastGameDay/dayOneSent.
  const d0Day=dayOf(bjTime(2026,12,18,12,0));
  const retryStore=memStore({'poolside.club.v1':{v:4,house:{firstDay:d0Day}}});
  const d1Clock=bjTime(2026,12,19,10,0);
  let asyncFail;
  const failTap={getTapDBDataAnalysisManager:()=>({
    initialize({fail}){asyncFail=fail;},
    logEvent(){throw Error('must not log');}
  })};
  const initFail=createAnalytics({tap:failTap,enabled:true,version:'1.0.0',storage:retryStore,now:()=>d1Clock});
  initFail.event('game_cover',{cover_ms:100,returning:false,screen:'new',video:false});
  asyncFail({errno:1003,errMsg:'unsupported'});
  // Next session on the same D1 succeeds -> game_day and game_day_one MUST still emit!
  const recoveredLogged=[];
  let recAck;
  const recTap={getTapDBDataAnalysisManager:()=>({
    initialize({success}){recAck=success;},
    logEvent({eventName,properties}){recoveredLogged.push([eventName,properties]);}
  })};
  createAnalytics({tap:recTap,enabled:true,version:'1.0.0',storage:retryStore,now:()=>d1Clock});
  recAck();
  assert.deepEqual(recoveredLogged.map(x=>x[0]),['game_day','game_day_one'],'D1 markers survive prior async init failure');
  for(const [n,p] of recoveredLogged)validate(n,p);

  // 4. Runtime setEnabled(false) during starting clears pending & skips game_day until setEnabled(true).
  const toggleLogged=[];
  let toggleAck;
  const toggleTap={getTapDBDataAnalysisManager:()=>({
    initialize({success}){toggleAck=success;},
    logEvent({eventName,properties}){toggleLogged.push([eventName,properties]);}
  })};
  const tog=createAnalytics({tap:toggleTap,enabled:true,version:'1.0.0',storage:memStore(),now:()=>clockMs});
  tog.event('game_cover',{cover_ms:100,returning:false,screen:'new',video:true});
  const oldAck=toggleAck;
  tog.setEnabled(false);
  oldAck();
  assert.equal(toggleLogged.length,0,'disabling clears pending queue before flush');
  tog.event('game_menu',{menu_ms:120,returning:true,screen:'lobby',video:true});
  assert.equal(toggleLogged.length,0);
  tog.setEnabled(true);
  tog.event('game_menu',{menu_ms:125,returning:true,screen:'lobby',video:true});
  oldAck();
  assert.equal(toggleLogged.length,0);
  toggleAck();
  assert.deepEqual(toggleLogged.map(x=>x[0]),['game_day','game_menu']);
  for(const [n,p] of toggleLogged)validate(n,p);

  // Raw errors never reach the host, even via the pre-init FIFO or a legacy caller.
  {
    const store=memStore();
    const sent=[];
    const tap={getTapDBDataAnalysisManager:()=>({
      initialize({success}){ack=success;},
      logEvent({eventName,properties}){sent.push([eventName,properties]);}
    })};
    const a=createAnalytics({tap,storage:store,now:()=>clockMs});
    const props={source:'storage',reason:'fs_read',venue:'',stage:'boot',fatal:false,
      err_msg:'private path',err_code:1300013,message:'private',stack:'private',detail:'private'};
    a.event('game_error',props);ack();
    a.event('game_error',{...props,err_code:'private',reason:'private /test/path',fatal:'private'});
    assert(!JSON.stringify(sent).includes('private'));
    assert.equal(sent[1][1].err_code,1300013);
    assert.equal(sent[1][1].reason,'fs_read');
    assert(!('err_code' in sent[2][1]));
    for(const [n,p] of sent)validate(n,p);
    a.markActive();a.tick(1,true);
    assert.equal(a.engagedSeconds,1);
    a.setEnabled(false);
    assert.equal(a.engagedSeconds,0);
    assert(!store.map.has('poolside.analytics.v1'));
    const before=clockMs;
    clockMs+=86400000;
    a.markActive();a.setEnabled(true);ack();a.tick(1,true);
    assert.equal(a.engagedSeconds,0);
    assert.equal(sent.at(-1)[0],'game_day');
    assert.equal(sent.at(-1)[1].session_index,1);
    assert.equal(sent.at(-1)[1].return_day,0);
    assert.equal(sent.at(-1)[1].seconds_in_session,0);
    a.close();
    assert(store.map.has('poolside.analytics.v1'),'ordinary close retains enabled session');
    clockMs=before;
  }
  // A saved opt-out on either mirror wins. Erase only analytics, including
  // on hosts with missing, broken, or ineffective removal APIs.
  for(const localAllowed of [true,false])for(const remove of ['ok','missing','throws','ignored']){
    const key='poolside.club.v1',meta='poolside.analytics.v1',id='poolside.tapdb.install.v1';
    const local=memStore({[key]:{v:4,settings:{analytics:localAllowed},coins:50},[meta]:{sessionIndex:57},[id]:'private'});
    const native=memStore({[key]:{v:4,settings:{analytics:!localAllowed},coins:51},[meta]:{sessionIndex:50},[id]:'private'});
    const tap={...makeTap(),getStorageSync:native.getItem,setStorageSync:native.setItem,
      removeStorageSync:{ok:native.removeItem,throws:()=>{throw Error('storage');},ignored:()=>{}}[remove]};
    const before=reads;
    const a=createAnalytics({tap,win:{localStorage:local}});
    assert.equal(a.enabled,false);assert.equal(reads,before);
    for(const store of [local,native]){
      assert(!store.getItem(meta)&&!store.getItem(id));
      assert.equal(JSON.parse(store.getItem(key)).coins,store===local?50:51);
    }
    a.setEnabled(true);ack();
    assert.equal(JSON.parse(native.getItem(meta)).sessionIndex,1);
    a.setEnabled(false);
    assert(!native.getItem(meta)&&!local.getItem(meta));
  }

  // 5. Active-only game_engaged thresholds (30, 90, 180, 300, 600, 900, 1800) with 20s idle cutoff.
  logged.length=0;
  clockMs=bjTime(2026,12,19,14,0);
  const eng=createAnalytics({tap:makeTap(),enabled:true,version:'1.0.0',storage:memStore(),now:()=>clockMs});
  ack();
  logged.length=0;
  // Without markActive(), ticks accumulate nothing.
  for(let i=0;i<40;i++){clockMs+=1000;eng.tick(1,false);}
  assert.equal(eng.engagedSeconds,0);
  assert.equal(logged.length,0);
  // Active ticks within 20s window hit 30s threshold.
  eng.markActive();
  for(let i=0;i<20;i++){clockMs+=1000;eng.tick(1,true);}
  assert.equal(eng.engagedSeconds,20);
  // Idle for 25s (exceeds 20s window) -> pauses accumulation.
  clockMs+=25000;
  eng.tick(1,true);
  assert.equal(eng.engagedSeconds,20);
  assert.equal(logged.length,0);
  // Resume activity and push through all 7 thresholds up to 1800s.
  for(let s=0;s<1790;s++){
    if(s%15===0)eng.markActive();
    clockMs+=1000;
    eng.tick(1,s%2===0);
  }
  const engaged=logged.filter(([n])=>n==='game_engaged');
  assert.deepEqual(engaged.map(([,p])=>p.threshold_s),THRESHOLDS);
  assert.equal(eng.engagedSeconds,1810);
  for(const [n,p] of engaged)validate(n,p);

  // 6. Live v4 save firstDay migration + Beijing-day game_day + one-time game_day_one + session_index.
  logged.length=0;
  const installDay=dayOf(bjTime(2026,12,15,9,0));
  const liveStore=memStore({'poolside.club.v1':{v:4,house:{firstDay:installDay},openedAt:bjTime(2026,12,15,9,0)}});
  // First session after upgrade on D1 (2026-12-16): seeds firstDay from live v4 save!
  clockMs=bjTime(2026,12,16,8,30);
  const s1=createAnalytics({tap:makeTap(),enabled:true,version:'1.0.0',storage:liveStore,now:()=>clockMs});
  ack();
  assert.deepEqual(logged.map(x=>x[0]),['game_day','game_day_one']);
  assert.equal(logged[0][1].cohort_day,20261215);
  assert.equal(logged[0][1].return_day,1);
  assert.equal(logged[0][1].session_index,1);
  assert.equal(logged[0][1].is_first_day,false);
  assert.equal(logged[1][1].source,'launch');
  for(const [n,p] of logged)validate(n,p);
  // Second session same Beijing day (D1): session_index increments to 2, neither game_day nor game_day_one duplicates.
  logged.length=0;
  clockMs=bjTime(2026,12,16,21,0);
  const s2=createAnalytics({tap:makeTap(),enabled:true,version:'1.0.0',storage:liveStore,now:()=>clockMs});
  ack();
  assert.equal(logged.length,0);
  clockMs+=5000;
  s2.event('game_menu',{menu_ms:150,returning:true,screen:'lobby',video:true});
  assert.equal(logged[0][1].session_index,2);
  assert.equal(logged[0][1].seconds_in_session,5);
  assert.equal(logged[0][1].cohort_day,20261215);
  assert.equal(logged[0][1].return_day,1);
  // Cross midnight into D2 (2026-12-17) during session: game_day fires once, game_day_one does NOT re-fire.
  logged.length=0;
  clockMs=bjTime(2026,12,17,0,1);
  s2.checkDay('continuous');
  s2.checkDay('resume');
  assert.deepEqual(logged.map(x=>x[0]),['game_day']);
  assert.equal(logged[0][1].return_day,2);
  assert.equal(logged[0][1].source,'continuous');
  validate(logged[0][0],logged[0][1]);
  s2.close();
  s2.event('game_menu',{menu_ms:100,returning:true,screen:'lobby',video:true});
  assert.equal(logged.length,1);

  // 7. offers() exposure & click fallback emits ad_offer without leaking internal arg.
  logged.length=0;
  let suspended=false;
  const held=createAnalytics({tap:makeTap(),enabled:true,version:'1.0.0',storage:memStore(),now:()=>clockMs});
  ack();
  logged.length=0;
  const offers=require('../src/platform/offer-visibility.js').offers(held,{querySelectorAll:()=>[]},()=>suspended,()=>'lobby');
  offers.select('tickets');offers.select('tickets');
  suspended=true;offers.select('free_chest');
  offers();suspended=false;offers.select('tickets');offers.dispose();
  assert.deepEqual(logged.map(([n,p])=>[n,p.placement,p.screen]),[['ad_offer','tickets','lobby'],['ad_offer','tickets','lobby']]);
  const rack=[{dataset:{placement:'service_goal',arg:'goal:today:1'}}];
  const grants=require('../src/platform/offer-visibility.js').offers(held,{querySelectorAll:()=>rack},()=>false,()=>'business');
  const beforeOffers=logged.length;
  for(const goal of [1,1,3,3]){
    rack[0].dataset.arg='goal:today:'+goal;
    grants();grants.select(rack[0].dataset.placement,rack[0].dataset.arg);
  }
  grants.dispose();
  assert.equal(logged.length-beforeOffers,2);
  assert(!JSON.stringify(logged).includes('goal:today'));
  for(const [n,p] of logged)validate(n,p);

  // 8. Full createAds rewarded funnel: no_fill, onError, retry load + skip, cached show + finish, bridge route.
  let action='empty',closed,failed,onLoaded,loaded=0;
  const ad={
    onClose(cb){closed=cb;},
    onError(cb){failed=cb;},
    onLoad(cb){onLoaded=cb;},
    async show(){
      if(action==='empty')throw {errno:'1004'};
      if(action==='hang')return new Promise(()=>{});
      if(action==='retry'){action='ok';throw {errno:1000};}
    },
    async load(){loaded++;onLoaded?.();}
  };
  const adEvents=[],win={setTimeout,clearTimeout,addEventListener(){},removeEventListener(){},
    tap:{createRewardedVideoAd(o){assert.deepEqual(o,{orientation:'landscape'});return ad;}}};
  const host=createAds({win,event:(name,d)=>{validate(name,d);adEvents.push([name,d]);}});
  const w=fresh({ads:true});
  w.host.showAd=host.show;w.host.adFailure=host.failure;
  const c=w.club;c.admit('sunset');c.track('distance',{meters:52});c.leave();
  const before=c.coins;
  assert.equal((await c.watch('free_chest')).reason,'no_fill');assert.equal(loaded,0);
  action='hang';
  let result=c.watch('free_chest');await next();
  failed({errCode:1004,errno:-1,errMsg:'private note'});assert.equal((await result).reason,'no_fill');
  action='retry';
  result=c.watch('free_chest');await next();closed({isEnded:false});assert.equal((await result).reason,'incomplete');
  assert.equal(loaded,1);
  assert.equal(c.coins,before);
  action='ok';
  result=c.watch('free_chest');await next();closed({isEnded:true});closed({isEnded:true});
  assert((await result).ok&&c.coins>before);
  assert.equal(c.wallet().vipAds,1);
  assert.deepEqual(adEvents.map(([n])=>n),[
    'ad_request','ad_failed',
    'ad_request','ad_failed',
    'ad_request','ad_loaded','ad_shown','ad_skipped',
    'ad_request','ad_loaded','ad_shown','ad_finished'
  ]);
  assert.equal(adEvents[1][1].reason,'no_fill');
  assert.equal(adEvents[1][1].err_code,1004);
  assert.equal(adEvents[1][1].shown,false);
  assert.equal(adEvents[5][1].retried,true);
  assert.equal(adEvents[7][1].err_code,0);
  assert.equal(adEvents[9][1].retried,false);
  assert(!JSON.stringify(adEvents).includes('private'));

  // Non-Tap bridge route also emits full rewarded ad funnel.
  const bridgeEvents=[];
  const bridgeHost=createAds({
    win:{setTimeout,clearTimeout,addEventListener(){},removeEventListener(){},
      PoolsideAds:{showRewarded({onRewarded}){onRewarded();}}},
    event:(name,d)=>{validate(name,d);bridgeEvents.push([name,d]);}
  });
  assert.equal(await bridgeHost.show('tickets'),true);
  assert.deepEqual(bridgeEvents.map(([n])=>n),['ad_request','ad_loaded','ad_shown','ad_finished']);
  assert.equal(bridgeEvents[0][1].via,'bridge');

  // 9. Dual-storage persistence of poolside.analytics.v1 via tap.setStorageSync / getStorageSync.
  const lsDual=new Map(),tsDual=new Map(),dualLogged=[];
  let dualAck;
  const dualWin={
    localStorage:{
      getItem:k=>lsDual.has(k)?lsDual.get(k):null,
      setItem:(k,v)=>{lsDual.set(k,String(v));},
      removeItem:k=>{lsDual.delete(k);}
    }
  };
  const dualTap={
    getStorageSync:k=>tsDual.has(k)?tsDual.get(k):'',
    setStorageSync:(k,v)=>{tsDual.set(k,String(v));},
    getTapDBDataAnalysisManager:()=>({
      initialize({success}){dualAck=success;},
      logEvent({eventName,properties}){dualLogged.push([eventName,properties]);}
    })
  };
  const d0=bjTime(2026,12,15,10,0);
  createAnalytics({tap:dualTap,enabled:true,version:'1.0.1',win:dualWin,now:()=>d0});
  dualAck();
  assert(lsDual.has('poolside.analytics.v1')&&tsDual.has('poolside.analytics.v1'),'mirrors analytics state to tap storage');
  // Wipe localStorage completely -> recovers firstDay, sessionIndex, and dayOneSent from tap storage!
  lsDual.clear();
  dualLogged.length=0;
  const d1=bjTime(2026,12,16,10,0);
  createAnalytics({tap:dualTap,enabled:true,version:'1.0.1',win:dualWin,now:()=>d1});
  dualAck();
  assert.deepEqual(dualLogged.map(x=>x[0]),['game_day','game_day_one']);
  assert.equal(dualLogged[0][1].cohort_day,20261215,'cohort_day survives localStorage wipe');
  assert.equal(dualLogged[0][1].return_day,1);
  assert.equal(dualLogged[0][1].session_index,2,'session_index survives localStorage wipe');

  // A late bridge, explicit session-not-ready and stale callbacks must not double count.
  {
    let timer,attempts=0;
    const win={setTimeout(fn){timer=fn;return fn;},clearTimeout(fn){if(timer===fn)timer=null;}};
    const acked=[];
    const bridge=createAnalytics({win,storage:memStore()});
    bridge.event('board',{board:'weekly',board_online:true,near:false});
    win.tap={getTapDBDataAnalysisManager:()=>({
      initialize({success}){attempts++;success();},
      logEvent({eventName,properties,success,fail}){
        if(attempts===1&&eventName==='pool_board'){fail({errno:1002});fail({errno:1002});return;}
        validate(eventName,properties);acked.push(eventName);success();
      }
    })};
    timer();timer();
    assert.deepEqual(acked,['game_day','pool_board']);
    assert.equal(bridge.status.failures,2);
    assert.equal(bridge.status.state,'ready');
    assert.equal(timer,null);
    bridge.close();
    let stale;
    win.tap.getTapDBDataAnalysisManager=()=>({initialize({success}){stale=success;},logEvent(){assert.fail();}});
    const waiting=createAnalytics({win,storage:memStore()});
    timer();waiting.setEnabled(false);stale();
    assert.equal(timer,null);
    assert.equal(waiting.status.state,'idle');
    waiting.close();
  }
  // Some bridges serialize error codes as strings. A rejected queue head must
  // stay ahead of later events when the host session becomes ready again.
  {
    let start,timer,rejected=false;
    const sent=[];
    const win={setTimeout(fn){return timer=fn;},clearTimeout(fn){if(timer===fn)timer=null;}};
    const tap={getTapDBDataAnalysisManager:()=>({
      initialize({success}){start=()=>success({errno:'0'});},
      logEvent({eventName,properties,success,fail}){
        if(!rejected&&eventName==='pool_load'){
          rejected=true;fail({errno:'1002'});
          return Promise.resolve({errno:'0'});
        }
        validate(eventName,properties);
        sent.push(properties.stage||eventName);
        success({errno:'0'});
        return Promise.reject({errno:1002});
      }
    })};
    const a=createAnalytics({tap,win,storage:memStore()});
    for(const stage of ['hydrate','firstInput'])a.event('load',{stage,ms:100});
    start();
    assert.deepEqual(sent,['game_day']);
    assert.equal(a.status.state,'waiting');
    timer();start();await next();
    assert.deepEqual(sent,['game_day','hydrate','firstInput']);
    assert.equal(a.status.failures,1);
    assert.equal(timer,null);
    a.close();
  }
  // Deferred initialization keeps native bridge calls off the first-paint critical path
  // while still queuing events and flushing them once init() runs.
  {
    let initCalls=0;
    const sent=[];
    const tap={getTapDBDataAnalysisManager:()=>({
      initialize({success}){initCalls++;success({errno:0});},
      logEvent({eventName,properties,success}){validate(eventName,properties);sent.push(eventName);success({errno:0});}
    })};
    const a=createAnalytics({tap,storage:memStore(),deferInit:true});
    assert.equal(initCalls,0);
    assert.equal(a.status.state,'idle');
    a.event('game_cover',{cover_ms:320,returning:false,screen:'new',video:true});
    assert.equal(initCalls,0);
    a.init();
    assert.equal(initCalls,1);
    assert.deepEqual(sent,['game_day','game_cover']);
    a.close();
  }
  await require('./tapdb-direct.cjs')();
  console.log('Verified TapDB analytics, 64-event FIFO queue, sanitization, Beijing cohort/day markers, active engagement, runtime opt-out and full ad funnel');
}
module.exports=verify;
if(require.main===module)verify().catch(e=>{console.error(e);process.exitCode=1;});
