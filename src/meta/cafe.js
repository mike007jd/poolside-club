'use strict';
const {hash}=require('./calendar.js');
const RECIPES=[
  {id:'tide',name:'晴湾气泡水',duration:3.4,request:'来点气泡，像刚才溅起来的水花。',reply:'一口青柠，一口夏天。'},
  {id:'sun',name:'落日橙冰',duration:2.9,request:'想把今天的夕阳带回家。',reply:'看，这杯里也有一道晚霞。'},
  {id:'latte',name:'海盐拿铁',duration:3.15,request:'借点咖啡的力气，再游一趟。',reply:'是奶泡先碰到鼻尖的。'},
  {id:'tea',name:'雨庭抹茶',duration:3.65,request:'留一点茶香，慢慢喝。',reply:'有点像听雨庭，清清凉凉的。'}
];
const USUAL={beam:0,bob:1,whitecap:2,dawn:3,veteran:2,curls:0,lifeguard:1,goggles:3,medal:3,ponytail:0,racer:2,freckles:1};
const BONUS=10,PERFECT=.035;
const tipOf=level=>20+level*5;
const maxPay=maxLevel=>tipOf(maxLevel)+BONUS;
function order(day,face,level,receipt){
  const recipe=RECIPES[USUAL[face]];
  if(!recipe)return null;
  const target=[.64,.72,.78,.84][hash(day,face,'mix')%4],tolerance=face==='beam'?.101:.083;
  const tip=tipOf(level);
  return {...recipe,face,day,target,tolerance,tip,bonus:BONUS,receipt:receipt?{...receipt}:null};
}
// A tapered glass has less volume near the base. Integrate its circular cross sections
// at a constant flow rate, then invert volume to obtain the visible height.
function fill(seconds,duration){
  const volume=Math.max(0,Math.min(1,(seconds-.18)/duration));
  const bottom=.57,top=.699;
  return (Math.cbrt(bottom**3+(top**3-bottom**3)*volume)-bottom)/(top-bottom);
}
function judge(ticket,fraction){
  if(!ticket||ticket.receipt||!Number.isFinite(fraction))return null;
  const error=Math.abs(fraction-ticket.target);
  if(error>ticket.tolerance)return null;
  const perfect=error<=PERFECT;
  return {perfect,coins:ticket.tip+(perfect?BONUS:0),extra:false};
}
module.exports={order,fill,judge,RECIPES,tipOf,maxPay,BONUS};
