'use strict';
const {createPool}=require('./platform/pool.js');
const {bufferSize}=require('./resolution.js');
const {createBudget}=require('./platform/quality.js');
const {createSwimKeys}=require('./platform/swim-keys.js');
const {keyboardDefault,readCapsule}=require('./platform/environment.js');
const {createStage}=require('./stage.js');
const {createApp}=require('./app/controller.js');
const {afterPaint,reportInteractive}=require('./platform/launch.js');
const {panelLoader}=require('./platform/scripts.js');
const {VENUES}=require('./venues.js');
const {createClub}=require('./meta/index.js');
const {deviceStore,createArchive}=require('./platform/archive.js');
const {createAssets}=require('./platform/assets.js');
const {createAds}=require('./platform/ads.js');
const {createAnalytics}=require('./platform/analytics.js');
const {createCompetitionHost}=require('./platform/competition.js');
const {shortcuts,listenApp}=require('./platform/native.js');
const {saveJpeg,canSave}=require('./platform/export.js');
const {createPhotos}=require('./platform/photos.js');
const {vibrate,canVibrate,createPlayer}=require('./platform/tap.js');

const {audioBank}=require('./platform/sound.js');
const {lazyContext}=require('./platform/audio-context.js');

async function mount(assets,preview=false,{playtest=false,leaderboards,shareTemplate,world,panels,UI,early,report=false}={}){
  const welcome=document.getElementById('launch'),screen=document.createElement('canvas');
  screen.id='drift';
  screen.setAttribute('aria-label','晴湾泳社，横屏左右滑动选馆。入水后左右轻点或双手下划，也可按 A、D 划水，W 蹬壁，Esc 暂停。');
  // 界面层（src/ui）是盖在画布上的 DOM：除了可点的元素和面板，其余部分 pointer-events:none，指针直接落到画布。
  const root=early?.ui.root||document.createElement('div');
  root.id='ui';
  // own：广告弹出后玩家又点到了游戏自己的画面（画布或界面），见 platform/ads.js 的兜底。
  const analytics=early?.analytics||createAnalytics(window.tap,report);
  let lost=false,lostStalled=false,recovery,stall=0,restoreTimer=0,hostHidden=false,returning=false,contextEpoch=0;
  const hidden=()=>hostHidden||document.hidden;
  const ads=createAds({win:window,event:analytics.event,
    blocked:()=>off||lost||hidden()||game.s.portrait,
    closed:()=>off,changed:adChanged,own:el=>el===screen||root.contains(el)});
  const sound=audioBank(assets,window,early?.context||lazyContext(window)),device=deviceStore(window,playtest);
  const club=createClub({openedAt:early?.openedAt,load:device.load,save:device.save,serializes:true,get firstVideoDelay(){return !playtest&&window.tap?60000:0;},showAd:ads.show,adReady:ads.ready,adFailure:ads.failure},preview);
  const archive=preview||playtest?null:createArchive(window.tap,device);
  const openingScreen=club.active?'resume':club.hand?'lobby':'new';
  const game=createStage(sound,club);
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
  const observeOffers=analytics.offers(root,()=>suspended()||club.videoWait()>0);
  // TapTap 账号的头像和昵称：已授权的静默取，没授权的等玩家点大厅头像时再问一次；取不到就一直是手型头像。
  const player=createPlayer(window,()=>{if(app)app.refresh();});
  const library=panelLoader(panels,screens,()=>{if(!off)app.refresh();});
  function action(act,arg,element,trusted){
    if(off||hidden())return;
    if(lost){
      if(act==='restart-graphics'&&!club.busy)window.location.reload();
      return;
    }
    if(trusted&&!visible&&!game.s.portrait){painted=true;interactive();}
    if(act==='retry-panels'){library(true);app.refresh();return;}
    if(act==='profile'&&!preview&&!club.busy&&!game.s.portrait){
      const spot=element&&(element.querySelector('.pcard-av')||element);
      if(spot&&player.request(spot.getBoundingClientRect())){ui.toast('再点一下头像，使用 TapTap 的头像和昵称');return;}
    }
    observeOffers?.select(element?.dataset.placement,element?.dataset.arg);
    player.dismiss();
    app.act(act,arg);
    if(game.s.stage!=='swim')keys.clear();
  }
  const ui=early?.ui||UI.createUI(root,action,observeOffers);
  const opening=early?.connect(action,observeOffers);
  const assetUrl=prefix=>id=>{try{return assets.url(prefix+id);}catch(_){return '';}};
  const competition=createCompetitionHost(window,{leaderboards,shareTemplate});
  const photos=preview?null:createPhotos(window,playtest);
  const app=createApp({club,game,ui,screens,view:render,sound,host:{
    choice:early?.choice,firstArrival:()=>early&&!revealed?(opening.since??performance.now()):undefined,
    library,event:analytics.event,photos,archive,shortcuts:preview?null:shortcuts(window),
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
  // 宿主右上角的菜单胶囊（TapTap）：界面据此让位。安全区从 env() 读，不在 TapTap 里得到 null，界面按没有胶囊排。
  const probe=document.createElement('div');
  probe.style.cssText='position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) 0 0';
  function capsule(){
    const cs=window.getComputedStyle(probe);
    ui.setCapsule(readCapsule(window,{top:parseFloat(cs.paddingTop)||0,right:parseFloat(cs.paddingRight)||0}));
  }
  let entered=false,warming=false,checkDayAt=0,video=ads.ready();
  function milestone(stage){
    performance.mark('pool:'+stage);
    analytics.event('load',{stage,ms:Math.round(performance.now())});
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
    },e=>{warming=false;if(!off)console.warn(e);});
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
  function paint(){
    if(lost||hidden()||app.coversPool&&(revealed||!club.hand))return;
    if(!render.draw(game.s))return;
    if(!revealed){
      revealed=true;screen.style.opacity='';
      milestone('world');
      if(preview){welcome.remove();warm();if(game.s.ambient)sound.warmStart();}
      else{
        welcome.style.opacity='0';welcome.style.pointerEvents='none';
        revealRaf=window.requestAnimationFrame(finishReveal);
      }
    }
    if(!entered&&game.s.stage==='swim'){
      entered=true;milestone('swim');warm();
    }
    return true;
  }
  function resizeCanvas(){
    if(window.innerWidth<2||window.innerHeight<2)return false;
    render.resize(window.innerWidth,window.innerHeight,budget.ratio(window.devicePixelRatio),budget.limit,club.ledger.scale);
    return true;
  }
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
  }
  function checkDay(){
    analytics.calendar(club.dayIndex,returning?'resume':'continuous');
    returning=false;
  }
  function tick(ms){
    if(off||paused)return;
    const delta=last>0?(ms-last)*.001:0;
    let d=Math.min(.12,delta);last=ms;
    if(ms>=checkDayAt){
      checkDayAt=ms+1000;
      if(report)checkDay();
      const wait=club.videoWait();
      if(!wait&&root.classList.contains('video-wait'))observeOffers?.();
      root.classList.toggle('video-wait',wait>0);
      if(wait)root.style.setProperty('--video-wait','"'+wait+'s"');
      // Some WebViews inject the video bridge after the first menu has mounted.
      if(video!==ads.ready()){video=ads.ready();app.refresh();}
    }
    analytics.tick(delta,game.s.stage==='swim'&&game.s.mode!=='idle');
    sound.step(d);
    while(d>0){const h=d<.017?d:1/60;keys.step(h);game.tick(h);d-=h;}
    app.frame();
    if(!revealed&&club.hand&&!welcome.style.backgroundImage&&!app.view.loading){
      welcome.style.backgroundImage='linear-gradient(#071c2355,#071c2355),url("'+assets.url('thumb_'+game.s.venue.id)+'")';
      // Cancelling a direct race in another venue can expose the gallery
      // before its own scenery has ever been requested.
      if(openingScreen==='new'&&game.s.stage==='gallery'&&!app.view.pop){
        render.prepare(game.s.venue,false)?.catch(()=>{if(!off)ui.toast('场馆载入中断，入水时将重试');});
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
    if(!swimming||!delta||delta>=1)budget.clearSamples();
    if(!revealed||budget.draw(ms,app.shadesPool)){
      const drawn=paint();
      if(drawn&&swimming&&budget.sample(ms,resizeCanvas)){
        ui.toast('画面有些卡顿，可在设置里调整画质或帧率',{ic:'settings'});
      }
    }
    raf=window.requestAnimationFrame(tick);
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
    const stop=lost||hidden()||ads.busy||game.s.portrait;
    if(stop===paused)return;
    if(stop){paused=true;window.cancelAnimationFrame(raf);player.dismiss();sound.pause();app.interrupt();game.cancel();club.flush();analytics.flush();uiPointers.clear();keys.clear();}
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
    if(kind==='down'){
      if(e.button!==0)return;
      if(e.pointerType)game.s.keyboard=e.pointerType==='mouse';
      if(!interacted){interacted=true;milestone('firstInput');}
      if(e.target!==screen){
        const target=!e.isPrimary&&button(e.target);
        uiPointers.set(e.pointerId,target?{target,x:e.clientX,y:e.clientY}:null);
        sound.unlock();return;
      }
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
  const touchEnd=()=>{if(!off&&!paused)sound.unlock();};
  window.addEventListener('touchend',touchEnd,{passive:true});
  listeners.push(()=>window.removeEventListener('touchend',touchEnd));
  function key(e){
    if(off||paused||!keys.key(e))return;
    if(e.cancelable)e.preventDefault();
    if(e.type==='keydown'&&!e.repeat){
      if(!interacted){interacted=true;milestone('firstInput');}
      sound.unlock();player.dismiss();
    }
  }
  listen(window,'keydown',key);listen(window,'keyup',key);
  listen(window,'resize',resize);
  listen(window,'blur',()=>{uiPointers.clear();keys.clear();game.cancel();app.interrupt();});
  function clearStall(){clearTimeout(stall);stall=0;}
  function armStall(){if(lost&&!lostStalled&&!off&&!hidden()&&!stall)stall=setTimeout(stalled,8000);}
  function destroy(){
    if(off)return;off=true;ads.cancel();player.dismiss();photos?.dispose();
    clearStall();clearTimeout(restoreTimer);clearTimeout(adWait);clearTimeout(revealTimer);
    window.cancelAnimationFrame(raf);window.cancelAnimationFrame(revealRaf);for(const f of listeners)f();
    observeOffers?.dispose();analytics.flush();analytics.close();
    game.cancel();club.flush();assets.close();sound.dispose();render.destroy();
    root.remove();probe.remove();screen.remove();welcome.remove();
  }
  document.body.appendChild(probe);
  listen(window,'pagehide',e=>{if(!e.persisted)destroy();});
  // A WebView may evict its WebGL context behind a video or when switching apps.
  // Keep the visit, the running race and the original admission in memory.
  function stalled(){
    if(!lost||off)return;
    stall=0;lostStalled=true;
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
    if(lost){render.renderer?.releaseGPU();return;}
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
      }catch(e){
        if(off||epoch!==contextEpoch)return;
        clearStall();lost=true;console.warn(e);stalled();return;
      }
      recovery?.remove();recovery=null;
      syncPause();interactive();
    });
  });
  const initial=game.s.venue;
  if(preview)await render.open(initial);
  if(off)return;
  screen.style.opacity='0';
  welcome.after(screen);
  if(!root.isConnected)screen.after(root);
  if(game.s.ambient&&!preview)sound.warm(openingScreen==='new'?['plip']:['plip','coins','award']);
  resize();
  if(preview)paint();
  if(!paused)raf=window.requestAnimationFrame(tick);
  const nextFrame=()=>new Promise(resolve=>window.requestAnimationFrame(resolve));
  // Paint the actual selection, lobby or saved visit with its input handlers installed.
  // Hidden tabs and the portrait prompt are not an interactive game screen.
  let visible=!!opening?.reported,painted=false;
  function interactive(){
    if(!painted||visible||off||lost||hidden()||game.s.portrait)return;
    visible=true;
    const costTime=reportInteractive(report);
    analytics.start(club.dayIndex,{screen:openingScreen,ms:costTime,video:ads.ready()});
    observeOffers?.();
  }
  // A host overlay and the browser can hide and restore in either order.
  function visibility(){
    if(hidden()){returning=true;checkDayAt=0;clearStall();}
    else armStall();
    syncPause();interactive();
  }
  listen(document,'visibilitychange',visibility);
  listen(window,'resize',interactive);
  if(!preview){
    const invited=competition.invitations(app.invited);
    if(opening?.invitation)invited(opening.invitation);
    listeners.push(listenApp(window.tap,invited,away=>{hostHidden=away;visibility();}));
  }
  if(openingScreen==='new'&&opening?.pending&&!hidden())app.act(...opening.pending);
  if(opening)opening.since=undefined;
  if(!visible)afterPaint().then(()=>{painted=true;interactive();});
  await nextFrame();await nextFrame();
  if(off)return;
  if(!preview&&(openingScreen!=='new'||!report&&!playtest)){
    if(openingScreen!=='new')library();
    try{
      await render.open(initial);
      if(off)return;
      paint();
    }catch(e){
      if(off)return;
      console.warn(e);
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
  return mount(assets,preview,{...config,report:!!config.report&&!preview}).catch(function(error){
    console.error(error);
    window.launchError(error.needsWebGL?'需要 WebGL 2，轻点重新打开':'场馆载入失败，轻点重试');
  });
}
module.exports={mount,boot};
