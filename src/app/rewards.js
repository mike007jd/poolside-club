'use strict';
const M=require('./model.js');
const {dateText}=require('../meta/calendar.js');
const {PLACEMENT}=require('../meta/ads.js');

// Group by the source of each claim. A chest and a task can be available
// together, even though both are normally found under Tasks.
const SOURCES={
  sign:['签到','gift'],season:['赛季礼','medal'],mile:['泳程','coin'],
  achievements:['成就','trophy'],chest:['宝箱','chest'],daily:['日任务','tasks'],weekly:['周任务','star'],
  letter:['回礼','letter'],log:['泳历','checkin'],card:['水景','camera'],
  opening:['开业礼','crown'],order:['订单','shop'],cash:['营收','coffee']
};
function slots(rows){
  const groups=new Map();
  for(const {data,take} of rows){
    if(!take)continue;
    const id=data.source,[label,icon]=SOURCES[id];
    if(!groups.has(id))groups.set(id,{id,label,icon,count:0,coins:0});
    const g=groups.get(id);g.count++;
    g.coins+=data.base.find(r=>r.kind==='coin')?.amount||0;
  }
  return [...groups.values()];
}

// The list is rebuilt from the original ledgers on every action. No second inventory,
// no saved claim queue. Actions requiring a choice (seats, routes, spending) stay manual.
function rewardsDesk({club:c,open,close,ad,top,say,record,view,chime,buzz,scenic,go,onShoreDone,onDaySettle}){
  function list(){
    const rows=[],day=c.today;
    function add(id,name,icon,base,take,placement,arg={},extra,link){
      const video=placement&&!c.offer(placement,arg)?placement:'';
      if(!take&&!video&&!link)return;
      const token=day+':'+id;
      const data={token,source:id.split(':')[0],name,icon,base:M.rewards(c,base),take:!!take,video,
        extra:video?M.rewards(c,extra||{coins:base.coins}):[],link:link?.label};
      rows.push({data,take,arg,run:link?.run});
    }
    const sign=c.signin(),gift=sign.days[sign.day-1].reward;
    if(!sign.signed||sign.bonus)add('sign',sign.signed?'补领签到双倍':'签到 · 第 '+sign.day+' 天','checkin',
      sign.signed?{}:gift,sign.signed?null:()=>c.signIn(),'signin_double',{},sign.bonus||{coins:gift.coins,tickets:gift.tickets});
    const cup=c.season();
    if(cup.due)add('season','赛季主赛完赛礼','medal',{coins:cup.due},c.claimSeason);
    const miles=c.milestones();
    for(const m of miles.stops)if(m.ready&&!m.sponsored){
      const arg={day,target:m.metres};
      add('mile:'+m.metres,'今日游满 '+m.metres+' 米','dist',m.claimed?{}:{coins:m.coins},
        m.claimed?null:()=>c.claimMilestone(arg),'swim_day',arg,{coins:m.extra});
    }
    const desk=c.business(),h=c.clubhouse(),box=c.mailbox(),tasks=c.tasks();
    if(desk.ready)add('opening','开业礼','gift',desk.opening,()=>c.claimBusiness('opening',{day}),'opening_gift',{day},{coins:desk.opening.bonus});
    if(desk.target?.ready){
      const {goal,coins,bonus}=desk.target,arg={day,goal};
      add('order:'+goal,'订单满 '+goal+' 人','shop',{coins},()=>c.claimBusiness('goal',arg),'service_goal',arg,{coins:bonus});
    }
    if(h.cash)add('cash','咖啡吧营收','coffee',{coins:h.cash},c.withdraw,'house_double');
    for(const r of c.logbook().days)if(r.due)add('log:'+r.day,'泳历 · '+dateText(r.day).slice(5)+' 达标','checkin',
      {coins:r.coins},()=>c.claimGoal(r.day,r.goal),'distance_double',{day:r.day,goal:r.goal});
    for(const l of box.items)if(l.due)add('letter:'+l.face,l.name+'的回礼','letter',{coins:l.coins},()=>c.claimLetter(l.face),'letter_double',{face:l.face});
    const due=c.achievements().filter(a=>a.claimable);
    if(due.length)add('achievements','成就 · '+due.length+' 项','trophy',M.sumRewards(due.map(a=>a.due)),c.claimAchievements,'achievement_double',{all:true});
    for(const t of [...tasks.daily,...tasks.weekly])if(t.done&&!t.claimed){
      const {kind,slot}=t;
      add(kind+':'+t.id,t.name,'tasks',t.reward,()=>c.claimTask(kind,slot),'task_double',{kind,slot});
    }
    for(const t of tasks.chests)if(t.open&&!t.claimed)add('chest:'+t.at,'活跃度 '+t.at+' 宝箱','chest',t.reward,
      ()=>c.claimChest(t.at),'task_double',{at:t.at});
    for(const card of c.album())if(card.ready)add('card:'+card.id,'水景 · '+card.name,'camera',{coins:card.coins},()=>c.albumStamp(card.id));
    function link(id,name,icon,label,run){add(id,name,icon,{},null,null,{},null,{label,run});}
    if(desk.available)link('desk','营业台 · '+desk.available+' 位客人','shop','选订单',go.orders);
    if(desk.voyage)link('trip','泳伴巡游 · 今日免券','drop','选路线',go.voyage);
    for(const g of h.guests){
      if(g.ready)link('guest:'+g.face,'泳友 · '+g.name+'  +'+g.reward+' 金币','buoy','接待',()=>go.serve(g.face));
      if(g.drink&&!g.drink.receipt)link('drink:'+g.face,g.name+'的饮品','coffee','去调饮',()=>go.mix(g.face));
    }
    if(box.alert?.unread)link('mail',box.alert.name+'的来信','letter','读信',()=>go.mail(box.alert.face));
    if(c.nature().unread)link('nature','观海手记有新发现','drop','查看',go.nature);
    if(c.wish()?.need===0)link('wish','心愿已攒够 · '+c.wish().name,'heart','去商店',go.shop);
    add('ticket','泳券补给','ticket',{},null,'tickets',{},PLACEMENT.tickets.reward);
    add('coins','金币宝箱','chest',{},null,'free_chest',{},{coins:PLACEMENT.free_chest.reward.coins[0]});
    const group=r=>r.take?0:r.run?1:2;
    return rows.sort((a,b)=>group(a)-group(b));
  }
  function summary(){
    const rows=list();
    const miles=c.milestones(),next=miles.stops.find(m=>!m.ready);
    const goal=next?{left:next.metres-miles.metres,coins:next.coins}:null;
    return {goal,slots:slots(rows),learn:c.lesson==='shore',count:rows.filter(r=>r.take).length};
  }
  function screen(p){
    const rows=list().map(r=>r.data);
    if(p.focus){
      const chosen=r=>r.take&&r.source===p.focus;
      rows.sort((a,b)=>Number(chosen(b))-Number(chosen(a)));
    }
    return ['renderRewards',{rows,receipt:p.receipt?.day===c.today?p.receipt.text:'',count:rows.filter(r=>r.take).length,wallet:c.wallet(),showVip:M.adsOn(c),
      miles:c.milestones(),photo:scenic(c.logbook().today.venue)}];
  }
  function paid(result,sponsored=false){
    if(result.day){
      record('checkin',{stamp:result.day,double:!!sponsored,extra:!!result.extra,island_unlocked:!!result.island});
      if(result.island)record('venue_unlock',{venue:'reef',source:'signin',level:c.level().level});
    }
    if(result.unlocked)view.invalidate?.();
    return Array.isArray(result)?M.sumRewards(result.map(a=>a.reward)):result.reward||result;
  }
  function logClaim(source,id,reward,double,count=1){
    if(!reward)return;
    record('reward_claim',{source,id:String(id||''),coins:Math.floor(reward.coins||0),xp:Math.floor(reward.xp||0),
      tickets:Math.floor(reward.tickets||0),double:!!double,count});
  }
  function receipt(items){
    if(!items.length)return;
    const r=M.sumRewards(items);
    const text=[r.coins&&'+'+r.coins+' 金币',r.tickets&&'+'+r.tickets+' 泳券',r.xp&&'+'+r.xp+' 经验',
      ...M.rewards(c,{items:r.items}).map(x=>x.gear.name)].filter(Boolean);
    const bulk=items.length>=3||r.items.length;
    chime(bulk?.84:.8,bulk?'award':'coins');buzz(bulk?'medium':'light');
    top().receipt={day:c.today,text:text.join('  ·  ')};
  }
  function take(token,sponsored){
    const row=list().find(r=>r.data.token===token);
    if(!row)return say('奖励已更新，请重新选择');
    const rowId=token.split(':').slice(1).join(':');
    if(sponsored){
      if(row.data.video)ad(row.data.video,row.arg,r=>{
        const got=paid(r,true);
        if(row.data.source!=='ticket'&&row.data.source!=='coins'){
          logClaim(row.data.source,rowId,got,true,1);
          if(row.data.source==='cash'||row.data.source==='sign')onDaySettle?.();
        }
        receipt([got]);
      });
      return;
    }
    if(row.run)return row.run();
    const result=row.take?.();
    if(result){
      const got=paid(result,false);
      logClaim(row.data.source,rowId,got,false,1);
      if(row.data.source==='cash'||row.data.source==='sign')onDaySettle?.();
      receipt([got]);
    }
  }
  function all(token){
    if(+token!==c.today)return say('今天的奖励已更新');
    const results=[];
    let settledDay=false;
    // Taking a daily task may open a chest, an achievement or another service award.
    // Only iterate while the ledger actually yields new prizes.
    for(;;){
      const free=list().filter(row=>row.take);
      const previous=results.length;
      for(const row of free){
        const result=row.take();
        if(result){
          if(row.data.source==='cash'||row.data.source==='sign')settledDay=true;
          results.push(paid(result,false));
        }
      }
      if(previous===results.length)break;
    }
    if(results.length){
      logClaim('all',String(c.today),M.sumRewards(results),false,results.length);
      if(settledDay)onDaySettle?.();
      receipt(results);
    }
  }
  function enter(focus){
    if(c.lesson==='shore'){c.setLesson('done');onShoreDone?.();}
    if(focus==='sign'&&c.signin().canSign)open('checkin');
    else open('rewards',{focus:Object.prototype.hasOwnProperty.call(SOURCES,focus)?focus:''});
  }
  return {screen,summary,enter,actions:{close,all,take:token=>take(token,false),extra:token=>take(token,true)}};
}
module.exports={rewardsDesk};
