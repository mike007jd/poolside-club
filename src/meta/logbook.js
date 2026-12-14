'use strict';
// Seven local club days, independent of the leaderboard's Monday reset.
// The current day is always read from the live distance counters.
const {VENUES,venue}=require('../venues.js');
const {obj,int,whole}=require('./profile.js');
const GOALS=[100,300,600,1000],REWARDS=[30,50,70,100];
const goal=value=>GOALS.includes(value)?value:GOALS[0];
function normalize(raw){
  const o=obj(raw),past=[];
  for(const item of Array.isArray(o.past)?o.past.slice(-6):[]){
    const r=obj(item);
    if(!Number.isSafeInteger(r.day)||!int(r.metres)||past.some(x=>x.day===r.day))continue;
    past.push({day:r.day,metres:int(r.metres),seconds:int(r.seconds),strokes:int(r.strokes),chain:int(r.chain),
      venue:venue(r.venue)?.id||'sunset',goal:goal(r.goal),claimed:!!r.claimed});
  }
  return {past,goal:goal(o.goal),claimed:!!o.claimed};
}
function logbook(state,read){
  function current(day){
    let place='sunset',best=0;
    for(const v of VENUES){
      const metres=read('day.meters:'+v.id);
      if(metres>best){best=metres;place=v.id;}
    }
    return {day,metres:whole(read('day.meters')),seconds:whole(read('day.seconds')),strokes:read('day.strokes'),chain:read('day.chain'),
      venue:place,goal:state.goal,claimed:state.claimed};
  }
  function next(previous,today){
    const row=previous!=null&&current(previous);
    const cutoff=previous??today;
    state.past=state.past.filter(r=>r.day>=today-6&&r.day<cutoff);
    if(row&&row.metres&&previous>=today-6)state.past.push(row);
    state.claimed=false;
  }
  function set(value){
    if(!GOALS.includes(value)||state.claimed||value===state.goal)return false;
    state.goal=value;return true;
  }
  function get(day,today){
    if(!Number.isSafeInteger(day)||day<today-6||day>today)return null;
    const row=day===today?current(day):state.past.find(x=>x.day===day);
    if(!row)return null;
    const complete=row.metres>=row.goal;
    return {...row,complete,due:complete&&!row.claimed,coins:REWARDS[GOALS.indexOf(row.goal)]};
  }
  function view(today){
    const days=Array.from({length:7},(_,i)=>{
      const day=today+i-6;
      return get(day,today)||{day,metres:0,goal:0,seconds:0,strokes:0,chain:0,venue:''};
    });
    return {days,goals:GOALS,today:days[6],total:days.reduce((n,x)=>n+x.metres,0),
      active:days.filter(x=>x.metres).length,due:days.filter(x=>x.due).length};
  }
  function available(day,target,today){
    const row=get(day,today);
    return row?.due&&row.goal===target?row.coins:0;
  }
  function take(day,target,today){
    const coins=available(day,target,today);
    if(coins)(day===today?state:state.past.find(x=>x.day===day)).claimed=true;
    return coins;
  }
  return {next,set,view,available,take};
}
module.exports={logbook,normalize,GOALS};
