'use strict';
const T=require('libs/three.js');
const {makeWorld}=require('./world.js');
const {makeRenderer}=require('./render.js');
const {makeHud}=require('./hud.js');
const {createGame}=require('./game-core.js');

function audioBank(assets){
  // Relative mix is already in the assets so it survives fixed-volume mobile playback.
  const gains={sea:.9,dusk:.9,left0:.905,left1:.87,left2:.945,right0:.905,right1:.87,right2:.945,air:.9,air2:.82,tumble:.83,plant:.89,surge:.91,dip:.9,subdip:.72,muffleL:.93,muffleR:.93,exhale:.78,surface:.69,deep:.75};
  const bank={},next={},loopKeys=['sea','dusk','deep'];let submerged=0,ambient=false,music=false,suspended=false;
  for(const key of Object.keys(gains)){
    bank[key]=[];next[key]=0;
    for(let i=0;i<(loopKeys.includes(key)?1:2);i++){
      const a=new Audio();a.preload='auto';a.src=assets[key];a.loop=loopKeys.includes(key);a.volume=gains[key];
      bank[key].push(a);a.load();
    }
  }
  function depth(mix,glint=0){
    submerged=mix;
    const a=bank.sea[0],b=bank.deep[0];
    a.volume=gains.sea*(1-.937*mix)*(1+.11*glint);b.volume=gains.deep*mix;
    a.muted=mix>.985;b.muted=mix<.01;
  }
  function play(key,factor=1){
    if(suspended)return;
    const list=bank[key],a=list[next[key]++%list.length];
    if(!a.loop&&a.readyState)a.currentTime=0;
    a.volume=Math.min(1,gains[key]*factor);
    const start=a.play();if(start)start.catch(()=>{});
  }
  function layers(water,song){
    ambient=water;music=song;
    if(ambient){
      if(bank.sea[0].paused)play('sea',1-.937*submerged);
      if(bank.deep[0].paused)play('deep',submerged);
      depth(submerged);
    }
    else for(const k in bank)if(k!=='dusk')for(const a of bank[k])a.pause();
    if(music){if(bank.dusk[0].paused)play('dusk');}
    else bank.dusk[0].pause();
  }
  function pause(){suspended=true;for(const k in bank)for(const a of bank[k])a.pause();}
  function stop(){ambient=music=false;for(const k in bank)for(const a of bank[k]){a.pause();if(a.readyState)a.currentTime=0;}}
  function resume(){suspended=false;layers(ambient,music);}
  function unlock(){
    // External lifecycle events can precede the first approved browser gesture.
    if((ambient&&(bank.sea[0].paused||bank.deep[0].paused))||(music&&bank.dusk[0].paused))resume();
  }
  function dispose(){stop();for(const k in bank)for(const a of bank[k]){a.removeAttribute('src');a.load();}}
  return {play,layers,stop,pause,resume,unlock,dispose,depth};
}
async function mount(assets){
  const welcome=document.getElementById('launch'),screen=document.createElement('canvas');
  screen.id='drift';
  screen.setAttribute('aria-label','落日湾，左右交替轻点，或向下划水。右上角可切换音乐和水声。');
  let renderer;
  try {
    renderer=new T.WebGLRenderer({canvas:screen,antialias:false,alpha:false,powerPreference:'high-performance'});
  } catch(error) {
    welcome.message('请使用支持 WebGL 2 的浏览器打开');
    return;
  }
  function factory(w,h){const a=document.createElement('canvas');a.width=w;a.height=h;return a;}
  async function load(src){const im=new Image();im.src=src;await im.decode();const t=new T.Texture(im);t.needsUpdate=true;return t;}
  const textures={};
  await Promise.all(['loggia','wave','bay','dermis','pores','marble_01','teak_veneer','finish'].map(async key=>{
    textures[key]=await load(assets[key]);
  }));
  const raw=atob(assets.sunset.slice(assets.sunset.indexOf(',')+1));
  const bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  const world=makeWorld(bytes.buffer),sound=audioBank(assets);
  const overlay=makeHud(T,factory,world);
  const render=makeRenderer(T,renderer,factory,textures,world,overlay);
  const game=createGame(world,render,overlay,sound);
  let raf=0,last=0,elapsed=0,frames=0,batches=0,cap=2073600,off=false,paused=false;
  const listeners=[];
  function listen(o,e,f){o.addEventListener(e,f,{passive:false});listeners.push(()=>o.removeEventListener(e,f));}
  function resize(){
    if(window.innerWidth<2||window.innerHeight<2)return;
    render.resize(window.innerWidth,window.innerHeight,Math.min(2.6,Math.max(1.15,window.devicePixelRatio||1)),cap);
  }
  function tick(ms){
    if(off||paused)return;
    const delta=last>0?(ms-last)*.001:0;
    let d=Math.min(.12,delta);last=ms;
    while(d>0){const h=Math.min(1/60,d);game.tick(h);d-=h;}
    render.draw(game.s);
    if(delta>0&&delta<1){
      elapsed+=delta;frames++;
      if(elapsed>2.25){
        const fps=frames/elapsed;
        if(batches>0&&fps<32&&cap>450000){
          cap=Math.max(450000,Math.min(screen.width*screen.height*.76,cap*.72));resize();
        }else if(batches>1&&fps>55&&cap<2040000&&screen.width*screen.height>cap*.98){
          cap=Math.min(2073600,cap*1.12);resize();
        }
        elapsed=0;frames=0;batches++;
      }
    }
    raf=window.requestAnimationFrame(tick);
  }
  function visible(){
    if(document.hidden){paused=true;window.cancelAnimationFrame(raf);sound.pause();game.cancel();}
    else if(paused&&!off){paused=false;last=0;sound.resume();raf=window.requestAnimationFrame(tick);}
  }
  function dispatch(e){
    if(e.type==='pointerdown'&&e.button!==0)return;
    if(e.cancelable)e.preventDefault();
    if(e.type==='pointerdown'){
      sound.unlock();
      if(screen.setPointerCapture&&e.isTrusted)screen.setPointerCapture(e.pointerId);
    }
    game.input(e.type.slice(7),e.clientX/window.innerWidth,e.clientY/window.innerHeight,e.pointerId);
  }
  for(const kind of ['down','up','move','cancel'])listen(window,'pointer'+kind,dispatch);
  listen(window,'resize',resize);listen(document,'visibilitychange',visible);
  listen(window,'blur',()=>game.cancel());
  function destroy(){
    if(off)return;off=true;
    window.cancelAnimationFrame(raf);for(const f of listeners)f();
    sound.dispose();render.destroy();
  }
  resize();listen(window,'pagehide',e=>{if(!e.persisted)destroy();});
  render.draw(game.s);
  welcome.replaceWith(screen);
  listen(screen,'webglcontextlost',e=>{e.preventDefault();sound.pause();window.cancelAnimationFrame(raf);});
  listen(screen,'webglcontextrestored',()=>window.location.reload());
  globalThis.game={standby:game.standby,startRound:game.startRound,destroy};
  raf=window.requestAnimationFrame(tick);
}
module.exports={mount};
