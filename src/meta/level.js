'use strict';
// Club level from experience: one point per metre plus task and achievement rewards.
// The second venue (level 2) opens within the first few minutes, the third (level 4) in about half an
// hour, the fourth (level 6) not before a second sitting, and the last (level 12) after some 21 km.
const {obj,num,int}=require('./profile.js');
const {VENUES,BY_ID}=require('../venues.js');
const MAX=30;
// Experience needed to go from `level` to `level+1`.
const need=level=>level>=MAX?Infinity:350*level-150;
const START=[0];
for(let l=1;l<MAX;l++)START.push(START[l-1]+need(l));
function levelOf(xp){
  let l=1;
  while(l<MAX&&xp>=START[l])l++;
  return l;
}
// Reward for reaching `level` (2..MAX).
function rewardOf(level){
  const r={coins:5*level};
  if(level%3===0)r.tickets=2;
  if(level===10)r.item='koi_scale';
  if(level===20)r.item='dawn_regatta';
  if(level===MAX)r.coins+=250;
  return r;
}
const unlockOf=id=>Object.prototype.hasOwnProperty.call(BY_ID,id)?BY_ID[id].unlockLevel:Infinity;
function normalize(raw){
  const o=obj(raw);
  return {xp:num(o.xp),claimed:Math.min(levelOf(num(o.xp)),Math.max(1,int(o.claimed)))};
}
function createLevel(state){
  const level=()=>levelOf(state.xp);
  // Returns levels newly reached.
  function add(xp){
    const before=level();
    state.xp+=Math.max(0,+xp||0);
    const after=level(),out=[];
    for(let l=before+1;l<=after;l++)out.push(l);
    return out;
  }
  // Claims every pending level reward at once; returns them in order.
  function claim(){
    const out=[];
    while(state.claimed<level())out.push({level:++state.claimed,reward:rewardOf(state.claimed)});
    return out;
  }
  function info(){
    const l=level(),cap=l>=MAX;
    return {level:l,max:MAX,xp:Math.floor(state.xp),into:Math.floor(state.xp-START[l-1]),
      need:cap?0:need(l),claimable:l-state.claimed,
      next:cap?null:{level:l+1,reward:rewardOf(l+1)},
      unlocks:VENUES.map(v=>({venue:v.id,level:v.unlockLevel,unlocked:l>=v.unlockLevel}))};
  }
  return {add,claim,info,level,unlocked:id=>level()>=unlockOf(id),claimable:()=>level()-state.claimed};
}
module.exports={createLevel,normalize,levelOf,need,rewardOf,START,MAX};
