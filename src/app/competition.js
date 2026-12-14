'use strict';
const {dateText,weekOf}=require('../meta/calendar.js');
const {returnGoal}=require('./model.js');
const {venue}=require('../venues.js');
const {BOARDS,MEDALS,scoreText,course,targetFor,activeTarget,better}=require('../race.js');

const boardOf=id=>BOARDS.find(x=>x.id===id)||BOARDS[0];
function spotlight(club){
  const s=club.season(),e=course(s.event,club.today);
  return {name:s.name,number:s.index+1,event:e.id,title:e.name,won:s.won,bonus:s.bonus,due:s.due};
}
function programme(club,quarter){
  const a=club.programme(quarter),s=club.season();
  const date=day=>dateText(day).slice(5);
  const crossesYear=dateText(a.first).slice(0,4)!==dateText(a.end-1).slice(0,4);
  return {...a,season:s,range:date(a.first)+' – '+(crossesYear?'次年 ':'')+date(a.end-1),
    weeks:a.weeks.map(w=>({...w,name:course(w.id,w.from).name,date:date(w.from)+' – '+date(w.to)}))};
}
function eventRule(e,keyboard){
  if(keyboard&&e.id==='sprint')return '交替按 A 和 D，转身时按 W 或空格蹬壁';
  if(keyboard&&e.id==='daily')return '光圈合拢时，按同侧的 A 或 D';
  return e.rule;
}
function menu(club,id,thumb,target,keyboard=false){
  const w=club.competition();
  const events=w.events.map(e=>({...e,rule:eventRule(e,keyboard),venueName:venue(e.venue).name,thumb:thumb(e.venue),
    medalName:e.best?MEDALS[e.medal]:'',bestText:e.best?scoreText(e.id,e.best)+e.unit:'未挑战',
    goals:e.targets.map((goal,i)=>({name:MEDALS[i+1],score:e.meters?(goal/1000)+' 秒':goal+' 分'}))}));
  const selected=events.find(x=>x.id===id)||events[0];
  return {events,selected,feature:spotlight(club),ticket:club.raceTicket,target:activeTarget(target,selected.id,w.day),stamps:w.stamps,stamped:w.stamped,
    milestones:w.milestones,tomorrow:venue(w.next).name};
}
function rank(club,p,thumb,keyboard=false){
  const b=boardOf(p.tab),own=club.standings()[b.id];
  const event=club.competition().events.find(e=>e.id===b.id);
  const today=club.today,stamp=p.data?.day;
  const expired=stamp!=null&&(b.period==='daily'&&stamp!==today||b.period==='weekly'&&weekOf(stamp)!==weekOf(today));
  const data=expired?{state:'error',rows:[]}:p.data||{state:'local',rows:[]};
  const row=r=>({...r,text:scoreText(b.id,r.value)});
  const me=data.me?.value;
  const best=b.time&&own&&me?Math.min(me,own):Math.max(me||0,own||0);
  // A selection is an index into this response. Scores and ranks never come from a button.
  let closest=null,pick=null;
  const rows=data.rows.map((r,i)=>{
    // The ranking shows the gap on the public board. The desk separately
    // computes what this device still needs to earn from actual orders.
    const goal=b.business&&r.rank&&r.value>best?{board:b.id,score:r.value,rank:r.rank,day:today,need:r.value-best+1}:
      event&&r.rank&&better(b.id,r.value,best)&&targetFor(b.id,r.value,today,r.rank);
    if(!goal||r.mine)return row(r);
    if(!closest||(b.time?r.value>closest.score:r.value<closest.score))closest=goal;
    if(i===p.rival)pick=goal;
    return {...row(r),candidate:true};
  });
  const target=pick||closest;
  const cycle=b.period==='daily'?'每日零点更新':b.period==='weekly'?'每周一零点更新':'历史最佳';
  const rule={daily:'60 秒追光得分',week:'本周累计泳程',chain:'自由泳交替连划',turnover:'今日营业收入',praise:'本周累计好评'}[b.id]||'完赛用时越短越好';
  return {tab:b.id,tabs:BOARDS.map(x=>({id:x.id,name:x.id==='daily'?'今日追光':x.title})),unit:b.unit,title:b.title,local:scoreText(b.id,own),
    rule,cycle,inTap:data.inTap,personalFailed:data.personalFailed,canOpen:data.canOpen,nearUnavailable:data.nearUnavailable,
    pending:data.state==='online'&&!!own&&best!==me,
    state:data.state,rows,me:data.me?row(data.me):null,near:!!data.near,canSwitch:!!data.canSwitch,
    venue:event?venue(event.venue).name:'',photo:thumb(event?.venue||(b.id==='chain'?'aurora':'sunset')),
    business:b.business,storeTarget:b.business?target:null,hint:b.business||(event?eventRule(event,keyboard):b.id==='chain'?'一左一右交替划水，去环湖试试':'北京时区每周一零点重新累计'),
    target:b.business?null:target,auto:!pick,event:event?.id||'',canShare:!!own};
}
function lesson(e,strokes,keyboard){
  if(!e.valid||!e.form)return '';
  const f=e.form;
  if(f.rushed>strokes*.21)return '放慢一点，左右各划一次约一秒';
  if(e.id==='daily'&&e.hits<5)return '光圈变亮时，划同一侧的手';
  if(f.strong<strokes*.45)return keyboard?'按住 A 或 D，单划更有力':'手指向下滑一段，比轻点更有力';
  if(keyboard&&e.id==='sprint'&&f.kick<2)return '双圈重合时按空格，蹬壁会更快';
  if(e.id==='sprint'&&f.kick<2)return f.kick===0?'蹬早了，等两个圆圈重合再点':'圆圈重合时点一下，蹬壁会更快';
  if(e.id==='daily'&&e.perfect<e.hits*.7)return '双圈重合时划水，正中得分更高';
  if(f.winded>0)return '冲刺留到最后，前半程省点体力';
  return e.tier<3?'左右交替划，节奏稳了再加速':'';
}
function podium(club,r,thumb,keyboard=false){
  const e=r.event,venueInfo=venue(r.venue),clubhouse=club.clubhouse();
  const daily=e.id==='daily';
  const gap=n=>scoreText(e.id,Math.abs(n))+(daily?' 分':' 秒');
  const delta=e.score-e.previous;
  const status=!e.valid?(e.expired?'已跨日，本场不计榜':r.meters>=10&&r.strokes<2?'至少划两下再计分':'游满 10 米再计分'):
    !e.previous?'首次完赛':delta===0?'追平纪录':(e.record?'刷新纪录  ':'距最佳  ')+gap(delta);
  const tier=e.target?.tier||e.tier+1;
  const next=e.valid&&course(e.id,e.day).targets[tier-1];
  const target=!next?'':e.tier>=tier?'目标达成':'距'+MEDALS[tier]+' '+gap(next-e.score);
  const guest=clubhouse.guests.find(g=>g.ready);
  const welcome=guest?guest.name:club.houseReady()?'泳社有新收获':'我的泳社';
  const invitation=guest?'接待 +'+guest.reward+' 金币':clubhouse.today?'明日营收 '+clubhouse.today:'';
  let tip=lesson(e,r.strokes,keyboard);
  if(e.valid&&e.target&&!e.target.tier){
    const outcome=e.score===e.target.score?'追平目标':(better(e.id,e.score,e.target.score)?'领先目标 ':'距目标 ')+gap(e.score-e.target.score);
    tip=outcome+'  ·  '+e.target.value;
  }
  return {target,tip,welcome,season:e.season,id:e.id,day:e.day,title:e.name,valid:e.valid,medal:e.valid?MEDALS[e.tier]:'',tier:e.tier,record:e.record,
    value:scoreText(e.id,e.score),unit:daily?'分':'秒',status,venue:venueInfo.name,photo:thumb(r.venue),
    metrics:daily?[[Math.floor(r.meters)+' m','里程'],[e.hits+' 次','追光'],[e.perfect+' 次','正中'],[e.maxCombo+' 连','最佳连击']]:
      [[r.strokes+' 划','总划数'],[r.speed.toFixed(2)+' m/s','峰值'],[r.chain+' 划','最长连划'],
        e.id==='sprint'?[e.form?.kick===2?'完美':e.kicks?'成功':e.form?.kick===0?'偏早':'自动','蹬壁']:[e.splits[9]?(e.splits[9]/1000).toFixed(2)+' 秒':'—','前 50 米']],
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
  const counter=b.business&&club.business();
  const summary=counter?(id==='turnover'?'今日订单 '+counter.served+' 人   ·   本周好评 '+counter.likes+' 赞':
    '今日营业额 '+counter.sales+' 金币   ·   今日订单 '+counter.served+' 人'):record?(id==='daily'?record.hits+' 次追光   ·   '+record.perfect+' 次正中   ·   '+record.maxCombo+' 连击':
    '峰值 '+result.speed.toFixed(2)+' m/s   ·   '+result.strokes+' 划   ·   最长连划 '+result.chain+' 次'):'';
  return {id,title,score,value,day,summary,business:!!counter,medal:tier?MEDALS[tier]:'',unit:b.unit,photo:thumb(v.id),venue:v.name,date,player:player?.name||'自由泳者',
    message:'《晴湾泳社》'+title+' · '+score+' '+b.unit+'，来比一比！',
    canInvite:!!counter||!!event&&(id!=='daily'||day===club.today)};
}
module.exports={menu,rank,podium,report,spotlight,programme};
