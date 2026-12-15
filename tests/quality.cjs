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
function preferences(){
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
  cadence();recommendation();preferences();
  console.log('Verified independent 30/60 drawing, race timing, device recommendations, one-time hints and local preferences');
};
