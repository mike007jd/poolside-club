'use strict';
// The weekly programme is a calendar of the game's three real events. It never
// resets their TapTap scores. A week belongs to the quarter of its Monday.
const {DAY,weekOf}=require('./calendar.js');
const {obj,int}=require('./profile.js');
const SEASONS=['春潮赛季','海风赛季','逐浪赛季','极光赛季'];
const ROTATION=['daily','sprint','lake'];
const PRIZES=[{at:3,coins:120},{at:6,coins:200},{at:10,coins:360},{at:12,coins:500}];
const monday=day=>weekOf(day)*7-3;
function start(year,quarter){
  const first=Date.UTC(year,quarter*3,1)/DAY;
  return monday(first+6);
}
function calendar(day,chosen){
  const date=new Date(monday(day)*DAY),year=date.getUTCFullYear();
  const current=Math.floor(date.getUTCMonth()/3);
  const quarter=Number.isInteger(chosen)&&SEASONS[chosen]?chosen:current;
  const first=start(year,quarter),end=start(year,quarter+1);
  const total=(end-first)/7,index=(monday(day)-first)/7;
  return {year,quarter,name:SEASONS[quarter],first,end,total,index,current};
}
// Keep the rotation continuous across changes of season, years and leap weeks.
const eventAt=day=>ROTATION[((weekOf(day)-weekOf(Date.UTC(2026,0,5)/DAY))%3+3)%3];
function normalize(raw){
  const o=obj(raw);
  const weeks=Array.isArray(o.weeks)?o.weeks.filter(w=>Number.isSafeInteger(w)&&monday(w)===w):[];
  return {weeks:[...new Set(weeks)].slice(-53),due:int(o.due)};
}
function view(state,day){
  const cal=calendar(day),week=monday(day);
  const weeks=state.weeks.filter(w=>w>=cal.first&&w<=week&&monday(w)===w);
  const count=weeks.length,won=weeks.includes(week),next=PRIZES.find(p=>p.at>count);
  const event=eventAt(day),bonus=next?.at===count+1?next.coins:60;
  return {...cal,week,event,won,bonus,count,next,due:state.due,weeks};
}
function finish(state,day,id){
  const s=view(state,day);
  if(s.event!==id||s.won)return null;
  // Keep the other three tabs' completed weeks until the programme year ends.
  const first=start(s.year,0);
  state.weeks=[...state.weeks.filter(w=>w>=first&&w<s.week),s.week];
  // Earned but unclaimed coins survive a change of week or season.
  state.due+=s.bonus;
  return {name:s.name,number:s.index+1,count:s.count+1,coins:s.bonus};
}
function programme(state,day,chosen){
  const s=calendar(day,chosen);
  const weeks=Array.from({length:s.total},(_,i)=>{
    const from=s.first+i*7;
    return {number:i+1,from,to:from+6,id:eventAt(from),won:state.weeks.includes(from),
      active:i===s.index,past:i<s.index};
  });
  return {...s,weeks,tabs:SEASONS,prizes:PRIZES};
}
module.exports={normalize,view,finish,programme};
