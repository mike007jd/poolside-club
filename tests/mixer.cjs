'use strict';
const assert=require('node:assert/strict');
const {mock}=require('node:test');
const {audioBank}=require('../src/platform/sound.js');
const next=()=>new Promise(resolve=>setImmediate(resolve));

// Follow each voice to the output so a disconnected or muted source cannot
// accidentally pass the playback checks. Automation uses its target gain here.
function audioHost(){
  const sources=[],contexts=[],pending=new Map(),requests=[];
  const assets={async bytes(key){
    requests.push(key);
    await pending.get(key);
    return new TextEncoder().encode(key);
  }};
  function delay(key){
    let release;
    pending.set(key,new Promise(resolve=>release=resolve));
    return ()=>{pending.delete(key);release();};
  }
  class Node{
    connect(node){this.output=node;return node;}
    disconnect(){this.output=null;}
  }
  class AudioContext{
    constructor(){this.destination={};this.currentTime=0;this.state='suspended';contexts.push(this);}
    async resume(){this.state='running';}
    async suspend(){this.state='suspended';}
    async close(){this.state='closed';}
    async decodeAudioData(data){
      assert(data instanceof ArrayBuffer);
      return {key:new TextDecoder().decode(data),duration:4};
    }
    createGain(){
      const node=new Node();
      node.gain={value:1,setTargetAtTime(value){this.value=value;}};
      return node;
    }
    createBufferSource(){
      const node=new Node();
      node.context=this;node.playbackRate={value:1};
      node.start=(when=0,offset=0)=>{
        assert(!node.started,'buffer sources are single-use');
        assert(node.buffer);
        node.started=true;node.key=node.buffer.key;node.offset=offset;
        sources.push(node);
      };
      node.stop=()=>{
        if(node.ended)return;
        node.ended=true;
        queueMicrotask(()=>node.onended?.());
      };
      return node;
    }
  }
  function volume(source){
    if(source.ended||source.context.state!=='running')return 0;
    let level=1;
    for(let n=source.output;n;n=n.output){
      if(n===source.context.destination)return level;
      if(n.gain)level*=n.gain.value;
    }
    return 0;
  }
  const audible=key=>sources.filter(s=>s.key===key&&volume(s)>0);
  const gain=key=>audible(key).reduce((sum,s)=>sum+volume(s),0);
  return {bank:audioBank(assets,{AudioContext}),contexts,sources,requests,delay,audible,gain,volume};
}

async function gestureUnlock(){
  const {bank,contexts,audible}=audioHost();
  bank.layers(true,true,'sunset');await next();
  const ctx=contexts[0],resume=ctx.resume;
  // A touch can dispatch several events. Only the later one may qualify
  // for playback, and the synthesized click must not double the loops.
  ctx.resume=async()=>{throw Object.assign(Error('gesture required'),{name:'NotAllowedError'});};
  bank.unlock();await next();
  assert.equal(audible('sea').length,0);
  ctx.resume=resume;
  bank.unlock();bank.unlock();await next();
  assert.equal(audible('sea').length,1);
  assert.equal(audible('dusk').length,1);
  bank.dispose();
}

async function verify(){
  await gestureUnlock();
  const {bank,contexts,sources,requests,delay,audible,gain,volume}=audioHost();
  bank.play('plip');await next();
  bank.unlock();
  const splash=delay('left0');
  bank.layers(true,true,'sunset');
  await next();
  assert(!sources.some(s=>s.key==='plip'),'suspended one-shots must not queue for unlock');
  assert.equal(contexts.length,1);
  assert(gain('sea')>0&&gain('dusk')>0);
  assert(audible('sea')[0].loop&&audible('dusk')[0].loop);

  const cancel=bank.play('left0',.5,.93);
  bank.play('left0');
  splash();await next();
  assert.equal(requests.filter(key=>key==='left0').length,1);
  assert.equal(audible('left0').length,2);
  assert(audible('left0').some(s=>Math.abs(s.playbackRate.value-.93)<.001));
  cancel();await next();
  assert.equal(audible('left0').length,1);

  const afterPause=delay('pour');
  bank.play('pour');
  contexts[0].currentTime=5.25;
  bank.pause();bank.unlock();
  await next();
  assert(!sources.some(volume));
  bank.resume();afterPause();await next();
  assert(!sources.some(s=>s.key==='pour'));
  assert.equal(audible('left0').length,0,'old splashes must not resume');
  assert.equal(audible('sea').length,1);
  assert.equal(audible('dusk').length,1);
  assert.equal(audible('dusk')[0].offset,1.25,'resume inside the four-second loop');
  assert.equal(requests.filter(key=>key==='dusk').length,1);

  bank.layers(true,true,'rain');await next();
  bank.step(.26);
  assert(gain('sea')>0&&gain('drizzle')>0);
  bank.step(.5);
  assert(!gain('sea')&&!gain('dusk')&&gain('jade')>0);
  bank.layers(true,false);await next();
  assert(!gain('jade')&&gain('drizzle')>0);
  bank.depth(1);await next();
  assert(gain('deep')>gain('drizzle')&&gain('deep')>0);
  bank.depth(0);
  assert(!gain('deep')&&gain('drizzle')>0);

  let time=1000;
  const clock=mock.method(performance,'now',()=>time);
  try{
    const late=delay('touch');
    bank.play('touch');
    time+=500;
    late();await next();
  }finally{clock.mock.restore();}
  assert(!sources.some(s=>s.key==='touch'),'late download must not replay a stale effect');
  bank.play('touch');await next();
  assert(gain('touch')>0,'a fresh trigger still works');

  const departed=delay('moonpath');
  bank.layers(true,true,'tide');await next();
  bank.step(.6);
  assert(gain('moonlit')>0);
  bank.stop();departed();await next();
  assert(!sources.some(volume),'leaving must silence loops and pending music');
  assert(!sources.some(s=>s.key==='moonpath'));
  bank.layers(true,true,'sunset');await next();
  assert(gain('dusk')>0&&audible('dusk')[0].offset===0);

  const afterClose=delay('serve');
  bank.play('serve');await next();
  const before=sources.length;
  bank.dispose();afterClose();await next();
  assert.equal(sources.length,before);
  assert(contexts.length&&contexts.every(c=>c.state==='closed'));
  assert(!sources.some(volume));
  console.log('Verified Web Audio overlap, cancellation, stale effects, pause, venue mix, underwater gain and cleanup');
}
module.exports=verify;
if(require.main===module)verify().catch(e=>{console.error(e);process.exitCode=1;});
