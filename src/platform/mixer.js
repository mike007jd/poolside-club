'use strict';
const {openContext,resumeContext}=require('./audio-context.js');

// A single Web Audio graph for the page. Seeking and starting many media
// elements for individual strokes can block WebKit for hundreds of ms.
function createMixer(assets,win,context=openContext(win)){
  if(!context)return null;
  const clips=new Map(),loops=new Map(),voices=new Set();
  let closed=false,generation=0;
  function unlock(){
    if(!closed)resumeContext(context);
  }
  function clip(key){
    if(clips.has(key))return clips.get(key);
    const entry={};
    clips.set(key,entry);
    entry.ready=assets.bytes(key).then(bytes=>{
      if(!closed&&clips.get(key)===entry)return context.decodeAudioData(bytes.buffer);
    }).then(buffer=>{
      if(!closed&&clips.get(key)===entry)entry.buffer=buffer;
    }).catch(()=>{
      if(clips.get(key)===entry)clips.delete(key);
    });
    return entry;
  }
  function voice(buffer,volume,rate,loop,offset){
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=buffer;source.loop=loop;source.playbackRate.value=rate;
    gain.gain.value=volume;
    source.connect(gain);gain.connect(context.destination);
    const started=context.currentTime;
    let ended=false;
    function release(){
      if(ended)return;
      ended=true;
      source.disconnect();gain.disconnect();
      voices.delete(handle);
    }
    const handle={
      level(value){gain.gain.setTargetAtTime(value,context.currentTime,.012);},
      stop(){
        if(!ended){source.stop();release();}
        return (offset+context.currentTime-started)%buffer.duration;
      }
    };
    source.onended=release;
    source.start(0,offset);
    return handle;
  }
  function play(key,volume,rate){
    if(closed)return;
    const sound=clip(key),token=generation,time=performance.now();
    let cancelled=false,current;
    function start(){
      if(!sound.buffer||closed||cancelled||token!==generation||performance.now()-time>=300)return;
      // Never queue stale one-shots behind a suspended audio context.
      if(context.state!=='running')return;
      current=voice(sound.buffer,volume,rate,false,0);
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
    if(release){loops.delete(key);clips.delete(key);}
  }
  function dispose(){
    closed=true;stop();
    for(const key of loops.keys())pauseLoop(key,true);
    clips.clear();context.close().catch(()=>{});
  }
  return {unlock,play,stop,dispose,level,loop,pauseLoop,warm(keys){if(!closed)keys.forEach(clip);}};
}
module.exports={createMixer};
