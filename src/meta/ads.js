'use strict';
// Ad placements with daily caps and cooldowns, plus VIP progress from completed rewarded ads.
// Context rules (for example "needs an unlocked venue") live in the facade.
// Coins from ads are held by caps, cooldowns and a ceiling per ad, not by small rewards: a new player who watches
// every ad on offer earns about a fifth to a quarter more in the first half hour (check.cjs holds this to
// simulated players), and no ad pays experience.
const {obj,int,num}=require('./profile.js');
const VIP_ADS=15;
const PLACEMENTS=[
  // id, type, daily cap, cooldown seconds (minimum gap for interstitials), reward description
  ['tickets','rewarded',6,0,{tickets:3},'补充 3 张泳券'],
  ['settle_double','rewarded',3,0,{double:'session_coins',cap:25},'离馆结算：本次里程金币再领一份（最多 25 枚）'],
  ['signin_double','rewarded',1,0,{double:'signin'},'签到金币与泳券双倍（经验、腕饰不翻倍）'],
  ['task_swap','rewarded',1,0,{swap:'daily'},'更换一条今日任务'],
  ['free_chest','rewarded',4,2400,{coins:[20,40]},'免费宝箱：随机金币'],
  ['venue_trial','rewarded',3,0,{pass:'venue'},'未解锁场馆试游一次'],
  ['try_on','rewarded',3,0,{trial:'item'},'试戴一件未拥有腕饰一次入馆'],
  ['achievement_double','rewarded',2,0,{double:'achievement'},'成就奖励金币双倍（经验不翻倍）'],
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
