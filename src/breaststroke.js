'use strict';
// One pressure cycle, independent of which side the finger lands on.
// A short tap completes the whole stroke. Release at the end of the catch
// for a stronger kick after the hands have cleared the face.
const {gate}=require('./turn.js');
const CYCLE=1.64,READY=1.28,BEAT=.62,GOOD=.2,PERFECT=.1,DRIVE=.84;
const pulse=u=>u>0&&u<1?Math.sin(Math.PI*u)**2:0;
const make=()=>({at:-10,holding:null,grade:0,kicked:true,step:0,cue:null});
function catchWater(s,id,emit,track){
  const b=s.scull,interval=s.time-b.at;
  if(interval<READY||!s.venue.loop&&s.advance>s.venue.length-1.04)return false;
  s.chain=interval<2.8?s.chain+1:1;
  s.pace.spm=s.chain>1?60/interval:0;
  b.at=s.time;b.grade=0;b.holding=id;b.kicked=false;b.cue=null;
  for(const a of s.arms){
    a.active=true;a.phase=0;a.entered=false;a.queued=0;a.power=.88;a.serial++;
  }
  // Each pull counts once. The leaderboard measures alternating arms only.
  track('stroke',{hand:'both',alternating:false,chain:0,interval});
  emit(s.wet?'muffleL':'sweep',.86);
  return true;
}
function release(s,id,up){
  const b=s.scull;
  if(b.holding!==id)return;
  b.holding=null;
  if(!up||b.kicked)return;
  const gap=Math.abs(s.time-b.at-BEAT);
  b.grade=gap<=PERFECT?2:gap<=GOOD?1:0;
  if(b.grade)b.cue={kind:'glide',at:s.time,grade:b.grade};
}
function step(s,emit,track){
  const b=s.scull,age=s.time-b.at,p=s.pace;
  if(s.mode==='turn'){
    b.holding=null;b.kicked=true;b.cue=null;s.chain=0;p.spm=0;
  }
  if(age>=2.8){s.chain=0;p.spm=0;p.rhythm=0;}
  const t=s.mode==='turn'?1:Math.min(age/CYCLE,1);
  for(const a of s.arms){a.phase=t;a.active=t<1;a.power=.88+.14*b.grade;}
  // Out-sweep, in-sweep and arm extension precede the much stronger leg impulse.
  if(!b.kicked&&age>=DRIVE){
    b.kicked=true;b.holding=null;
    p.rhythm=b.grade?Math.min(1,p.rhythm+b.grade/6):Math.max(0,p.rhythm-1/6);
    if(b.grade===2)track('glide');
    emit('whip',.7+.12*b.grade,.96+.04*b.grade);
    for(const side of [-1,1])s.water.impulse(side*.29,s.z+s.heading*1.18,.21,.011,.13,side*.43,s.heading);
  }
  b.step=t<.37?1:t<.55?2:t<.75?3:0;
  return 3.49*pulse((t-.062)/.354)+(5.36+1.98*b.grade)*pulse((age-DRIVE)/.4);
}
function breath(s){
  const age=s.time-s.scull.at;
  const lift=gate(.12,.49,age)*(1-gate(.58,.94,age));
  const glide=gate(.65,1.07,age)*(1-gate(1.63,2.34,age));
  return {lift,glide};
}
function aim(s){
  const b=s.scull,age=s.time-b.at;
  if(b.holding==null||age<.09||s.mode!=='swim')return null;
  const gap=BEAT-age;
  return {side:0,label:'松手',ready:Math.abs(gap)<=GOOD,perfect:Math.abs(gap)<=PERFECT,scale:1+gap*1.42,stroke:true};
}
module.exports={make,catchWater,release,step,breath,aim};
