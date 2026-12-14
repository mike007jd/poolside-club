'use strict';
// Seven stamps per cycle. Missed days only affect the consecutive-day record.
const {obj,int}=require('./profile.js');
const CYCLE=[
  {coins:30,xp:20},
  {coins:40,xp:20,tickets:1,item:'sea_glass'},
  {coins:50,xp:30},
  {coins:60,xp:30,tickets:2},
  {coins:70,xp:40},
  {coins:90,xp:50,tickets:2},
  {coins:60,xp:60,item:'corona'}
];
function normalize(raw){
  const o=obj(raw);
  const bonus=obj(o.bonus);
  return {bonus:int(bonus.coins)?{coins:int(bonus.coins),tickets:int(bonus.tickets)}:null,
    last:Number.isSafeInteger(o.last)&&Math.abs(o.last)<1e8?o.last:null,
    step:Math.min(6,Number.isFinite(o.step)?Math.max(-1,Math.floor(o.step)):-1),
    total:int(o.total),streak:int(o.streak),best:int(o.best)};
}
function createSignin(state){
  // Index into CYCLE for today's sign-in, or the one already taken today.
  function next(today){
    if(state.last!=null&&state.last>=today)return state.step;
    return (state.step+1)%CYCLE.length;
  }
  const can=today=>state.last==null||state.last<today;
  // Returns {day, reward} or null when already signed today.
  function sign(today){
    if(!can(today))return null;
    const i=next(today);
    state.streak=state.last===today-1?state.streak+1:1;
    state.best=Math.max(state.best,state.streak);
    state.total++;state.last=today;state.step=i;
    return {day:i+1,reward:{...CYCLE[i]}};
  }
  function status(today){
    const i=next(today),signed=!can(today);
    return {signed,canSign:!signed,day:i+1,total:state.total,
      streak:state.last===today||state.last===today-1?state.streak:0,best:state.best,
      days:CYCLE.map((reward,k)=>({day:k+1,reward:{...reward},claimed:k<i||(signed&&k===i),today:k===i}))};
  }
  return {sign,status,can};
}
module.exports={createSignin,normalize,CYCLE};
