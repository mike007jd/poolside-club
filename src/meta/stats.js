'use strict';
// Play events become counters in four stored scopes: all, day, week and session.
// Each counter also has a per-venue variant keyed `name:venueId`.
const {venue:find}=require('../venues.js');
const {obj,counters}=require('./profile.js');
const SCOPES=['all','day','week','session'];
// How each counter folds new samples. `min` counters are absent until first set.
const KEYS={
  meters:'sum',seconds:'sum',strokes:'sum',breaths:'sum',turns:'sum',laps:'sum',lengths:'sum',
  notes:'sum',visits:'sum',nightMeters:'sum',buys:'sum',equips:'sum',dailyTasks:'sum',
  speed:'max',cadence:'max',chain:'max',streak:'max',float:'max',sessionMeters:'max',sessionLengths:'max',
  fastest:'min'
};
const REST=3,WINDOW=6,MIN_WINDOW=4;
const EVENTS=['enter','leave','distance','time','speed','stroke','breath','turn','length','note','float','buy','equip','task'];
function normalize(raw){
  const o=obj(raw),out={};
  for(const k of SCOPES)out[k]=counters(o[k]);
  return out;
}
function createStats(state){
  let streak=0,rest=0,beats=[];
  const touched=new Set();
  function fold(scope,key,value){
    const map=state[scope],mode=KEYS[key.split(':')[0]],old=map[key];
    if(mode==='sum')map[key]=(old||0)+value;
    else if(mode==='max'){if(old===undefined||value>old)map[key]=value;}
    else if(old===undefined||value<old)map[key]=value;
  }
  // Write one sample to every scope (or a subset) and to the venue variant.
  function put(key,value,venue,scopes=SCOPES){
    if(!Number.isFinite(value))return;
    for(const scope of scopes){
      fold(scope,key,value);
      if(venue)fold(scope,key+':'+venue,value);
    }
    touched.add('all.'+key);
    if(venue)touched.add('all.'+key+':'+venue);
  }
  function get(scope,key,venue){
    const map=state[scope]||{},v=map[venue?key+':'+venue:key];
    return KEYS[key]==='min'?v:(v||0);
  }
  const lasting=['all','day','week'];
  function resetRun(){streak=rest=0;beats=[];}
  // Returns nothing; callers read counters back through get().
  function apply(type,data={},ctx={}){
    const v=ctx.venue||null,info=v&&find(v);
    switch(type){
      case 'enter':
        state.session={};resetRun();
        put('visits',1,v);break;
      case 'leave':resetRun();break;
      case 'distance':{
        const m=Math.max(0,+data.meters||0);
        if(!m)return;
        put('meters',m,v);
        if(ctx.night)put('nightMeters',m,v);
        put('sessionMeters',state.session.meters||0,v,lasting);
        break;
      }
      case 'time':{
        const dt=Math.max(0,+data.dt||0);
        if(data.moving){
          put('seconds',dt,v);streak+=dt;rest=0;
          put('streak',streak,v);
        }else if((rest+=dt)>REST)streak=0;
        break;
      }
      case 'speed':put('speed',+data.mps||0,v);break;
      case 'stroke':{
        put('strokes',1,v);
        put('chain',data.chain|0,v);
        const gap=+data.interval;
        if(!data.alternating||data.rushed||!(gap>0)||gap>=1.6)beats=[];
        else{
          beats.push(gap);
          if(beats.length>WINDOW)beats.shift();
          if(beats.length>=MIN_WINDOW)put('cadence',60*beats.length/beats.reduce((a,b)=>a+b,0),v);
        }
        break;
      }
      case 'breath':put('breaths',1,v);break;
      case 'turn':put('turns',1,v);break;
      case 'length':
        put('lengths',1,v);
        if(info&&info.loop)put('laps',1,v);
        if(+data.seconds>0)put('fastest',+data.seconds,v);
        put('sessionLengths',state.session.lengths||0,v,lasting);
        break;
      case 'note':put('notes',1,v);break;
      case 'float':put('float',+data.seconds||0,v);break;
      case 'buy':put('buys',1,null,lasting);break;
      case 'equip':put('equips',1,null,lasting);break;
      case 'task':put('dailyTasks',1,null,lasting);break;
    }
  }
  // Lifetime keys changed since the last call, as `all.name[:venue]`.
  function take(){const out=[...touched];touched.clear();return out;}
  return {apply,get,take,
    resetDay(){state.day={};},resetWeek(){state.week={};},
    get continuous(){return streak;}};
}
module.exports={createStats,normalize,KEYS,SCOPES,EVENTS};
