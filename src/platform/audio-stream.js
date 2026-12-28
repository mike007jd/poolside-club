'use strict';
// Dual-deck streaming BGM player: HTMLAudioElement -> MediaElementAudioSourceNode -> GainNode.
// Keeps long stereo music out of WebAudio Float32 PCM buffers (~15-24 MiB saved per track),
// uses audio-clock GainNode ramps so crossfades & ducking work on iOS (where audio.volume is
// read-only), guards against cross-origin/file/data URLs and WebKit currentTime stalls,
// and completely tears down evicted decks (`pause(); removeAttribute('src'); load()`).
const ADVANCE_TIMEOUT_MS=900;
const ADVANCE_POLL_MS=24;
const FADE_OUT_S=0.12;
const FADE_IN_CROSS_S=0.28;
const FADE_IN_START_S=0.14;
const FADE_IN_RESUME_S=0.08;

function resolveUrl(url,win){
  if(!url)return '';
  try{
    if(win?.location?.href)return new URL(url,win.location.href).href;
  }catch(_){}
  return url;
}

function canAttachMediaSource(url,win){
  if(!url||/^data:/i.test(url))return false;
  const href=win?.location?.href;
  if(!href)return !/^(?:https?|file):/i.test(url);
  try{
    const parsed=new URL(url,href);
    if(parsed.protocol==='file:')return false;
    if(parsed.protocol==='blob:')return true;
    if(parsed.protocol==='http:'||parsed.protocol==='https:'){
      return parsed.origin===win.location.origin;
    }
    return false;
  }catch(_){
    return false;
  }
}

function createAudioStream(assets,win,context,{onFallback,onActiveChange}={}){
  if(typeof win?.Audio!=='function'||typeof assets?.url!=='function')return null;
  const decks=[null,null];
  const failedKeys=new Set();
  let disposed=false,volumeStuck=false,serial=0;

  function setDirectVolume(el,value){
    const v=Math.max(0,Math.min(1,value));
    try{el.volume=v;}catch(_){}
    if(v>0.01&&v<0.99&&Math.abs(el.volume-v)>0.02)volumeStuck=true;
    el.muted=v<0.012;
  }

  function clearTimers(deck){
    if(deck.releaseTimer){try{win.clearTimeout?.(deck.releaseTimer);}catch(_){}deck.releaseTimer=0;}
    if(deck.pollTimer){try{win.clearTimeout?.(deck.pollTimer);}catch(_){}deck.pollTimer=0;}
  }

  function applyGain(deck,value,rampSec=0){
    const v=Math.max(0,Math.min(1,value));
    deck.target=v;
    if(deck.gain&&context&&context.state!=='closed'){
      const t=context.currentTime||0;
      const p=deck.gain.gain;
      try{
        if(rampSec>0&&typeof p.linearRampToValueAtTime==='function'){
          p.cancelScheduledValues?.(t);
          p.setValueAtTime?.(p.value,t);
          p.linearRampToValueAtTime(v,t+rampSec);
        }else if(typeof p.setTargetAtTime==='function'){
          p.cancelScheduledValues?.(t);
          p.setTargetAtTime(v,t,0.025);
        }else{
          p.value=v;
        }
      }catch(_){p.value=v;}
    }else{
      setDirectVolume(deck.el,v);
    }
  }

  function snapGain(deck,value){
    const v=Math.max(0,Math.min(1,value));
    if(deck.gain&&context&&context.state!=='closed'){
      const t=context.currentTime||0;
      const p=deck.gain.gain;
      try{
        p.cancelScheduledValues?.(t);
        p.setValueAtTime?.(v,t);
      }catch(_){p.value=v;}
    }else{
      setDirectVolume(deck.el,v);
    }
  }

  function pauseEl(deck){
    try{deck.el.pause();}catch(_){}
  }

  function teardownDeck(deck){
    if(!deck)return;
    deck.version++;
    clearTimers(deck);
    deck.active=false;
    deck.blocked=false;
    deck.pending=null;
    deck.key=null;
    deck.url='';
    deck.target=0;
    snapGain(deck,0);
    pauseEl(deck);
    try{deck.el.removeAttribute('src');deck.el.load();}catch(_){}
    onActiveChange?.();
  }

  function failKey(deck,key){
    teardownDeck(deck);
    if(key&&!disposed){
      failedKeys.add(key);
      onFallback?.(key);
    }
  }

  function attachGraph(deck,url){
    if(deck.graphTried||!context||typeof context.createMediaElementSource!=='function')return;
    if(!canAttachMediaSource(url,win))return;
    deck.graphTried=true;
    try{
      const source=context.createMediaElementSource(deck.el);
      const gain=context.createGain();
      gain.gain.value=0;
      source.connect(gain);
      gain.connect(context.destination);
      deck.source=source;
      deck.gain=gain;
      try{deck.el.volume=1;deck.el.muted=false;}catch(_){}
    }catch(_){
      deck.source=null;
      deck.gain=null;
    }
  }

  function makeDeck(slot){
    const el=new win.Audio();
    el.crossOrigin='anonymous';
    el.loop=true;
    el.preload='none';
    el.playsInline=true;
    const deck={
      slot,el,source:null,gain:null,graphTried:false,
      key:null,url:'',target:0,active:false,blocked:false,
      pending:null,version:0,usedAt:0,releaseTimer:0,pollTimer:0
    };
    const onError=()=>{
      if(disposed||!deck.active||!deck.key)return;
      failKey(deck,deck.key);
    };
    deck.onError=onError;
    try{el.addEventListener?.('error',onError);}catch(_){}
    decks[slot]=deck;
    return deck;
  }

  function otherPlaying(deck){
    const other=decks[deck.slot^1];
    return !!(other&&other.key&&!other.el.paused);
  }

  function finishStart(deck,ver,startPos,isNew){
    if(disposed||deck.version!==ver||!deck.active)return;
    const cross=isNew&&otherPlaying(deck);
    const raise=()=>{
      if(disposed||deck.version!==ver||!deck.active)return;
      if(!deck.gain&&volumeStuck){
        // Without a GainNode on iOS (read-only audio.volume), hard-cut inactive overlapping deck.
        const other=decks[deck.slot^1];
        if(other&&!other.active&&other.key)teardownDeck(other);
      }
      const ramp=cross?FADE_IN_CROSS_S:isNew?FADE_IN_START_S:FADE_IN_RESUME_S;
      applyGain(deck,deck.target,ramp);
      onActiveChange?.();
    };
    // WebKit can resolve play() before the decoder advances currentTime.
    if(cross&&typeof win.setTimeout==='function'){
      const deadline=(typeof performance!=='undefined'?performance.now():Date.now())+ADVANCE_TIMEOUT_MS;
      const poll=()=>{
        deck.pollTimer=0;
        if(disposed||deck.version!==ver||!deck.active||deck.el.paused)return;
        const now=typeof performance!=='undefined'?performance.now():Date.now();
        if((deck.el.currentTime||0)!==startPos||now>=deadline){
          raise();
          return;
        }
        deck.pollTimer=win.setTimeout(poll,ADVANCE_POLL_MS);
      };
      if((deck.el.currentTime||0)===startPos){
        deck.pollTimer=win.setTimeout(poll,ADVANCE_POLL_MS);
        return;
      }
    }
    raise();
  }

  function handlePlayError(deck,err){
    const name=err?.name;
    if(name==='NotAllowedError'){
      deck.blocked=true;
      onActiveChange?.();
      return;
    }
    if(name==='AbortError')return;
    failKey(deck,deck.key);
  }

  function startDeck(deck,isNew){
    if(disposed||!deck.active||deck.blocked||deck.pending)return;
    const ver=++deck.version;
    const startPos=deck.el.currentTime||0;
    let task;
    try{task=deck.el.play();}catch(err){handlePlayError(deck,err);return;}
    onActiveChange?.();
    if(task&&typeof task.then==='function'){
      deck.pending=task;
      task.then(()=>{
        if(deck.pending===task)deck.pending=null;
        if(disposed||!deck.active){pauseEl(deck);onActiveChange?.();return;}
        if(deck.version!==ver)return;
        deck.blocked=false;
        finishStart(deck,ver,startPos,isNew);
      },err=>{
        if(deck.pending===task)deck.pending=null;
        if(disposed||deck.version!==ver)return;
        handlePlayError(deck,err);
      });
    }else{
      deck.blocked=false;
      finishStart(deck,ver,startPos,isNew);
    }
  }

  function findDeck(key){
    for(const d of decks)if(d&&d.key===key)return d;
    return null;
  }

  function acquireDeck(key){
    const existing=findDeck(key);
    if(existing)return existing;
    for(let i=0;i<2;i++){
      if(!decks[i])return makeDeck(i);
      if(!decks[i].key)return decks[i];
    }
    // Prefer an inactive deck, otherwise the least recently used deck.
    if(!decks[0].active&&decks[1].active)return decks[0];
    if(!decks[1].active&&decks[0].active)return decks[1];
    return decks[0].usedAt<=decks[1].usedAt?decks[0]:decks[1];
  }

  function loop(key,volume){
    if(disposed||failedKeys.has(key))return false;
    const rawUrl=assets.url(key);
    if(!rawUrl||/^data:/i.test(rawUrl)){
      failedKeys.add(key);
      return false;
    }
    const url=resolveUrl(rawUrl,win);
    const deck=acquireDeck(key);
    deck.usedAt=++serial;
    clearTimers(deck);
    if(deck.key===key&&deck.url===url){
      deck.active=true;
      deck.target=Math.max(0,Math.min(1,volume));
      if(!deck.el.paused){
        applyGain(deck,deck.target,0);
      }else{
        startDeck(deck,false);
      }
      return true;
    }
    // Reuse deck for a new track: check same-origin compatibility if already attached to WebAudio.
    if(deck.source&&!canAttachMediaSource(url,win)){
      failedKeys.add(key);
      return false;
    }
    deck.version++;
    deck.pending=null;
    pauseEl(deck);
    attachGraph(deck,url);
    deck.key=key;
    deck.url=url;
    deck.active=true;
    deck.blocked=false;
    deck.target=Math.max(0,Math.min(1,volume));
    snapGain(deck,0);
    deck.el.src=url;
    startDeck(deck,true);
    return true;
  }

  function level(key,value){
    const deck=findDeck(key);
    if(!deck)return;
    const v=Math.max(0,Math.min(1,value));
    if(deck.target===v)return;
    deck.target=v;
    if(deck.active&&!deck.el.paused&&!deck.pollTimer)applyGain(deck,v,0);
  }

  function pause(key,release=false,immediate=false){
    const deck=findDeck(key);
    if(!deck)return;
    deck.active=false;
    deck.blocked=false;
    clearTimers(deck);
    if(!release){
      deck.version++;
      deck.pending=null;
      pauseEl(deck);
      onActiveChange?.();
      return;
    }
    if(immediate||deck.el.paused||!deck.gain||volumeStuck||deck.target<=0.012||typeof win.setTimeout!=='function'){
      teardownDeck(deck);
      return;
    }
    const ver=++deck.version;
    applyGain(deck,0,FADE_OUT_S);
    deck.releaseTimer=win.setTimeout(()=>{
      deck.releaseTimer=0;
      if(!disposed&&deck.version===ver&&!deck.active)teardownDeck(deck);
    },Math.round(FADE_OUT_S*1000)+25);
  }

  function pauseAll(release=false){
    for(const d of decks)if(d&&d.key)pause(d.key,release,true);
  }

  function unlock(){
    if(disposed)return;
    for(const d of decks){
      if(!d||!d.key)continue;
      d.blocked=false;
      if(d.active&&d.el.paused&&!d.pending)startDeck(d,false);
    }
  }

  function isActive(){
    for(const d of decks)if(d&&d.active&&!d.el.paused)return true;
    return false;
  }

  function canStream(key){
    return !disposed&&!failedKeys.has(key);
  }

  function dispose(){
    if(disposed)return;
    disposed=true;
    for(let i=0;i<decks.length;i++){
      const d=decks[i];
      if(!d)continue;
      try{d.el.removeEventListener?.('error',d.onError);}catch(_){}
      teardownDeck(d);
      try{d.source?.disconnect();}catch(_){}
      try{d.gain?.disconnect();}catch(_){}
      decks[i]=null;
    }
    failedKeys.clear();
  }

  return {loop,level,pause,pauseAll,unlock,isActive,canStream,dispose,get volumeStuck(){return volumeStuck;}};
}

module.exports={createAudioStream,canAttachMediaSource};
