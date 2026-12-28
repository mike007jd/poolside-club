'use strict';
const {createMixer}=require('./mixer.js');
const {createAudioStream}=require('./audio-stream.js');
// Media element fallback for hosts without Web Audio.
// Short effects are reused and overlap. A shared local blob lets the player seek
// even when the H5 host ignores Range requests. Keep the long music streamed.
function samples(assets,win){
  const clips=new Map();
  let dead=false,generation=0;
  function make(clip){
    const a=new win.Audio();
    a.preload='auto';a.src=clip.src;a.load();
    clip.players.push(a);
    return a;
  }
  function ensure(key){
    if(clips.has(key))return clips.get(key);
    const clip={players:[],src:'',ready:null};
    clips.set(key,clip);
    clip.ready=assets.blob(key).then(blob=>{
      if(dead||clips.get(key)!==clip)return;
      clip.objectUrl=win.URL.createObjectURL(blob.type==='audio/mpeg'?blob:blob.slice(0,blob.size,'audio/mpeg'));
      clip.src=clip.objectUrl;
    }).catch(()=>{
      if(!dead&&clips.get(key)===clip)clip.src=assets.url(key);
    }).then(()=>{if(!dead&&clips.get(key)===clip)make(clip);});
    return clip;
  }
  function play(key,volume,rate){
    if(dead)return;
    const clip=ensure(key),token=generation;
    let cancelled=false,voice;
    function playNow(){
      if(dead||cancelled||token!==generation||clips.get(key)!==clip)return;
      const a=voice=clip.players.find(x=>x.paused)||(clip.players.length<2?make(clip):clip.players[0]);
      if(a.readyState)a.currentTime=0;
      a.volume=volume;
      if((key.startsWith('eddy')||key.startsWith('muffle')||key==='beat'||key==='plip'||key==='coins'||key==='jet')&&'preservesPitch' in a)a.preservesPitch=false;
      if(a.playbackRate!==rate)a.playbackRate=rate;
      a.play()?.catch(()=>{});
    }
    if(clip.players.length)playNow();
    else{
      // A late network response must never replay a previous stroke.
      const start=performance.now();
      clip.ready.then(()=>{if(performance.now()-start<300)playNow();});
    }
    return ()=>{cancelled=true;voice?.pause();};
  }
  function stop(){
    generation++;
    for(const {players} of clips.values())for(const a of players)a.pause();
  }
  function evict(keys){
    for(const key of keys){
      const clip=clips.get(key);
      if(!clip)continue;
      clips.delete(key);
      for(const a of clip.players){a.pause();a.removeAttribute('src');a.load();}
      if(clip.objectUrl)win.URL.revokeObjectURL(clip.objectUrl);
    }
  }
  function dispose(){
    dead=true;stop();
    for(const {players,objectUrl} of clips.values()){
      for(const a of players){a.removeAttribute('src');a.load();}
      if(objectUrl)win.URL.revokeObjectURL(objectUrl);
    }
    clips.clear();
  }
  return {play,stop,evict,dispose,warm(keys){if(!dead)keys.forEach(ensure);}};
}

// Race and freestyle start on either side. Fetch those two splashes and the
// breaststroke pair alongside the arms, then queue the rest on dive().
const FIRST=['left1','right1','sweep','whip'];
const SWIM=[...FIRST,'exhale','muffleL','muffleR','dip','subdip','surface','air','left0','right0','left2','right2','air2','award','beat','jet','personal','coins','plip'];
const SWIM_SET=new Set(SWIM);
const REEF_SFX=['eddyL','eddyR','submerge','shellbell','humpback','breach'];
const REEF_SET=new Set(REEF_SFX);
const BATHS_SFX=['arc','swell'];
function audioBank(assets,win=window,context){
  // Relative mix is already in the assets so it survives fixed-volume mobile playback.
  const gains={sweep:.86,whip:.88,pour:.98,serve:.85,touch:.94,trade_wind:.93,shoal:.88,moonlit:.91,moonpath:.91,humpback:.94,submerge:.76,shellbell:.67,breach:.68,atrium:.73,rill:.48,lazuli:.88,hull:.72,ice:.7,spring:.79,abyss:.93,boreal:.88,ochre:.86,award:.86,relay:.77,arc:1,swell:.88,drizzle:.94,eaves:.81,jade:.82,sea:.9,dusk:.9,left0:.905,left1:.87,left2:.945,right0:.905,right1:.87,right2:.945,air:.9,air2:.82,tumble:.83,plant:.89,surge:.91,dip:.9,subdip:.72,muffleL:.93,muffleR:.93,eddyL:.92,eddyR:.92,exhale:.78,surface:.69,deep:.75};
  const beds={sunset:['sea','dusk'],rain:['drizzle','eaves','jade'],baths:['atrium','rill','lazuli'],station:['hull','abyss'],aurora:['ice','boreal'],canyon:['spring','ochre'],reef:['shoal','trade_wind'],tide:['moonlit','moonpath']};
  const reef=id=>id==='reef'||id==='tide';
  let stream=null;
  const mixer=createMixer(assets,win,context,{isExternalActive:()=>!!stream?.isActive()});
  const bank={},effects=mixer||samples(assets,win),loopKeys=['deep',...Object.values(beds).flat()];
  const songs=new Set(Object.values(beds).map(group=>group[group.length-1]));
  if(mixer){
    stream=createAudioStream(assets,win,mixer.context,{
      onFallback(key){
        if(!suspended&&!disposed&&wanted(key))mixer.loop(key,Math.min(1,gains[key]*(levels[key]||0)));
      },
      onActiveChange(){mixer.syncWatch();}
    });
  }
  const streamed=k=>!!(stream&&songs.has(k)&&stream.canStream(k));
  let submerged=0,ambient=false,music=false,suspended=false,room='sunset',travel=null,lastRoom=null,fade=0,sunPath=0,quiet=0,songCall=0;
  let swimWarmed=false,reefWarmed=false,bathsWarmed=false;
  const wanted=k=>(songs.has(k)?music:ambient)&&
    (k==='deep'?submerged>=.012:beds[room].includes(k)||(travel&&beds[travel].includes(k)));
  const levels={};
  const pending=new WeakMap(),blocked=new Set();
  let disposed=false;
  function track(key){
    if(bank[key])return bank[key];
    const a=new win.Audio();
    a.preload='auto';a.loop=true;a.src=assets.url(key);a.load();
    bank[key]=a;
    levelOf(key);
    return a;
  }
  function levelOf(key,previous){
    const a=bank[key],value=levels[key]||0;
    a.volume=Math.min(1,gains[key]*value);
    if(previous==null||(previous<.012)!==(value<.012))a.muted=value<.012;
  }
  function pauseLoop(a){
    if(a&&(pending.delete(a)||!a.paused))a.pause();
  }
  function releaseBankKey(key){
    const a=bank[key];
    if(!a)return;
    pauseLoop(a);
    blocked.delete(a);
    try{a.removeAttribute('src');a.load();}catch(_){}
    delete bank[key];
  }
  // Keep at most the active venue + one previous venue in fallback `<audio>` bank so dead
  // elements do not accumulate across venue visits, while quick day/night flips reuse elements.
  function pruneBank(){
    if(mixer)return;
    for(const key of Object.keys(bank)){
      if(key==='deep')continue;
      if(beds[room].includes(key))continue;
      if(travel&&beds[travel].includes(key))continue;
      if(lastRoom&&beds[lastRoom].includes(key))continue;
      releaseBankKey(key);
    }
  }
  function evictVenueSfx(){
    if(reefWarmed&&!reef(room)&&!reef(travel)){
      reefWarmed=false;
      effects.evict(REEF_SFX);
    }
    if(bathsWarmed&&room!=='baths'&&travel!=='baths'){
      bathsWarmed=false;
      effects.evict(BATHS_SFX);
    }
  }
  function warmSwimSfx(){
    if(!ambient||disposed)return;
    if(!swimWarmed){swimWarmed=true;effects.warm(SWIM);}
    if(reef(room)&&!reefWarmed){reefWarmed=true;effects.warm(REEF_SFX);}
  }
  function syncLoop(key){
    if(stream&&songs.has(key)){
      if(suspended||disposed||!wanted(key)){
        const release=!wanted(key);
        stream.pause(key,release);
        mixer.pauseLoop(key,release);
        return;
      }
      const vol=Math.min(1,gains[key]*(levels[key]||0));
      if(stream.canStream(key)&&stream.loop(key,vol)){
        mixer.pauseLoop(key,true);
        return;
      }
      mixer.loop(key,vol);
      return;
    }
    if(mixer){
      if(suspended||disposed||!wanted(key))mixer.pauseLoop(key,key!=='deep'&&!wanted(key));
      else mixer.loop(key,Math.min(1,gains[key]*(levels[key]||0)));
      return;
    }
    if(suspended||disposed||!wanted(key)){pauseLoop(bank[key]);return;}
    const a=track(key);
    if(!a.paused||pending.has(a)||blocked.has(a))return;
    // WebKit can require a gesture for each audio element. A rejected start
    // must not become a new play() promise on every simulation step.
    let task;
    try{task=a.play();}catch(e){
      if(e.name==='NotAllowedError')blocked.add(a);
      return;
    }
    if(!task)return;
    pending.set(a,task);
    function finish(error){
      if(pending.get(a)!==task)return; // Paused or replaced in the meantime.
      pending.delete(a);
      if(error?.name==='NotAllowedError')blocked.add(a);
    }
    task.then(()=>finish(),finish);
  }
  function depth(mix,glint=0,stillness=0,whale=0){
    if(mix===submerged&&glint===sunPath&&stillness===quiet&&whale===songCall)return;
    const crossing=(mix>=.012)!==(submerged>=.012);
    submerged=mix;sunPath=glint;quiet=stillness;songCall=whale;
    applyMix();
    if(crossing)syncLoop('deep');
  }
  function applyMix(){
    const mix=submerged,glint=sunPath,stillness=quiet,whale=songCall;
    const weight=id=>room===id?1-fade:travel===id?fade:0;
    const garden=weight('rain'),baths=weight('baths'),sea=weight('sunset');
    const air=1-.99*mix,day=weight('reef'),night=weight('tide'),island=day+night;
    function gain(key,level){
      const previous=levels[key];
      if(previous===level)return;
      levels[key]=level;
      const scaled=Math.min(1,gains[key]*level);
      if(streamed(key))stream.level(key,scaled);
      else if(mixer)mixer.level(key,scaled);
      else if(bank[key])levelOf(key,previous);
    }
    // Let the long call rise through the water, then bring the score back gradually.
    const score=(1-.19*mix)*(1-.46*whale);
    gain('shoal',(1-mix)*day);
    gain('trade_wind',score*day);
    gain('moonlit',(1-mix)*night);
    gain('moonpath',score*night);
    gain('sea',air*(1+.11*glint)*sea);
    gain('deep',mix*(1-island*(.35+.28*whale)));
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
    if(mixer&&ambient){
      if(!swimWarmed&&SWIM_SET.has(key))warmSwimSfx();
      if(REEF_SET.has(key))reefWarmed=true;
    }
    if(room==='baths'&&ambient&&(key==='surface'||key==='dip')){
      bathsWarmed=true;
      play(key==='surface'?'arc':'swell',factor*1.27,rate);
    }
    return effects.play(key,Math.min(1,(gains[key]??1)*factor),rate);
  }
  function applyLayers(water,song,venue,fromUser){
    const sameState=water===ambient&&song===music&&venue===room;
    if(venue!==room){
      lastRoom=room;
      travel=ambient||music?room:null;
      fade=travel?1:0;room=venue;
      // A day/night switch in the guide should not bring a submerged player up for air.
      if(!reef(room)||!reef(travel))submerged=sunPath=quiet=songCall=0;
      evictVenueSfx();
      pruneBank();
    }
    const enteringWater=!ambient&&water;
    ambient=water;music=song;
    if(mixer){
      // Gallery open warms only the 4 tiny FIRST stroke clips (also warmed by warmStart());
      // defer the remaining 18 SWIM SFX & 6 REEF_SFX until dive()/startRound().
      if(enteringWater)effects.warm(FIRST);
      if(fromUser&&water&&sameState)warmSwimSfx();
    }else{
      if(enteringWater)effects.warm(SWIM);
      if(water&&reef(room)){reefWarmed=true;effects.warm(REEF_SFX);}
    }
    applyMix();
    for(const key of loopKeys)syncLoop(key);
    if(!water)effects.stop();
  }
  function layers(water,song,venue=room){
    applyLayers(water,song,venue,true);
  }
  function step(dt){
    if(!travel||suspended)return;
    fade=Math.max(0,fade-dt/.52);
    applyMix();
    if(fade===0){
      const previous=travel;
      travel=null;
      for(const key of beds[previous])syncLoop(key);
      evictVenueSfx();
      pruneBank();
    }
  }
  function pause(){
    suspended=true;effects.stop();
    stream?.pauseAll(false);
    if(mixer)for(const key of loopKeys)mixer.pauseLoop(key);
    for(const a of Object.values(bank))pauseLoop(a);
  }
  function stop(){
    effects.stop();ambient=music=false;travel=null;lastRoom=null;fade=submerged=sunPath=quiet=songCall=0;
    stream?.pauseAll(true);
    if(mixer)for(const key of loopKeys)mixer.pauseLoop(key,true);
    for(const key of Object.keys(bank))releaseBankKey(key);
  }
  function resume(){
    if(!disposed){
      suspended=false;
      mixer?.unlock();
      stream?.unlock();
      applyLayers(ambient,music,room,false);
    }
  }
  function unlock(){
    if(suspended||disposed)return;
    mixer?.unlock();
    stream?.unlock();
    blocked.clear();
    for(const key of loopKeys)if(wanted(key))syncLoop(key);
  }
  function dispose(){
    disposed=true;stop();
    stream?.dispose();
    effects.dispose();
    for(const key of Object.keys(bank))releaseBankKey(key);
  }
  return {play,layers,stop,pause,resume,unlock,dispose,depth,step,warm:effects.warm,warmStart:()=>effects.warm(FIRST)};
}
module.exports={audioBank};
