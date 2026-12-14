'use strict';
// One pressure cycle, independent of which side the finger lands on.
// A short tap completes the whole stroke. Release at the end of the catch
// for a stronger kick after the hands have cleared the face.
const {gate,pulse,atWall,canPull}=require('./turn.js');
const CYCLE=1.64,READY=1.28,BEAT=.62,GOOD=.2,PERFECT=.1,DRIVE=.84;
function catchWater(s,id,emit,track,drag){
  const b=s.scull,interval=s.time-b.at;
  if(atWall(s))return false;
  // Preload one deliberate swipe while the legs are driving, or while pushing off the wall.
  if(!canPull(s)||interval<READY){
    if(s.mode==='turn'||drag&&interval>=DRIVE)b.next??={id};
    return false;
  }
  b.next=null;
  if(s.mode==='turn')s.entry.pullAt??=s.turn;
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
  if(b.next?.id===id)b.next=up?{id:null}:null;
  if(b.holding!==id)return;
  b.holding=null;
  if(!up||b.kicked)return;
  const gap=Math.abs(s.time-b.at-BEAT);
  b.grade=gap<=PERFECT?2:gap<=GOOD?1:0;
  if(b.grade)b.cue={kind:'glide',at:s.time,grade:b.grade};
}
function step(s,emit,track){
  const b=s.scull,age=s.time-b.at,p=s.pace;
  if(!canPull(s)){
    b.holding=null;b.kicked=true;b.cue=null;s.chain=0;p.spm=0;
  }
  if(age>=2.8){s.chain=0;p.spm=0;p.rhythm=0;}
  const t=canPull(s)?Math.min(age/CYCLE,1):1;
  for(const a of s.arms){a.phase=t;a.active=t<1;a.power=.88+.14*b.grade;}
  // Out-sweep, in-sweep and arm extension precede the much stronger leg impulse.
  if(!b.kicked&&age>=DRIVE){
    b.kicked=true;b.holding=null;
    p.rhythm=b.grade?Math.min(1,p.rhythm+b.grade/6):Math.max(0,p.rhythm-1/6);
    if(b.grade===2)track('glide');
    emit('whip',.7+.12*b.grade,.96+.04*b.grade);
    const depth=s.depth||0;
    if(depth<.32){
      const k=1-depth,sx=s.x||0;
      for(const side of [-1,1])s.water.impulse(sx+side*.29,s.z+s.heading*1.18,.21,.011*k,.13*k,side*.43,s.heading);
    }
  }
  b.step=t<.37?1:t<.55?2:t<.75?3:0;
  return 3.49*pulse((t-.062)/.354)+(5.36+1.98*b.grade)*pulse((age-DRIVE)/.4);
}
function breath(s,out={}){
  const age=s.time-s.scull.at;
  out.lift=gate(.12,.49,age)*(1-gate(.58,.94,age));
  out.glide=gate(.65,1.07,age)*(1-gate(1.63,2.34,age));
  return out;
}
function aim(s){
  const b=s.scull,age=s.time-b.at;
  if(b.holding==null||age<.09||!canPull(s))return null;
  const gap=BEAT-age;
  return {side:0,label:'松手',ready:Math.abs(gap)<=GOOD,perfect:Math.abs(gap)<=PERFECT,scale:1+gap*1.42,stroke:true};
}
module.exports={catchWater,release,step,breath,aim};
