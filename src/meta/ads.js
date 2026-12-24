'use strict';
// Ad placements with daily caps, anti-misclick cooldowns, and honorary supporter milestone tracking.
// Context rules (for example "needs an unlocked venue") live in the facade.
// Keep anti-replay/duplicate-callback integrity; rewarded video never alters a race result or injects fake scores.
// The facade checks each placement against its context before offering it.
const {obj,int,num}=require('./profile.js');
const {dayOf}=require('./calendar.js');
const VIP_ADS=15;
// The Beijing day a save was opened, or null when an early save kept no date.
const openedDay=save=>save?.house?.firstDay||(Number.isFinite(save?.openedAt)&&save.openedAt>0?dayOf(save.openedAt):null);
// Players who joined by 19 December 2026 (UTC+8) were promised permanent free
// entry at 15 videos. Later players get the one-off gift instead.
const LAST_FREE_DAY=dayOf(Date.UTC(2026,11,19));
// Decided on the first load and then stored, so reaching 15 later never grants it.
// Saves from older builds carry no decision, wherever they come back from.
function freeEntry(save){
  const o=obj(save?.ads),day=openedDay(save);
  if(typeof o.freeEntry==='boolean')return o.freeEntry;
  return int(o.rewarded)>=VIP_ADS&&(day==null||day<=LAST_FREE_DAY);
}
const PLACEMENTS=[
  // id, type, daily cap, cooldown seconds (minimum gap for interstitials), reward
  ['booking_sponsor','rewarded',10,0,{booking:true}], // 每笔订单按人数给固定赞助
  ['opening_gift','rewarded',1,0,{prize:'opening'}],
  ['service_goal','rewarded',8,0,{prize:'goal'}],
  ['wish_fund','rewarded',5,0,{cap:260,metres:50}], // 每 50 米争取一次心愿补贴
  ['shop_gap','rewarded',8,0,{cap:140}], // 购买缺口补贴（大额缺口支持分次补齐）
  ['build_fund','rewarded',8,0,{cap:240}], // 扩建缺口补贴（大额缺口支持分次补齐）
  ['voyage','rewarded',2,0,{pass:'voyage'}], // 每天另有一站凭订单免费进，和试游券分开
  ['distance_double','rewarded',1,0,{double:'distance'}], // 达成个人里程目标后，泳历奖励双倍
  ['letter_double','rewarded',1,0,{double:'letter'}], // 完成泳友邀约后，回信礼金双倍
  ['group_order','rewarded',3,0,{cups:3}], // 完成调饮后接团购，额外收三杯小费
  ['house_double','rewarded',1,0,{double:'coffee'}], // 咖啡吧营收双倍
  ['race_sponsor','rewarded',5,0,{cap:100}], // 泳赛赞助金，随奖牌和个人纪录增加
  ['tickets','rewarded',5,0,{tickets:3}], // 补充 3 张泳券
  ['swim_day','rewarded',6,0,{prize:'milestone'}], // 今日泳程的每一档只能加赠一次
  ['swim_find','rewarded',8,45,{coins:60,first:8,interval:50,span:14}], // 休闲游沿途发现
  ['swim_sponsor','rewarded',10,0,{min:40,cap:300,metres:10}], // 离馆赞助 40–300 金币
  ['swim_boost','rewarded',6,0,{boost:2,meters:1000}], // 接下来 1,000 米里程金币 ×2，可跨馆
  ['free_chest','rewarded',7,15,{coins:[100,140]}], // 免费宝箱：随机金币（15 秒防连点）
  ['signin_double','rewarded',1,0,{double:'signin'}], // 签到金币与泳券双倍（经验、腕饰不翻倍）
  ['task_double','rewarded',6,0,{double:'task',min:5}], // 任务与活跃宝箱金币双倍（5 枚起，经验不翻倍）
  ['achievement_double','rewarded',6,0,{double:'achievement',min:5}], // 成就奖励金币双倍（一次领取 5 枚起，可一键全领，经验不翻倍）
  ['shop_discount','rewarded',1,0,{discount:.8}], // 今天在商店买的下一件八折
  ['task_swap','rewarded',1,0,{swap:'daily'}], // 更换一条今日任务
  ['venue_trial','rewarded',3,0,{pass:'venue'}], // 未解锁场馆试游一次
  ['try_on','rewarded',3,0,{trial:'item'}], // 试戴一件未拥有的装扮一次入馆
  ['leave_break','interstitial',3,300,null] // 离馆插屏（本次游满 3 分钟）
].map(([id,type,daily,cooldown,reward])=>({id,type,daily,cooldown,reward}));
const PLACEMENT=Object.fromEntries(PLACEMENTS.map(p=>[p.id,p]));
// The shop's price once the ad's discount is taken.
const salePrice=price=>Math.round(price*PLACEMENT.shop_discount.reward.discount);
// Interstitials only follow a visit of at least this many seconds.
const BREAK_AFTER=180;
function normalize(raw,save={ads:raw}){
  const o=obj(raw),used={},last={};
  for(const p of PLACEMENTS){
    if(int(obj(o.used)[p.id]))used[p.id]=int(obj(o.used)[p.id]);
    if(num(obj(o.last)[p.id]))last[p.id]=num(obj(o.last)[p.id]);
  }
  return {used,last,rewarded:int(o.rewarded),freeEntry:freeEntry(save)};
}
function createAds(state){
  const left=id=>PLACEMENT[id]?Math.max(0,PLACEMENT[id].daily-(state.used[id]||0)):0;
  const wait=(id,now)=>{
    const p=PLACEMENT[id],at=state.last[id];
    // Never longer than the cooldown itself, whatever the device clock did in between.
    return p&&at?Math.min(p.cooldown,Math.max(0,Math.ceil((at+p.cooldown*1000-now)/1000))):0;
  };
  // Null when the placement may run now, otherwise the reason.
  function check(id,now){
    if(!PLACEMENT[id])return 'unknown';
    if(!left(id))return 'cap';
    if(wait(id,now))return 'cooldown';
    return null;
  }
  // Count a completed ad. Returns true when this completion reaches the honorary milestone.
  function record(id,now){
    state.used[id]=(state.used[id]||0)+1;state.last[id]=now;
    if(PLACEMENT[id].type!=='rewarded')return false;
    return ++state.rewarded===VIP_ADS;
  }
  return {check,record,left,wait,
    rollDay(){state.used={};},
    get vip(){return state.rewarded>=VIP_ADS;},
    get freeEntry(){return state.freeEntry;},
    get rewarded(){return state.rewarded;}};
}
module.exports={createAds,normalize,freeEntry,openedDay,PLACEMENTS,PLACEMENT,salePrice,VIP_ADS,LAST_FREE_DAY,BREAK_AFTER};
