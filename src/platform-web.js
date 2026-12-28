'use strict';
const {createPool}=require('./platform/pool.js');
const {bufferSize}=require('./resolution.js');
const {createBudget}=require('./platform/quality.js');
const {createSwimKeys}=require('./platform/swim-keys.js');
const {keyboardDefault,readCapsule,readSafeArea,safeAreaProbe}=require('./platform/environment.js');
const {createStage}=require('./stage.js');
const {createApp}=require('./app/controller.js');
const {afterPaint,reportInteractive}=require('./platform/launch.js');
const {panelLoader}=require('./platform/scripts.js');
const {VENUES}=require('./venues.js');
const {createClub}=require('./meta/index.js');
const {openedDay}=require('./meta/ads.js');
const {deviceStore,createArchive,hasProgress}=require('./platform/archive.js');
const {createAssets}=require('./platform/assets.js');
const {createAds}=require('./platform/ads.js');
const {createIntroClock}=require('./platform/intro.js');
const {createAnalytics}=require('./platform/analytics.js');
const {createCompetitionHost}=require('./platform/competition.js');
const {listenApp}=require('./platform/native.js');
const {hostError}=require('./platform/host-error.js');
const {shortcuts}=require('./platform/shortcuts.js');
const {saveJpeg,canSave}=require('./platform/export.js');
const {createPhotos}=require('./platform/photos.js');
const {vibrate,canVibrate,createPlayer}=require('./platform/tap.js');

const {audioBank}=require('./platform/sound.js');
const {lazyContext}=require('./platform/audio-context.js');

function cleanErr(err){
  const raw=typeof err==='string'?err:err?.message||err?.reason?.message||String(err||'');
  return raw.replace(/[\r\n\t]+/g,' ').trim().slice(0,80);
}

async function mount(assets,preview=false,{playtest=false,leaderboards,shareTemplate,world,panels,UI,early,report=false,version=''}={}){
  const welcome=document.getElementById('launch'),screen=document.createElement('canvas');
  screen.id='drift';
  screen.setAttribute('aria-label','晴湾泳社，横屏左右滑动选馆。入水后左右轻点或双手下划，也可按 A、D 划水，W 蹬壁，Esc 暂停。');
  // 界面层（src/ui）是盖在画布上的 DOM：除了可点的元素和面板，其余部分 pointer-events:none，指针直接落到画布。
  const root=early?.ui.root||document.createElement('div');
  root.id='ui';
  // own：广告弹出后玩家又点到了游戏自己的画面（画布或界面），见 platform/ads.js 的兜底。
  // Construct analytics after hydration + device.load() so firstDay seeds from any recovered mirror save.
  let analytics=early?.analytics||null;
  let lost=false,lostStalled=false,lostAt=0,recovery,stall=0,restoreTimer=0,hostHidden=false,returning=false,contextEpoch=0,hideSent=false;
  let drawIssue,restarting=false,basicReported=false;
  let openingScreen='boot',game=null,app=null,deferredAction=null;
  const hidden=()=>hostHidden||document.hidden;
  const seenRuntimeErrors=new Set();
  function currentStage(){return game?.s?.stage||openingScreen;}
  function currentScreen(){
    if(app?.view?.pop)return app.view.pop.replace(/^render/,'').toLowerCase();
    if(app?.view?.panel)return app.view.panel;
    if(app?.view?.base)return app.view.base;
    return openingScreen;
  }
  function emitError(source,reason,fatal,err,venue='',stage=''){
    if(!analytics?.enabled)return;
    if(source==='runtime'||source==='promise'){
      const key=source+'|'+cleanErr(err);
      if(seenRuntimeErrors.size>=5||seenRuntimeErrors.has(key))return;
      seenRuntimeErrors.add(key);
    }
    analytics?.event('game_error',{
      source,reason,venue:venue||game?.s?.venue?.id||'',stage:stage||currentStage(),fatal:!!fatal,
      ...(source==='storage'?hostError(err):{})
    });
  }
  const ads=createAds({win:window,event:(...a)=>analytics?.event(...a),
    blocked:()=>off||lost||!!drawIssue||hidden()||game.s.portrait,
    closed:()=>off,changed:adChanged,own:el=>el===screen||root.contains(el)});
  const sound=audioBank(assets,window,early?.context||lazyContext(window));
  let uiReady=null,storageWarned=false,newerNotified='';
  const storageIssues=new Set();
  function diagnose(stage,error){
    if(storageIssues.has(stage))return;
    storageIssues.add(stage);
    if(analytics)emitError('storage',stage,false,error);
    else pendingIssues.push([stage,error]);
  }
  const pendingIssues=[];
  const openDevice=()=>deviceStore(window,playtest,err=>{
    diagnose(err?.name==='QuotaExceededError'?'quota':'write',err);
    if(!storageWarned&&device.storageLost&&uiReady){
      storageWarned=true;
      uiReady.toast('这台设备存不上档，退出后进度可能不保留',{ic:'settings'});
    }
  },diagnose);
  let device=openDevice(),hydrateMs=-1,loadedSave=null,temporary=false;
  while(!preview){
    const start=performance.now();
    await device.hydrate();
    hydrateMs=Math.round(performance.now()-start);
    loadedSave=device.load();
    if(!device.blocked)break;
    // Keep every lock intact. Only the existing read-only venue preview may open
    // without a verified profile. Retry reads all mirrors again in this page.
    device.close();
    const gate=document.createElement('div');
    gate.className='pc';gate.style.zIndex='210';
    const previewAllowed=device.canPreviewOffline;
    const prompt=UI.renderLoadFail({title:'暂时无法读取存档',
      text:previewAllowed?'已保护原档。你可以重新读取，或先去落日湾试游。试游不消耗泳券，也不保存进度。':'本机存档未能核实，已保护原档。请稍后重新读取。',
      act:'retry-save',ok:'重新读取',cancelAct:'try-pool',cancel:previewAllowed?'不存档试游':''});
    gate.appendChild(prompt);document.body.appendChild(gate);
    temporary=await new Promise(resolve=>{
      gate.onclick=event=>{
        const action=event.target.closest('[data-act]')?.dataset.act;
        if(action)resolve(previewAllowed&&action==='try-pool');
      };
    });
    gate.remove();
    if(!temporary){device=openDevice();continue;}
    preview='sunset';report=false;loadedSave=null;
    early?.ui.show('pop',null);
  }
  const intro=createIntroClock({key:'poolside.club.intro'});
  let club,adsOpen=false;
  const roundDone=()=>!!club&&(club.read('all.meters')>=25||!club.active&&club.read('all.visits')>0);
  const adsHeld=()=>!playtest&&!!window.tap&&(!adsOpen||!roundDone());
  const adReady=type=>!adsHeld()&&ads.ready(type);
  club=createClub({openedAt:early?.openedAt,load:()=>loadedSave,save:device.save,confirmSave:device.flushMirror,serializes:true,get firstVideoDelay(){return !playtest&&window.tap?60000:0;},showAd:(...args)=>!adsHeld()&&ads.show(...args),adReady,adFailure:ads.failure},preview);
  const seedDay=openedDay(loadedSave);
  analytics??=createAnalytics({
    tap:window.tap,enabled:false,version,playtest,storage:preview?null:undefined,win:window,seedFirstDay:seedDay,deferInit:true
  });
  if(!preview&&(device.analyticsDisabled||early?.analyticsDisabled))club.setSetting('analytics',false);
  if(!club.settings.analytics)analytics.setEnabled(false);
  else if(report)analytics.setEnabled(true);
  else analytics.close();
  for(const [stage,error] of pendingIssues.splice(0))emitError('storage',stage,false,error);
  if(hydrateMs>=0)analytics.event('load',{stage:'hydrate',ms:hydrateMs});
  let sessionStore;
  try{sessionStore=window.sessionStorage;}catch(_){sessionStore={getItem(){throw Error();},setItem(){throw Error();}};}
  const onRemoteNewer=entry=>{
    if(!entry?.fileId||newerNotified===entry.fileId)return;
    newerNotified=entry.fileId;
    uiReady?.toast('云端有其他进度，请点「选择云存档」核对',{ic:'settings'});
  };
  const archive=preview||playtest?null:createArchive(window.tap,device,{event:analytics.event,session:sessionStore,onRemoteNewer,diagnose});
  function backup(urgent=false){
    if(off||preview||!archive||club.active||!club.hand)return;
    if(urgent)archive.flushBackup(()=>club.archive());
    else archive.scheduleBackup(()=>club.archive());
  }
  let retrying=false;
  async function retrySave(){
    if(off||preview||retrying||club.busy||hidden())return;
    if(!club.saveFailed){device.retryPeers();return;}
    retrying=true;
    try{
      if(await club.retrySave()&&!off){
        if(storageWarned)uiReady?.toast('进度已保存到本机',{ic:'check'});
        storageWarned=false;backup();
      }
    }finally{retrying=false;}
  }
  const flushExit=()=>{
    if(off||preview)return;
    club.flush();
    device.flushMirror?.();
    if(!club.active&&club.hand)archive?.flushBackup?.(()=>club.archive());
  };
  openingScreen=club.active?'resume':club.hand?'lobby':'new';
  game=createStage(sound,club);
  game.s.keyboard=keyboardDefault(window);
  const screens={...UI,...require('./ui/club.js')};
  const render=createPool({screen,club,preview,assets,world,fetchWorld:early?.fetchWorld,install:runtime=>{
    game.install(runtime.createMotion);
    Object.assign(screens,runtime.hud);
  }});
  const budget=createBudget(club.ledger.quality,club.ledger.fps,window.navigator);
  let appliedScale=club.ledger.scale;
  let raf=0,last=0,off=false,paused=false,revealed=false;
  const suspended=()=>paused||hidden();
  const observeOffers=require('./platform/offer-visibility.js').offers(analytics,root,suspended,currentScreen);
  // TapTap 账号的头像和昵称：已授权的静默取，没授权的等玩家点大厅头像时再问一次；取不到就一直是手型头像。
  const player=createPlayer(window,()=>{if(app)app.refresh();});
  let panelFailed=false;
  const library=panelLoader(panels,screens,()=>{
    if(off)return;
    if(library()==='failed'&&!panelFailed){panelFailed=true;emitError('panels','network',false,'panels_load_failed');}
    else if(library()!=='failed')panelFailed=false;
    app.refresh();
  });
  let swimStartAt=0;
  function reconcileDeferred(hadPop,prevSelected){
    if(!deferredAction)return;
    if(!hadPop||app.view.loading||app.view.selected!==prevSelected||(openingScreen==='lobby'&&app.view.panel))deferredAction=null;
    else flushDeferredAction();
  }
  function action(act,arg,element,trusted){
    if(off||hidden())return;
    analytics.markActive();
    if(lost||drawIssue){
      if(lost&&act==='restart-graphics')restartGraphics();
      if(drawIssue&&act==='retry-frame'&&!lost){
        drawIssue.remove();drawIssue=null;
        render.invalidate();
        paint();
        syncPause();
      }
      return;
    }
    if(trusted&&!visible&&!game.s.portrait){painted=true;interactive();}
    if(act==='retry-panels'){emitError('panels','retry',false,'retry_panels');library(true);app.refresh();return;}
    if(!swimStartAt&&(act==='join'||act==='resume'||act==='first-swim'||act==='race'))swimStartAt=performance.now();
    if(act==='profile'&&!preview&&!club.busy&&!game.s.portrait){
      const spot=element&&(element.querySelector('.pcard-av')||element);
      if(spot&&player.request(spot.getBoundingClientRect())){ui.toast('再点一下头像，使用 TapTap 的头像和昵称');return;}
    }
    observeOffers?.select(element?.dataset.placement,element?.dataset.arg);
    player.dismiss();
    const hadPop=app.view.pops>0,prevSelected=app.view.selected;
    app.act(act,arg);
    reconcileDeferred(hadPop,prevSelected);
    if(game.s.stage!=='swim')keys.clear();
  }
  const ui=early?.ui||UI.createUI(root,action,observeOffers);
  ui.useProgressMotion(require('./ui/progress-motion.js').progressMotion);
  uiReady=ui;
  const pendingPress=early?.waitPress?.();
  if(pendingPress)await pendingPress;
  const opening=early?.connect(action,observeOffers);
  if(opening?.away)hostHidden=true;
  if(opening?.hideSent&&hidden())hideSent=true;
  let skippedScreen=false;
  if(opening?.earlyQueue?.length){
    const sess=club.session();
    for(const [name,props] of opening.earlyQueue){
      if(openingScreen!=='new'&&name==='game_cover'){skippedScreen=true;continue;}
      if(openingScreen==='new'&&name==='game_menu'){skippedScreen=true;continue;}
      if(openingScreen!=='new'&&name==='game_start'&&props?.returning===false)continue;
      if(openingScreen!=='new'&&name==='game_hide'){
        analytics.event('game_hide',{...props,screen:openingScreen,venue:game.s.venue.id,lesson:club.lesson,
          level:club.level().level,visits:Math.floor(club.read('all.visits')||0),
          total_metres:Math.floor(club.read('all.meters')||0),session_metres:Math.floor(sess?.meters||0)});
        continue;
      }
      analytics.event(name,name==='game_menu'&&openingScreen!=='new'?{...props,screen:openingScreen}:props);
    }
  }
  const autoRestorePending=opening?.pending?.[0]==='auto-restore';
  const mirrorRestorePending=opening?.pending?.[0]==='mirror-restore';
  const pendingAct=temporary?null:opening?.pending?.[0];
  const bayState=openingScreen==='lobby'?club.venues().find(v=>v.id==='sunset'):null;
  const actualEntry=openingScreen==='resume'?'resume':bayState?.voyage?'voyage':bayState?.pass?'pass':club.freeEntry?'free':club.tickets>0?'ticket':'topup';
  const free=entry=>['voyage','pass','free'].includes(entry);
  const joinAllowed=openingScreen==='lobby'&&pendingAct==='join'&&(!free(opening?.entry)||free(actualEntry));
  const validEarlyAction=!temporary&&opening?.pending&&(
    openingScreen==='new'&&!autoRestorePending&&!mirrorRestorePending&&pendingAct!=='join'&&pendingAct!=='resume'&&pendingAct!=='topup'||
    pendingAct==='archive'||joinAllowed||
    openingScreen==='lobby'&&pendingAct==='topup'&&actualEntry==='topup'||
    openingScreen==='resume'&&pendingAct==='resume'
  )?(joinAllowed?['join','sunset']:opening.pending):null;
  const earlyReturningStart=!!opening?.since&&!early?.returningStartSent&&(
    (validEarlyAction?.[0]==='join'&&actualEntry!=='topup')||
    validEarlyAction?.[0]==='resume'
  );
  if(earlyReturningStart){
    analytics.event('game_start',{
      enter_ms:Math.round(opening.since),
      entry:validEarlyAction[0],
      venue:validEarlyAction[0]==='resume'?game.s.venue.id:'sunset',
      mode:validEarlyAction[0]==='resume'?(game.s.race?.id||game.s.drill?.kind||'free'):'free',
      returning:true
    });
  }
  const sceneStart=opening?.since||0;
  if((validEarlyAction?.[0]==='first-swim'||validEarlyAction?.[0]==='join'||validEarlyAction?.[0]==='resume')&&opening.since)swimStartAt=opening.since;
  const assetUrl=prefix=>id=>{try{return assets.url(prefix+id);}catch(_){return '';}};
  const competition=createCompetitionHost(window,{leaderboards,shareTemplate,event:analytics.event});
  const photos=preview?null:createPhotos(window,playtest);
  app=createApp({club,game,ui,screens,view:render,sound,host:{
    choice:early?.choice,firstArrival:()=>early&&!revealed?(opening.since??performance.now()):undefined,
    library,event:analytics.event,photos,archive,openArchive:pendingAct==='archive',backup,shortcuts:preview?null:shortcuts(window),
    version,setAnalytics:on=>{
      if(!on)seenRuntimeErrors.clear();
      analytics.setEnabled(report&&!!on);
    },
    elapsedSeconds:()=>analytics.sessionSeconds,
    menuReported:openingScreen!=='new',
    gameStartSent:(openingScreen==='new'&&!!early?.gameStartSent)||!!early?.returningStartSent||earlyReturningStart,
    renderSize(){
      const {quality,fps,scale}=club.ledger;
      const b=quality===budget.mode?budget:createBudget(quality,fps,window.navigator);
      return bufferSize(window.innerWidth,window.innerHeight,b.ratio(window.devicePixelRatio),b.limit,scale).join(' × ');
    },
    canSave:canSave(window),
    saveReport:async report=>saveJpeg(window,await render.poster(report),'晴湾泳社-'+report.title+'-'+report.date+'.jpg'),
    thumb:assetUrl('thumb_'),tile:assetUrl('tile_'),card:assetUrl('card_'),competition,vibrate:type=>vibrate(window,type),canVibrate:canVibrate(window),
    suspended,player:()=>player.get()
  }});
  const keys=createSwimKeys(game.s,app);
  if(!preview)player.start();
  const listeners=[];
  function listen(o,e,f){o.addEventListener(e,f,{passive:false});listeners.push(()=>o.removeEventListener(e,f));}
  const onRuntimeError=e=>{if(!off)emitError('runtime','uncaught',false,e?.error||e?.message||'error');};
  const onRejection=e=>{if(!off)emitError('promise','uncaught',false,e?.reason||'rejection');};
  window.addEventListener('error',onRuntimeError);
  window.addEventListener('unhandledrejection',onRejection);
  listeners.push(()=>{window.removeEventListener('error',onRuntimeError);window.removeEventListener('unhandledrejection',onRejection);});
  // 宿主右上角的菜单胶囊（TapTap）及四边安全区：TapTap iOS 下 CSS env() 常为 0，同步叠加 getSystemInfoSync().safeArea。
  const probe=safeAreaProbe(document);
  function capsule(){
    const safe=readSafeArea(window,probe);
    ui.setSafeArea?.(safe);
    ui.setCapsule(readCapsule(window,safe));
  }
  let entered=false,warming=false,checkDayAt=0,video=adReady(),worldStartAt=performance.now(),bootSettled=false,galleryOpened=false;
  function milestone(stage){
    performance.mark('pool:'+stage);
    analytics.event('load',{stage,ms:Math.round(performance.now())});
  }
  function sendHide(reason){
    if(hideSent)return;
    hideSent=true;
    const sess=club.session();
    analytics.event('game_hide',{
      screen:currentScreen(),
      stage:currentStage(),
      venue:game.s.venue.id,
      lesson:club.lesson,
      level:club.level().level,
      visits:Math.floor(club.read('all.visits')||0),
      total_metres:Math.floor(club.read('all.meters')||0),
      session_metres:Math.floor(sess?.meters||0),
      engaged_seconds:analytics.engagedSeconds,
      reason,
      in_ad:!!ads.busy
    });
  }
  // A retry can produce the first frame long after the initial open() failed.
  // A failed hand preload can likewise recover on actual entry.
  function warm(){
    if(preview||warming)return;
    warming=true;
    render.warm().then(()=>{
      if(off)return;
      // Paint the sharp photo over the small one without replacing any button
      // under the player's finger. Let the pool and hands load first.
      for(const {id} of VENUES)root.style.setProperty('--photo-'+id,'url("'+assets.url('thumb_'+id)+'")');
      library();
    },e=>{warming=false;if(!off){emitError('warm','network',false,e);console.warn(e);}});
  }
  let revealRaf=0,revealTimer=0;
  function finishReveal(){
    revealRaf=0;
    welcome.remove();
    if(off)return;
    revealTimer=setTimeout(()=>{
      revealTimer=0;
      if(off)return;
      warm();
      if(game.s.ambient)sound.warmStart();
    },0);
  }
  let rendererClassified=false;
  function classifyRenderer(){
    if(rendererClassified||!render.renderer?.renderer)return;
    rendererClassified=true;
    if(budget.setRenderer?.(render.renderer.renderer))resizeCanvas();
  }
  function paint(){
    if(lost||drawIssue||hidden()||app.coversPool&&(revealed||!club.hand))return;
    try{
      classifyRenderer();
      if(!render.draw(game.s))return;
    }catch(e){
      if(lost||off)return;
      // Keep the visit in memory and stop the race clock until a frame is visible.
      drawIssue=UI.renderLoadFail({title:'泳池画面中断',text:'已暂停，重试后继续。',act:'retry-frame',ok:'重试显示'});
      drawIssue.classList.add('pop-busy');
      root.appendChild(drawIssue);
      syncPause();
      emitError('graphics','draw',false,'frame_failed');
      return;
    }
    if(!basicReported&&render.renderer?.basic){
      basicReported=true;
      emitError('graphics','post',false,'basic_output');
    }
    if(!revealed){
      revealed=true;screen.style.opacity='';
      performance.mark('pool:world');
      const launch_ms=Math.round(performance.now());
      analytics.event('game_live',{stage:'world',launch_ms,scene_ms:Math.max(0,Math.round(launch_ms-(sceneStart||worldStartAt))),venue:game.s.venue.id});
      if(preview){welcome.remove();warm();if(game.s.ambient)sound.warmStart();}
      else{
        welcome.style.opacity='0';welcome.style.pointerEvents='none';
        revealRaf=window.requestAnimationFrame(finishReveal);
      }
    }
    if(!entered&&game.s.stage==='swim'){
      entered=true;
      performance.mark('pool:swim');
      const launch_ms=Math.round(performance.now());
      analytics.event('game_live',{stage:'swim',launch_ms,scene_ms:Math.max(0,Math.round(launch_ms-(swimStartAt||sceneStart||worldStartAt))),venue:game.s.venue.id});
      warm();
    }
    return true;
  }
  function resizeCanvas(){
    if(window.innerWidth<2||window.innerHeight<2)return false;
    render.resize(window.innerWidth,window.innerHeight,budget.ratio(window.devicePixelRatio),budget.limit,club.ledger.scale);
    return true;
  }
  let onLandscapeReady=null;
  function resize(){
    if(window.innerWidth<2||window.innerHeight<2)return;
    player.dismiss();
    game.s.portrait=window.innerHeight>=window.innerWidth;
    ui.portrait(game.s.portrait);
    resizeCanvas();
    if(app.view.panel==='settings')app.refresh();
    if(game.s.portrait)paint();
    capsule();
    syncPause();
    onLandscapeReady?.();
  }
  function checkDay(){
    analytics.checkDay(returning?'resume':'continuous');
    returning=false;
  }
  // Sample the first 10 s of actual swimming only. Keep long gaps separate from normal pacing.
  let observed=0,frames=0,worst=0;
  function tick(ms){
    if(off||paused)return;
    const delta=last>0?(ms-last)*.001:0;
    let d=Math.min(.12,delta);last=ms;
    if(!playtest&&!adsOpen){
      intro.update(!!club.hand&&!app.view.loading);
      // Wait for a quiet frame, outside a popup or a touch, to reveal video offers.
      if(intro.ready()&&roundDone()&&!app.view.loading&&!app.view.panel&&!app.view.pop&&!uiPointers.size)adsOpen=true;
    }
    if(ms>=checkDayAt){
      checkDayAt=ms+1000;
      if(report)checkDay();
      // Some WebViews inject the video bridge after the first menu has mounted.
      if(video!==adReady()){video=adReady();app.refresh();}
    }
    analytics.tick(delta,game.s.stage==='swim'&&game.s.mode!=='idle');
    sound.step(d);
    while(d>0){const h=d<.017?d:1/60;keys.step(h);game.tick(h);d-=h;}
    app.frame();
    if(!revealed&&club.hand&&!app.view.loading){
      if(!welcome.style.backgroundImage){
        welcome.style.backgroundImage='linear-gradient(#071c2355,#071c2355),url("'+assets.url('thumb_'+game.s.venue.id)+'")';
      }
      // Cancelling an early venue switch or direct race can expose the gallery
      // before its own scenery has ever been requested.
      if(!galleryOpened&&(bootSettled||openingScreen==='new')&&!preview&&game.s.stage==='gallery'&&!app.view.pop){
        galleryOpened=true;
        render.prepare(game.s.venue,false)?.catch(e=>{if(!off){emitError('open_world','network',false,e,game.s.venue.id);ui.toast('场馆载入中断，入水时将重试');}});
      }
    }
    const {quality,fps,scale}=club.ledger;
    if(quality!==budget.mode||fps!==budget.fps||scale!==appliedScale){
      const resize=quality!==budget.mode||scale!==appliedScale;
      appliedScale=scale;
      budget.reset(quality,fps);
      if(resize)resizeCanvas();
    }
    const swimming=game.s.stage==='swim'&&game.s.mode!=='idle'&&!game.s.race?.done&&!app.shadesPool;
    if(swimming&&delta>0&&observed<10&&report){
      observed+=delta;frames++;worst=Math.max(worst,delta);
      if(observed>=10){
        analytics.event('load',{stage:'swim_frame_mean',ms:Math.round(observed*1000/frames)});
        analytics.event('load',{stage:'swim_frame_max',ms:Math.round(worst*1000)});
      }
    }
    if(!swimming||!delta||delta>=1)budget.clearSamples();
    if(!revealed||budget.draw(ms,app.shadesPool)){
      const drawn=paint();
      if(drawn&&swimming&&budget.sample(ms,resizeCanvas)){
        analytics.event('load',{stage:'slow_swim',ms:Math.round(performance.now())});
        ui.toast('画面有些卡顿，可在设置里调整画质或帧率',{ic:'settings'});
      }
    }
    if(!paused&&!off)raf=window.requestAnimationFrame(tick);
  }
  let adWait,adOverlay;
  function adChanged(){
    clearTimeout(adWait);
    if(ads.busy)adWait=setTimeout(()=>{
      if(!off&&ads.busy){
        adOverlay=UI.renderBusy({text:'视频准备中…'});
        root.appendChild(adOverlay);
      }
    },300);
    else{adOverlay?.remove();adOverlay=null;}
    syncPause();
  }
  function syncPause(){
    if(off)return;
    const stop=lost||!!drawIssue||hidden()||ads.busy||game.s.portrait;
    if(stop===paused)return;
    if(stop)intro.update(false);
    if(stop){paused=true;window.cancelAnimationFrame(raf);player.dismiss();sound.pause();ui.resetPress();app.interrupt();game.cancel();club.flush();analytics.flush();uiPointers.clear();keys.clear();}
    else{
      paused=false;last=0;
      // A video may still be settling its claim against yesterday's ledger.
      if(report&&returning&&!club.busy)checkDay();
      sound.resume();app.resumed();observeOffers?.();raf=window.requestAnimationFrame(tick);
    }
  }
  // 指针先分流：按下时落在界面的可点元素或面板上（命中的不是画布），这一整段手势归界面，
  // 不拦默认行为、不捕获，按钮的 click 和列表的滚动照常；落在画布上的才是划水和大厅里的滑动换馆。
  // 浏览器只给第一根手指合成 click：一只手按在水里时用另一只手点暂停，click 不会来，这里替它补上。
  const uiPointers=new Map();
  let interacted=!!opening?.firstInput;
  if(interacted){
    performance.mark('pool:firstInput',{startTime:opening.firstInput});
    analytics.event('load',{stage:'firstInput',ms:Math.round(opening.firstInput)});
  }
  const button=el=>el&&el.closest?el.closest('[data-act]'):null;
  function dispatch(e){
    if(off||paused)return;
    const kind=e.type.slice(7);
    if(kind==='down'||kind==='up'||(kind==='move'&&(e.pointerType!=='mouse'||(e.buttons&1))))analytics.markActive();
    if(kind==='down'){
      if(e.button!==0)return;
      if(e.pointerType)game.s.keyboard=e.pointerType==='mouse';
      if(!interacted){interacted=true;milestone('firstInput');}
      if(e.target!==screen){
        const target=!e.isPrimary&&button(e.target);
        uiPointers.set(e.pointerId,target?{target,x:e.clientX,y:e.clientY}:null);
        sound.unlock();return;
      }
      deferredAction=null;
      player.dismiss();
    }else if(uiPointers.has(e.pointerId)){
      const contact=uiPointers.get(e.pointerId);
      // A stroke passing through a video offer must not turn into a secondary tap.
      const moved=contact&&Math.hypot(e.clientX-contact.x,e.clientY-contact.y)>10;
      if(kind==='move'){
        if(moved)uiPointers.set(e.pointerId,null);
        return;
      }
      const pressed=!moved&&contact?.target;
      uiPointers.delete(e.pointerId);
      if(kind==='up'){
        sound.unlock();
        if(pressed&&button(document.elementFromPoint(e.clientX,e.clientY))===pressed)pressed.click();
      }
      return;
    }else if(e.pointerType==='mouse'&&(kind==='move'?!(e.buttons&1):kind==='up'&&e.button!==0))return;
    if(e.cancelable)e.preventDefault();
    if(kind==='down'){
      sound.unlock();
      if(screen.setPointerCapture&&e.isTrusted)screen.setPointerCapture(e.pointerId);
    }else if(kind==='up')sound.unlock();
    app.pointer(kind,e.clientX/window.innerWidth,e.clientY/window.innerHeight,e.pointerId);
  }
  for(const kind of ['down','up','move','cancel'])listen(window,'pointer'+kind,dispatch);
  // WebKit may admit playback on touchend but reject the earlier pointerdown.
  const touchEnd=()=>{if(!off&&!paused){analytics.markActive();sound.unlock();}};
  window.addEventListener('touchend',touchEnd,{passive:true});
  listeners.push(()=>window.removeEventListener('touchend',touchEnd));
  function key(e){
    const hadPop=app.view.pops>0,prevSelected=app.view.selected;
    if(off||paused||!keys.key(e))return;
    reconcileDeferred(hadPop,prevSelected);
    analytics.markActive();
    if(e.cancelable)e.preventDefault();
    if(e.type==='keydown'&&!e.repeat){
      if(!interacted){interacted=true;milestone('firstInput');}
      sound.unlock();player.dismiss();
    }
  }
  listen(window,'keydown',key);listen(window,'keyup',key);
  listen(window,'resize',resize);
  let orientTimer=0;
  const onOrient=()=>{clearTimeout(orientTimer);orientTimer=setTimeout(()=>{orientTimer=0;if(!off)resize();},160);};
  listen(window,'orientationchange',onOrient);
  window.visualViewport?.addEventListener?.('resize',resize);
  listeners.push(()=>window.visualViewport?.removeEventListener?.('resize',resize));
  listen(window,'blur',()=>{uiPointers.clear();keys.clear();game.cancel();app.interrupt();});
  function clearStall(){clearTimeout(stall);stall=0;}
  function armStall(){if(lost&&!lostStalled&&!off&&!hidden()&&!stall)stall=setTimeout(stalled,8000);}
  const retryTimer=preview?null:setInterval(retrySave,5000);
  function destroy(){
    if(off)return;
    flushExit();
    clearInterval(retryTimer);
    intro.update(false);
    off=true;ads.cancel();player.dismiss();photos?.dispose();
    clearStall();clearTimeout(restoreTimer);clearTimeout(adWait);clearTimeout(revealTimer);clearTimeout(orientTimer);
    window.cancelAnimationFrame(raf);window.cancelAnimationFrame(revealRaf);for(const f of listeners)f();
    observeOffers?.dispose();analytics.flush();analytics.close();
    archive?.dispose?.();device.close?.();
    game.cancel();assets.close();sound.dispose();render.destroy();
    root.remove();probe.remove();screen.remove();welcome.remove();
  }
  document.body.appendChild(probe);
  listen(window,'pagehide',e=>{sendHide('pagehide');if(e.persisted)flushExit();else destroy();});
  // A WebView may evict its WebGL context behind a video or when switching apps.
  // Keep the visit, the running race and the original admission in memory.
  async function restartGraphics(){
    if(restarting||club.busy)return;
    const epoch=contextEpoch;
    restarting=true;
    const saved=club.flush()||await club.retrySave().catch(()=>false);
    restarting=false;
    if(off||!lost||epoch!==contextEpoch||club.busy)return;
    if(!saved){ui.toast('进度未保存，请稍后重试');return;}
    analytics.event('webgl_context_lost',{phase:'restart',stage:currentStage(),venue:game.s.venue.id,in_ad:!!ads.busy,epoch});
    window.location.reload();
  }
  function stalled(){
    if(!lost||off)return;
    stall=0;lostStalled=true;
    analytics.event('webgl_context_lost',{phase:'stalled',stage:currentStage(),venue:game.s.venue.id,in_ad:!!ads.busy,epoch:contextEpoch});
    recovery?.remove();
    recovery=UI.renderLoadFail({title:'泳池画面中断',act:'restart-graphics',ok:'重新打开',
      text:game.s.race?'可以继续等待。重新打开会结束这次挑战，已游里程保留。':'可以继续等待，或重新打开恢复进度。'});
    recovery.classList.add('pop-busy');
    root.appendChild(recovery);
  }
  // A long press on the water or on a button must not open the WebView's
  // context menu (copy, save image). Text fields keep theirs for paste.
  for(const el of [screen,root])listen(el,'contextmenu',e=>{
    if(!e.target.closest?.('input,textarea,[contenteditable]'))e.preventDefault();
  });
  listen(screen,'webglcontextlost',e=>{
    e.preventDefault();
    if(off)return;
    contextEpoch++;clearTimeout(restoreTimer);
    lostAt=performance.now();
    analytics.event('webgl_context_lost',{phase:'lost',stage:currentStage(),venue:game.s.venue.id,in_ad:!!ads.busy,epoch:contextEpoch});
    if(lost){render.renderer?.releaseGPU();return;}
    drawIssue?.remove();drawIssue=null;
    lost=true;lostStalled=false;syncPause();
    render.renderer?.releaseGPU();
    recovery=UI.renderBusy({text:'正在恢复泳池画面…'});
    root.appendChild(recovery);
    armStall();
  });
  // Wait until the WebView has finished dispatching the restore event.
  listen(screen,'webglcontextrestored',()=>{
    clearTimeout(restoreTimer);
    const epoch=contextEpoch;
    restoreTimer=setTimeout(async()=>{
      restoreTimer=0;
      if(off||!lost)return;
      try{
        await render.renderer?.restore();
        if(off||epoch!==contextEpoch)return;
        clearStall();
        lost=false;lostStalled=false;paint();
        analytics.event('webgl_context_restored',{ok:true,downtime_ms:Math.max(0,Math.round(performance.now()-lostAt)),astc:!!render.renderer?.astc,epoch});
      }catch(e){
        if(off||epoch!==contextEpoch)return;
        analytics.event('webgl_context_restored',{ok:false,downtime_ms:Math.max(0,Math.round(performance.now()-lostAt)),astc:!!render.renderer?.astc,epoch});
        clearStall();lost=true;console.warn(e);stalled();return;
      }
      recovery?.remove();recovery=null;
      syncPause();interactive();
    });
  });
  const initial=game.s.venue;
  if(preview){worldStartAt=performance.now();await render.open(initial);}
  if(off)return;
  screen.style.opacity='0';
  welcome.after(screen);
  if(!root.isConnected)screen.after(root);
  if(game.s.ambient&&!preview)sound.warm(openingScreen==='new'?['plip']:['plip','coins','award']);
  resize();
  syncPause();
  if(preview)paint();
  if(!paused)raf=window.requestAnimationFrame(tick);
  const nextFrame=()=>new Promise(resolve=>window.requestAnimationFrame(resolve));
  // Paint the actual selection, lobby or saved visit with its input handlers installed.
  // Hidden tabs and the portrait prompt are not an interactive game screen.
  let sceneReported=!!opening?.reported,visible=!!opening?.screenReported&&!skippedScreen,painted=false;
  function flushDeferredAction(){
    if(!deferredAction||!app||off||lost||hidden()||game.s.portrait)return;
    if(deferredAction[0]==='join'&&(app.view.selected!=='sunset'||app.view.loading||app.view.panel)){deferredAction=null;return;}
    if(!app.handles(deferredAction[0]))return;
    const act=deferredAction;deferredAction=null;
    app.act(...act);
  }
  function interactive(){
    if(!painted||visible||off||lost||hidden()||game.s.portrait)return;
    visible=true;
    const costTime=sceneReported?Math.round(performance.now()):reportInteractive(report);
    sceneReported=true;
    if(openingScreen==='new'){
      analytics.event('game_cover',{cover_ms:costTime,returning:false,screen:'new',video:adReady()});
    }else{
      analytics.event('game_menu',{menu_ms:costTime,returning:true,screen:openingScreen,video:adReady()});
    }
    observeOffers?.();
  }
  // A host overlay and the browser can hide and restore in either order.
  function visibility(reason='visibility'){
    if(hidden()){sendHide(reason);returning=true;checkDayAt=0;clearStall();}
    else{hideSent=false;armStall();}
    syncPause();
    if(!hidden()){
      retrySave();
      if(!club.active&&club.hand){archive?.checkRemote?.(()=>club.archive());backup();}
    }
    interactive();
    flushDeferredAction();
  }
  listen(document,'visibilitychange',()=>{if(document.hidden)flushExit();visibility('visibility');});
  onLandscapeReady=()=>{interactive();flushDeferredAction();};
  if(!preview){
    const invited=competition.invitations(app.invited);
    if(opening?.invitation)invited(opening.invitation);
    listeners.push(listenApp(window.tap,invited,away=>{hostHidden=away;visibility('host_hide');},flushExit,hostHidden));
  }
  if(temporary)ui.toast('正在试游，本次不保存进度');
  else if(device.backupBlocked)ui.toast('本机存档存在异常或分支，已暂停备份，请核对存档');
  else if(device.storageLost)ui.toast('本机存档尚未确认，正在重试保存');
  else if(device.unsafe)ui.toast('部分本机副本暂不可用，已保留原档');
  else if(device.forked)ui.toast('找到两份本机进度，都已保留，可在「选择云存档」切换');
  if(!club.active&&hasProgress(loadedSave))backup();
  deferredAction=pendingAct==='archive'?null:validEarlyAction;
  flushDeferredAction();
  if(!club.active&&!hasProgress(loadedSave)&&archive&&window.tap&&(autoRestorePending||mirrorRestorePending||!opening?.pending)){
    let restorePop=null;
    if(autoRestorePending){
      restorePop=UI.renderBusy({text:'正在恢复云端进度…'});
      root.appendChild(restorePop);
    }
    archive.autoRestore({
      quality:club.ledger.quality,scale:club.ledger.scale,fps:club.ledger.fps,analytics:club.settings.analytics
    },()=>off||!!club.active||app.view.loading||app.view.panel==='archive'||!!app.view.pop).then(r=>{
      if(!r?.ok&&r?.message)ui.toast('云档未自动恢复，请点「选择云存档」核对');
      if(!r?.ok){restorePop?.remove();restorePop=null;}
    },()=>{restorePop?.remove();restorePop=null;});
  }
  if(opening)opening.since=undefined;
  if(!visible)afterPaint().then(()=>{painted=true;interactive();});
  await nextFrame();await nextFrame();
  if(off)return;
  const enteringVenue=!!app.view.loading||game.s.stage==='swim';
  bootSettled=true;
  if(!preview&&!enteringVenue&&(openingScreen!=='new'||!report&&!playtest)){
    galleryOpened=true;
    if(openingScreen!=='new')library();
    try{
      worldStartAt=performance.now();
      await render.open(initial);
      if(off)return;
      classifyRenderer();
      paint();
    }catch(e){
      if(off)return;
      console.warn(e);
      emitError('open_world',e?.needsWebGL?'webgl2':'network',!!e?.needsWebGL,e,initial.id);
      if(e.needsWebGL){destroy();window.launchError('需要 WebGL 2，轻点重新打开');return;}
      else if(!app.view.loading&&!app.view.pop)ui.toast('场馆载入中断，入水时将重试');
    }
  }
  if(off)return;
  globalThis.game={destroy};
  // 返回值只有开发构建的逐帧步进句柄（tools/debug-handle.cjs）在用，发行入口不接。
  return {game,render:render.renderer,club,app};
}
// Page entry. The host determines ad availability at runtime.
// ?venue=<id> opens that venue directly as a preview that neither reads nor writes the save.
function boot(config){
  const id=new URLSearchParams(window.location.search).get('venue');
  const venue=VENUES.find(v=>v.id===id),preview=venue?venue.id:false;
  if(venue)document.title=venue.name+' · 独立预览 · 晴湾泳社';
  const assets=createAssets(config.assets||{});
  const report=!!config.report&&!preview;
  return mount(assets,preview,{...config,report}).catch(function(error){
    console.error(error);
    if(report){
      try{
        const a=config.early?.analytics||createAnalytics({tap:window.tap,enabled:true,version:config.version||'',playtest:!!config.playtest,win:window});
        a.event('game_error',{source:'boot',reason:error?.needsWebGL?'webgl2':'network',venue:venue?.id||'',stage:'boot',fatal:true});
      }catch(_){}
    }
    window.launchError(error.needsWebGL?'需要 WebGL 2，轻点重新打开':'场馆载入失败，轻点重试');
  });
}
module.exports={mount,boot};
