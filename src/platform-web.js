'use strict';
const T=require('libs/three.js');
const {makeWorld}=require('./world.js');
const {makeRenderer}=require('./render.js');
const {createGame}=require('./game-core.js');
const {createApp}=require('./app/controller.js');
const UI=require('./ui/index.js');
const {VENUES}=require('./venues.js');
const presets=require('./hands.js');
const {ITEMS}=require('./meta/shop.js');
const {createClub}=require('./meta/index.js');
const {unpack}=require('./unpack.js');
const {createAssets}=require('./platform/assets.js');
const {createAds}=require('./platform/ads.js');
const {createCompetitionHost}=require('./platform/competition.js');
const {createPhotos}=require('./platform/photos.js');
const {vibrate,canVibrate,readCapsule,createPlayer}=require('./platform/tap.js');

function localClub(preview,ads,playtest){
  const key=playtest?'poolside.playtest.v1':'poolside.club.v1';
  return createClub({
    showAd:ads.show,adReady:ads.ready,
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
  const gains={atrium:.73,rill:.48,lazuli:.88,hull:.72,ice:.7,spring:.79,abyss:.93,boreal:.88,ochre:.86,award:.86,relay:.77,arc:1,swell:.88,drizzle:.94,eaves:.81,jade:.82,sea:.9,dusk:.9,left0:.905,left1:.87,left2:.945,right0:.905,right1:.87,right2:.945,air:.9,air2:.82,tumble:.83,plant:.89,surge:.91,dip:.9,subdip:.72,muffleL:.93,muffleR:.93,exhale:.78,surface:.69,deep:.75};
  const beds={sunset:['sea','dusk'],rain:['drizzle','eaves','jade'],baths:['atrium','rill','lazuli'],station:['hull','abyss'],aurora:['ice','boreal'],canyon:['spring','ochre']};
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
async function mount(assets,preview=false,{playtest=false,tapEnabled=false,leaderboards,shareTemplate}={}){
  const welcome=document.getElementById('launch'),screen=document.createElement('canvas');
  screen.id='drift';
  screen.setAttribute('aria-label','晴湾泳社，横屏左右滑动选馆。入水后左右交替轻点或下划，左上角暂停。');
  // 界面层（src/ui）是盖在画布上的 DOM：除了可点的元素和面板，其余部分 pointer-events:none，指针直接落到画布。
  const root=document.createElement('div');
  root.id='ui';
  let renderer;
  try {
    renderer=new T.WebGLRenderer({canvas:screen,antialias:false,alpha:false,powerPreference:'high-performance'});
  } catch(error) {
    welcome.message('请使用支持 WebGL 2 的浏览器打开');
    return;
  }
  // own：广告弹出后玩家又点到了游戏自己的画面（画布或界面），见 platform/ads.js 的兜底。
  const ads=createAds({win:window,tapEnabled,
    blocked:()=>off||document.hidden||game.s.portrait,
    closed:()=>off,changed:()=>syncPause(),own:el=>el===screen||root.contains(el)});
  const sound=audioBank(assets),club=localClub(preview,ads,playtest);
  const initial=VENUES.find(v=>v.id===(club.active||preview))||VENUES[0];
  const textures={},tasks={},worlds={},loaded=new Set();
  const common=['wave','finish','marble_01','teak_veneer','bay'];
  const required={sunset:['sunset','loggia'],rain:['rain','court','grove'],baths:['baths','vault'],aurora:['ridges','spruce','summits','gneiss'],canyon:['strata']};
  // 手型、甲色和腕饰跟随存档（club.hand、club.ledger 的 nail / gear / band / watch，含试戴）；
  // ?hand=f&nail=red&band=<物品 id>&watch=<物品 id 或 none> 只是盖过存档里的选择，不写存档。
  // 每种手型一个网格文件，只取要显示的那只：换手时才取另一只，取到后才切过去。还没选手型时按男手显示。
  // 腕饰模型每件一个文件（gear_<模型 id>），戴上或试戴时才取，入水前和手一起备好。
  const query=new URLSearchParams(window.location.search);
  const lookOf=id=>id==='none'?{}:ITEMS[id]&&ITEMS[id].look;
  const forced={hand:presets.hand(query.get('hand')),nail:presets.nail(query.get('nail')),band:lookOf(query.get('band')),watch:lookOf(query.get('watch'))};
  const handOf=Object.fromEntries(Object.entries(presets.HANDS).map(([type,h])=>[h.asset,type]));
  let picked=null,nail=null,idle=false;
  const hand=()=>picked||'male';
  const wear=()=>{
    const band=forced.band||{gear:club.ledger.gear,model:club.ledger.band};
    return {gear:band.gear||0,band:band.model||'',watch:forced.watch?forced.watch.model||'':club.ledger.watch};
  };
  const gearKeys=w=>[w.band,w.watch].filter(Boolean).map(id=>'gear_'+id);
  const skin=()=>[presets.HANDS[hand()].asset,'dermis','pores',...gearKeys(wear())];
  for(const key of [...common,'mineral','spruce','summits','strata','gneiss','loggia','court','grove','vault','dermis','pores'])textures[key]=new T.Texture();
  let render;
  const progressive=['bay','loggia','wave','finish'];
  let closed=false;
  // Each call fetches its file, decodes it and keeps only the decoded result.
  async function load(key,upgrade=false){
    const id=!preview&&!upgrade&&progressive.includes(key)?'low_'+key:key;
    if(textures[key]){
      const texture=textures[key];
      let image;
      if(typeof createImageBitmap==='function'){
        const blob=await assets.blob(id);
        if(closed)return;
        try{
          image=await createImageBitmap(blob,{
            imageOrientation:texture.flipY?'flipY':'none',premultiplyAlpha:'none',colorSpaceConversion:'none'
          });
          texture.flipY=false;
        }catch(_){/* Some older WebViews cannot decode WebP as a bitmap. */}
      }
      if(!image){image=new Image();image.src=assets.url(id);await image.decode();}
      if(closed){if(image.close)image.close();return;}
      if(texture.image){
        texture.dispose();
        if(texture.image.close)texture.image.close();
      }
      texture.image=image;texture.needsUpdate=true;
      if(upgrade)render.invalidate();
    }else if(key==='ridges'){
      const bytes=await assets.bytes(id);
      if(closed)return;
      worlds.aurora=bytes;
    }else if(key.startsWith('gear_')){
      const source=await unpack(await assets.mesh(key));
      if(closed)return;
      render.prepareGear(key.slice(5),source);
    }else if(handOf[key]){
      const source=await unpack(await assets.mesh(id));
      if(closed)return;
      render.prepareSwimmer(source,handOf[key]);
      if(handOf[key]===hand())render.setHand(hand());
    }else{
      const v=VENUES.find(v=>v.id===key);
      worlds[key]=makeWorld(await unpack(await assets.mesh(id)),v);
    }
    loaded.add(key);
  }
  function prepare(keys){
    if(keys.every(k=>loaded.has(k)))return null;
    return Promise.all(keys.map(k=>tasks[k]||(tasks[k]=load(k).catch(e=>{delete tasks[k];throw e;}))));
  }
  const opening=prepare([...new Set(common.concat(required[initial.id]||[],preview?[]:['loggia']))]);
  render=makeRenderer(T,renderer,textures,v=>worlds[v.id]);
  // 入水前先对一次存档里的选择：界面可能在同一帧里刚调过 club.setHand 就点了入水，要取的是新选的那只手。
  render.prepare=(v,swim)=>{if(swim)dress();return prepare(swim?skin():required[v.id]||[]);};
  // 每帧比对一次存档里的选择，变了才动渲染层：界面只管调 club.setHand / equip / unequip。
  // 网格取失败时不在这里重试，留在原来那只手上，等下次改选或入水前的 render.prepare 再取。
  function dress(){
    const n=forced.nail||club.ledger.nail,h=forced.hand||club.hand,w=wear();
    if(n!==nail)render.setNail(nail=n);
    render.setWear(w);
    if(idle)for(const key of gearKeys(w))if(!loaded.has(key)&&!tasks[key]){const work=prepare([key]);if(work)work.catch(err=>console.warn(err));}
    if(h===picked)return;
    picked=h;
    const key=presets.HANDS[hand()].asset;
    if(loaded.has(key))render.setHand(hand());
    else if(h&&idle){const work=prepare([key]);if(work)work.catch(err=>console.warn(err));}
  }
  dress();
  await opening;
  if(preview)await prepare([...skin(),'mineral']);
  const game=createGame(sound,club);
  let raf=0,last=0,elapsed=0,frames=0,batches=0,cap=2073600,off=false,paused=false;
  // TapTap 账号的头像和昵称：已授权的静默取，没授权的等玩家点大厅头像时再问一次；取不到就一直是手型头像。
  const player=createPlayer(window,()=>{if(app)app.refresh();});
  const ui=UI.createUI(root,(act,arg,element)=>{
    if(act==='profile'&&!preview&&!club.busy&&!game.s.portrait){
      const spot=element&&(element.querySelector('.pcard-av')||element);
      if(spot&&player.request(spot.getBoundingClientRect())){ui.toast('再点一下头像，使用 TapTap 的头像和昵称');return;}
    }
    player.dismiss();
    app.act(act,arg);
  });
  const thumb=id=>{try{return assets.url('thumb_'+id);}catch(_){return '';}};
  const competition=createCompetitionHost(window,{leaderboards,shareTemplate});
  const photos=preview?null:createPhotos(window,playtest);
  const app=createApp({club,game,ui,screens:UI,view:render,sound,host:{
    photos,thumb,card:id=>{try{return assets.url('card_'+id);}catch(_){return '';}},competition,vibrate:type=>vibrate(window,type),canVibrate:canVibrate(window),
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
  function resize(){
    if(window.innerWidth<2||window.innerHeight<2)return;
    game.s.portrait=window.innerHeight>=window.innerWidth;
    ui.portrait(game.s.portrait);
    render.resize(window.innerWidth,window.innerHeight,Math.min(2.6,Math.max(1.15,window.devicePixelRatio||1)),cap);
    if(game.s.portrait)render.draw(game.s);
    capsule();
    syncPause();
  }
  function tick(ms){
    if(off||paused)return;
    const delta=last>0?(ms-last)*.001:0;
    let d=Math.min(.12,delta);last=ms;
    sound.step(d);
    while(d>0){const h=d<.017?d:1/60;game.tick(h);d-=h;}
    app.frame();
    dress();
    render.draw(game.s);
    if(delta>0&&delta<1){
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
  function syncPause(){
    if(off)return;
    const stop=document.hidden||ads.busy||game.s.portrait;
    if(stop===paused)return;
    if(stop){paused=true;window.cancelAnimationFrame(raf);sound.pause();game.cancel();club.flush();}
    else{paused=false;last=0;sound.resume();app.resumed();raf=window.requestAnimationFrame(tick);}
  }
  // 指针先分流：按下时落在界面的可点元素或面板上（命中的不是画布），这一整段手势归界面，
  // 不拦默认行为、不捕获，按钮的 click 和列表的滚动照常；落在画布上的才是划水和大厅里的滑动换馆。
  // 浏览器只给第一根手指合成 click：一只手按在水里时用另一只手点暂停，click 不会来，这里替它补上。
  const uiPointers=new Map();
  const button=el=>el&&el.closest?el.closest('[data-act]'):null;
  function dispatch(e){
    if(off||paused)return;
    const kind=e.type.slice(7);
    if(kind==='down'){
      if(e.button!==0)return;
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
  listen(window,'blur',()=>game.cancel());
  function destroy(){
    if(off)return;off=closed=true;ads.cancel();player.dismiss();photos?.dispose();
    window.cancelAnimationFrame(raf);for(const f of listeners)f();
    game.cancel();club.flush();sound.dispose();render.destroy();
    root.remove();probe.remove();
  }
  document.body.appendChild(probe);
  resize();listen(window,'pagehide',e=>{if(!e.persisted)destroy();});
  render.draw(game.s);
  welcome.replaceWith(screen);
  screen.after(root);
  performance.mark('pool:interactive');
  // Let the opening draw reach the compositor before preparing the swimmer.
  window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>{
    if(off)return;
    idle=true;
    if(preview){sound.warm(EFFECTS);return;}
    // Keep both layers live: these are higher resolution samples for the same
    // textures, not a still image or a separate launch scene.
    Promise.all([...progressive,'mineral'].map(k=>load(k,true))).then(()=>performance.mark('pool:detail')).catch(()=>{});
    // 还没选手型的新玩家先只取共用的皮肤贴图，网格等选定后再取。
    const ready=prepare(picked?skin():['dermis','pores']);
    if(ready)ready.then(()=>{performance.mark('pool:swimmer');sound.warm(EFFECTS);}).catch(err=>console.warn(err));
    else sound.warm(EFFECTS);
  }));
  listen(screen,'webglcontextlost',e=>{e.preventDefault();sound.pause();window.cancelAnimationFrame(raf);});
  listen(screen,'webglcontextrestored',()=>window.location.reload());
  globalThis.game={startRound:game.startRound,destroy};
  if(!paused)raf=window.requestAnimationFrame(tick);
  // 返回值只有开发构建的逐帧步进句柄（tools/debug-handle.cjs）在用，发行入口不接。
  return {game,render,club,app};
}
// Page entry. config comes from build.cjs: {assets: manifest, tapEnabled, playtest}.
// ?venue=<id> opens that venue directly as a preview that neither reads nor writes the save.
function boot(config){
  const welcome=document.getElementById('launch');
  const id=new URLSearchParams(window.location.search).get('venue');
  const venue=VENUES.find(v=>v.id===id),preview=venue?venue.id:false;
  if(venue)document.title=venue.name+' · 独立预览 · 晴湾泳社';
  const assets=createAssets(config.assets||{});
  return mount(assets,preview,{playtest:!!config.playtest,tapEnabled:config.tapEnabled===true,leaderboards:config.leaderboards,shareTemplate:config.shareTemplate}).catch(function(error){
    console.error(error);
    welcome.message('场馆载入失败，轻点重试');
    window.addEventListener('pointerdown',function(){window.location.reload();},{once:true});
  });
}
module.exports={mount,boot};
