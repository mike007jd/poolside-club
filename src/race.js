'use strict';
// The clock starts on the first stroke. Every swimmer gets the same course for the Beijing day.
// Positions are measured along the swim, including the return lengths and laps of the lake.
const {VENUES,venue}=require('./venues.js');
const {hash}=require('./meta/calendar.js');
const {dock,kick}=require('./swim-state.js');
const MAX_SPEED=3.3,DAY_SECONDS=60,HIT=1.18,CENTER=.43,STEP=5;
const MIN_RACE_METRES=10,MAX_DAILY_SCORE=10000;
const EVENTS=[
  {id:'daily',name:'追光 60 秒',unit:'分',rule:'光圈合拢时，划同侧的手'},
  {id:'sprint',name:'落日湾 50 米',venue:'sunset',unit:'秒',meters:50,targets:[50000,32500,26100],rule:'交替长划，转身时点一下蹬壁'},
  {id:'lake',name:'环湖 100 米',venue:'aurora',unit:'秒',meters:100,targets:[100000,58000,46000],rule:'前段稳住节奏，最后 20 米冲刺'}
];
// Short pools leave less time between flips to collect lights.
const GOLD={sunset:3200,rain:2650,baths:3300,station:3500,aurora:3800,canyon:3400,reef:3800};
const MEDALS=['完赛','铜牌','银牌','金牌'];
const BOARDS=[
  ['daily','今日挑战','分','daily'],['week','本周里程','米','weekly'],['sprint','落日湾50米','秒'],['lake','环湖100米','秒'],['chain','最长连划','划'],
  ['turnover','今日营业额','金币','daily','接待、调饮和订单收入，赞助金不计入'],
  ['praise','本周好评','赞','weekly','团课好评更多，完美调饮可得 2 赞']
].map(([id,title,unit,period='always',business])=>({id,title,unit,period,business,time:unit==='秒'}));
function course(id,day){
  const event=EVENTS.find(e=>e.id===id);
  if(!event)return null;
  // Rotate all venues before returning to the same one.
  if(event.venue)return {...event,day};
  const n=VENUES.length,venue=VENUES[(day%n+n)%n].id,gold=GOLD[venue];
  return {...event,day,venue,targets:[Math.round(gold/300)*100,Math.round(gold/150)*100,gold]};
}
const better=(id,score,best)=>score>0&&(!best||(id==='daily'?score>best:score<best));
function medal(event,score){
  return score>0?event.targets.filter(t=>event.meters?score<=t:score>=t).length:0;
}
function scoreText(id,value){
  if(!value)return '—';
  return id==='sprint'||id==='lake'?(value/1000).toFixed(3):String(value);
}
// A shared goal is a pace reference only. It can never enter the player's record, rewards or score.
function targetFor(id,score,day,rank=0){
  const event=EVENTS.find(e=>e.id===id);
  if(!event||!Number.isSafeInteger(score)||score<=0||score>9999999)return null;
  if(id==='daily'){
    if(!Number.isSafeInteger(day)||score<MIN_RACE_METRES*10||score>MAX_DAILY_SCORE)return null;
  }else if(score*MAX_SPEED<event.meters*1000)return null;
  return {id,score,day,rank,label:rank?'追第 '+rank+' 名':'泳友目标',value:scoreText(id,score)+' '+event.unit};
}
function medalTarget(event,tier){
  if(!event||!Number.isInteger(tier)||tier<1||tier>3)return null;
  const ref=targetFor(event.id,event.targets[tier-1],event.day);
  return ref?{...ref,tier,label:MEDALS[tier]+'目标'}:null;
}
function activeTarget(target,id,day){
  return target?.id===id&&(id!=='daily'||target.day===day)?target:null;
}
function lights(day,v){
  // First glint always on the left. Keep marks clear of both wall animations.
  const marks=[],n=Math.floor((v.length-3)/5);
  for(let lap=0;lap*v.length<=DAY_SECONDS*MAX_SPEED;lap++){
    for(let i=0;i<n;i++){
      const seed=hash('light',day,lap,i);
      const position=4.7+i*(v.length-8)/(n-1)+((seed%101)-50)*.007;
      const side=marks.length===0?-1:seed&128?1:-1;
      marks.push({at:lap*v.length+position,side});
    }
  }
  return marks;
}
// Ignore a damaged local record before it becomes a pace light or a public score.
// Split times are rounded to milliseconds, so their differences can round down.
function validRecord(event,{score,splits}=event){
  if(!Number.isSafeInteger(score)||score<=0)return false;
  if(event.id==='daily')return score>=MIN_RACE_METRES*10&&score<=MAX_DAILY_SCORE;
  const minimum=Math.floor(STEP*1000/MAX_SPEED);
  if(!Array.isArray(splits)||splits.length!==event.meters/STEP||splits[splits.length-1]!==score)return false;
  for(let i=0;i<splits.length;i++){
    if(!Number.isSafeInteger(splits[i])||splits[i]-(splits[i-1]||0)<minimum)return false;
  }
  return true;
}
function begin(event,record={}){
  const daily=event.id==='daily',best=validRecord(event,record)?record.score:0;
  return {...event,score:0,elapsed:0,best,ghost:!daily&&best?record.splits:[],splits:[],delta:null,
    marks:daily?lights(event.day,venue(event.venue)):[],next:0,bonus:0,hits:0,perfect:0,combo:0,maxCombo:0,
    form:{strong:0,rushed:0,winded:0,kick:-1},lastSide:0,lastPull:-1,kicks:0,cue:null,done:false};
}
function collect(s,side){
  const r=s.race,mark=r?.marks[r.next];
  if(!mark||r.done||side!==mark.side)return;
  const error=Math.abs(s.distance-mark.at);
  if(error>HIT)return;
  const perfect=error<=CENTER;
  r.next++;r.hits++;r.combo++;
  if(perfect)r.perfect++;
  r.maxCombo=Math.max(r.maxCombo,r.combo);
  const points=(perfect?100:55)+5*Math.min(10,r.combo-1);
  r.bonus+=points;
  r.cue={kind:'hit',at:s.time,side,position:mark.at,points,perfect,combo:r.combo};
  return r.cue;
}
// A flip still works hands-free. One tap before the push can give the glide extra speed.
function canKick(s){
  return s.mode==='turn'&&s.turn<kick&&!(s.race?.meters&&s.entry.number*s.venue.length>=s.race.meters);
}
function push(s){
  if(!canKick(s)||s.turn<.38||s.entry.tap)return null;
  const delta=Math.abs(s.turn-dock);
  const grade=delta<=.145?2:delta<=.36?1:0;
  const tap=s.entry.tap={kind:'kick',at:s.time,grade};
  const r=s.race;
  if(r){
    r.form.kick=grade;
    if(grade)r.kicks++;
    if(r.id==='daily')r.bonus+=tap.points=grade*40;
    r.cue=tap;
  }
  return tap;
}
// Only the player's personal best has recorded splits. Medal and shared
// targets get an even pace. Neither source affects physics or scoring.
function ghostDistance(r){
  if(!r.meters)return 0;
  const ms=r.elapsed*1000;
  if(r.target)return Math.min(r.meters,r.meters*ms/r.target.score);
  if(!r.ghost.length)return 0;
  let i=0;
  while(i<r.ghost.length&&!(r.ghost[i]>ms))i++;
  if(i===r.ghost.length)return r.meters;
  const start=r.ghost[i-1]||0;
  return (i+(ms-start)/Math.max(1,r.ghost[i]-start))*STEP;
}
function tick(s,previous,dt){
  const r=s.race;
  if(!r||r.done||s.started<0)return;
  const elapsed=s.time-s.started;
  if(r.id==='daily'){
    const mark=r.marks[r.next];
    if(mark&&s.distance>mark.at+HIT){
      r.combo=0;r.next++;
      r.cue={kind:'miss',at:s.time,side:mark.side};
    }
    r.done=elapsed>=DAY_SECONDS-1e-8;
    r.elapsed=r.done?DAY_SECONDS:elapsed;
    r.score=Math.floor(s.distance*10+1e-6)+r.bonus;
  }else{
    // Interpolate each 5 m crossing. Local PB splits are used as a ghost on subsequent runs.
    let next=(r.splits.length+1)*STEP;
    while(next<=r.meters&&s.distance>=next&&s.distance>previous){
      // The final step is clamped to the finish line. Recover the unused fraction before rounding.
      const travelled=next===r.meters?Math.max(s.distance-previous,s.speed*dt):s.distance-previous;
      const fraction=Math.max(0,1-(next-previous)/travelled);
      const time=Math.round((elapsed-dt*fraction)*1000);
      const ghost=r.target?Math.round(next*r.target.score/r.meters):r.ghost[r.splits.length];
      r.delta=ghost?time-ghost:null;
      r.splits.push(time);next+=STEP;
    }
    r.done=s.distance>=r.meters;
    r.elapsed=r.done?r.splits[r.splits.length-1]/1000:elapsed;
    r.ghostMeters=ghostDistance(r);
    r.score=r.done?r.splits[r.splits.length-1]:Math.round(r.elapsed*1000);
  }
}
module.exports={MAX_SPEED,MIN_RACE_METRES,validRecord,EVENTS,BOARDS,MEDALS,DAY_SECONDS,HIT,CENTER,course,targetFor,medalTarget,ghostDistance,activeTarget,better,medal,scoreText,begin,collect,canKick,push,tick};
