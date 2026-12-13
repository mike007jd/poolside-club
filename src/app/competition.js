'use strict';
const {venue}=require('../venues.js');
const {BOARDS,MEDALS,scoreText}=require('../race.js');

const boardOf=id=>BOARDS.find(x=>x.id===id)||BOARDS[0];
function menu(club,id,thumb){
  const w=club.competition();
  const events=w.events.map(e=>({...e,venueName:venue(e.venue).name,thumb:thumb(e.venue),
    medalName:e.best?MEDALS[e.medal]:'',bestText:e.best?scoreText(e.id,e.best)+e.unit:'未挑战',
    goals:e.targets.map((goal,i)=>({name:MEDALS[i+1],score:e.meters?(goal/1000)+' 秒':goal+' 分'}))}));
  return {events,selected:events.find(x=>x.id===id)||events[0],stamps:w.stamps,stamped:w.stamped,
    milestones:w.milestones,tomorrow:venue(w.next).name};
}
function rank(club,p,thumb){
  const b=boardOf(p.tab),own=club.standings()[b.id];
  const data=p.data||{state:'local',rows:[]};
  const event=club.competition().events.find(e=>e.id===b.id);
  const row=r=>({...r,text:scoreText(b.id,r.value)});
  return {tab:b.id,tabs:BOARDS.map(x=>({id:x.id,name:x.title})),unit:b.unit,title:b.title,local:scoreText(b.id,own),
    state:data.state,rows:data.rows.map(row),me:data.me?row(data.me):null,
    venue:event?venue(event.venue).name:'',photo:thumb(event?.venue||(b.id==='chain'?'aurora':'sunset')),
    hint:event?event.rule:b.id==='chain'?'一左一右交替划水，去环湖试试':'北京时区每周一零点重新累计',
    event:event?.id||'',canShare:!!own};
}
function podium(club,r,thumb){
  const e=r.event,venueInfo=venue(r.venue),clubhouse=club.clubhouse();
  const delta=e.score-e.previous;
  const change=e.id==='daily'?Math.abs(delta)+' 分':(Math.abs(delta)/1000).toFixed(3)+' 秒';
  const status=!e.valid?e.expired?'已跨日，本场不计榜':'游满 10 米再计分':
    !e.previous?'首次完赛':delta===0?'追平纪录':e.record?'刷新纪录  '+change:'距最佳  '+change;
  const daily=e.id==='daily';
  return {id:e.id,day:e.day,title:e.name,valid:e.valid,medal:e.valid?MEDALS[e.tier]:'',tier:e.tier,record:e.record,
    value:scoreText(e.id,e.score),unit:daily?'分':'秒',status,venue:venueInfo.name,photo:thumb(r.venue),
    metrics:daily?[[Math.floor(r.meters)+' m','里程'],[e.hits+' 次','追光'],[e.perfect+' 次','正中'],[e.maxCombo+' 连','最佳连击']]:
      [[r.strokes+' 划','总划数'],[r.speed.toFixed(2)+' m/s','峰值'],[r.chain+' 划','最长连划'],
        e.id==='sprint'?[e.kicks?'成功':'自动','蹬壁']:[(e.splits[9]/1000).toFixed(2)+' 秒','前 50 米']],
    coins:r.coins,xp:r.xp,prize:e.prize,milestone:e.milestone,first:e.first,stamps:e.stamps,stamped:e.stamped,
    tomorrow:clubhouse.today,ready:club.houseReady(),sponsor:club.offer('race_sponsor')?0:r.sponsor};
}
function report(club,id,thumb,player,result){
  const b=boardOf(id),event=club.competition().events.find(e=>e.id===id);
  const record=result?.event?.id===id?result.event:null;
  const value=record?.score||club.standings()[id];
  const day=record?.day??club.today;
  const date=new Date(day*86400000).toISOString().slice(0,10).replace(/-/g,'.');
  const v=venue(record?result.venue:event?.venue||(id==='chain'?'aurora':'sunset'));
  const score=scoreText(id,value),title=event?.name||b.title;
  return {id,title,score,unit:b.unit,photo:thumb(v.id),venue:v.name,date,player:player?.name||'自由泳者',
    message:'《晴湾泳社》'+title+' · '+score+' '+b.unit+'，来比一比！',
    canInvite:!!event&&(id!=='daily'||day===club.today)};
}
module.exports={menu,rank,podium,report};
