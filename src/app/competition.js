'use strict';
const {dateText,weekOf}=require('../meta/calendar.js');
const {returnGoal}=require('./model.js');
const {venue}=require('../venues.js');
const {BOARDS,MEDALS,scoreText,course,targetFor,activeTarget,better}=require('../race.js');

const boardOf=id=>BOARDS.find(x=>x.id===id)||BOARDS[0];
function menu(club,id,thumb,target){
  const w=club.competition();
  const events=w.events.map(e=>({...e,venueName:venue(e.venue).name,thumb:thumb(e.venue),
    medalName:e.best?MEDALS[e.medal]:'',bestText:e.best?scoreText(e.id,e.best)+e.unit:'未挑战',
    goals:e.targets.map((goal,i)=>({name:MEDALS[i+1],score:e.meters?(goal/1000)+' 秒':goal+' 分'}))}));
  const selected=events.find(x=>x.id===id)||events[0];
  return {events,selected,ticket:club.raceTicket,target:activeTarget(target,selected.id,w.day),stamps:w.stamps,stamped:w.stamped,
    milestones:w.milestones,tomorrow:venue(w.next).name};
}
function rank(club,p,thumb){
  const b=boardOf(p.tab),own=club.standings()[b.id];
  const event=club.competition().events.find(e=>e.id===b.id);
  const today=club.today,stamp=p.data?.day;
  const expired=stamp!=null&&(b.id==='daily'&&stamp!==today||b.id==='week'&&weekOf(stamp)!==weekOf(today));
  const data=expired?{state:'error',rows:[]}:p.data||{state:'local',rows:[]};
  const row=r=>({...r,text:scoreText(b.id,r.value)});
  const me=data.me?.value;
  const best=better(b.id,me,own)?me:own;
  // A selection is an index into this response. Scores and ranks never come from a button.
  let closest=null,pick=null;
  const rows=data.rows.map((r,i)=>{
    const goal=event&&r.rank&&better(b.id,r.value,best)&&targetFor(b.id,r.value,today,r.rank);
    if(!goal)return row(r);
    if(!closest||better(b.id,closest.score,r.value))closest=goal;
    if(i===p.rival)pick=goal;
    return {...row(r),candidate:true};
  });
  const target=pick||closest;
  return {tab:b.id,tabs:BOARDS.map(x=>({id:x.id,name:x.title})),unit:b.unit,title:b.title,local:scoreText(b.id,own),
    state:data.state,rows,me:data.me?row(data.me):null,near:!!data.near,canSwitch:!!data.canSwitch,
    venue:event?venue(event.venue).name:'',photo:thumb(event?.venue||(b.id==='chain'?'aurora':'sunset')),
    hint:event?event.rule:b.id==='chain'?'一左一右交替划水，去环湖试试':'北京时区每周一零点重新累计',
    target,auto:!pick,event:event?.id||'',canShare:!!own};
}
function lesson(e,strokes){
  if(!e.valid||!e.form)return '';
  const f=e.form;
  if(f.rushed>strokes*.21)return '放慢一点，左右各划一次约一秒';
  if(e.id==='daily'&&e.hits<5)return '光圈变亮时，划同一侧的手';
  if(f.strong<strokes*.45)return '手指向下滑一段，比轻点更有力';
  if(e.id==='sprint'&&f.kick<2)return f.kick===0?'蹬早了，等两个圆圈重合再点':'圆圈重合时点一下，蹬壁会更快';
  if(e.id==='daily'&&e.perfect<e.hits*.7)return '双圈重合时划水，正中得分更高';
  if(f.winded>0)return '冲刺留到最后，前半程省点体力';
  return e.tier<3?'左右交替划，节奏稳了再加速':'';
}
function podium(club,r,thumb){
  const e=r.event,venueInfo=venue(r.venue),clubhouse=club.clubhouse();
  const delta=e.score-e.previous;
  const change=e.id==='daily'?Math.abs(delta)+' 分':(Math.abs(delta)/1000).toFixed(3)+' 秒';
  const status=!e.valid?e.expired?'已跨日，本场不计榜':'游满 10 米再计分':
    !e.previous?'首次完赛':delta===0?'追平纪录':e.record?'刷新纪录  '+change:'距最佳  '+change;
  const daily=e.id==='daily';
  const tier=e.target?.tier||e.tier+1;
  const next=e.valid&&course(e.id,e.day).targets[tier-1];
  const difference=next?Math.abs(next-e.score):0;
  const target=!next?'':e.tier>=tier?'目标达成':'距'+MEDALS[tier]+' '+(daily?difference+' 分':(difference/1000).toFixed(3)+' 秒');
  const guest=clubhouse.guests.find(g=>g.ready);
  const welcome=guest?guest.name:club.houseReady()?'泳社有新收获':'我的泳社';
  const invitation=guest?'接待 +'+guest.reward+' 金币':clubhouse.today?'明日营收 '+clubhouse.today:'';
  let tip=lesson(e,r.strokes);
  if(e.valid&&e.target&&!e.target.tier){
    const margin=Math.abs(e.score-e.target.score);
    const difference=daily?margin+' 分':(margin/1000).toFixed(3)+' 秒';
    const outcome=e.score===e.target.score?'追平目标':(better(e.id,e.score,e.target.score)?'领先目标 ':'距目标 ')+difference;
    tip=outcome+'  ·  '+e.target.value;
  }
  return {target,tip,welcome,id:e.id,day:e.day,title:e.name,valid:e.valid,medal:e.valid?MEDALS[e.tier]:'',tier:e.tier,record:e.record,
    value:scoreText(e.id,e.score),unit:daily?'分':'秒',status,venue:venueInfo.name,photo:thumb(r.venue),
    metrics:daily?[[Math.floor(r.meters)+' m','里程'],[e.hits+' 次','追光'],[e.perfect+' 次','正中'],[e.maxCombo+' 连','最佳连击']]:
      [[r.strokes+' 划','总划数'],[r.speed.toFixed(2)+' m/s','峰值'],[r.chain+' 划','最长连划'],
        e.id==='sprint'?[e.form?.kick===2?'完美':e.kicks?'成功':e.form?.kick===0?'偏早':'自动','蹬壁']:[(e.splits[9]/1000).toFixed(2)+' 秒','前 50 米']],
    coins:r.coins,xp:r.xp,ticket:r.ticket,prize:e.prize,milestone:e.milestone,first:e.first,stamps:e.stamps,stamped:e.stamped,
    ...(e.valid?returnGoal(club):{}),invitation,sponsor:club.offer('race_sponsor')?0:r.sponsor};
}
function report(club,id,thumb,player,result){
  const b=boardOf(id),event=club.competition().events.find(e=>e.id===id);
  const record=result?.event?.id===id?result.event:null;
  const value=record?.score||club.standings()[id];
  const day=record?.day??event?.bestDay??club.today;
  const date=dateText(day);
  const v=venue(record?result.venue:event?.venue||(id==='chain'?'aurora':'sunset'));
  const score=scoreText(id,value),title=event?.name||b.title;
  const tier=record?.tier??event?.medal;
  const summary=record?(id==='daily'?record.hits+' 次追光   ·   '+record.perfect+' 次正中   ·   '+record.maxCombo+' 连击':
    '峰值 '+result.speed.toFixed(2)+' m/s   ·   '+result.strokes+' 划   ·   最长连划 '+result.chain+' 次'):'';
  return {id,title,score,value,day,summary,medal:tier?MEDALS[tier]:'',unit:b.unit,photo:thumb(v.id),venue:v.name,date,player:player?.name||'自由泳者',
    message:'《晴湾泳社》'+title+' · '+score+' '+b.unit+'，来比一比！',
    canInvite:!!event&&(id!=='daily'||day===club.today)};
}
module.exports={menu,rank,podium,report};
