'use strict';
const {canKick,DAY_SECONDS,CENTER,HIT}=require('../race.js');
const {dock,canPull}=require('../turn.js');
const {aim}=require('../breaststroke.js');
function marker(s){
  if(s.race?.done)return null;
  if(canKick(s)&&!s.entry.tap&&s.turn>=.22){
    const gap=dock-s.turn;
    return {side:0,label:s.keyboard?'按 W':'蹬壁',ready:Math.abs(gap)<=.36,perfect:Math.abs(gap)<=.145,scale:Math.max(.75,1+gap*.88)};
  }
  if(s.scull)return aim(s);
  const r=s.race,mark=r?.marks[r.next];
  if(!mark||!canPull(s))return null;
  const gap=mark.at-s.distance;
  if(gap>4.35)return null;
  const label=s.keyboard?(mark.side<0?'A':'D'):(mark.side<0?'左':'右');
  return {side:mark.side,label,ready:Math.abs(gap)<=HIT,perfect:Math.abs(gap)<=CENTER,
    scale:Math.max(.76,1+gap*.28)};
}
function feedback(s){
  const glide=s.scull?.cue;
  if(glide&&s.mode==='swim'&&s.time-glide.at<.69)
    return {text:glide.grade===2?'完美蹬腿':'顺势滑行',at:glide.at,perfect:glide.grade===2,stroke:true};
  const cue=s.race?.cue||s.entry?.tap;
  if(!cue||s.time-cue.at>1.05)return null;
  const text=cue.kind==='miss'?'错过了':cue.kind==='kick'?['早了一点','有力蹬壁','完美蹬壁'][cue.grade]:cue.perfect?'正中':'追光';
  return {text:text+(cue.points?'  +'+cue.points:''),at:cue.at,side:cue.side||0,perfect:cue.perfect||cue.grade===2};
}
function coach(s,visit){
  const {race:r,pace:p,time}=s,daily=r.id==='daily';
  if(r.done)return s.touch?'触壁完赛':'抵达终点';
  if(s.mode==='idle'){
    if(s.keyboard)return daily?'光圈变亮时按同侧 A / D':'交替按 A / D · 同时按住双划';
    return daily?'光圈变亮时，划同侧的手':'左右交替轻点，或双手同时下划';
  }
  if(time-p.duoAt<1)return p.duo;
  if(s.mode==='turn'){
    if(!s.entry.tap&&canKick(s))return s.keyboard?'双圈重合时按 W 或空格蹬壁':'双圈重合时点一下，蹬壁加速';
    return s.entry.pullAt!=null?'':s.keyboard?'同时按住 A + D 接双划':'可接双手下划';
  }
  if(s.touch)return '';
  if(p.winded)return '放慢节奏，让体力恢复';
  if(time-p.rushedAt<1)return '慢半拍，让手臂跟上';
  if(s.speed<.53&&time-r.lastPull>2.4)return s.keyboard?'交替按 A / D 继续游':'点一下'+(r.lastSide>0?'左':'右')+'侧继续游，左右来回滑也可以';
  if(r.elapsed<8&&visit.strokes>=3&&visit.chain<3)return '一左一右，轮流划水';
  if(daily)return '';
  if(r.elapsed<2.85&&(r.target||r.ghost.length))return r.target?'跟住配速灯 · 按目标均速前进':'跟住配速灯 · 个人最佳分段';
  if(r.meters-s.distance<=10)return '最后 10 米  ·  冲刺！';
  if(!r.best&&r.elapsed>3&&r.elapsed<6){
    if(r.form.strong<2)return s.keyboard?'按住 A 或 D 加力，游得更远':'手指往下划一段，游得更远';
    if(p.gear!==3)return '左右各划一次约一秒，试试加速';
  }
  if(p.gear===3&&time-p.sprintAt<1.4&&p.sprints===1)return '节奏稳住了 · 冲刺';
  return '';
}
function lightDetail(r,goal){
  const score=r.target?.score||r.best;
  if(!score)return r.combo?'追光连击 ×'+r.combo:'已追光 '+r.hits+' 次';
  if(r.elapsed<2.8)return goal||'今日最佳 '+score+' 分';
  const delta=r.score-score;
  const lead=delta===0?'追平':(delta>0?'超出 ':'还差 ')+Math.abs(delta)+' 分';
  return (r.combo?r.combo+' 连':goal?'目标':'今日最佳')+' · '+lead;
}
function raceHud(s,visit){
  const r=s.race,daily=r.id==='daily',p=s.pace,elapsed=r.elapsed;
  const time=daily?Math.max(0,DAY_SECONDS-elapsed):elapsed;
  const best=r.ghost.length?r.best/1000:null;
  const guided=!daily&&(best||r.target);
  const gap=r.delta==null?'':Math.abs(r.delta)<5?'持平':(r.delta>0?'落后 ':'领先 ')+(Math.abs(r.delta)/1000).toFixed(2)+' 秒';
  const hint=coach(s,visit);
  const goal=r.target&&r.target.label+' '+r.target.value;
  const delta=r.target&&gap?(r.target.tier?r.target.label.slice(0,2)+' · ':'')+gap:gap;
  return {daily,id:r.id,name:r.name,featured:r.featured,keyboard:!!s.keyboard,idle:s.mode==='idle',hint,done:r.done,time:time.toFixed(daily?1:r.done?3:2),
    primary:daily?r.score:Math.floor(s.distance),unit:daily?'分':'/ '+r.meters+' m',
    detail:daily?lightDetail(r,goal):delta||goal||(best?'最佳 '+best.toFixed(2)+' 秒':''),
    progress:daily?elapsed/DAY_SECONDS:s.distance/r.meters,ghost:guided?(r.ghostMeters||0)/r.meters:null,
    gear:p.winded?'换气':p.gear===3?'冲刺':p.gear===2?'加速':p.gear===1?'巡航':'滑行',
    speed:s.speed.toFixed(1),stamina:p.stamina,urgent:daily&&time<=10,rhythm:p.rhythm,
    mark:marker(s),feedback:feedback(s)};
}
module.exports={marker,feedback,raceHud};
