'use strict';
const assert=require('node:assert/strict');
const {createBudget}=require('../src/platform/quality.js');
const {createClub}=require('../src/meta/index.js');
const {VERSION}=require('../src/meta/profile.js');
const {fresh}=require('../tools/economy.cjs');

function cadence(){
  for(const hz of [30,50,60,90,120,144])for(const quality of ['auto','eco','high']){
    const b=createBudget(quality,60);
    for(const target of [60,30,60]){
      b.reset(quality,target);
      for(const shaded of [false,true]){
        const count=Array.from({length:hz*10},(_,i)=>b.draw(i*1000/hz,shaded)).filter(Boolean).length;
        assert(Math.abs(count-Math.min(hz,shaded?15:target)*10)<=1,[hz,quality,target,shaded,count]);
      }
    }
  }
  // Identical input and simulation steps, including timed race scoring, for both draw caps.
  function race(fps){
    const {game,club}=fresh(),b=createBudget('high',fps);
    assert(club.admit('sunset','sprint')&&game.dive());
    let frames=0;
    for(let i=0;i<600;i++){
      if(i%42===0){
        const x=i%84?.75:.25;
        game.input('down',x,.25,1);game.input('up',x,.63,1);
      }
      game.tick(1/60);
      if(b.draw(i*1000/60))frames++;
    }
    assert.equal(frames,10*fps);
    assert(Math.abs(game.s.race.elapsed-10)<.001&&game.s.distance>10);
    return [game.s.race.elapsed,game.s.distance,game.s.race.splits,club.session().strokes];
  }
  assert.deepEqual(race(30),race(60));
}
function recommendation(){
  const low={deviceMemory:4,hardwareConcurrency:8},fast={deviceMemory:8,hardwareConcurrency:8};
  const eco=createBudget('eco',60,fast),high=createBudget('high',30,low);
  assert(eco.limit<600000&&high.limit>=2e6);
  assert.equal(createBudget('auto',60,low).limit,eco.limit);
  assert.equal(createBudget('auto',30,fast).limit,high.limit);
  const fallback=createBudget('auto',60);
  assert(fallback.limit>eco.limit&&fallback.limit<high.limit);
  // GPU renderer tiering + evenlyPaced refresh-lock detection.
  const {chooseTier,evenlyPaced}=require('../src/platform/quality.js');
  assert.equal(chooseTier({renderer:'Google SwiftShader'}),3);
  assert.equal(chooseTier({renderer:'Adreno (TM) 618'}),2);
  assert.equal(chooseTier({renderer:'Apple M1 Max',deviceMemory:16,hardwareConcurrency:8}),0);
  assert.equal(chooseTier({renderer:'Adreno (TM) 618',deviceMemory:16,hardwareConcurrency:8}),2,'RAM/cores never upgrade past GPU tier');
  assert.equal(evenlyPaced([33,34,32,33,35,31,34,33,33]),true);
  assert.equal(evenlyPaced([16,49,17,52,16,48,18,50,16]),false);
  const tierBudget=createBudget('auto',60,{renderer:'Google SwiftShader',deviceMemory:16,hardwareConcurrency:16});
  assert.equal(tierBudget.limit,eco.limit);
  for(const mode of ['auto','high','eco'])for(const fps of [30,60]){
    const b=createBudget(mode,fps),limit=b.limit;
    let time=0,hints=0;
    function run(rate,seconds){
      for(let i=0;i<rate*seconds;i++)if(b.sample(time+=1000/rate))hints++;
    }
    run(fps,10);run(15,4);b.clearSamples();
    run(15,4);run(fps,6);assert.equal(hints,0);
    run(15,9);assert.equal(hints,1);
    b.clearSamples();run(15,10);assert.equal(hints,1);
    assert.deepEqual([b.mode,b.fps,b.limit],[mode,fps,limit]);
  }
}
function mobileBudget(){
  const phone={userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',maxTouchPoints:5,hardwareConcurrency:6};
  const b=createBudget('auto',60,phone),initial=b.limit;
  const low=createBudget('eco',60,phone).limit;
  assert(initial>low&&initial<createBudget('auto',60).limit);
  assert.equal(createBudget('auto',60,{...phone,hardwareConcurrency:4}).limit,low);
  assert.equal(createBudget('auto',60,{platform:'MacIntel',maxTouchPoints:5}).limit,initial);
  assert.equal(createBudget('auto',60,{userAgentData:{mobile:true},deviceMemory:8,hardwareConcurrency:8}).limit,initial);
  let now=0,hints=0;
  const changes=[];
  function run(rate,seconds){
    for(let i=0;i<rate*seconds;i++){
      now+=1000/rate;
      if(b.draw(now)&&b.sample(now,()=>changes.push(b.limit)))hints++;
    }
  }
  // Stable host caps, a transient hitch and two separate slow starts.
  run(30,12);run(60,4);
  now+=650;run(60,4);
  run(20,1.5);b.clearSamples();run(20,1.5);b.clearSamples();
  assert.deepEqual(changes,[]);assert.equal(hints,0);
  run(40,3);
  assert.deepEqual(changes,[low]);
  b.clearSamples();run(60,20);run(30,10);
  assert.equal(b.limit,low);assert.equal(hints,0);
  b.reset('auto',30);run(30,4);
  assert.deepEqual(changes,[low]);
  run(15,5);
  assert(b.limit>=400000&&b.limit<low);
  const floor=b.limit;
  assert.deepEqual(changes,[low,floor]);
  assert.deepEqual([b.mode,b.fps,hints],['auto',30,0]);
  run(15,10);assert.equal(hints,1);
  assert.deepEqual(changes,[low,floor,low]);
  assert(b.halted&&!b.verified);
  b.reset('high',60);run(15,15);
  assert.equal(b.limit,1280*720);
  assert(b.limit>initial);
  b.reset('high',30);assert.equal(b.limit,1280*720);
  assert.equal(createBudget('high',60,{}).limit,1920*1080);
  b.reset('eco',30);run(15,15);
  assert.equal(b.limit,low);assert.equal(changes.length,3);
  // A previous hint never disables adaptation after switching back to Auto.
  b.reset('auto',60);assert.equal(b.limit,initial);
  run(20,10);assert.deepEqual(changes,[low,floor,low,low,initial]);assert.equal(hints,1);
  // A low-memory phone starts at LOW. Only keep FLOOR if it improves delivery.
  for(const fps of [20,60]){
    const budget=createBudget('auto',60,{userAgent:'Android',deviceMemory:3});
    assert.equal(budget.limit,low);
    let time=0;
    for(;time<3000;time+=50)budget.sample(time);
    assert.equal(budget.limit,floor);
    for(;time<10000;time+=1000/fps)budget.sample(time);
    assert.equal(budget.limit,fps===20?low:floor);
    assert.equal(budget.verified,fps===60);
  }
}
function preferences(){
  const {bufferSize}=require('../src/resolution.js');
  // Phones render at full scale unless the save already holds a scale.
  assert.equal(createClub({}).ledger.scale,100);
  const saved=scale=>createClub({load:()=>({v:VERSION,settings:{scale}})}).ledger.scale;
  assert.equal(saved(undefined),100);assert.equal(saved(130),100);
  for(const scale of [60,70,80,85,90,100])assert.equal(saved(scale),scale);
  assert.deepEqual(bufferSize(932,366,2.6,1024*576,70),[858,337]);
  assert.deepEqual(bufferSize(932,366,2.6,1024*576),[1226,481]);
  assert.deepEqual(bufferSize(800,400,1,1920*1080,70),[560,280]);
  const load=settings=>createClub({load:()=>({v:VERSION,settings})}).settings;
  assert.equal(load({quality:'eco'}).fps,30);
  assert.equal(load({quality:'high'}).quality,'high');
  assert.equal(load({quality:'auto',fps:90}).fps,60);
  const w=fresh(),club=w.club;
  assert.equal(club.settings.quality,'auto');assert.equal(club.settings.fps,60);
  club.setSetting('quality','eco');club.setSetting('quality','unknown');
  club.setSetting('fps',120);
  const again=createClub(w.host);
  assert.deepEqual([again.ledger.quality,again.ledger.fps],['eco',60]);
  again.setSetting('fps',30);again.setSetting('quality','high');
  assert.equal(createClub(w.host).ledger.fps,30);
}
module.exports=function verify(){
  cadence();recommendation();mobileBudget();preferences();
  console.log('Verified independent 30/60 drawing, race timing, mobile pixel budgets, host caps, one-time hints and local preferences');
};
