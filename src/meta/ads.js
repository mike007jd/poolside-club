'use strict';
// Ad placements with daily caps and cooldowns, plus VIP progress from completed rewarded ads.
// Context rules (for example "needs an unlocked venue") live in the facade.
// Ads are the fast lane: a player who watches what is on offer earns about three times the coins of one who
// watches none (check.cjs holds this to simulated players), and every single ad is worth minutes of swimming.
// What holds them is a daily count or a cooldown each. No ad pays experience: levels come from the water.
// The facade checks each placement against its context before offering it.
const {obj,int,num}=require('./profile.js');
const VIP_ADS=15;
const PLACEMENTS=[
  // id, type, daily cap, cooldown seconds (minimum gap for interstitials), reward description
  ['distance_double','rewarded',1,0,{double:'distance'},'达成个人里程目标后，泳历奖励双倍'],
  ['letter_double','rewarded',1,0,{double:'letter'},'完成泳友邀约后，回信礼金双倍'],
  ['group_order','rewarded',3,0,{cups:3},'完成调饮后接团购，额外收三杯小费'],
  ['house_double','rewarded',1,0,{double:'coffee'},'咖啡吧营收双倍'],
  ['race_sponsor','rewarded',5,0,{cap:100},'泳赛赞助金，随奖牌和个人纪录增加'],
  ['tickets','rewarded',5,0,{tickets:3},'补充 3 张泳券'],
  ['swim_sponsor','rewarded',10,0,{min:40,cap:300},'游满 50 米，离馆赞助 40–300 金币'],
  ['swim_boost','rewarded',6,0,{boost:2,meters:1000},'接下来 1,000 米里程金币 ×2，可跨馆'],
  ['free_chest','rewarded',7,600,{coins:[100,140]},'免费宝箱：随机金币'],
  ['signin_double','rewarded',1,0,{double:'signin'},'签到金币与泳券双倍（经验、腕饰不翻倍）'],
  ['task_double','rewarded',6,0,{double:'task',min:20},'任务与活跃宝箱金币双倍（20 枚起，经验不翻倍）'],
  ['achievement_double','rewarded',6,0,{double:'achievement',min:20},'成就奖励金币双倍（一次领取 20 枚起，可一键全领，经验不翻倍）'],
  ['shop_discount','rewarded',1,0,{discount:.8},'今天在商店买的下一件八折'],
  ['task_swap','rewarded',1,0,{swap:'daily'},'更换一条今日任务'],
  ['venue_trial','rewarded',3,0,{pass:'venue'},'未解锁场馆试游一次'],
  ['try_on','rewarded',3,0,{trial:'item'},'试戴一件未拥有的装扮一次入馆'],
  ['leave_break','interstitial',3,300,null,'离馆插屏（本次游满 3 分钟）']
].map(([id,type,daily,cooldown,reward,label])=>({id,type,daily,cooldown,reward,label}));
const PLACEMENT=Object.fromEntries(PLACEMENTS.map(p=>[p.id,p]));
// Interstitials only follow a visit of at least this many seconds.
const BREAK_AFTER=180;
function normalize(raw){
  const o=obj(raw),used={},last={};
  for(const p of PLACEMENTS){
    if(int(obj(o.used)[p.id]))used[p.id]=int(obj(o.used)[p.id]);
    if(num(obj(o.last)[p.id]))last[p.id]=num(obj(o.last)[p.id]);
  }
  return {used,last,rewarded:int(o.rewarded)};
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
  // Count a completed ad. Returns true when this completion grants VIP.
  function record(id,now){
    state.used[id]=(state.used[id]||0)+1;state.last[id]=now;
    if(PLACEMENT[id].type!=='rewarded')return false;
    return ++state.rewarded===VIP_ADS;
  }
  return {check,record,left,wait,
    rollDay(){state.used={};},
    get vip(){return state.rewarded>=VIP_ADS;},
    get rewarded(){return state.rewarded;},
    list:now=>PLACEMENTS.map(p=>({id:p.id,type:p.type,label:p.label,daily:p.daily,cooldown:p.cooldown,
      left:left(p.id),wait:wait(p.id,now),reward:p.reward&&JSON.parse(JSON.stringify(p.reward))}))};
}
module.exports={createAds,normalize,PLACEMENTS,PLACEMENT,VIP_ADS,BREAK_AFTER};
