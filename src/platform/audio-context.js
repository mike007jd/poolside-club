'use strict';
// The first real tap can happen before the club script arrives. Keep that
// gesture's context and use it for the entire visit, including the first dive.
function openContext(win){
  const Context=win.AudioContext||win.webkitAudioContext;
  if(!Context)return null;
  try{return new Context({latencyHint:'interactive'});}catch(_){return null;}
}
function resumeContext(context){
  if(context&&context.state!=='running'&&context.state!=='closed')context.resume().catch(()=>{});
}
// Defer the synchronous OS audio-device query inside `new AudioContext()` until
// after the initiating click or launch frame has painted, while exposing the
// AudioContext surface that createMixer() expects.
function lazyContext(win){
  const Context=win.AudioContext||win.webkitAudioContext;
  if(!Context)return null;
  let real=null,closed=false,failed=false,wantResume=false,scheduled=false,raf=0,timer=0,guard=0,stateHandler=null;
  const waiters=[];
  function clear(){
    if(raf&&win.cancelAnimationFrame)win.cancelAnimationFrame(raf);
    clearTimeout(timer);clearTimeout(guard);raf=timer=guard=0;scheduled=false;
  }
  function flush(ctx){
    while(waiters.length)waiters.shift()(ctx);
  }
  function materialize(){
    clear();
    if(closed||failed)return null;
    if(!real){
      real=openContext(win);
      if(!real){failed=true;flush(null);return null;}
      if(stateHandler!==null)try{real.onstatechange=stateHandler;}catch(_){}
      if(wantResume)resumeContext(real);
      flush(real);
    }
    return real;
  }
  function schedule(){
    if(real||closed||failed||scheduled)return;
    scheduled=true;
    const go=()=>{
      clearTimeout(guard);guard=0;raf=0;
      timer=setTimeout(materialize,0);
    };
    if(typeof win.requestAnimationFrame==='function'&&!win.document?.hidden){
      guard=setTimeout(materialize,50);
      raf=win.requestAnimationFrame(go);
    }else timer=setTimeout(materialize,0);
  }
  function wait(){
    if(real)return Promise.resolve(real);
    if(closed||failed)return Promise.resolve(null);
    return new Promise(resolve=>waiters.push(resolve));
  }
  function need(){
    const c=real||materialize();
    if(!c)throw Error();
    return c;
  }
  return {
    get state(){return closed?'closed':real?real.state:'suspended';},
    get currentTime(){return real?real.currentTime:0;},
    get destination(){return real?real.destination:null;},
    get onstatechange(){return real?real.onstatechange:stateHandler;},
    set onstatechange(fn){stateHandler=fn||null;if(real)real.onstatechange=stateHandler;},
    prepare:schedule,
    resume(){if(closed||failed)return Promise.resolve();wantResume=true;if(real)return real.resume();schedule();return wait().then(c=>c?.resume());},
    suspend(){wantResume=false;return real?.suspend?.()||Promise.resolve();},
    decodeAudioData(b,o,n){if(real)return real.decodeAudioData(b,o,n);const t=closed||failed?Promise.reject(Error()):wait().then(c=>{if(!c||closed)throw Error();return c.decodeAudioData(b);});return o||n?void t.then(o,n):t;},
    createBufferSource(){return need().createBufferSource();},
    createGain(){return need().createGain();},
    createMediaElementSource(e){return need().createMediaElementSource(e);},
    close(){
      closed=true;clear();flush(null);
      if(real)return real.close();
      return Promise.resolve();
    }
  };
}
module.exports={openContext,resumeContext,lazyContext};
