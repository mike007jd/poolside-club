'use strict';
// Play events become counters in four stored scopes: all, day, week and session.
// Each counter also has a per-venue variant keyed `name:venueId`.
const {venue:find}=require('../venues.js');
const {obj,counters}=require('./profile.js');
const SCOPES=['all','day','week','session'];
// How each counter folds new samples. `min` counters are absent until first set.
const KEYS={
  meters:'sum',seconds:'sum',strokes:'sum',breaths:'sum',turns:'sum',laps:'sum',lengths:'sum',
  finishes:'sum',hits:'sum',notes:'sum',kicks:'sum',glides:'sum',visits:'sum',nightMeters:'sum',buys:'sum',equips:'sum',dailyTasks:'sum',
  sightings:'max',speed:'max',chain:'max',streak:'max',float:'max',sessionMeters:'max',sessionLengths:'max',
  fastest:'min',quick0:'sum',quick1:'sum',quick2:'sum'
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
// Lengths against the clock, per venue, in seconds (achievements.js turns them into goals; check.cjs holds them
// to simulated swimmers). Unhurried taps make the first, quick taps or steady pulls the second, strong cruise
// pulls the third; the fourth is out of reach of mashing and needs the boost tempo held in rhythm; the last is
// a sprint spent well, about 2% above a simulated swimmer who sprints evenly and eases off in time. The lake's
// laps after the first start at speed, so its times are set from those.
// `quick<i>` counts the lengths swum in QUICK[i]-th of these or less: the third, the fourth and the last.
const LENGTH_TIMES={
  sunset:[26,18.5,15,13.4,12.2],rain:[16,12,9.8,8.85,8.3],baths:[36,25,20.4,18,16.65],
  station:[52,35,28.4,25,23.4],aurora:[100,67,53.5,47,43.6],canyon:[42,28.5,23,20.4,18.9],reef:[150,100,80,70,65.7]
};
const QUICK=[2,3,4];
SWIFT.forEach((_,i)=>{KEYS['swift'+i]='max';KEYS['fleet'+i]='sum';});
BRISK.forEach((_,i)=>{KEYS['brisk'+i]='max';KEYS['pulse'+i]='sum';});
function normalize(raw){
  const o=obj(raw),out={};
  for(const k of SCOPES)out[k]=counters(o[k]);
  return out;
}
function createStats(state){
  let streak=0,rest=0,ref=0,clock=0,paceAt=-1,span=0,metres=0;
  // Duration and metres of each frame in the last SMOOTH seconds of swimming, and the stretch and run under way per threshold.
  let sampled=0,head=0;
  const paid=SWIFT.map(()=>0),frameDt=[],frameM=[],far=SWIFT.map(()=>0),beats=BRISK.map(()=>0);
  function slow(){frameDt.length=frameM.length=head=0;span=metres=sampled=0;far.fill(0);paid.fill(0);paceAt=-1;}
  const touched=new Set();
  function fold(scope,key,mode,value){
    const map=state[scope],old=map[key];
    if(mode==='sum')map[key]=(old||0)+value;
    else if(mode==='max'){if(old===undefined||value>old)map[key]=value;else return false;}
    else if(old===undefined||value<old)map[key]=value;else return false;
    // Only timed lengths have fractional goals. Keep full precision but avoid re-evaluating
    // every task and achievement three times a frame between consecutive whole numbers.
    return mode==='min'||Math.floor(map[key]+1e-7)!==Math.floor((old||0)+1e-7);
  }
  function put(key,value,venue,scopes=SCOPES){
    if(!Number.isFinite(value))return;
    const mode=KEYS[key],local=venue&&key+':'+venue;
    let globalChanged=false,localChanged=false;
    for(const scope of scopes){
      if(fold(scope,key,mode,value))globalChanged=true;
      if(local&&fold(scope,local,mode,value))localChanged=true;
    }
    if(globalChanged)touched.add('all.'+key);
    if(localChanged)touched.add('all.'+local);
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
        const m=Number.isFinite(data.meters)?Math.max(0,data.meters):0;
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
        const mps=Number.isFinite(data.mps)?Math.max(0,data.mps):0;
        put('speed',mps,v);
        // Samples come once a frame while swimming; a gap (a turn, a pause) ends the stretch.
        const dt=Math.max(0,+data.dt||0);
        if(!(dt>0&&Number.isFinite(dt)))break;
        if(paceAt>=0&&clock-paceAt>dt+.05)slow();
        const dist=mps*dt;
        paceAt=clock;sampled+=dist;
        frameDt.push(dt);frameM.push(dist);span+=dt;metres+=dist;
        while(head<frameDt.length&&span-frameDt[head]>=SMOOTH){span-=frameDt[head];metres-=frameM[head];head++;}
        if(head>64&&head*2>=frameDt.length){frameDt.splice(0,head);frameM.splice(0,head);head=0;}
        const mean=span>=SMOOTH?metres/span:0;
        for(let i=0;i<SWIFT.length;i++){
          if(mean<SWIFT[i]){far[i]=0;continue;}
          // The stretch starts with the seconds that brought the mean up.
          const more=far[i]?dist:metres;
          far[i]+=more;
          put('swift'+i,far[i],v);
          // Adjacent qualifying windows can overlap after a small dip in speed.
          put('fleet'+i,Math.min(more,sampled-paid[i]),v);paid[i]=sampled;
        }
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
      case 'kick':if(data.grade===2)put('kicks',1,v);break;
      case 'glide':put('glides',1,v);break;
      case 'pause':slow();ref=0;beats.fill(0);break;
      case 'length':
        put('lengths',1,v);
        if(info&&info.loop)put('laps',1,v);
        if(+data.seconds>0){
          put('fastest',+data.seconds,v);
          const times=LENGTH_TIMES[v];
          if(times)QUICK.forEach((n,i)=>{if(+data.seconds<=times[n]+1e-7)put('quick'+i,1,v);});
        }
        put('sessionLengths',state.session.lengths||0,v,lasting);
        break;
      case 'sighting':if(v==='reef'&&Array.isArray(data.seen))put('sightings',data.seen.length,v);break;
      case 'note':put('notes',1,v);break;
      case 'float':put('float',+data.seconds||0,v);break;
      case 'buy':put('buys',1,null,lasting);break;
      case 'equip':put('equips',1,null,lasting);break;
      case 'task':put('dailyTasks',1,null,lasting);break;
      case 'race':
        put('finishes',1,v,lasting);
        if(data.hits>0)put('hits',data.hits,v,lasting);
        break;
    }
  }
  // Lifetime keys changed since the last call, as `all.name[:venue]`.
  function take(){const out=[...touched];touched.clear();return out;}
  return {apply,get,take,get changed(){return touched.size>0;},
    resetDay(){state.day={};},resetWeek(){state.week={};},resetSession(){state.session={};},
    get continuous(){return streak;}};
}
module.exports={createStats,normalize,KEYS,SCOPES,SWIFT,BRISK,LENGTH_TIMES,QUICK};
