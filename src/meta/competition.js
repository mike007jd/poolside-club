'use strict';
// Save personal bests independently of the optional TapTap service. A daily course
// belongs to its start date. Weekly stamps count days with a finish, never retries.
const {obj,int}=require('./profile.js');
const {EVENTS,course,begin,medal,better,validRecord,MIN_RACE_METRES}=require('../race.js');
const MILESTONES=[{days:2,coins:60},{days:4,coins:110},{days:6,coins:200}];
function normalize(raw,day){
  const o=obj(raw),records={};
  for(const event of EVENTS){
    const row=obj(obj(o.records)[event.id]);
    const saved=Number.isSafeInteger(row.bestDay)&&validRecord(event,row)&&(event.id!=='daily'||row.bestDay===day);
    records[event.id]={score:saved?row.score:0,bestDay:saved?row.bestDay:null,splits:saved&&event.meters?row.splits.slice():[],
      runs:int(row.runs),last:Number.isSafeInteger(row.last)?row.last:null};
  }
  return {records,stamps:Math.min(7,int(o.stamps)),last:Number.isInteger(o.last)?o.last:null,finishes:int(o.finishes)};
}
function createCompetition(state){
  function nextDay(){
    state.records.daily={score:0,bestDay:null,splits:[],runs:0,last:null};
  }
  function nextWeek(){state.stamps=0;state.last=null;}
  function view(day){
    const events=EVENTS.map(({id})=>{
      const event=course(id,day),row=state.records[id];
      return {...event,best:row.score,bestDay:row.bestDay,medal:medal(event,row.score),runs:row.runs,today:row.last===day};
    });
    return {day,events,finishes:state.finishes,stamps:state.stamps,stamped:state.last===day,
      next:course('daily',day+1).venue,milestones:MILESTONES};
  }
  function start(id,day){
    const event=course(id,day);
    return event?begin(event,state.records[id]):null;
  }
  function finish(r,visit,day){
    if(!r?.done)return null;
    const expired=r.id==='daily'&&r.day!==day;
    const valid=!expired&&visit.meters>=MIN_RACE_METRES&&visit.strokes>=2&&validRecord(r);
    const row=state.records[r.id],previous=r.best;
    const record=valid&&better(r.id,r.score,row.score);
    const first=valid&&row.last!==day;
    const stamped=valid&&state.last!==day;
    const tier=valid?medal(r,r.score):0;
    let milestone=0;
    if(valid){
      row.runs++;state.finishes++;row.last=day;
      if(record){row.score=r.score;row.bestDay=r.day;row.splits=r.splits.slice();}
      if(stamped){
        state.last=day;state.stamps++;
        milestone=MILESTONES.find(m=>m.days===state.stamps)?.coins||0;
      }
    }
    // The substantial first-finish award, and a small medal bonus on every finish,
    // are guaranteed. Optional sponsors never change the clock, route or points.
    const prize=valid?(first?30:0)+[3,5,8,12][tier]:0;
    return {id:r.id,day:r.day,name:r.name,score:r.score,valid,expired,previous,record,tier,first,
      target:r.target||null,form:r.form,hits:r.hits,perfect:r.perfect,maxCombo:r.maxCombo,kicks:r.kicks,splits:r.splits.slice(),
      stamped,stamps:state.stamps,milestone,prize,elapsed:r.elapsed};
  }
  return {nextDay,nextWeek,view,start,finish};
}
module.exports={normalize,createCompetition,MILESTONES};
