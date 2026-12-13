'use strict';
const {canKick,DAY_SECONDS,CENTER,HIT}=require('../race.js');
const {dock}=require('../turn.js');
function marker(s){
  if(s.race?.done)return null;
  if(canKick(s)&&!s.entry.tap&&s.turn>=.22){
    const gap=dock-s.turn;
    return {side:0,label:'蹬壁',ready:Math.abs(gap)<=.36,perfect:Math.abs(gap)<=.145,scale:Math.max(.75,1+gap*.88)};
  }
  const r=s.race,mark=r?.marks[r.next];
  if(!mark||s.mode!=='swim')return null;
  const gap=mark.at-s.distance;
  if(gap>4.35)return null;
  return {side:mark.side,label:mark.side<0?'左':'右',ready:Math.abs(gap)<=HIT,perfect:Math.abs(gap)<=CENTER,
    scale:Math.max(.76,1+gap*.28)};
}
function feedback(s){
  const cue=s.race?.cue||s.entry?.tap;
  if(!cue||s.time-cue.at>1.05)return null;
  const text=cue.kind==='miss'?'错过了':cue.kind==='kick'?['早了一点','有力蹬壁','完美蹬壁'][cue.grade]:cue.perfect?'正中':'追光';
  return {text:text+(cue.points?'  +'+cue.points:''),at:cue.at,side:cue.side||0,perfect:cue.perfect||cue.grade===2};
}
function raceHud(s,visit){
  const r=s.race,daily=r.id==='daily',p=s.pace,elapsed=r.elapsed;
  const time=daily?Math.max(0,DAY_SECONDS-elapsed):elapsed;
  const best=r.ghost.length?r.best/1000:null;
  const gap=r.delta==null?'':r.delta===0?'持平':(r.delta>0?'落后 ':'领先 ')+(Math.abs(r.delta)/1000).toFixed(2)+' 秒';
  const hint=r.done?'抵达终点':s.mode==='idle'?(daily?'左右交替轻点，光圈合拢时划同侧':'左右交替轻点，下划更有力'):
    s.mode==='turn'&&s.turn<1.65&&!s.entry.tap&&canKick(s)?'双圈重合时点一下，蹬壁加速':
    p.winded?'松手滑行，等体力恢复':
    elapsed<8&&visit.strokes>=3&&visit.chain<3?'一左一右，轮流划水':
    s.time-p.rushedAt<1?'慢半拍，让手臂跟上':
    !daily&&elapsed>3&&elapsed<6&&!r.best?'保持均匀，节奏加快就能冲刺':
    !daily&&r.meters-s.distance<10&&s.mode==='swim'?'最后 10 米  ·  冲刺！':'';
  return {daily,id:r.id,idle:s.mode==='idle',hint,done:r.done,time:time.toFixed(daily?1:2),
    primary:daily?r.score:Math.floor(s.distance),unit:daily?'分':'/ '+r.meters+' m',
    detail:daily?(r.combo?'追光连击 ×'+r.combo:'已追光 '+r.hits+' 次'):gap||(best?'最佳 '+best.toFixed(2)+' 秒':r.name),
    progress:daily?elapsed/DAY_SECONDS:s.distance/r.meters,ghost:best?(r.ghostMeters||0)/r.meters:null,
    gear:p.winded?'换气':p.gear===3?'冲刺':p.gear===2?'加速':p.gear===1?'巡航':'滑行',
    speed:s.speed.toFixed(1),stamina:p.stamina,urgent:daily&&time<=10,rhythm:p.rhythm,
    mark:marker(s),feedback:feedback(s)};
}
module.exports={marker,feedback,raceHud};
