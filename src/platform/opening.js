'use strict';
// The first-visit selector is an independent screen. No account, save, 3D or
// club code is needed to pick a swimmer, change nails or start a transition.
const {canArchive,isTapHost,keyboardDefault,readCapsule,readSafeArea,safeAreaProbe}=require('./environment.js');
const {lazyContext,resumeContext}=require('./audio-context.js');
const {loadScript}=require('./scripts.js');
const {listenApp,request,missing}=require('./native.js');
const {afterPaint,reportInteractive}=require('./launch.js');
const {createAnalytics}=require('./analytics.js');
const UI=require('../ui/shell.js');

// Share speculative and explicit requests. Failed preloads never lock out a retry.
function script(url,name){
  let task;
  return ()=>task??=loadScript(url,name).catch(e=>{task=null;throw e;});
}
function cleanErr(err){
  const raw=typeof err==='string'?err:err?.message||String(err||'');
  return raw.replace(/[\r\n\t]+/g,' ').trim().slice(0,80);
}
function renderReturningCover(savedHint,bay,archive){
  const venue=bay?.venue||'落日湾',mode=savedHint.entry||(savedHint.active?'resume':'ticket');
  const [act,arg,label,sub]=mode==='resume'?['resume','','继续游泳','上次泳局已保留，点按即可续游']
    :mode==='voyage'?['join','','泳伴巡游 · 免券',`${venue}已预留泳伴巡游，免券入场…`]
    :mode==='pass'?['join','',`进入${venue} · 试游`,`${venue}本次试游免券，正在载入大厅…`]
    :mode==='free'?['join','',`进入${venue} · 畅游`,`${venue}永久免券，正在载入大厅…`]
    :mode==='topup'?['topup','ticket','领泳券','当前泳券不足，点按领券或等待大厅载入…']
    :['join','',`进入${venue} · 泳券×1`,`${venue}入场消耗 1 张泳券，正在载入大厅…`];
  const node=document.createElement('section');
  node.className='scr welcome';
  node.innerHTML=`<div class="welcome-title">
    <h1><img src="ui/img/title.webp" alt="晴湾泳社" width="700" height="234" draggable="false"></h1>
    <div>${sub}</div>
    <div class="sgo">
      <button class="tap btn btn-main btn-lg" type="button" data-act="${act}"${arg?` data-arg="${arg}"`:''}>${label}</button>
    </div>
    ${archive?'<div class="welcome-links"><button class="tap" data-act="archive">选择云存档</button></div>':''}
  </div>`;
  return node;
}
function opening({club,world,defaults,bay,playtest,version=''}){
  const fetchClub=script(club,'PoolClub'),fetchWorld=script(world,'PoolWorld');
  const savedHint=window.poolSavedHint||null;
  const returningCover=!window.poolFirstVisit&&!!savedHint;
  if(!window.poolFirstVisit&&!returningCover){
    const open=()=>fetchClub().then(start=>start()).catch(err=>{
      const preview=!!new URLSearchParams(window.location.search).get('venue');
      if(!preview&&!playtest){
        const a=createAnalytics({tap:window.tap,enabled:true,version,playtest,win:window});
        const msg=cleanErr(err);
        a.event('game_error',{source:'opening_club',reason:'network',venue:'',stage:'boot',fatal:true,...(msg?{err_msg:msg}:{})});
      }
      window.launchError('泳社载入失败，轻点重试',open);
    });
    open();
    return;
  }
  const root=document.createElement('div');
  root.id='ui';
  const choice={selected:savedHint?.hand||'female',nail:''};
  const keyboard=keyboardDefault(window),archive=!playtest;
  let analytics=null,consent=null;
  const earlyQueue=[];
  const stats=()=>analytics??=createAnalytics({tap:window.tap,enabled:!playtest,version,playtest,win:window,deferInit:true});
  function emitEvent(name,props){
    if(consent===true&&!connected&&!handoff){
      const a=stats();
      a.event(name,props);
      a.init();
    }else if(consent!==false)earlyQueue.push([name,props]);
  }
  function flushConsent(allowed=true){
    if(consent!==null)return;
    consent=!!allowed;
    if(!consent){earlyQueue.length=0;return;}
    if(connected||handoff)return;
    const a=stats();
    while(earlyQueue.length){const [n,p]=earlyQueue.shift();a.event(n,p);}
    a.init();
  }
  let pending,firstInput,connected=false,handoff=false,painted=false,reported=false,screenReported=false,away=false,invitation,hideSent=false,probed=false,clubStart=null,pressing=false,pressTimer=0,pressWaiters=[];
  const blocked=()=>away||document.hidden||innerHeight>=innerWidth;
  function launchClub(start){
    if(connected||handoff||!start)return;
    handoff=true;
    early.context??=lazyContext(window);
    document.getElementById('launch-error')?.remove();
    // A synchronous initialization error used to leave the selector locked forever.
    Promise.resolve().then(()=>start(early)).catch(err=>{
      handoff=false;
      if(connected)return;
      emitEvent('game_error',{source:'opening_club',reason:'startup',venue:'',stage:'cover',fatal:false,err_msg:cleanErr(err)});
      if(pending){
        pending.start=null;
        ui.show('pop',UI.renderLoadFail({title:'泳社暂未打开',text:'请稍后重试。',cancel:'返回'}));
      }else window.launchError('泳社载入失败，轻点重试',()=>launchClub(start));
    });
  }
  function sendHide(reason){
    if(connected||hideSent)return;
    hideSent=true;
    let saved=null;
    if(returningCover)try{saved=parseSave(window.localStorage.getItem(cfg.key));}catch(_){}
    emitEvent('game_hide',{screen:returningCover?(savedHint.active?'resume':'lobby'):'new',stage:'cover',
      venue:saved?.active||'',lesson:saved?.lesson||'tap',level:1,
      visits:Math.floor(Number(saved?.stats?.all?.visits)||0),
      total_metres:Math.floor(Number(saved?.stats?.all?.meters)||0),
      session_metres:0,engaged_seconds:analytics?.engagedSeconds||0,reason,in_ad:false});
  }
  function draw(){
    if(returningCover){ui.show('panel',renderReturningCover(savedHint,bay,archive));return;}
    const data=defaults[choice.selected];
    ui.show('panel',UI.renderSwimmer({...data,keyboard,archive,nail:choice.nail||data.nail}));
  }
  // A common script is useful for every choice. Only warm the engine too
  // when the connection is known to be fast. No WebGL or venue requests here.
  function canWarm(){
    const n=navigator.connection;
    return !connected&&!handoff&&!pending&&!blocked()&&navigator.onLine!==false&&!n?.saveData&&
      (!n?.effectiveType||n.effectiveType==='4g')&&!(n?.downlink>0&&n.downlink<2);
  }
  async function warm(){
    if(!canWarm())return;
    try{
      await fetchClub();
      if(canWarm()&&!(navigator.connection?.downlink>0&&navigator.connection.downlink<5))await fetchWorld();
    }catch(_){/* On demand the player gets the normal retry screen. */}
  }
  const cfg=window.poolSaveConfig||{key:playtest?'poolside.playtest.v1':'poolside.club.v1',fileName:(playtest?'poolside_playtest_v4.json':'poolside_club_v4.json'),version:4};
  const parseSave=r=>{try{const o=typeof r==='string'?JSON.parse(r):r;return o&&typeof o==='object'&&!Array.isArray(o)?o:null;}catch(_){return null;}};
  const hasHand=d=>d?.hand==='male'||d?.hand==='female';
  function bestSave(list){
    const rank=d=>[hasHand(d)?1:0,Math.floor(Number(d.level?.xp)||0),Math.floor(Number(d.stats?.all?.meters)||0),Math.floor(Number(d.stats?.all?.visits)||0)];
    let best=null;
    for(const d of list){
      if(!best){best=d;continue;}
      const a=rank(d),b=rank(best);
      for(let i=0;i<a.length;i++)if(a[i]!==b[i]){if(a[i]>b[i])best=d;break;}
    }
    return best;
  }
  function syncMirrors(includeLS){
    const list=[],add=r=>{const d=parseSave(r);if(d?.v===cfg.version)list.push(d);return d;};
    if(window.poolRecoveredSave)add(window.poolRecoveredSave);
    if(includeLS)try{add(window.localStorage.getItem(cfg.key));}catch(_){}
    try{add(window.tap?.getStorageSync?.(cfg.key));}catch(_){}
    const base=window.tap?.env?.USER_DATA_PATH;
    let fs;if(base)try{fs=window.tap.getFileSystemManager?.();}catch(_){}
    let check=false;
    if(fs?.readFileSync){
      const path=base+'/'+cfg.fileName;
      let absent=false;
      try{
        const raw=fs.readFileSync(path,'utf8');
        absent=raw==null;
        if(!absent)check=!add(raw);
      }catch(e){absent=missing(e);}
      if(absent)try{check=fs.readFileSync(path+'.previous','utf8')!=null;}catch{}
    }
    return {list,fs,base,add,check};
  }
  function readAsyncMirror(fs,fp,ms,cb){
    const read=window.poolMirrorRead??={promise:request(fs,'readFile',{filePath:fp,encoding:'utf8'},4500)
      .then(r=>r.ok?{ok:true,data:r.data?.data}:{ok:false,error:r.data})};
    let done=false;
    const finish=reply=>{if(done)return;done=true;clearTimeout(t);cb(reply);};
    const t=setTimeout(()=>finish(null),ms);
    Promise.resolve(read.promise).then(finish,()=>finish(null));
  }
  function resolveConsent(){
    if(consent!==null||playtest)return;
    const {list,fs,base,add}=syncMirrors(true);
    const finish=()=>{const b=bestSave(list);flushConsent(b?b.settings?.analytics!==false:true);};
    if(base&&fs?.readFile&&!fs.writeFileSync){
      readAsyncMirror(fs,base+'/'+cfg.fileName,800,reply=>{
        if(reply?.ok&&typeof reply.data==='string')add(reply.data);
        finish();
      });
      return;
    }
    finish();
  }
  function applyMirrorSave(saved){
    // Pass the recovered save in memory so deviceStore compares all candidates without overwriting native storage.
    if(saved?.v!==cfg.version||!hasHand(saved))return false;
    window.poolRecoveredSave=saved;
    earlyQueue.length=0;
    screenReported=false;
    const trip=pending={action:['mirror-restore'],since:performance.now()};
    ui.show('pop',UI.renderBusy({text:'正在恢复本机进度…'}));
    fetchClub().then(start=>{
      if(pending!==trip||connected||handoff)return;
      trip.start=start;resume();
    },err=>{
      if(pending!==trip||connected||handoff)return;
      const msg=cleanErr(err);
      emitEvent('game_error',{source:'opening_club',reason:'network',venue:'',stage:'cover',fatal:false,...(msg?{err_msg:msg}:{})});
      resolveConsent();
      ui.show('pop',UI.renderLoadFail({title:'泳社载入中断',text:'请检查网络后重试。',cancel:''}));
    });
    return true;
  }
  function recoverOrProbe(){
    if(returningCover||probed||connected||handoff||pending||playtest){
      if(!returningCover&&playtest)flushConsent();
      return false;
    }
    probed=true;
    // Mirror checks run after first paint so synchronous native bridge IPC never delays FCP.
    const {list,fs,base,add,check}=syncMirrors(false);
    const syncBest=bestSave(list);
    if(syncBest&&applyMirrorSave(syncBest))return true;
    if(check){enter(['mirror-restore']);return true;}
    const finish=()=>{const b=bestSave(list);flushConsent(b?b.settings?.analytics!==false:true);probeCloud();};
    if(base&&fs?.readFile&&!fs.writeFileSync){
      const path=base+'/'+cfg.fileName;
      readAsyncMirror(fs,path,2000,async reply=>{
        if(connected||handoff)return;
        if(reply?.ok&&typeof reply.data==='string'){
          const saved=parseSave(reply.data);
          if(!saved&&!pending)return enter(['mirror-restore']);
          if(saved){
            if(!pending&&applyMirrorSave(saved))return;
            add(saved);
          }
        }else if(!pending&&missing(reply?.error)){
          // Only the full storage reader can decide whether this copy is safe.
          const copy=await request(fs,'readFile',{filePath:path+'.previous',encoding:'utf8'},1000);
          if(connected||handoff||pending)return;
          if(copy.ok&&typeof copy.data?.data==='string')return enter(['mirror-restore']);
        }
        if(!pending)finish();
      });
      return false;
    }
    finish();
    return false;
  }
  function probeCloud(){
    if(connected||handoff||pending||playtest||!canArchive(window.tap))return;
    let mgr;
    try{mgr=window.tap?.getCloudSaveManager?.();}catch(_){return;}
    if(!mgr?.getArchiveList)return;
    request(mgr,'getArchiveList',{},6000).then(r=>{
      if(connected||handoff||pending)return;
      if(!r.ok||!Array.isArray(r.data?.saves)){
        emitEvent('game_error',{source:'storage',reason:'cloud_list',venue:'',stage:'cover',fatal:false});
        ui.toast('云档读取失败，可点「选择云存档」重试');return;
      }
      if(!r.data.saves.some(a=>a?.name?.startsWith('poolside_club_v4')))return;
      const trip=pending={action:['auto-restore'],since:performance.now()};
      ui.show('pop',UI.renderBusy({text:'正在恢复云端进度…'}));
      fetchClub().then(start=>{
        if(pending!==trip||connected||handoff)return;
        trip.start=start;resume();
      },()=>{
        if(pending!==trip||connected||handoff)return;
        pending=null;ui.show('pop',null);
      });
    }).catch(()=>{});
  }
  function interactive(){
    if(connected||handoff||!painted||reported||blocked()||pending)return;
    if(!returningCover&&recoverOrProbe())return;
    reported=true;
    const ms=reportInteractive(!playtest);
    if(returningCover){
      screenReported=true;
      emitEvent('game_menu',{menu_ms:ms,returning:true,screen:savedHint.active?'resume':'lobby',video:typeof window.tap?.createRewardedVideoAd==='function'});
      if(clubStart&&!pressing)launchClub(clubStart);
      return;
    }
    Promise.resolve(window.poolArtReady).then(()=>{
      if(connected||handoff||pending)return;
      if(window.requestIdleCallback)window.requestIdleCallback(warm,{timeout:800});
      else setTimeout(warm,60);
    });
    screenReported=true;
    emitEvent('game_cover',{cover_ms:ms,returning:false,screen:'new',video:typeof window.tap?.createRewardedVideoAd==='function'});
  }
  function enter(action){
    const trip=pending={action,since:performance.now()};
    const firstVenue=!returningCover&&(action?.[0]==='first-swim'||action?.[0]==='confirm-swimmer');
    const returningVenue=returningCover&&(action?.[0]==='join'||action?.[0]==='resume');
    if(!early.gameStartSent&&firstVenue){
      early.gameStartSent=true;
      emitEvent('game_start',{enter_ms:Math.round(trip.since),
        entry:action[0]==='first-swim'?'first_swim':'confirm_swimmer',
        venue:'sunset',mode:action[0]==='first-swim'?'sprint':'free',returning:false});
    }
    ui.show('pop',UI.renderLoading(
      firstVenue?{...bay,firstAt:trip.since,phase:'正在打开泳社'}
        :returningVenue?{text:action[0]==='resume'?'正在恢复泳局':'正在打开泳社'}
        :{text:'正在打开'}
    ));
    const task=fetchClub();
    if(firstVenue||returningVenue)fetchWorld().catch(()=>{});
    task.then(start=>{
      if(pending!==trip||connected||handoff)return;
      trip.start=start;resume();
    },err=>{
      if(pending!==trip||connected||handoff)return;
      const msg=cleanErr(err);
      if(returningVenue&&!early.returningStartSent){
        early.returningStartSent=true;
        emitEvent('game_start',{enter_ms:Math.round(trip.since),entry:action[0],venue:action[0]==='join'?'sunset':'',mode:'free',returning:true});
      }
      emitEvent('game_error',{source:'opening_club',reason:'network',venue:firstVenue||returningVenue?'sunset':'',stage:'cover',fatal:false,...(msg?{err_msg:msg}:{})});
      resolveConsent();
      ui.show('pop',UI.renderLoadFail({title:'泳社载入中断',text:'请检查网络后重试。',cancel:'返回'}));
    });
  }
  function resume(){
    if(connected||handoff)return;
    if(blocked())return;
    hideSent=false;
    if(pending?.start)launchClub(pending.start);
    else if(returningCover&&clubStart&&reported&&!pressing)launchClub(clubStart);
    else interactive();
  }
  function choose(act,arg,element,trusted){
    if(blocked()||connected)return;
    if(consent===true&&!handoff)stats().markActive();
    firstInput??=performance.now();
    if(!pending){
      // A real click on the visible selector proves readiness even if a
      // portrait is still loading. Record it before the next download.
      if(trusted){painted=true;interactive();}
      early.context??=lazyContext(window);
      resumeContext(early.context);
    }
    if(handoff){
      if(act==='cancel-load'||act==='cancel'){pending=null;ui.show('pop',null);return;}
      if(!pending){
        if(!returningCover&&act==='pick'){choice.selected=arg;draw();return;}
        if(!returningCover&&act==='nail'){choice.nail=arg;draw();return;}
        if(act==='join'||act==='resume'||act==='topup'||act==='first-swim'||act==='confirm-swimmer'||act==='archive'||(!returningCover&&act==='open')){
          pending={action:[act,arg],since:performance.now()};
          const firstVenue=!returningCover&&(act==='first-swim'||act==='confirm-swimmer');
          ui.show('pop',UI.renderLoading(
            firstVenue?{...bay,firstAt:pending.since,phase:'正在打开泳社'}
              :{text:act==='resume'?'正在恢复泳局':'正在打开泳社'}
          ));
          if(firstVenue||act==='join'||act==='resume')fetchWorld().catch(()=>{});
        }
      }
      return;
    }
    if(pending){
      if(act==='cancel-load'||act==='cancel'){
        pending=null;ui.show('pop',null);
        if(returningCover&&!clubStart)loadReturningClub();
        resume();
      }
      else if(act==='retry'){
        emitEvent('game_error',{source:'opening_club',reason:'retry',venue:!returningCover&&pending.action?.[0]==='first-swim'?'sunset':'',stage:'cover',fatal:false,err_msg:'retry'});
        enter(pending.action);
      }
      return;
    }
    if(act==='pick')choice.selected=arg;
    else if(act==='nail')choice.nail=arg;
    else{enter([act,arg]);return;}
    draw();
  }
  let emit=choose,changed;
  const ui=UI.createUI(root,(...args)=>emit(...args),()=>changed?.());
  let probe=null,ot=0;
  if(isTapHost(window))probe=safeAreaProbe(document);
  function layout(){
    ui.portrait(innerHeight>=innerWidth);
    const safe=readSafeArea(window,probe);
    ui.setSafeArea?.(safe);
    ui.setCapsule(readCapsule(window,safe));
    resume();
  }
  const onOrient=()=>{if(!connected&&!handoff&&innerWidth>innerHeight)layout();clearTimeout(ot);ot=setTimeout(()=>{ot=0;connected||handoff||layout();},160);};
  const onVis=()=>document.hidden?sendHide('visibility'):resume();
  const onPageHide=()=>sendHide('pagehide');
  const onActive=()=>!connected&&!handoff&&!blocked()&&consent===true&&stats().markActive();
  const flushPressWaiters=()=>{const list=pressWaiters.splice(0);for(const f of list)f();};
  const releasePress=()=>{
    if(!pressing)return;
    pressing=false;clearTimeout(pressTimer);pressTimer=0;
    // Let any synthesized click on the pressed cover button finish before clearing the panel.
    setTimeout(()=>{
      flushPressWaiters();
      if(!connected&&!handoff&&returningCover&&clubStart&&reported&&!pending&&!blocked())launchClub(clubStart);
    },0);
  };
  const onCoverDown=e=>{
    if(!returningCover||connected||pending)return;
    if(e.target?.closest?.('[data-act]')){
      pressing=true;clearTimeout(pressTimer);
      pressTimer=setTimeout(releasePress,600);
    }
  };
  const winEv=(on,t,f,o)=>window[(on?'add':'remove')+'EventListener'](t,f,o);
  const vvEv=on=>window.visualViewport?.[(on?'add':'remove')+'EventListener']('resize',layout);
  const early={choice,ui,get analytics(){return analytics;},fetchWorld,openedAt:Date.now(),gameStartSent:false,
    waitPress(){return pressing?new Promise(resolve=>pressWaiters.push(resolve)):null;},
    connect(handler,offers){
    connected=true;unlisten();clearTimeout(ot);clearTimeout(pressTimer);flushPressWaiters();
    probe?.remove();probe=null;
    root.removeEventListener('pointerdown',onCoverDown,true);
    winEv(0,'pointerup',releasePress);winEv(0,'pointercancel',releasePress);
    winEv(0,'resize',layout);winEv(0,'orientationchange',onOrient);vvEv(0);
    document.removeEventListener('visibilitychange',onVis);
    winEv(0,'pagehide',onPageHide);winEv(0,'pointerdown',onActive);winEv(0,'keydown',onActive);
    emit=handler;changed=offers;
    ui.show('pop',null);
    if(returningCover)ui.show('panel',null);
    return {firstInput,pending:pending?.action,since:pending?.since,reported,screenReported,earlyQueue:earlyQueue.splice(0),invitation,away,hideSent,entry:savedHint?.entry};
  }};
  document.getElementById('launch').after(root);
  if(probe)document.body.appendChild(probe);
  layout();draw();
  if(returningCover){
    root.addEventListener('pointerdown',onCoverDown,true);
    winEv(1,'pointerup',releasePress,{passive:true});winEv(1,'pointercancel',releasePress,{passive:true});
  }
  winEv(1,'resize',layout);winEv(1,'orientationchange',onOrient);vvEv(1);
  document.addEventListener('visibilitychange',onVis);
  winEv(1,'pagehide',onPageHide);winEv(1,'pointerdown',onActive,{passive:true});winEv(1,'keydown',onActive,{passive:true});
  const unlisten=listenApp(window.tap,res=>{
    if(!res?.query?.sceneParam)return;
    invitation=res;
    if(!pending)enter(null);
  },hidden=>{
    away=hidden;
    if(hidden)sendHide('host_hide');
    else resume();
  });
  afterPaint().then(()=>{painted=true;interactive();});
  let clubLoading=false;
  function loadReturningClub(){
    if(!returningCover||connected||handoff||clubStart||clubLoading)return;
    clubLoading=true;
    fetchClub().then(start=>{
      clubLoading=false;
      if(connected||handoff)return;
      clubStart=start;
      if(pending){pending.start=start;resume();}
      else if(reported&&!blocked()&&!pressing)launchClub(start);
    },err=>{
      clubLoading=false;
      if(connected||handoff||pending)return;
      const msg=cleanErr(err);
      emitEvent('game_error',{source:'opening_club',reason:'network',venue:'',stage:'boot',fatal:true,...(msg?{err_msg:msg}:{})});
      resolveConsent();
      window.launchError('泳社载入失败，轻点重试',loadReturningClub);
    });
  }
  loadReturningClub();
}
module.exports={UI,opening};
