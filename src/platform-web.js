'use strict';
const T=require('libs/three.js');
const {makeWorld}=require('./world.js');
const {makeRenderer}=require('./render.js');
const {makeHud}=require('./hud.js');
const {createGame}=require('./game-core.js');
const {createClub}=require('./club.js');

function localClub(preview){
  const key='poolside.club';
  return createClub({
    date:()=>new Date().toDateString(),
    late(){const now=new Date();return now.getHours()===23&&now.getMinutes()>=45;},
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
  const gains={atrium:.73,rill:.48,lazuli:.88,scales:.94,arc:1,swell:.88,drizzle:.94,eaves:.81,jade:.82,sea:.9,dusk:.9,left0:.905,left1:.87,left2:.945,right0:.905,right1:.87,right2:.945,air:.9,air2:.82,tumble:.83,plant:.89,surge:.91,dip:.9,subdip:.72,muffleL:.93,muffleR:.93,exhale:.78,surface:.69,deep:.75};
  const beds={sunset:['sea','dusk'],rain:['drizzle','eaves','jade'],baths:['atrium','rill','lazuli']};
  const bank={},next={},loopKeys=['deep',...beds.sunset,...beds.rain,...beds.baths];
  let submerged=0,ambient=false,music=false,suspended=false,room='sunset',travel=null;
  const wanted=k=>(k==='dusk'||k==='jade'||k==='lazuli'?music:ambient)&&
    (k==='deep'||beds[room].includes(k)||(travel&&beds[travel].includes(k)));
  for(const key of Object.keys(gains)){
    bank[key]=[];next[key]=0;
    for(let i=0;i<(loopKeys.includes(key)?1:2);i++){
      const a=new Audio();a.preload='auto';a.src=assets[key];a.loop=loopKeys.includes(key);a.volume=gains[key];
      bank[key].push(a);a.load();
    }
  }
  function depth(mix,glint=0,stillness=0,from=room,to=null,t=0){
    const weight=id=>from===id?1-t:to===id?t:0;
    const garden=weight('rain'),baths=weight('baths'),sea=weight('sunset');
    submerged=mix;
    const air=1-.937*mix;
    function gain(key,level){
      const track=bank[key][0];
      track.volume=Math.min(1,gains[key]*level);
      track.muted=level<.012;
    }
    gain('sea',air*(1+.11*glint)*sea);
    gain('deep',mix);
    gain('drizzle',air*garden*(1-.21*stillness));
    gain('eaves',air*garden*(.175+.825*stillness));
    gain('atrium',baths*air);
    gain('rill',baths*air*.56);
    gain('lazuli',baths*(1-.23*mix));
    gain('dusk',sea);gain('jade',garden*(1-.29*stillness));
  }
  function play(key,factor=1,rate=1){
    if(suspended)return;
    if(room==='baths'&&ambient&&(key==='surface'||key==='dip')){
      play(key==='surface'?'arc':'swell',factor*1.27,rate);
    }
    const list=bank[key],a=list[next[key]++%list.length];
    if(!a.loop&&a.readyState)a.currentTime=0;
    if(a.playbackRate!==rate)a.playbackRate=rate;
    a.volume=Math.min(1,gains[key]*factor);
    const start=a.play();if(start)start.catch(()=>{});
  }
  function layers(water,song,venue=room,target=null){
    ambient=water;music=song;room=venue;travel=target;
    depth(submerged);
    for(const key of loopKeys){
      const track=bank[key][0];
      if(wanted(key)){
        if(track.paused)play(key,track.volume/gains[key]);
      }else track.pause();
    }
    if(!water)for(const k in bank)if(!loopKeys.includes(k))for(const a of bank[k])a.pause();
  }
  function pause(){suspended=true;for(const k in bank)for(const a of bank[k])a.pause();}
  function stop(){ambient=music=false;for(const k in bank)for(const a of bank[k]){a.pause();if(a.readyState)a.currentTime=0;}}
  function resume(){suspended=false;layers(ambient,music,room,travel);}
  function unlock(){
    // External lifecycle events can precede the first approved browser gesture.
    if(loopKeys.some(k=>wanted(k)&&bank[k][0].paused))resume();
  }
  function dispose(){stop();for(const k in bank)for(const a of bank[k]){a.removeAttribute('src');a.load();}}
  return {play,layers,stop,pause,resume,unlock,dispose,depth};
}
async function mount(assets,preview=false){
  const welcome=document.getElementById('launch'),screen=document.createElement('canvas');
  screen.id='drift';
  screen.setAttribute('aria-label','晴湾泳社，点左上角切换场馆。左右交替轻点，或向下划水。右上角可切换音乐和水声。');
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
  await Promise.all(['loggia','wave','bay','court','grove','vault','dermis','pores','marble_01','teak_veneer','finish'].map(async key=>{
    textures[key]=await load(assets[key]);
  }));
  function world(venue){
    const file=assets[venue.id];
    const raw=atob(file.slice(file.indexOf(',')+1)),bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    return makeWorld(bytes.buffer,venue);
  }
  const sound=audioBank(assets),club=localClub(preview);
  const overlay=makeHud(T,factory);
  const render=makeRenderer(T,renderer,factory,textures,world,overlay);
  const game=createGame(null,render,overlay,sound,club);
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
    if(Math.floor(ms/1000)!==Math.floor(last/1000))club.refresh();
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
    if(document.hidden){paused=true;window.cancelAnimationFrame(raf);sound.pause();game.cancel();club.flush();}
    else if(paused&&!off){paused=false;last=0;club.refresh();sound.resume();raf=window.requestAnimationFrame(tick);}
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
    club.flush();sound.dispose();render.destroy();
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
