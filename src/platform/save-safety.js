'use strict';
const {VERSION}=require('../meta/profile.js');
const {levelOf}=require('../meta/level.js');
const STARTERS=new Set(['deep_weave','nail_nude']);
const record=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const count=n=>Number.isSafeInteger(n)&&n>=0;
const amount=n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER;
const hasHand=d=>d?.hand==='male'||d?.hand==='female';

// All shipped builds use v4. Check structural invariants before the game
// normalizers can turn broken values into fresh defaults. Prices may change.
function validSave(d){
  return d?.v===VERSION&&(hasHand(d)||d.hand==='')&&
    [d.level,d.shop?.owned,d.house?.levels,d.ads,d.stats?.all,d.settings,d.signin,d.achievements,d.tasks,d.competition].every(record)&&
    count(d.coins)&&count(d.tickets)&&amount(d.level.xp)&&count(d.level.claimed)&&
    count(d.ads.rewarded)&&count(d.signin.total)&&count(d.house.cups)&&
    Object.values(d.house.levels).every(count)&&Object.values(d.shop.owned).every(n=>n===1)&&
    Object.values(d.stats.all).every(amount)&&
    (!d.active||typeof d.active==='string'&&record(d.visit))&&
    (d.redeemed===undefined||record(d.redeemed))&&
    (hasHand(d)||!earned(d));
}
const extraItems=d=>Object.keys(d.shop.owned).filter(k=>!STARTERS.has(k));
function earned(d){
  const all=d.stats.all;
  return !!(d.level.xp||all.meters||all.seconds||all.visits||d.signin?.total||d.ads.rewarded||d.coins||d.tickets>3||
    extraItems(d).length||Object.keys(d.redeemed||{}).length||d.house.cups||d.business?.stamps);
}
const hasProgress=d=>validSave(d)&&hasHand(d)&&earned(d);
const infoOf=d=>({
  level:levelOf(d.level.xp),metres:Math.floor(d.stats.all.meters||0),coins:d.coins,tickets:d.tickets,
  seconds:Math.floor(d.stats.all.seconds||0),visits:d.stats.all.visits||0,
  items:Object.keys(d.shop.owned).length,cups:d.house.cups,at:d.savedAt||0
});
function saveScore(d){
  if(!validSave(d))return [0];
  const a=d.stats.all;
  return [1,+hasProgress(d),+hasHand(d),d.level.xp,a.meters||0,a.visits||0,a.seconds||0,
    d.signin.total,d.ads.rewarded,extraItems(d).length,Object.keys(d.redeemed||{}).length,d.savedAt||0,d.day||0,d.coins,d.tickets];
}
function compareScore(a,b){
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]-b[i];
  return 0;
}
// Wallet balances are spendable. Lifetime totals and permanent grants aren't.
function covers(next,prev){
  if(!validSave(next)||!validSave(prev))return false;
  if(!hasProgress(prev))return true;
  if(!hasProgress(next)||next.level.xp<prev.level.xp)return false;
  for(const k of ['meters','visits','seconds','buys','strokes'])
    if((next.stats.all[k]||0)<(prev.stats.all[k]||0))return false;
  if(next.level.claimed<prev.level.claimed||next.signin.total<prev.signin.total||
    next.ads.rewarded<prev.ads.rewarded||next.house.cups<prev.house.cups||
    (next.business?.stamps||0)<(prev.business?.stamps||0))return false;
  return extraItems(prev).every(k=>!!next.shop.owned[k])&&
    Object.keys(prev.redeemed||{}).every(k=>Object.prototype.hasOwnProperty.call(next.redeemed||{},k))&&
    Object.keys(prev.house.levels||{}).every(k=>(next.house.levels?.[k]||0)>=prev.house.levels[k]);
}
// Across independent copies, a smaller balance alone cannot establish a
// legitimate purchase. Require evidence of progression or spending.
function canReplace(next,prev){
  if(!covers(next,prev))return false;
  if(!hasProgress(prev)||next.coins>=prev.coins&&next.tickets>=prev.tickets)return true;
  return next.level.xp>prev.level.xp||(next.stats.all.meters||0)>(prev.stats.all.meters||0)||
    (next.stats.all.visits||0)>(prev.stats.all.visits||0)||extraItems(next).length>extraItems(prev).length||
    Object.keys(next.house.levels).some(k=>next.house.levels[k]>(prev.house.levels[k]||0));
}
module.exports={canReplace,validSave,hasHand,hasProgress,infoOf,saveScore,compareScore,covers};
