'use strict';
const assert=require('node:assert/strict');
const {audioBank}=require('../src/platform/sound.js');
const next=()=>new Promise(r=>setImmediate(r));
async function underwaterPlayback(){
  const tracks={},denied=Object.assign(Error('needs a gesture'),{name:'NotAllowedError'});
  let start=()=>Promise.reject(denied);
  class Audio{
    constructor(){this.paused=true;this.starts=this.pauses=this.volumes=this.mutes=0;}
    load(){if(this.src)tracks[this.src]=this;}
    set volume(v){this.volumes++;this.gain=v;}
    set muted(v){this.mutes++;this.silent=v;}
    play(){
      this.starts++;
      if(this.src==='deep'&&start)return start();
      this.paused=false;
      return Promise.resolve();
    }
    pause(){this.pauses++;this.paused=true;}
    removeAttribute(key){this[key]='';}
  }
  const bank=audioBank({url:key=>key,blob:()=>new Promise(()=>{})},{Audio});
  bank.layers(true,true);
  bank.depth(1);await next();
  const deep=tracks.deep;
  // Ten seconds underwater. Even the changing sunlight must not restart deep.
  for(let i=0;i<600;i++)bank.depth(1,i%2);
  bank.layers(true,true);
  assert.deepEqual([deep.starts,deep.volumes,deep.mutes],[1,1,1]);
  assert(deep.paused);
  start=null;
  bank.unlock();bank.unlock();await next();
  assert.equal(deep.starts,2);
  assert(!deep.paused&&!deep.silent&&deep.gain>0);
  bank.depth(.5);
  assert.equal(deep.gain,.375);
  assert.equal(deep.mutes,1);
  for(let i=0;i<600;i++)bank.depth(0);
  bank.unlock();
  assert.deepEqual([deep.starts,deep.pauses,deep.volumes,deep.mutes],[2,1,3,2]);

  // Do not issue duplicate requests while a start is pending. Its rejection
  // after surfacing must not lock a subsequent, successful dive.
  let reject;
  start=()=>new Promise((_,no)=>reject=no);
  bank.depth(1);bank.unlock();bank.layers(true,true);
  assert.equal(deep.starts,3);
  bank.depth(0);
  assert.equal(deep.pauses,2);
  start=null;bank.depth(1);
  reject(denied);await next();
  bank.pause();bank.unlock();assert(deep.paused);
  bank.resume();assert(!deep.paused&&!deep.silent);
  bank.layers(false,true);bank.unlock();assert(deep.paused);
  bank.layers(true,true);assert(!deep.paused);
  bank.dispose();
}
async function verify(){
  // A late play() from before backgrounding must not silence the resumed deck.
  const pendingStarts=[];
  class Track{
    play(){this.paused=false;return new Promise(resolve=>pendingStarts.push(resolve));}
    pause(){this.paused=true;}
  }
  const stream=require('../src/platform/audio-stream.js').createAudioStream({url:k=>k},{Audio:Track});
  stream.loop('bgm',.5);stream.pauseAll();stream.loop('bgm',.5);
  assert.equal(pendingStarts.length,2);
  for(const resolve of pendingStarts){resolve();await next();assert(stream.isActive());}
  stream.dispose();
  await require('./mixer.cjs')();
  await underwaterPlayback();
  const sounds=[],removed=[],loads={},pending={};
  class Audio{
    constructor(){this.preservesPitch=true;this.paused=true;this.count=0;this.readyState=0;sounds.push(this);}
    load(){this.readyState=4;}
    play(){this.count++;this.paused=false;return Promise.resolve();}
    pause(){this.paused=true;}
    removeAttribute(id){this[id]='';}
  }
  const win={Audio,URL:{createObjectURL:blob=>'blob:'+blob.key,revokeObjectURL:url=>removed.push(url)}};
  const assets={url:key=>key+'.mp3',blob(key){
    loads[key]=(loads[key]||0)+1;
    return new Promise((resolve,reject)=>{pending[key]=ready=>ready?resolve({key,type:'audio/mpeg'}):reject(Error('local protocol'));});
  }};
  const bank=audioBank(assets,win),voices=url=>sounds.filter(a=>a.src===url);
  bank.layers(false,false);
  assert.deepEqual(loads,{});
  bank.warmStart();
  assert.deepEqual(loads,{left1:1,right1:1,sweep:1,whip:1});
  assert.equal(sounds.length,0);
  bank.warm(['left0','left0','dip']);bank.layers(true,true,'sunset');
  assert.equal(loads.left1,1);assert.equal(loads.dip,1);assert.equal(loads.muffleR,1);
  assert.equal(loads.left0,1);
  bank.play('left0');bank.play('left0');
  pending.left0(true);await next();
  assert(voices('blob:left0').length===2&&voices('blob:left0').every(a=>!a.paused));
  bank.play('dip');
  bank.pause();pending.dip(true);await next();
  assert(sounds.every(a=>a.paused));
  bank.layers(true,true,'rain');bank.unlock();assert(sounds.every(a=>a.paused));
  bank.resume();bank.step(.55);
  assert(voices('jade.mp3')[0].count===1&&voices('sea.mp3')[0].paused&&voices('blob:dip')[0].count===0);
  assert.equal(voices('deep.mp3').length,0,'deep.mp3 stays lazy while dry');
  bank.depth(1);
  assert(voices('deep.mp3')[0].volume>voices('drizzle.mp3')[0].volume&&voices('drizzle.mp3')[0].muted);
  const cancel=bank.play('pour');cancel();pending.pour(true);await next();
  assert.equal(voices('blob:pour')[0].count,0);
  const stop=bank.play('pour',.85);
  assert(!voices('blob:pour')[0].paused);stop();
  assert(voices('blob:pour')[0].paused);
  bank.play('left0');assert.equal(loads.left0,1);
  bank.play('touch');pending.touch(false);await next();
  assert.equal(voices('touch.mp3')[0].count,1);
  bank.layers(true,true,'reef');bank.step(.65);bank.depth(1);
  const music=voices('trade_wind.mp3')[0],water=voices('deep.mp3')[0];
  const base=music.volume,under=water.volume;
  assert(voices('shoal.mp3')[0].muted&&under>0);
  bank.depth(1,0,0,1);
  assert(music.volume<base*.6&&water.volume<under*.65);
  bank.pause();bank.resume();assert(music.volume<base*.6);
  bank.depth(1);assert.equal(music.volume,base);
  assert.equal(voices('moonpath.mp3').length,0);
  bank.layers(true,true,'tide');bank.step(.23);
  const waves=voices('moonlit.mp3')[0],piano=voices('moonpath.mp3')[0];
  assert(waves.muted&&music.volume>0&&piano.volume>0&&water.volume===under);
  bank.step(.36);assert(music.paused&&voices('shoal.mp3')[0].paused);
  bank.depth(0);
  assert(!waves.muted&&!waves.paused&&piano.volume>0);
  bank.layers(true,false);assert(piano.paused&&!waves.paused);
  bank.layers(true,true,'reef');bank.step(.57);
  assert(waves.paused&&piano.paused&&!music.paused&&!voices('shoal.mp3')[0].paused);
  bank.play('eddyL',.5,.93);
  pending.eddyL(true);await next();
  assert.equal(voices('blob:eddyL')[0].preservesPitch,false);
  bank.layers(false,false);assert(sounds.every(a=>a.paused));
  bank.warm(['late']);bank.dispose();pending.late(true);await next();
  assert.deepEqual(removed.sort(),['blob:dip','blob:eddyL','blob:left0','blob:pour']);
  assert(sounds.every(a=>a.paused&&!a.src));
  console.log('Verified effect overlap, single-fetch playback, blocked and pending loop recovery, delayed loads and cleanup');
}
module.exports=verify;
if(require.main===module)verify().catch(e=>{console.error(e);process.exitCode=1;});
