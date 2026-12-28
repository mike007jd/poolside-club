'use strict';
// 视图模型：把运营层门面 club（src/meta/index.js）的查询和玩法状态 game.s 映射成 src/ui 各界面函数的入参。
// 纯函数，不碰 DOM、不改状态，Node 里可测（check.cjs 的 testModel / testScreens）。
const {unlockHint}=require('../venues.js');
const {nextDay,dayOf}=require('../meta/calendar.js');
const {PLACEMENT,salePrice}=require('../meta/ads.js');
const {FIRST_NAIL,ROMAN}=require('../meta/index.js');
const {ITEMS}=require('../meta/shop.js');
const FACES=require('../avatars.js');
const Tasks=require('./tasks.js');
const DAY=86400;
const clock=sec=>{
  sec=Math.max(0,Math.floor(sec));
  const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),p=x=>String(x).padStart(2,'0');
  return h?h+':'+p(m)+':'+p(sec%60):m+':'+p(sec%60);
};
const sumRewards=list=>list.reduce((n,x)=>({coins:n.coins+(x.coins||0),xp:n.xp+(x.xp||0),
  tickets:n.tickets+(x.tickets||0),items:n.items.concat(x.items||[])}),{coins:0,xp:0,tickets:0,items:[]});
// 界面直接把数字打印出来：里程、次数取整，速度留两位，其余留一位。
const shown=(v,unit)=>!Number.isFinite(v)?0:unit==='m/s'?Math.round(v*100)/100:Number.isInteger(v)?v:unit==='s'?Math.round(v*10)/10:Math.floor(v+1e-7);
const untilTomorrow=now=>Math.max(0,Math.ceil((nextDay(now)-now)/1000));
// 周一零点换周。
const untilNextWeek=now=>untilTomorrow(now)+(6-(dayOf(now)+3)%7)*DAY;
// 具体点位的目标、上限和冷却交给 club.offer。
function adsOn(club){
  const why=club.offer('free_chest');
  return why!=='unavailable'&&why!=='preview';
}
const AD_REASON={storage:'上次奖励正在重试保存，请稍候',unavailable:'广告暂不可用',preview:'预览模式没有广告',busy:'广告正在播放',active:'离馆后才能领取',
  cap:'今天的次数用完了，明天再来',cooldown:'再等一会儿就能领',full:'泳券是满的，先去游一趟',vip:'会员不需要泳券',
  signed:'今天已经签到',none:'没有可翻倍的奖励',invalid:'现在领不了',short:'',
  early:'再游一趟就有了',small:'这点奖励不用看广告',held:'已经有一份了，先用掉'};
const adReason=why=>AD_REASON[why]||'广告暂不可用';

// 美甲的色卡：甲色和质感（finish 为 'pearl' 的两款多一层珠光），都来自商店表的 look。
const swatch=i=>({color:i.look&&i.look.color||'',finish:i.look&&i.look.finish||''});

// ——— 奖励 ———
function gear(i){
  return {id:i.id,slot:i.slot,name:i.name,rarity:i.rarity,...swatch(i)};
}
// 运营层奖励 {coins,xp,tickets,item|items} → 界面奖励格 [{kind,amount,gear?}]，金币在前。
function rewards(club,r){
  const out=[],o=r||{};
  if(o.coins)out.push({kind:'coin',amount:o.coins});
  if(o.tickets)out.push({kind:'ticket',amount:o.tickets});
  if(o.xp)out.push({kind:'xp',amount:o.xp});
  const ids=o.items||(o.item?[o.item]:[]);
  for(const id of ids){const i=ITEMS[id];if(i)out.push({kind:'gear',amount:0,gear:gear(i)});}
  return out;
}
// 只放得下一格的位置：有物品先给物品，其次金币。
function mainReward(club,r){
  const list=rewards(club,r);
  return list.find(x=>x.kind==='gear')||list[0]||{kind:'coin',amount:0};
}

// ——— 1. 主界面 ———
function venue(club,v,thumb){
  const trial=!v.unlocked&&!v.pass&&!club.offer('venue_trial',{venue:v.id});
  return {id:v.id,name:v.name,length:v.length,loop:v.loop,
    // 'open' 可入馆（含已拿到的一次试游）| 'trial' 看广告试游 | 'locked' 未解锁
    state:v.unlocked||v.pass?'open':trial?'trial':'locked',
    best:Math.floor(club.read('all.sessionMeters:'+v.id)),
    unlock:v.unlocked?'':unlockHint(v),
    thumb:thumb(v.id),hint:!v.unlocked&&v.pass?'试游一次，这次不用泳券':v.hint,
    // 手里有这个馆的一次试游资格：入馆不扣券。
    free:v.pass,voyage:v.voyage};
}
// 免费宝箱只有看广告一条路：没有广告就没有入口。
function chest(club,now){
  const p=club.adStatus('free_chest'),[lo,hi]=PLACEMENT.free_chest.reward.coins;
  if(p.reason==='unavailable'||p.reason==='preview'||p.reason==='active')return null;
  const wait=p.reason==='cap'?untilTomorrow(now):p.reason==='cooldown'?p.wait:0;
  return {state:wait?'wait':'ad',coins:lo+'–'+hi,seconds:wait,left:p.left};
}
// 里程加倍可跨馆使用。显示剩余米数，没有额度时才会出现视频入口。
function boost(club){
  const {boost:mult,meters}=PLACEMENT.swim_boost.reward;
  if(club.boostLeft)return {state:'ready',mult,meters:club.boostLeft};
  return club.offer('swim_boost')?null:{state:'ad',mult,meters};
}
function learningBusiness(club,counter){
  return !counter.stamps&&!counter.served&&!counter.ready&&!counter.quiet&&!club.settings.quiet;
}
function lobby(club,{selected,thumb=()=>'',now=Date.now(),player=null}={}){
  const w=club.wallet(),l=club.level(),b=club.badges(),ads=adsOn(club);
  const mail=club.mailbox().alert;
  const counter=club.business();
  const learning=learningBusiness(club,counter);
  const venues=club.venues().map(v=>venue(club,v,thumb)),on=venues.find(v=>v.id===selected)||venues[0];
  const cap=l.level>=l.max;
  return {
    // 昵称来自宿主账号（TapTap 授权后才有），没有时留空，头像旁边只有等级和经验。头像见 face()。
    player:{name:player&&player.name||'',...face(club,player&&player.avatar),level:l.level,xp:cap?1:l.into,xpNext:cap?1:l.need},
    wallet:{coins:w.coins,tickets:w.tickets},
    vip:w.vip,freeEntry:w.freeEntry,ticketCost:on.free?0:1,breast:club.ledger.breast,
    venues,selected:on.id,
    // 成就红点数的是可领的条目（一次领取会把同一条里攒下的各档一起领走），和成就面板页签上的数字一致。
    badges:{checkin:!!b.signin||!!club.logbook?.().due,tasks:b.tasks+b.chests,achievements:b.achievements,rank:club.season?.().due>0?1:0,shop:club.wish()?.need===0,locker:0,club:club.houseReady(),settings:0},
    chest:chest(club,now),boost:boost(club),
    tickets:club.offer('tickets')?0:PLACEMENT.tickets.reward.tickets,
    business:{waiting:counter.available,ready:counter.ready||!!counter.target?.ready||counter.voyage,
      remaining:learning&&!counter.available&&counter.metres>0?counter.until:0,
      welcome:learning&&counter.available>0&&club.lesson==='shore'},
    banner:mail?{text:mail.name+(mail.due?'的回礼':'来信了'),mail:mail.face}:null,
    // 「+」只在真有获取途径时才有意义：金币是免费宝箱，泳券是看广告补券。
    topup:topupButtons(club,w,ads),
    entries:{rank:true,club:true}
  };
}
const topupButtons=(club,w,ads)=>({coin:ads,ticket:ads&&!w.freeEntry&&(w.tickets>0||!club.offer('tickets'))});

// 任务进度按任务自己的单位给：统计项按秒记，「游泳 60 分钟」的进度条和数字是 12/60 分钟，不是 720/3600。
const TASK_UNIT={min:[60,'分钟'],s:[1,'秒']};
const TASK_STAT_UNIT={meters:'米',sessionMeters:'米',swift0:'米',lengths:'趟',
  turns:'次',chain:'次',breaths:'次',notes:'次',strokes:'次',visits:'次',equips:'次',hits:'次',glides:'次',kicks:'次',
  buys:'件',finishes:'场',dailyTasks:'条',sightings:'种'};
function taskProgress(t){
  const [per,unit]=TASK_UNIT[t.unit]||[1,TASK_STAT_UNIT[t.stat]||''];
  return {value:shown(t.progress/per,''),goal:t.goal/per,unit};
}

// ——— 2. 泳中 HUD ———
const GEARS=['滑行','巡航','加速','冲刺'];
const SCULL=['滑行','划水','伸手','蹬腿'];
// 泳中任务条：今天第一条还没做完的任务。
function hudTask(club,seek='',focus=''){
  const invite=club.invitation();
  if(invite)return {name:invite.name+' · '+invite.task,value:invite.progress,goal:invite.goal,letter:true};
  const tour=club.voyageGoal();
  if(tour)return tour;
  const card=seek&&club.album().find(x=>x.id===seek&&x.venue===club.active);
  if(card)return {name:card.name+' · '+card.hint,value:card.value,goal:card.goal};
  const list=club.tasks(),preferred=focus&&Tasks.find(list,focus);
  const eligible=t=>Tasks.inWater(t,club.active,club.ledger.breast);
  const t=eligible(preferred)?preferred:list.daily.find(eligible);
  return t?{name:t.name,...taskProgress(t)}:null;
}
// session: club.session()；本次里程、趟数、金币以运营层为准。
// 可选 out 供泳中逐帧复用，避免 60 Hz 分配嵌套对象。
function hud(s,club,{session,task=null,hint='',out=null}={}){
  const v=s.venue,p=s.pace,visit=session||club.session()||{meters:0,lengths:0,coins:0};
  const sessionSpeed=visit.speed!=null?visit.speed:club.read('session.speed');
  const gearName=s.scull?SCULL[s.scull.step]:p.winded?'岔气':GEARS[p.gear];
  const distance=Math.floor(visit.meters+1e-7);
  const lapValue=Math.min(v.length,Math.max(0,s.advance));
  const best=Math.max(p.top,sessionSpeed);
  const spm=Math.round(p.spm);
  if(out){
    const ov=out.venue,ol=out.lap,os=out.speed,op=out.pace;
    ov.id=v.id;ov.name=v.name;ov.length=v.length;ov.loop=v.loop;
    out.distance=distance;
    ol.index=visit.lengths+1;ol.value=lapValue;ol.length=v.length;
    out.coins=visit.coins;out.combo=s.chain;
    os.value=s.speed;os.max=p.max;os.best=best;os.spm=spm;os.zone=p.zone;
    op.gear=p.gear;op.gearName=gearName;op.breast=!!s.scull;
    op.stamina=p.stamina;op.winded=p.winded;op.rhythm=p.rhythm;
    out.task=task;out.hint=hint;
    return out;
  }
  return {
    venue:{id:v.id,name:v.name,length:v.length,loop:v.loop},
    distance,
    lap:{index:visit.lengths+1,value:lapValue,length:v.length},
    coins:visit.coins,combo:s.chain,
    speed:{value:s.speed,max:p.max,best,spm,zone:p.zone},
    // 挡位 0 滑行 1 巡航 2 加速 3 冲刺；stamina 0–1 是冲刺体力，winded 为岔气中，rhythm 0–1 是节奏。
    pace:{gear:p.gear,gearName,breast:!!s.scull,
      stamina:p.stamina,winded:p.winded,rhythm:p.rhythm},
    task,hint
  };
}
// 泳中的成就横幅。
function achievementFx(club,n){
  const a=club.achievements().find(x=>x.id===n.achievement);
  if(!a)return null;
  return {kind:'achievement',name:a.name+(a.tiers>1?' '+ROMAN[n.to-1]:''),text:a.descs[n.to-1]||a.desc,
    reward:a.due.coins?{kind:'coin',amount:a.due.coins}:null};
}

// ——— 3. 暂停与离馆结算 ———
function pause(s,club){
  const visit=club.session()||{meters:0,lengths:0,coins:0,seconds:0},v=s.venue;
  return {venue:{id:v.id,name:v.name,loop:v.loop},distance:Math.floor(visit.meters+1e-7),laps:visit.lengths,coins:visit.coins,
    find:club.waterReward(true),boost:!s.race?boost(club):null,
    seconds:visit.seconds,keyboard:s.keyboard,reef:s.reef,loop:s.venue.loop,guide:!!s.reef&&!s.race&&!club.preview,task:club.preview||s.race?null:hudTask(club,s.seek,visit.task),zen:club.ledger.zen,
    // 试游：这个馆还没解锁，是凭一次试游资格进来的。
    trial:visit.paid==='pass',race:s.race?.name||'',invite:club.invitation()?.name,breast:!!s.scull,canSwitch:!s.race&&!s.drill&&!club.preview&&s.mode!=='turn',preview:!!club.preview};
}
// 离馆后调用。before 是入水时的快照 {level:club.level(), speed, meters}（刷新页面后是接着游那一刻的）：
// 经验条从快照画到现在，新纪录和快照里的最好成绩比；快照里还没有成绩（新号第一次入馆）就没有可比的，不标新纪录。
// 没有快照就按现在的等级显示，不标升级和新纪录。最高速度到 3.3 m/s 封顶后只会打平，打平不算新纪录。
function result(club,{before=null,thumb=()=>''}={}){
  const r=club.settlement,l=club.level();
  if(!r)return null;
  const v=club.venues().find(x=>x.id===r.venue),top=r.speed;
  // 泳中的经验只来自里程，1 米 1 点。
  const xp=r.xp;
  const cap=x=>x.level>=x.max;
  const from=before?before.level:l;
  return {
    venue:{id:v.id,name:v.name,loop:v.loop,thumb:thumb(v.id)},
    distance:Math.floor(r.meters+1e-7),laps:r.lengths,topSpeed:top,seconds:r.seconds,glides:r.glides>0?r.glides:null,breast:!!r.breast,
    letter:r.letter,delivered:r.delivered,voyage:r.voyage,
    records:{distance:!!before&&before.meters>0&&r.meters>before.meters+.5,topSpeed:!!before&&before.speed>0&&top>before.speed+.005},
    chain:r.chain,duos:r.duos,linked:r.linked,wallDuos:r.wallDuos,
    coins:r.coins,xp,
    level:{level:l.level,from:from.level,xp:cap(l)?1:l.into,xpNext:cap(l)?1:l.need,
      start:from.level===l.level?from.into:0},
    sponsor:club.offer('swim_sponsor')?0:r.sponsor,boostCoins:r.boostCoins,ready:club.houseReady()
  };
}

// ——— 4. 商店 / 更衣室 ———
const SOURCE={signin:['七日签到第七天赠送','checkin'],achievement:['成就奖励','achievements'],chest:['活跃宝箱掉落','tasks'],level:['泳社等级奖励','']};
const SLOT_ICON={band:'band',watch:'watch',nail:'hand'};
// 可以空着的槽位在界面里各有一件「空」物品：卸下美甲是「本色」，摘下手表是「不戴」。
const BARE='nail_none',UNWORN={nail:BARE,watch:'watch_none'};
const EMPTY={nail:['本色','不涂甲油'],watch:['不戴','摘下手表，右腕空着']};
function item(club,i){
  const src=i.owned?['','']:i.id==='sea_glass'?['累计签到第 2 天赠送','checkin']:SOURCE[i.source]||['',''];
  return {id:i.id,slot:i.slot,name:i.name,rarity:i.rarity,price:i.price||0,owned:i.owned,equipped:i.equipped,
    // was：八折生效时的原价（没有折扣为 0）；discount：现在能看广告拿今天的八折。
    was:i.was||0,discount:i.onSale&&!i.owned&&!club.offer('shop_discount'),wished:i.wished,
    discounted:i.onSale?salePrice(i.price):0,cover:checkout(club,i)?.label,
    // trial：现在能不能看广告试戴；trying：已经试戴上了，下次入馆生效。
    trial:!i.owned&&!i.trial&&!club.offer('try_on',{item:i.id}),trying:i.trial,
    source:src[0],go:src[1],desc:i.trial?'试戴中，下次入馆时戴上，离馆后归还':'',...swatch(i)};
}
function funding(club,id,item){
  const arg=club.fund(id,item);
  return arg&&{...arg,token:[item,arg.day,arg.left,arg.amount].join(':')};
}
// Only promise an affordable checkout if one completed video guarantees it.
// Use the live price, including any discount the player already earned.
function checkout(club,i,build=false){
  if(!i||i.owned)return null;
  const day=club.today,price=build?i.cost:i.price,gap=price-club.coins;
  if(!(gap>0))return null;
  function quote(id,label,text,paid=price,arg={}){
    return {id,label,text,paid,arg,gap,token:[day,i.id,price,gap,id,club.adStatus(id,arg).left].join(':')};
  }
  if(!build&&salePrice(price)<=club.coins&&!club.offer('shop_discount')){
    const sale=salePrice(price);
    return quote('shop_discount','八折购买','看完视频，今天下一件八折，折后 '+sale.toLocaleString('en-US')+' 金币',sale);
  }
  for(const id of build?['build_fund']:['shop_gap','wish_fund']){
    const arg=club.fund(id,i.id);
    if(arg?.amount>0)return quote(id,arg.amount===gap?'视频补齐':'视频补贴','看完视频补 '+arg.amount+' 金币',price,arg);
  }
  const [lo,hi]=PLACEMENT.free_chest.reward.coins;
  if(gap<=lo&&!club.offer('free_chest'))return quote('free_chest','开箱补齐','看完视频开宝箱，领 '+lo+'–'+hi+' 金币');
  return null;
}
function wardrobe(club,{mode='shop',slot='',selected=''}={}){
  const shop=club.shop(),w=club.wallet(),items=shop.items.map(i=>item(club,i));
  for(const s of shop.slots.filter(x=>UNWORN[x.id])){
    const at=items.findIndex(i=>i.slot===s.id),[name,desc]=EMPTY[s.id];
    if(at>=0)items.splice(at,0,{id:UNWORN[s.id],slot:s.id,name,rarity:1,price:0,owned:true,
      equipped:!s.equipped,was:0,discount:false,trial:false,trying:false,source:'',go:'',desc,color:'',finish:''});
  }
  const slots=shop.slots.map(x=>({id:x.id,name:x.name,icon:SLOT_ICON[x.id]||'band',badge:0}));
  const ids=slots.map(x=>x.id),ads=adsOn(club);
  return {mode,vip:w.vip,wallet:{coins:w.coins,tickets:w.tickets,freeEntry:w.freeEntry},slots,slot:ids.includes(slot)?slot:ids[0],
    items,selected,fund:mode==='shop'?funding(club,'wish_fund',club.wish()?.id):null,
    earnCoins:!club.offer('free_chest'),topup:topupButtons(club,w,ads)};
}

// ——— 5. 成就 ———
const ACH_TABS=[
  ['all','全部','trophy',null],['swim','游程','dist',['distance','venue','lengths']],['skill','技巧','stroke',['speed','endurance']],
  ['explore','探索','eye',['explore']],['collect','收藏','band',['collect']],['club','泳社','checkin',['club']],['secret','隐藏','question',['secret']]
];
const ACH_CAT={};
for(const [id,,,groups] of ACH_TABS)for(const g of groups||[])ACH_CAT[g]=id;
const ACH_ICON={distance:'dist',venue:'dist',lengths:'laps',speed:'speed',endurance:'time',explore:'eye',collect:'band',club:'checkin',secret:'mystery'};
function achievementRow(club,a){
  const state=a.claimable?'claim':a.done?'done':'doing';
  // 展示的那一档（从 0 起）：有待领的就是待领的第一档，否则是下一档。
  const i=a.claimable?a.claimed:Math.min(a.tier,a.tiers-1),goal=a.goals[i],order=a.orders[i],unit=a.units[i],min=order==='min';
  // value 是下一档读的那个统计：展示的就是下一档时才用得上。
  const best=a.value==null?null:shown(a.value,a.unit);
  return {
    id:a.id,cat:ACH_CAT[a.group]||'swim',name:a.name,icon:ACH_ICON[a.group]||'trophy',hidden:a.secret,
    // 说明是成就表里的原话。用时类成就越小越好：没达成时 value 留 0，最好成绩单独在 best（还没有成绩是 null），怎么写由界面定。
    desc:a.descs[i],
    tier:i+1,tiers:a.tiers,tierName:a.tiers>1?ROMAN[i]:'',
    value:state!=='doing'?goal:min?0:Math.min(goal,best||0),goal,unit,
    reward:{kind:'coin',amount:state==='claim'?a.due.coins:a.reward?a.reward.coins:0},
    state,order,best:min&&a.order==='min'?best:null,
    // 一次领取实际到手的全部（待领各档之和）。
    rewards:state==='claim'?rewards(club,a.due):[]
  };
}
function achievements(club,{tab='all'}={}){
  const list=club.achievements(),rows=list.map(a=>achievementRow(club,a));
  const claim=rows.filter(r=>r.state==='claim');
  return {
    tabs:ACH_TABS.map(([id,name,icon])=>({id,name,icon,badge:claim.filter(r=>id==='all'||r.cat===id).length})),
    tab:ACH_TABS.some(t=>t[0]===tab)?tab:'all',
    done:list.reduce((n,a)=>n+a.tier,0),total:list.reduce((n,a)=>n+a.tiers,0),
    claimTotal:{kind:'coin',amount:claim.reduce((n,r)=>n+r.reward.amount,0)},
    rows
  };
}

// ——— 6. 任务 ———
const TASK_ICON={meters:'dist',sessionMeters:'dist',lengths:'laps',turns:'laps',chain:'stroke',strokes:'stroke',breaths:'buoy',notes:'eye',
  seconds:'time',streak:'time',visits:'checkin',buys:'shop',equips:'band',swift0:'speed',dailyTasks:'tasks',hits:'medal',finishes:'rank',glides:'stroke',kicks:'laps',sightings:'eye',float:'time'};
// Use stable task IDs so a late press during a date change never points at a new slot.
const taskGo=t=>t.stat==='buys'?'shop':t.stat==='equips'?'locker':t.stat==='dailyTasks'?'daily':t.id;
function tasks(club,{tab='daily',now=Date.now()}={}){
  const t=club.tasks(),kind=tab==='weekly'?'weekly':'daily';
  const row=x=>{
    const state=x.claimed?'done':x.done?'claim':'doing';
    return {id:x.kind+':'+x.slot,name:x.name,icon:TASK_ICON[x.stat]||'tasks',
      ...taskProgress(x),points:x.reward.activity||0,
      reward:{kind:'coin',amount:x.reward.coins},rewards:rewards(club,x.reward),state,
      swap:x.kind==='daily'&&state==='doing'&&!club.offer('task_swap',{slot:x.slot}),
      go:state==='doing'?taskGo(x):''};
  };
  const list=t[kind].map(row),count=k=>t[k].filter(x=>x.done&&!x.claimed).length;
  return {
    tabs:[{id:'daily',name:'每日',badge:count('daily')+t.chests.filter(c=>c.open&&!c.claimed).length},{id:'weekly',name:'每周',badge:count('weekly')}],
    tab:kind,day:club.today,resetSeconds:kind==='daily'?untilTomorrow(now):untilNextWeek(now),
    swapsLeft:list.some(x=>x.swap)?t.swapLeft:0,
    // 活跃度只来自每日任务，宝箱每天重置；每周任务没有自己的活跃度。
    activity:{value:t.activity,max:100,nodes:t.chests.map((c,i)=>({at:c.at,tier:[0,0,1,1,2][i]||0,
      state:c.claimed?'opened':c.open?'ready':'locked',reward:mainReward(club,c.reward),rewards:rewards(club,c.reward)}))},
    list
  };
}

// ——— 7. 七日签到 ———
// 心愿优先。鲸歌岛还没开放时，利用同一位置提示第二次签到。
function returnGoal(club){
  const wish=club.wish();
  if(wish)return {wish};
  const g=club.signin();
  const island=g.previewIsland?(g.signed?'tomorrow':g.total?'today':'first'):'';
  return {wish,island};
}
function checkin(club){
  const g=club.signin(),today=g.bonus||g.days[g.day-1]?.reward||{};
  const island=g.previewIsland;
  const next=g.total===0?'第 2 天 · 海玻璃串'+(island?'和鲸歌岛':''):
    g.total===1?(g.signed?'明天':'今天')+'领海玻璃串'+(island?' · 解锁鲸歌岛':''):'';
  return {streak:g.streak,next,previewIsland:island,
    extra:{coins:today.coins||0,tickets:today.tickets||0},canDouble:!club.offer('signin_double'),
    days:g.days.map(x=>({day:x.day,state:x.claimed?(x.today?'claimed':'done'):x.today?'today':'future',
      reward:mainReward(club,x.reward),rewards:rewards(club,x.reward),big:x.day===7}))};
}

// ——— 8. 选手与头像 ———
// 头像：face 是预设头像 id，一定有，账号头像取不到时垫在底下；photo 是要显示的账号头像地址，没有为空。
// 玩家没挑过（club.avatar 为空）或挑的就是账号头像时，有账号头像就用它；否则是挑的那张预设，没挑过是跟选手同性别的那张。
function face(club,photo=''){
  const pick=club.avatar,preset=FACES.find(pick)?pick:FACES.BY_HAND[club.ledger.hand]||FACES.BY_HAND.male;
  return {face:preset,photo:(!pick||pick==='host')&&photo?photo:''};
}
// 头像面板：photo 是账号头像地址（有才多一格），selected 是现在显示的那格（'host' 或预设 id），locked 的预设标出几级解锁。
function avatar(club,{photo=''}={}){
  const f=face(club,photo);
  return {photo:photo||'',selected:f.photo?'host':f.face,
    items:club.avatars().map(a=>({id:a.id,locked:a.locked,level:a.level}))};
}
const SWIMMERS={male:{name:'男选手',desc:'指节分明，手臂结实'},female:{name:'女选手',desc:'手指修长，可以配美甲'}};
// first：新存档第一次选，不能关闭。nail：玩家在这个界面里点选的甲色（BARE 或已拥有的美甲 id），没点过为空：
// 这时显示现在戴着的；第一次选手时显示运营层会随手型送上的那款（女手是裸粉）。
function swimmer(club,{first=false,selected='',nail=''}={}){
  const shop=club.shop(),worn=shop.slots.find(x=>x.id==='nail'),hand=selected||club.hand||'female';
  const current=worn&&worn.equipped||(first&&FIRST_NAIL[hand])||BARE;
  const nails=[{id:BARE,color:'',finish:'',name:'本色'}].concat(
    shop.items.filter(i=>i.slot==='nail'&&i.owned).map(i=>({id:i.id,...swatch(i),name:i.name})));
  return {first,selected:hand,
    options:club.hands().map(h=>({id:h.id,...(SWIMMERS[h.id]||{name:h.name,desc:''})})),
    nail:nails.some(n=>n.id===nail)?nail:current,nails};
}

// ——— 9. 设置与弹出 ———
const {QUALITIES,SCALES}=require('../platform/quality.js');
function settings(club,{canVibrate=false,version=''}={}){
  const set=club.settings;
  // 音量开关：开 = 100，关 = 0。
  return {music:set.music?100:0,ambient:set.ambient?100:0,vibrate:canVibrate&&set.vibrate,calm:set.calm,zen:set.zen,quiet:set.quiet,analytics:set.analytics,
    canVibrate,scale:set.scale,scales:SCALES,quality:set.quality,qualities:QUALITIES,fps:set.fps,version,playerId:''};
}
function rewardPop(club,title,reward,{canDouble=false,doubleText=''}={}){
  const l=club.level();
  const totals=canDouble?null:{coin:club.coins,ticket:club.tickets,level:l.level,remain:Math.max(0,l.need-l.into)};
  const list=rewards(club,reward);
  if(reward?.activity)list.push({kind:'bolt',amount:reward.activity});
  return {kind:'reward',title,rewards:list,canDouble,doubleText,totals};
}
function gearPop(club,id){
  const i=ITEMS[id];
  return i?{kind:'gear',title:i.slot==='nail'?'新美甲':'新腕饰',gear:gear(i),rewards:[]}:null;
}
// list: club.claimLevel() 的返回值。
function levelPop(club,list,thumb=()=>''){
  const top=list[list.length-1].level,first=list[0].level;
  const sum=sumRewards(list.map(x=>x.reward));
  const unlocked=club.venues().filter(v=>!v.signedOpen&&v.unlockLevel>=first&&v.unlockLevel<=top);
  const next=unlocked[unlocked.length-1];
  return {kind:'levelup',title:'泳社升级',from:first-1,level:top,rewards:rewards(club,sum),
    venue:next&&{id:next.id,name:next.name,thumb:thumb(next.id)},
    unlocks:unlocked.map(v=>'新场馆开放 · '+v.name)};
}
// 金币 / 泳券的「+」：只列真能领到的途径，一条都没有时 offers 为空，入口不该出现。
// 每条带 state：ready 现在能领 | wait 冷却中（seconds 秒后可领）| full 泳券满了 | out 今天领完 | off 别的原因暂时领不了；
// 只有 ready 可点（disabled 为假）。冷却的秒数每秒在变，控制器每秒重算一次，界面就地改字。
function topup(club,kind){
  const offers=[];
  function add(id,reward,extra=''){
    const p=club.adStatus(id);
    if(['unavailable','preview','vip'].includes(p.reason))return;
    const state=!p.left?'out':p.reason==='cooldown'?'wait':p.reason==='full'?'full':p.reason?'off':'ready';
    offers.push({id,ad:true,reward,left:p.left,max:p.daily,state,disabled:state!=='ready',seconds:state==='wait'?p.wait:0,
      note:state==='wait'?clock(p.wait)+' 后可以再领':state==='full'?'泳券满了，用掉再来':state==='out'?'今天领完了，明天再来'
        :state==='off'?'现在领不了':'今天还可以领 '+p.left+' 次'+extra});
  }
  if(kind==='ticket'){
    add('tickets',{kind:'ticket',amount:PLACEMENT.tickets.reward.tickets});
    if(club.raceTicket&&!club.active)offers.push({id:'race',reward:{kind:'ticket',amount:1},note:'免券参赛，完赛即得'});
  }
  else{const [lo,hi]=PLACEMENT.free_chest.reward.coins;add('free_chest',{kind:'coin',amount:lo},' · 随机 '+lo+'–'+hi+' 枚');}
  return {kind:kind==='ticket'?'ticket':'coin',offers};
}

module.exports={returnGoal,avatar,lobby,learningBusiness,chest,boost,hud,hudTask,achievementFx,pause,result,wardrobe,achievements,tasks,checkin,swimmer,settings,gear,checkout,
  rewardPop,gearPop,levelPop,topup,rewards,sumRewards,adsOn,adReason,clock,untilTomorrow,untilNextWeek,BARE,UNWORN,funding};
