'use strict';
const T=require('libs/three.js');
const {makeWorld}=require('./world.js');
const {makeRenderer}=require('./render.js');
const {makeHud}=require('./hud.js');
const {createGame}=require('./game-core.js');
const {VENUES}=require('./venues.js');
const {createClub}=require('./meta/index.js');
const {unpack,bytesOf}=require('./unpack.js');

function adReady(){
  const host=window.PoolsideAds;
  return !!(host&&typeof host.showRewarded==='function')||typeof window.adBreak==='function';
}
function localClub(preview,showAd,playtest){
  const key=playtest?'poolside.playtest.v1':'poolside.club.v1';
  return createClub({
    showAd,adReady,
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
  const levels={},pending=new Set();
  let disposed=false;
  function ensure(key){
    if(bank[key])return bank[key];
    if(!assets[key]){
      if(!pending.has(key)){
        pending.add(key);
        assets.get(key).then(()=>{
          pending.delete(key);
          if(!disposed&&!suspended&&wanted(key))layers(ambient,music);
        });
      }
      return null;
    }
    const loop=loopKeys.includes(key);
    next[key]=0;
    bank[key]=Array.from({length:loop?1:2},()=>{
      const a=new Audio();
      a.preload='auto';a.loop=loop;a.volume=gains[key];
      a.src=assets[key];a.load();
      return a;
    });
    return bank[key];
  }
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
  return {play,layers,stop,pause,resume,unlock,dispose,depth,step};
}
async function mount(assets,preview=false,playtest=false){
  const welcome=document.getElementById('launch'),screen=document.createElement('canvas');
  screen.id='drift';
  screen.setAttribute('aria-label','晴湾泳社，横屏左右滑动选馆。入水后左右交替轻点或下划，左上角暂停。');
  let renderer;
  try {
    renderer=new T.WebGLRenderer({canvas:screen,antialias:false,alpha:false,powerPreference:'high-performance'});
  } catch(error) {
    welcome.message('请使用支持 WebGL 2 的浏览器打开');
    return;
  }
  function factory(w,h){const a=document.createElement('canvas');a.width=w;a.height=h;return a;}
  const sound=audioBank(assets),club=localClub(preview,showAd,playtest);
  const initial=VENUES.find(v=>v.id===(club.active||preview))||VENUES[0];
  const textures={},tasks={},worlds={},loaded=new Set();
  const common=['wave','finish','marble_01','teak_veneer','bay'];
  const required={sunset:['sunset','loggia'],rain:['rain','court','grove'],baths:['baths','vault'],aurora:['ridges','spruce','summits','gneiss'],canyon:['strata']};
  const skin=['hands','dermis','pores'];
  for(const key of [...common,'mineral','spruce','summits','strata','gneiss','loggia','court','grove','vault','dermis','pores'])textures[key]=new T.Texture();
  let render;
  const progressive=['bay','loggia','wave','finish'];
  let closed=false;
  async function load(key,upgrade=false){
    const id=!preview&&!upgrade&&progressive.includes(key)?'low_'+key:key;
    const src=await assets.get(id);
    if(closed)return;
    if(textures[key]){
      const texture=textures[key];
      let image;
      if(typeof createImageBitmap==='function'){
        try{
          const blob=new Blob([bytesOf(src.slice(src.indexOf(',')+1))],{type:'image/webp'});
          image=await createImageBitmap(blob,{
            imageOrientation:texture.flipY?'flipY':'none',premultiplyAlpha:'none',colorSpaceConversion:'none'
          });
          texture.flipY=false;
        }catch(_){/* Some older WebViews cannot decode WebP as a bitmap. */}
      }
      if(!image){image=new Image();image.src=src;await image.decode();}
      if(closed){if(image.close)image.close();return;}
      if(texture.image){
        texture.dispose();
        if(texture.image.close)texture.image.close();
      }
      texture.image=image;texture.needsUpdate=true;
      if(upgrade)render.invalidate();
    }else if(key==='ridges'){
      worlds.aurora=bytesOf(src);
    }else if(key==='hands'){
      const source=await unpack(src);
      if(!closed)render.prepareSwimmer(source);
    }else{
      const v=VENUES.find(v=>v.id===key);
      worlds[key]=makeWorld(await unpack(src),v);
    }
    loaded.add(key);
    delete assets[id];
  }
  function prepare(keys){
    if(keys.every(k=>loaded.has(k)))return null;
    return Promise.all(keys.map(k=>tasks[k]||(tasks[k]=load(k).catch(e=>{delete tasks[k];throw e;}))));
  }
  const overlay=makeHud(T,factory);
  const opening=prepare([...new Set(common.concat(required[initial.id]||[],preview?[]:['loggia']))]);
  render=makeRenderer(T,renderer,factory,textures,v=>worlds[v.id],overlay);
  render.prepare=(v,swim)=>prepare(swim?skin:required[v.id]||[]);
  await opening;
  if(preview)await prepare([...skin,'mineral']);
  let advertising=false,endAd=null;
  // Resolves true only on an explicit completion. Interstitials resolve true once shown and closed.
  function showAd(placement,type='rewarded'){
    const host=window.PoolsideAds,interstitial=type==='interstitial';
    const bridge=host&&typeof host[interstitial?'showInterstitial':'showRewarded']==='function';
    if(off||advertising||(!bridge&&typeof window.adBreak!=='function'))return false;
    advertising=true;syncPause();
    return new Promise(resolve=>{
      let done=false;
      function finish(ok){
        if(done)return;
        done=true;window.clearTimeout(timeout);advertising=false;endAd=null;
        syncPause();resolve(ok&&!off);
      }
      endAd=()=>finish(false);
      let timeout=window.setTimeout(endAd,bridge?180000:10000);
      try{
        if(bridge&&interstitial){
          const run=host.showInterstitial({placement,onClose:()=>finish(true),onError:endAd});
          if(run&&typeof run.catch==='function')run.catch(endAd);
        }else if(bridge){
          const run=host.showRewarded({placement,onRewarded:()=>finish(true),onClose:endAd,onError:endAd});
          if(run&&typeof run.catch==='function')run.catch(endAd);
        }else if(interstitial){
          window.adBreak({type:'next',name:placement,
            beforeAd(){window.clearTimeout(timeout);timeout=window.setTimeout(endAd,180000);},
            adBreakDone(info){finish(!!info&&info.breakStatus==='viewed');}});
        }else{
          // The offer was accepted on the ticket screen. No fill also calls adBreakDone.
          let viewed=false,started=false,dismissed=false;
          window.adBreak({
            type:'reward',name:placement,
            beforeReward(show){
              if(done||started)return;
              if(document.hidden||game.s.portrait){finish(false);return;}
              started=true;window.clearTimeout(timeout);
              timeout=window.setTimeout(endAd,180000);
              try{show();}catch(_){finish(false);}
            },
            adDismissed(){dismissed=true;},
            adViewed(){viewed=true;},
            adBreakDone(info){
              finish(started&&viewed&&!dismissed&&!!info&&info.breakStatus==='viewed');
            }
          });
        }
      }catch(_){finish(false);}
    });
  }
  const game=createGame(null,render,overlay,sound,club);
  let raf=0,last=0,elapsed=0,frames=0,batches=0,cap=2073600,off=false,paused=false;
  const listeners=[];
  function listen(o,e,f){o.addEventListener(e,f,{passive:false});listeners.push(()=>o.removeEventListener(e,f));}
  function resize(){
    if(window.innerWidth<2||window.innerHeight<2)return;
    game.s.portrait=window.innerHeight>=window.innerWidth;
    render.resize(window.innerWidth,window.innerHeight,Math.min(2.6,Math.max(1.15,window.devicePixelRatio||1)),cap);
    if(game.s.portrait)render.draw(game.s);
    syncPause();
  }
  function tick(ms){
    if(off||paused)return;
    const delta=last>0?(ms-last)*.001:0;
    let d=Math.min(.12,delta);last=ms;
    sound.step(d);
    while(d>0){const h=d<.017?d:1/60;game.tick(h);d-=h;}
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
    const stop=document.hidden||advertising||game.s.portrait;
    if(stop===paused)return;
    if(stop){paused=true;window.cancelAnimationFrame(raf);sound.pause();game.cancel();club.flush();}
    else{paused=false;last=0;sound.resume();raf=window.requestAnimationFrame(tick);}
  }
  function dispatch(e){
    if(off||paused)return;
    if(e.type==='pointerdown'&&e.button!==0)return;
    if(e.cancelable)e.preventDefault();
    if(e.type==='pointerdown'){
      sound.unlock();
      if(screen.setPointerCapture&&e.isTrusted)screen.setPointerCapture(e.pointerId);
    }
    game.input(e.type.slice(7),e.clientX/window.innerWidth,e.clientY/window.innerHeight,e.pointerId);
  }
  for(const kind of ['down','up','move','cancel'])listen(window,'pointer'+kind,dispatch);
  listen(window,'resize',resize);listen(document,'visibilitychange',syncPause);
  listen(window,'blur',()=>game.cancel());
  function destroy(){
    if(off)return;off=closed=true;if(endAd)endAd();
    window.cancelAnimationFrame(raf);for(const f of listeners)f();
    game.cancel();club.flush();sound.dispose();render.destroy();
  }
  resize();listen(window,'pagehide',e=>{if(!e.persisted)destroy();});
  render.draw(game.s);
  welcome.replaceWith(screen);
  performance.mark('pool:interactive');
  // Let the opening draw reach the compositor before preparing the swimmer.
  window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>{
    if(off||preview)return;
    // Keep both layers live: these are higher resolution samples for the same
    // textures, not a still image or a separate launch scene.
    Promise.all([...progressive,'mineral'].map(k=>load(k,true))).then(()=>performance.mark('pool:detail')).catch(()=>{});
    const ready=prepare(skin);
    if(ready)ready.then(()=>performance.mark('pool:swimmer')).catch(err=>console.warn(err));
  }));
  listen(screen,'webglcontextlost',e=>{e.preventDefault();sound.pause();window.cancelAnimationFrame(raf);});
  listen(screen,'webglcontextrestored',()=>window.location.reload());
  globalThis.game={standby:game.standby,startRound:game.startRound,destroy};
  if(!paused)raf=window.requestAnimationFrame(tick);
}
module.exports={mount};
