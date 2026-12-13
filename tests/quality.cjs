'use strict';
const assert=require('node:assert/strict');
const {createBudget}=require('../src/platform/quality.js');
const {createClub}=require('../src/meta/index.js');
const {fresh}=require('../tools/economy.cjs');
module.exports=function verify(){
  for(const hz of [30,50,60,90,120,144]){
    const b=createBudget('eco');
    const samples=shaded=>Array.from({length:hz*10},(_,i)=>b.draw(i*1000/hz,shaded)).filter(Boolean).length;
    assert(Math.abs(samples(false)-300)<=1,hz);
    assert(Math.abs(samples(true)-150)<=1,hz);
    assert(b.limit<600000);
    b.reset('high');
    assert.equal(samples(false),hz*10);
    assert(b.limit>=2e6&&b.ratio(1)>=2);
    for(let i=0;i<600;i++)assert(!b.adapt(1/20,1e6));
  }
  const auto=createBudget('auto');
  for(let i=0;i<280;i++)auto.adapt(1/27,auto.limit);
  assert.equal(auto.limit,450000);
  for(let i=0;i<2200;i++)auto.adapt(1/60,auto.limit);
  assert.equal(auto.limit,1920*1080);
  const w=fresh();
  w.club.setSetting('quality','eco');
  w.club.setSetting('quality','unknown');
  assert.equal(createClub(w.host).settings.quality,'eco');
  console.log('Verified display budgets at 30–144 Hz, recovery and persistent graphics settings');
};
