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
  speed:'max',chain:'max',streak:'max',float:'max',sessionMeters:'max',sessionLengths:'max',
  fastest:'min'
};
const REST=3;
// What the swimmer kept up, not a peak. `swift<i>` is the longest stretch in metres swum without a
// break at SWIFT[i] m/s or more (speed surges with every pull, so it is the mean of the last SMOOTH
// seconds that has to stay there); `brisk<i>` is the longest run of even, alternating, unrushed strokes
// each no slower than BRISK[i] a minute. A beat is even within EVEN of the running gap, which follows
// each gap by FOLLOW: the game's own rhythm rule (PACE.tolerance, PACE.follow), so quick even beats
// are a sprint and cost stamina. A turn, a pause, an uneven beat or running out of breath ends both.
const SWIFT=[1.8,2.15,2.4],BRISK=[100,112,124],SMOOTH=2,EVEN=.15,FOLLOW=.5;
// `fleet` and `pulse` add up the metres and strokes that counted towards them.
SWIFT.forEach((_,i)=>{KEYS['swift'+i]='max';KEYS['fleet'+i]='sum';});
BRISK.forEach((_,i)=>{KEYS['brisk'+i]='max';KEYS['pulse'+i]='sum';});
const EVENTS=['enter','leave','distance','time','speed','stroke','breath','turn','length','note','float','buy','equip','task'];
function normalize(raw){
  const o=obj(raw),out={};
  for(const k of SCOPES)out[k]=counters(o[k]);
  return out;
}
function createStats(state){
  let streak=0,rest=0,ref=0,clock=0,paceAt=-1,span=0,metres=0;
  // [seconds, metres] of each frame in the last SMOOTH seconds of swimming, and the stretch and run under way per threshold.
  const frames=[],far=SWIFT.map(()=>0),beats=BRISK.map(()=>0);
  function slow(){frames.length=0;span=metres=0;far.fill(0);paceAt=-1;}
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
  function resetRun(){streak=rest=ref=0;beats.fill(0);slow();}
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
        clock+=dt;
        if(data.moving){
          put('seconds',dt,v);streak+=dt;rest=0;
          put('streak',streak,v);
        }else if((rest+=dt)>REST)streak=0;
        break;
      }
      case 'speed':{
        const mps=+data.mps||0;
        put('speed',mps,v);
        // Samples come once a frame while swimming; a gap (a turn, a pause) ends the stretch.
        const dt=Math.max(0,+data.dt||0);
        if(paceAt>=0&&clock-paceAt>dt+.05)slow();
        paceAt=clock;
        frames.push([dt,mps*dt]);span+=dt;metres+=mps*dt;
        while(span-frames[0][0]>=SMOOTH){span-=frames[0][0];metres-=frames[0][1];frames.shift();}
        const mean=span>=SMOOTH?metres/span:0;
        SWIFT.forEach((limit,i)=>{
          if(mean<limit){far[i]=0;return;}
          // The stretch starts with the seconds that brought the mean up.
          const more=far[i]?mps*dt:metres;
          far[i]+=more;
          put('swift'+i,far[i],v);put('fleet'+i,more,v);
        });
        break;
      }
      case 'stroke':{
        put('strokes',1,v);
        put('chain',data.chain|0,v);
        const gap=+data.interval;
        if(!data.alternating||data.rushed||data.winded||!(gap>0)||gap>=1.6){ref=0;beats.fill(0);}
        else{
          const even=!ref||Math.abs(gap-ref)<=EVEN*ref;
          ref=ref&&even?ref+(gap-ref)*FOLLOW:gap;
          BRISK.forEach((rate,i)=>{
            if(!even||gap>60/rate+1e-6){beats[i]=0;return;}
            put('brisk'+i,++beats[i],v);put('pulse'+i,1,v);
          });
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
module.exports={createStats,normalize,KEYS,SCOPES,EVENTS,SWIFT,BRISK};
