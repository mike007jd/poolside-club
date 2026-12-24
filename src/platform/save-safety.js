'use strict';
const {VERSION}=require('../meta/profile.js');
const {levelOf}=require('../meta/level.js');
const {freeEntry}=require('../meta/ads.js');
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
    (d.transactions===undefined||record(d.transactions)&&Object.values(d.transactions).every(count))&&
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
  if(freeEntry(prev)&&!freeEntry(next))return false;
  if(next.level.claimed<prev.level.claimed||next.signin.total<prev.signin.total||
    next.ads.rewarded<prev.ads.rewarded||next.house.cups<prev.house.cups||
    (next.business?.stamps||0)<(prev.business?.stamps||0))return false;
  if(Object.keys(prev.transactions||{}).some(k=>(next.transactions?.[k]||0)<prev.transactions[k]))return false;
  return extraItems(prev).every(k=>!!next.shop.owned[k])&&
    Object.keys(prev.redeemed||{}).every(k=>Object.prototype.hasOwnProperty.call(next.redeemed||{},k))&&
    Object.keys(prev.house.levels||{}).every(k=>(next.house.levels?.[k]||0)>=prev.house.levels[k]);
}
// Only a recorded debit can explain a smaller balance. Old v4 saves have
// zero counters. An unstarted visit is a refundable reservation.
function canReplace(next,prev){
  if(!covers(next,prev))return false;
  if(!hasProgress(prev))return true;
  const spent=k=>(next.transactions?.[k]||0)-(prev.transactions?.[k]||0);
  const reserved=(d,kind)=>!!d.active&&!d.visit.started&&d.visit.paid===kind;
  const tickets=d=>d.tickets+Number(reserved(d,'ticket'));
  if(next.coins+spent('coins')<prev.coins||tickets(next)+spent('tickets')<tickets(prev))return false;
  const passes=d=>new Set([...Object.keys(d.passes||{}),...(reserved(d,'pass')?[d.active]:[])]);
  const held=passes(next);
  for(const id of passes(prev))if(!held.has(id)&&!spent('pass:'+id))return false;
  for(const [id,trip] of Object.entries(prev.voyages||{})){
    if(trip?.held&&!next.voyages?.[id]?.held&&!spent('voyage:'+id))return false;
    if(trip?.stamped&&!next.voyages?.[id]?.stamped)return false;
  }
  if(prev.trial?.item&&prev.trial.item!==next.trial?.item&&!spent('trial:'+prev.trial.item))return false;
  if(prev.discount!=null&&prev.discount>=prev.day&&next.day<=prev.discount&&
    next.discount!==prev.discount&&!spent('discount'))return false;
  return (prev.boostTo||0)<=Math.max(next.boostTo||0,next.stats.all.meters||0);
}
// openedAt is stamped once when a game begins and stays with every copy of it.
const sameGame=(a,b)=>(a?.openedAt||0)===(b?.openedAt||0);
const continues=(next,prev)=>sameGame(next,prev)&&canReplace(next,prev);
module.exports={canReplace,sameGame,continues,validSave,hasHand,hasProgress,infoOf,saveScore,compareScore,covers};
