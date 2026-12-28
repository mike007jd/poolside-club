'use strict';
const {openContext,resumeContext}=require('./audio-context.js');
// Retry on demand, never once per finger event. A bad file has a finite
// budget for this page, even if its loop is toggled or its venue changes.
const RETRY_MS=[5000,30000];
const WATCH_MS=250;

// Slice exact Uint8Array range and support Safari 14.1 callback-only decodeAudioData.
function decodeBytes(ctx,bytes){
  const view=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
  const copy=view.buffer.slice(view.byteOffset,view.byteOffset+view.byteLength);
  return new Promise((resolve,reject)=>{
    let settled=false;
    const ok=buf=>{if(!settled){settled=true;resolve(buf);}};
    const no=err=>{if(!settled){settled=true;reject(err);}};
    try{
      const ret=ctx.decodeAudioData(copy,ok,no);
      if(ret&&typeof ret.then==='function')ret.then(ok,no);
    }catch(err){no(err);}
  });
}

// A single Web Audio graph for the page. Seeking and starting many media
// elements for individual strokes can block WebKit for hundreds of ms.
function createMixer(assets,win,context=openContext(win),{isExternalActive}={}){
  if(!context)return null;
  const clips=new Map(),loops=new Map(),voices=new Set();
  let closed=false,generation=0,bouncing=false,lastClockTime=-1,watchTimer=0;
  const prevStateChange=typeof context.onstatechange==='function'?context.onstatechange:null;
  function hasActive(){
    if(voices.size>0)return true;
    for(const l of loops.values())if(l.voice)return true;
    return !!isExternalActive?.();
  }
  function bounce(){
    if(closed||bouncing||context.state!=='running'||typeof context.suspend!=='function'||typeof context.resume!=='function')return;
    bouncing=true;lastClockTime=-1;
    Promise.resolve().then(()=>context.suspend()).then(()=>closed?undefined:context.resume()).catch(()=>{}).finally(()=>{bouncing=false;});
  }
  function watch(){
    if(closed||bouncing||win?.document?.hidden||!hasActive()||context.state!=='running'){
      lastClockTime=-1;return;
    }
    const t=context.currentTime;
    if(lastClockTime>=0&&t===lastClockTime)bounce();
    else lastClockTime=t;
  }
  function ensureWatch(){
    if(watchTimer||closed||typeof win?.setInterval!=='function')return;
    watchTimer=win.setInterval(watch,WATCH_MS);
  }
  function stopWatch(){
    if(watchTimer){try{win?.clearInterval?.(watchTimer);}catch(_){}watchTimer=0;}
    lastClockTime=-1;
  }
  function onStateChange(){
    if(closed)return;
    lastClockTime=-1;
    if(context.state==='interrupted'&&!win?.document?.hidden&&hasActive())resumeContext(context);
    if(context.state==='running'&&hasActive())ensureWatch();
    prevStateChange?.();
  }
  function syncWatch(){
    if(closed)return;
    if(context.state==='running'&&hasActive())ensureWatch();
    else if(!hasActive())stopWatch();
  }
  try{if('onstatechange' in context||context.onstatechange===null)context.onstatechange=onStateChange;}catch(_){}
  function unlock(){
    if(closed)return;
    if(context.state!=='running')resumeContext(context);
    if(hasActive())ensureWatch();
  }
  function clip(key){
    const previous=clips.get(key);
    if(previous){
      if(!previous.retryAt)return previous;
      if(performance.now()<previous.retryAt)return null;
    }
    const entry={attempt:(previous?.attempt||0)+1};
    clips.set(key,entry);
    // Network outages can last beyond the fast retries. Allow a later
    // gesture to recover, but stop feeding malformed data to the decoder.
    let decoding=false;
    entry.ready=assets.bytes(key).then(bytes=>{
      if(closed||clips.get(key)!==entry)return;
      decoding=true;
      return decodeBytes(context,bytes);
    }).then(buffer=>{
      if(!closed&&clips.get(key)===entry){
        if(!buffer||!(buffer.duration>0))throw Error('invalid audio buffer');
        entry.buffer=buffer;
      }
    }).catch(()=>{
      const delay=RETRY_MS[entry.attempt-1]??(decoding?Infinity:60000);
      entry.retryAt=performance.now()+delay;
    });
    return entry;
  }
  function voice(buffer,volume,rate,loop,offset){
    if(closed||!buffer||!(buffer.duration>0)||context.state==='closed')return null;
    let source,gain;
    try{
      source=context.createBufferSource();
      gain=context.createGain();
    }catch(_){return null;}
    source.buffer=buffer;source.loop=loop;source.playbackRate.value=rate;
    gain.gain.value=volume;
    source.connect(gain);gain.connect(context.destination);
    const started=context.currentTime;
    const startOffset=offset>=0&&offset<buffer.duration?offset:0;
    let ended=false;
    function release(){
      if(ended)return;
      ended=true;
      try{source.disconnect();}catch(_){}
      try{gain.disconnect();}catch(_){}
      voices.delete(handle);
      if(!hasActive())stopWatch();
    }
    const handle={
      level(value){gain.gain.setTargetAtTime(value,context.currentTime,.012);},
      stop(){
        if(!ended){try{source.stop();}catch(_){}release();}
        return (startOffset+Math.max(0,context.currentTime-started))%buffer.duration;
      }
    };
    source.onended=release;
    try{source.start(0,startOffset);}catch(_){release();return null;}
    ensureWatch();
    return handle;
  }
  function play(key,volume,rate){
    if(closed)return;
    const sound=clip(key),token=generation,time=performance.now();
    if(!sound)return;
    let cancelled=false,current;
    function start(){
      if(!sound.buffer||closed||cancelled||token!==generation||performance.now()-time>=300)return;
      // Never queue stale one-shots behind a suspended audio context.
      if(context.state!=='running')return;
      current=voice(sound.buffer,volume,rate,false,0);
      if(!current)return;
      current.key=key;
      let count=0,oldest;
      for(const v of voices)if(v.key===key){oldest??=v;count++;}
      if(count>=2)oldest.stop();
      voices.add(current);
    }
    if(sound.buffer)start();
    else sound.ready.then(start);
    return ()=>{cancelled=true;current?.stop();};
  }
  function stop(){
    generation++;
    for(const v of voices)v.stop();
    if(!hasActive())stopWatch();
  }
  function level(key,value){
    const l=loops.get(key);
    if(!l||l.volume===value)return;
    l.volume=value;
    l.voice?.level(value);
  }
  function loop(key,volume){
    if(closed)return;
    const l=loops.get(key)||{offset:0};
    loops.set(key,l);level(key,volume);
    if(l.voice||l.waiting)return;
    const sound=clip(key);
    if(!sound)return;
    function start(){
      if(closed||loops.get(key)!==l||!l.waiting)return;
      l.waiting=false;
      if(sound.buffer)l.voice=voice(sound.buffer,l.volume,1,true,l.offset);
    }
    l.waiting=true;
    if(sound.buffer)start();
    else sound.ready.then(start);
  }
  function pauseLoop(key,release=false){
    const l=loops.get(key);
    if(!l)return;
    l.waiting=false;
    if(l.voice){l.offset=l.voice.stop();l.voice=null;}
    // Don't retain the decoded music of previously visited rooms.
    if(release){
      loops.delete(key);
      if(!clips.get(key)?.retryAt)clips.delete(key);
    }
    if(!hasActive())stopWatch();
  }
  function evict(keys){
    for(const key of keys){
      for(const v of voices)if(v.key===key)v.stop();
      if(!loops.has(key)&&!clips.get(key)?.retryAt)clips.delete(key);
    }
    if(!hasActive())stopWatch();
  }
  function dispose(){
    closed=true;stopWatch();stop();
    for(const key of loops.keys())pauseLoop(key,true);
    clips.clear();
    try{if(context.onstatechange===onStateChange)context.onstatechange=prevStateChange;}catch(_){}
    context.close?.()?.catch?.(()=>{});
  }
  return {unlock,play,stop,dispose,level,loop,pauseLoop,evict,syncWatch,bounce,watch,
    warm(keys){if(!closed)keys.forEach(clip);},
    get context(){return context;},
    get clipCount(){return clips.size;},
    hasClip(key){return clips.has(key);}};
}
module.exports={createMixer};
