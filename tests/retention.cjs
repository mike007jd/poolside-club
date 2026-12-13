'use strict';
const assert=require('node:assert/strict');
const {simulate,economics}=require('../tools/retention.cjs');

module.exports=async function verify(){
  const days=[{shown:4,completed:3},{shown:6,completed:4}];
  const impact=economics(days,[1,.5]);
  assert.equal(impact.activeDays,1.5);
  assert.equal(impact.perActive,7/1.5);
  assert.equal(impact.shown,7);
  assert.equal(impact.completed,5);
  assert.equal(impact.ecpmLaunch,250);
  assert.equal(impact.ecpmCohort,1000/7);
  assert.equal(impact.ecpmComplete,200);
  for(const invalid of [[1],[0,.3],[1,-.5],[1,3]])assert.throws(()=>economics(days,invalid));
  const [first,next]=await simulate({minutes:5,days:2,accept:0});
  assert(first.goals&&first.metres>=100&&first.swum>120);
  assert(!first.letters&&next.letters===1);
  assert.equal(economics([first,next],[1,.25]).ecpmDAU,null);
  const [failed]=await simulate({minutes:5,days:1,accept:1,fill:0});
  assert(failed.requests>0&&!failed.shown&&!failed.video);
  const [closed]=await simulate({minutes:5,days:1,accept:1,fill:1,complete:0});
  assert(closed.shown>0&&!closed.completed&&closed.video===closed.shown*6);
  const [open]=await simulate({minutes:5,days:1,accept:1,fill:1,complete:1});
  assert(open.completed&&open.video===open.shown*25&&open.by.race_sponsor);
  assert(open.swum<first.swum);
  console.log('Verified time budgets, invitation and mileage loops, unfilled ads, skips and cohort denominators');
};
