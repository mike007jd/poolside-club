'use strict';
const {createPool}=require('./platform/pool.js');
const {createGame}=require('./game-core.js');
const {createApp}=require('./app/controller.js');
const UI=require('./ui/index.js');
const {VENUES}=require('./venues.js');
const {createClub}=require('./meta/index.js');
const {storageKey}=require('./meta/profile.js');
const {createAssets}=require('./platform/assets.js');
const {createAds}=require('./platform/ads.js');
const {createAnalytics}=require('./platform/analytics.js');
const {createCompetitionHost}=require('./platform/competition.js');
const {shortcuts}=require('./platform/native.js');
const {saveJpeg,canSave}=require('./platform/export.js');
const {createPhotos}=require('./platform/photos.js');
const {vibrate,canVibrate,readCapsule,createPlayer}=require('./platform/tap.js');

function localClub(preview,ads,playtest){
  const key=storageKey(playtest);
  return createClub({
    showAd:ads.show,adReady:ads.ready,adFailure:ads.failure,
    load(){
      try{return JSON.parse(window.localStorage.getItem(key))||{};}catch(_){return {};}
    },
    save(data){
      try{window.localStorage.setItem(key,JSON.stringify(data));}catch(_){/* Session-only in restricted browsers. */}
    }
  },preview);
}

function audioBank(assets){
  // Relative mix is already in the assets so it survives fixed-volume mobile playback.
  const gains={sweep:.86,whip:.88,pour:.98,serve:.85,touch:.94,trade_wind:.86,shoal:.88,humpback:.94,submerge:.76,shellbell:.67,breach:.68,atrium:.73,rill:.48,lazuli:.88,hull:.72,ice:.7,spring:.79,abyss:.93,boreal:.88,ochre:.86,award:.86,relay:.77,arc:1,swell:.88,drizzle:.94,eaves:.81,jade:.82,sea:.9,dusk:.9,left0:.905,left1:.87,left2:.945,right0:.905,right1:.87,right2:.945,air:.9,air2:.82,tumble:.83,plant:.89,surge:.91,dip:.9,subdip:.72,muffleL:.93,muffleR:.93,exhale:.78,surface:.69,deep:.75};
  const beds={sunset:['sea','dusk'],rain:['drizzle','eaves','jade'],baths:['atrium','rill','lazuli'],station:['hull','abyss'],aurora:['ice','boreal'],canyon:['spring','ochre'],reef:['shoal','trade_wind']};
  const bank={},next={},loopKeys=['deep',...Object.values(beds).flat()];
  const songs=Object.values(beds).map(group=>group[group.length-1]);
  let submerged=0,ambient=false,music=false,suspended=false,room='sunset',travel=null,fade=0,sunPath=0,quiet=0;
  const wanted=k=>(songs.includes(k)?music:ambient)&&
    (k==='deep'||beds[room].includes(k)||(travel&&beds[travel].includes(k)));
  const levels={};
  let disposed=false;
  // Audio streams from its file on first use; warm() starts fetching ahead of play.
  function ensure(key){
    if(bank[key])return bank[key];
    const loop=loopKeys.includes(key);
    next[key]=0;
    bank[key]=Array.from({length:loop?1:2},()=>{
      const a=new Audio();
      a.preload='auto';a.loop=loop;a.volume=gains[key];
      a.src=assets.url(key);a.load();
      return a;
    });
    return bank[key];
  }
  function warm(keys){if(!disposed)for(const k of keys)ensure(k);}
  function levelOf(key){
    const track=bank[key][0],value=levels[key]||0;
    track.volume=Math.min(1,gains[key]*value);
    track.muted=value<.012;
  }
  function depth(mix,glint=0,stillness=0){
    sunPath=glint;quiet=stillness;
    const weight=id=>room===id?1-fade:travel===id?fade:0;
    const garden=weight('rain'),baths=weight('baths'),sea=weight('sunset');
    submerged=mix;
    const air=1-.937*mix;
    function gain(key,level){
      if(levels[key]===level)return;
      levels[key]=level;
      if(bank[key])levelOf(key);
    }
    gain('shoal',air*weight('reef'));
    gain('trade_wind',weight('reef')*(1-.4*mix));
    gain('sea',air*(1+.11*glint)*sea);
    gain('deep',mix);
    gain('hull',weight('station')*(1-.7*mix));
    gain('abyss',weight('station')*(1-.25*mix));
    gain('ice',weight('aurora')*air);
    gain('boreal',weight('aurora')*(1-.26*mix));
    gain('spring',weight('canyon')*air);
    gain('ochre',weight('canyon')*(1-.19*mix));
    gain('drizzle',air*garden*(1-.21*stillness));
    gain('eaves',air*garden*(.175+.825*stillness));
    gain('atrium',baths*air);
    gain('rill',baths*air*.56);
    gain('lazuli',baths*(1-.23*mix));
    gain('dusk',sea);gain('jade',garden*(1-.29*stillness));
  }
  function play(key,factor=1,rate=1){
    if(suspended||disposed)return;
    if(room==='baths'&&ambient&&(key==='surface'||key==='dip')){
      play(key==='surface'?'arc':'swell',factor*1.27,rate);
    }
    const list=ensure(key);
    if(!list)return;
    const a=list[next[key]++%list.length];
    if(!a.loop&&a.readyState)a.currentTime=0;
    if(a.playbackRate!==rate)a.playbackRate=rate;
    a.volume=Math.min(1,gains[key]*factor);
    const start=a.play();if(start)start.catch(()=>{});
    return ()=>a.pause();
  }
  function layers(water,song,venue=room){
    if(venue!==room){
      travel=ambient||music?room:null;
      fade=travel?1:0;room=venue;
      submerged=sunPath=quiet=0;
    }
    ambient=water;music=song;
    depth(submerged,sunPath,quiet);
    for(const key of loopKeys){
      if(wanted(key)){
        const list=ensure(key);
        if(!list)continue;
        levelOf(key);
        if(list[0].paused)play(key,list[0].volume/gains[key]);
      }else if(bank[key])bank[key][0].pause();
    }
    if(!water)for(const k in bank)if(!loopKeys.includes(k))for(const a of bank[k])a.pause();
  }
  function step(dt){
    if(!travel||suspended)return;
    fade=Math.max(0,fade-dt/.52);
    depth(submerged,sunPath,quiet);
    if(fade===0){
      for(const key of beds[travel])if(bank[key])bank[key][0].pause();
      travel=null;
    }
  }
  function pause(){suspended=true;for(const k in bank)for(const a of bank[k])a.pause();}
  function stop(){ambient=music=false;travel=null;fade=submerged=sunPath=quiet=0;for(const k in bank)for(const a of bank[k]){a.pause();if(a.readyState)a.currentTime=0;}}
  function resume(){suspended=false;layers(ambient,music,room);}
  function unlock(){
    // External lifecycle events can precede the first approved browser gesture.
    if(loopKeys.some(k=>wanted(k)&&(!bank[k]||bank[k][0].paused)))resume();
  }
  function dispose(){disposed=true;stop();for(const k in bank)for(const a of bank[k]){a.removeAttribute('src');a.load();}}
  return {play,layers,stop,pause,resume,unlock,dispose,depth,step,warm};
}
// Stroke, breath and turn effects, fetched once the first venue is interactive.
const EFFECTS=['left0','left1','left2','right0','right1','right2','air','air2','surface','exhale','dip','subdip','muffleL','muffleR','award'];
async function mount(assets,preview=false,{playtest=false,tapEnabled=false,leaderboards,shareTemplate,world,report=false}={}){
  const welcome=document.getElementById('launch'),screen=document.createElement('canvas');
  screen.id='drift';
  screen.setAttribute('aria-label','晴湾泳社，横屏左右滑动选馆。入水后左右交替轻点或下划，左上角暂停。');
  // 界面层（src/ui）是盖在画布上的 DOM：除了可点的元素和面板，其余部分 pointer-events:none，指针直接落到画布。
  const root=document.createElement('div');
  root.id='ui';
  // own：广告弹出后玩家又点到了游戏自己的画面（画布或界面），见 platform/ads.js 的兜底。
  const analytics=createAnalytics(window.tap,report);
  const observeOffers=tapEnabled?analytics.offers(root):null;
  let lost=false,recovery,stall;
  const ads=createAds({win:window,tapEnabled,event:analytics.event,
    blocked:()=>off||lost||document.hidden||game.s.portrait,
    closed:()=>off,changed:adChanged,own:el=>el===screen||root.contains(el)});
  const sound=audioBank(assets),club=localClub(preview,ads,playtest);
  const openingScreen=club.active?'resume':club.hand?'lobby':'new';
  const render=createPool({screen,club,preview,assets,world});
  const game=createGame(sound,club);
  let raf=0,last=0,elapsed=0,frames=0,batches=0,cap=2073600,off=false,paused=false;
  // TapTap 账号的头像和昵称：已授权的静默取，没授权的等玩家点大厅头像时再问一次；取不到就一直是手型头像。
  const player=createPlayer(window,()=>{if(app)app.refresh();});
  const ui=UI.createUI(root,(act,arg,element)=>{
    if(lost){
      if(act==='restart-graphics'&&!club.busy)window.location.reload();
      return;
    }
    if(act==='profile'&&!preview&&!club.busy&&!game.s.portrait){
      const spot=element&&(element.querySelector('.pcard-av')||element);
      if(spot&&player.request(spot.getBoundingClientRect())){ui.toast('再点一下头像，使用 TapTap 的头像和昵称');return;}
    }
    player.dismiss();
    app.act(act,arg);
  },observeOffers);
  const thumb=id=>{try{return assets.url('thumb_'+id);}catch(_){return '';}};
  const competition=createCompetitionHost(window,{leaderboards,shareTemplate});
  const photos=preview?null:createPhotos(window,playtest);
  const app=createApp({club,game,ui,screens:UI,view:render,sound,host:{
    event:analytics.event,photos,shortcuts:preview?null:shortcuts(window),
    canSave:canSave(window.tap)||!window.tap||!!window.navigator?.share,
    saveReport:async report=>saveJpeg(window,await render.poster(report),'晴湾泳社-'+report.title+'-'+report.date+'.jpg'),
    thumb,card:id=>{try{return assets.url('card_'+id);}catch(_){return '';}},competition,vibrate:type=>vibrate(window,type),canVibrate:canVibrate(window),
    suspended:()=>paused||document.hidden,player:()=>player.get()
  }});
  if(!preview)player.start();
  const listeners=[];
  if(!preview)listeners.push(competition.listen(app.invited));
  function listen(o,e,f){o.addEventListener(e,f,{passive:false});listeners.push(()=>o.removeEventListener(e,f));}
  // 宿主右上角的菜单胶囊（TapTap）：界面据此让位。安全区从 env() 读，不在 TapTap 里得到 null，界面按没有胶囊排。
  const probe=document.createElement('div');
  probe.style.cssText='position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) 0 0';
  function capsule(){
    const cs=window.getComputedStyle(probe);
    ui.setCapsule(readCapsule(window,{top:parseFloat(cs.paddingTop)||0,right:parseFloat(cs.paddingRight)||0}));
  }
  let revealed=false,entered=false;
  function paint(){
    if(lost||revealed&&app.coversPool)return;
    if(!render.draw(game.s))return;
    if(!revealed){
      revealed=true;screen.style.opacity='';welcome.remove();
      performance.mark('pool:world');
    }
    if(!entered&&game.s.stage==='swim'){
      entered=true;performance.mark('pool:swim');
    }
  }
  function resize(){
    if(window.innerWidth<2||window.innerHeight<2)return;
    game.s.portrait=window.innerHeight>=window.innerWidth;
    ui.portrait(game.s.portrait);
    render.resize(window.innerWidth,window.innerHeight,Math.min(2.6,Math.max(1.15,window.devicePixelRatio||1)),cap);
    if(game.s.portrait)paint();
    capsule();
    syncPause();
  }
  function tick(ms){
    if(off||paused)return;
    const delta=last>0?(ms-last)*.001:0;
    let d=Math.min(.12,delta);last=ms;
    analytics.tick(delta,game.s.stage==='swim'&&game.s.mode!=='idle');
    sound.step(d);
    while(d>0){const h=d<.017?d:1/60;game.tick(h);d-=h;}
    app.frame();
    paint();
    if(revealed&&!app.coversPool&&game.s.stage!=='paused'&&delta>0&&delta<1){
      elapsed+=delta;frames++;
      if(elapsed>1.4){
        const fps=frames/elapsed;
        if(fps<38&&cap>450000){
          cap=Math.max(450000,Math.min(screen.width*screen.height*.76,cap*.72));resize();
        }else if(batches>2&&fps>56&&cap<2040000&&screen.width*screen.height>cap*.98){
          cap=Math.min(2073600,cap*1.12);resize();
        }
        elapsed=0;frames=0;batches++;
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
    const stop=lost||document.hidden||ads.busy||game.s.portrait;
    if(stop===paused)return;
    if(stop){paused=true;window.cancelAnimationFrame(raf);sound.pause();app.interrupt();game.cancel();club.flush();analytics.flush();uiPointers.clear();}
    else{paused=false;last=0;sound.resume();app.resumed();raf=window.requestAnimationFrame(tick);}
  }
  // 指针先分流：按下时落在界面的可点元素或面板上（命中的不是画布），这一整段手势归界面，
  // 不拦默认行为、不捕获，按钮的 click 和列表的滚动照常；落在画布上的才是划水和大厅里的滑动换馆。
  // 浏览器只给第一根手指合成 click：一只手按在水里时用另一只手点暂停，click 不会来，这里替它补上。
  const uiPointers=new Map();
  let interacted=false;
  const button=el=>el&&el.closest?el.closest('[data-act]'):null;
  function dispatch(e){
    if(off||paused)return;
    const kind=e.type.slice(7);
    if(kind==='down'){
      if(e.button!==0)return;
      if(!interacted){interacted=true;performance.mark('pool:firstInput');}
      if(e.target!==screen){uiPointers.set(e.pointerId,e.isPrimary?null:button(e.target));sound.unlock();return;}
    }else if(uiPointers.has(e.pointerId)){
      if(kind==='move')return;
      const pressed=uiPointers.get(e.pointerId);
      uiPointers.delete(e.pointerId);
      if(kind==='up'&&pressed&&button(document.elementFromPoint(e.clientX,e.clientY))===pressed)pressed.click();
      return;
    }
    if(e.cancelable)e.preventDefault();
    if(kind==='down'){
      sound.unlock();
      if(screen.setPointerCapture&&e.isTrusted)screen.setPointerCapture(e.pointerId);
    }
    app.pointer(kind,e.clientX/window.innerWidth,e.clientY/window.innerHeight,e.pointerId);
  }
  for(const kind of ['down','up','move','cancel'])listen(window,'pointer'+kind,dispatch);
  listen(window,'resize',resize);listen(document,'visibilitychange',syncPause);
  listen(window,'blur',()=>{game.cancel();app.interrupt();});
  function destroy(){
    if(off)return;off=true;ads.cancel();player.dismiss();photos?.dispose();
    clearTimeout(stall);clearTimeout(adWait);
    window.cancelAnimationFrame(raf);for(const f of listeners)f();
    observeOffers?.dispose?.();analytics.flush();analytics.close();
    game.cancel();club.flush();assets.close();sound.dispose();render.destroy();
    root.remove();probe.remove();screen.remove();welcome.remove();
  }
  document.body.appendChild(probe);
  listen(window,'pagehide',e=>{if(!e.persisted)destroy();});
  // A WebView may evict its WebGL context behind a video or when switching apps.
  // Keep the visit, the running race and the original admission in memory.
  function stalled(){
    if(!lost||off)return;
    recovery.remove();
    recovery=UI.renderLoadFail({title:'泳池画面中断',act:'restart-graphics',ok:'重新打开',
      text:game.s.race?'可以继续等待。重新打开会结束这次挑战，已游里程保留。':'可以继续等待，或重新打开恢复进度。'});
    recovery.classList.add('pop-busy');
    root.appendChild(recovery);
  }
  listen(screen,'webglcontextlost',e=>{
    e.preventDefault();
    if(lost||off)return;
    lost=true;syncPause();
    recovery=UI.renderBusy({text:'正在恢复泳池画面…'});
    root.appendChild(recovery);
    stall=setTimeout(stalled,8000);
  });
  // Run after Three's own context-restored listener has rebuilt the GL state.
  listen(screen,'webglcontextrestored',()=>setTimeout(()=>{
    if(off||!lost)return;
    clearTimeout(stall);
    try{
      render.renderer?.restore();
      lost=false;paint();
    }catch(e){lost=true;console.warn(e);stalled();return;}
    recovery.remove();recovery=null;
    syncPause();interactive();
  }));
  const initial=game.s.venue;
  if(preview)await render.open(initial);
  if(off)return;
  screen.style.opacity='0';
  welcome.after(screen,root);
  resize();
  if(preview)paint();
  if(!paused)raf=window.requestAnimationFrame(tick);
  const nextFrame=()=>new Promise(resolve=>window.requestAnimationFrame(resolve));
  // Paint the actual selection, lobby or saved visit with its input handlers installed.
  // Hidden tabs and the portrait prompt are not an interactive game screen.
  let visible=false,painted=false;
  function interactive(){
    if(!painted||visible||off||lost||document.hidden||game.s.portrait)return;
    visible=true;performance.mark('pool:interactive');
    const costTime=Math.round(performance.now());
    if(report&&typeof window.tap?.reportScene==='function'){
      try{window.tap.reportScene({sceneId:7,costTime,success(){},fail(){}});}catch(_){}
    }
    analytics.start(club.dayIndex,{screen:openingScreen,ms:costTime,video:ads.ready()});
    observeOffers?.();
  }
  listen(document,'visibilitychange',interactive);
  listen(window,'resize',interactive);
  Promise.resolve(window.poolArtReady).then(async()=>{
    await nextFrame();await nextFrame();
    // A WebView can run two animation callbacks before the first compositor presentation.
    if(window.PerformanceObserver?.supportedEntryTypes?.includes('paint')){
      for(let i=0;i<4&&!performance.getEntriesByName('first-contentful-paint').length;i++)await nextFrame();
    }
    painted=true;interactive();
  });
  await nextFrame();await nextFrame();
  if(off)return;
  if(preview)sound.warm(EFFECTS);
  else{
    try{
      await render.open(initial);
      if(off)return;
      paint();
      render.warm().then(()=>{if(!off)sound.warm(EFFECTS);}).catch(e=>{if(!off)console.warn(e);});
    }catch(e){
      if(off)return;
      console.warn(e);
      if(e.needsWebGL)window.launchError('需要 WebGL 2，轻点重新打开');
      else if(!app.view.loading&&!app.view.pop)ui.toast('场馆载入中断，入水时将重试');
    }
  }
  if(off)return;
  globalThis.game={startRound:game.startRound,destroy};
  // 返回值只有开发构建的逐帧步进句柄（tools/debug-handle.cjs）在用，发行入口不接。
  return {game,render:render.renderer,club,app};
}
// Page entry. config comes from build.cjs: {assets: manifest, tapEnabled, playtest}.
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
