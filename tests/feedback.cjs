'use strict';
const assert=require('node:assert/strict');
const {fresh}=require('../tools/economy.cjs');
const {createClub}=require('../src/meta/index.js');

module.exports=async function feedback(visit){
  const w=fresh({ads:true}),c=w.club;
  const sounds=[],effects=[],buzz=[];
  c.setHand('male');c.setLesson('done');
  const t=visit(c,{hear:name=>sounds.push(name),host:{vibrate:h=>buzz.push(h)},
    screens:{strokeFx:(_,event)=>effects.push(event)}});
  t.press('open','checkin');assert(sounds.includes('plip'));
  sounds.length=0;
  let complete=false;
  w.host.showAd=()=>complete;
  async function watch(){
    t.press('checkin-double');await new Promise(setImmediate);
  }
  await watch();assert(!c.coins);assert.deepEqual(sounds,[]);
  complete=true;await watch();
  assert.deepEqual(sounds,['coins']);
  assert.deepEqual(t.layer('pop').d.totals,{coin:60,ticket:3,level:1,remain:180});
  t.ok();t.press('close');t.press('join','sunset');t.advance(1);
  const pair=()=>{
    for(const kind of ['down','up'])for(const id of [1,2])t.app.pointer(kind,id===1?.25:.75,kind==='down'?.3:.65,id);
    t.advance(3);
  };
  sounds.length=buzz.length=0;pair();t.advance(2);
  assert.equal(sounds.filter(s=>s==='jet').length,1);
  assert.equal(effects.filter(x=>x.burst==='duo'&&x.hard===3&&x.mask===3).length,1);
  assert.deepEqual(buzz,['medium']);assert.equal(c.session().duos,1);
  t.press('pause');t.press('resume');t.advance(6);
  assert.equal(c.session().duos,1);assert.equal(sounds.filter(s=>s==='jet').length,1);
  t.advance(75);
  const more=m=>{c.track('distance',{meters:m+.02-c.session().meters});t.advance(1);return t.layer('base').d;};
  assert.equal(more(16).goal.left,9);assert.equal(more(25).goal.coins,10);
  assert.equal(more(26).find.includesBase,true);
  t.press('pause');t.press('open','settings');t.press('toggle','quiet');t.press('volume','ambient:0');
  t.press('toggle','vibrate');t.press('close');t.press('resume');t.advance(2);
  sounds.length=buzz.length=0;pair();
  assert(!sounds.length&&!buzz.length);
  // quiet mode silences sounds/haptics/unsolicited banners, but never hides voluntary rewarded offers.
  assert.equal(more(28).find?.id,'swim_day');
  assert.equal(c.session().duos,2);
  c.flush();assert.equal(createClub(w.host).session().duos,2);
  t.press('pause');t.press('leave');t.press('leave-now');
  assert.equal(t.layer('panel').d.duos,2);
  assert.equal(t.layer('panel').d.rewards.goal.left,75-Math.floor(c.milestones().metres));
  console.log('Verified synchronized feedback, one chime per reward, silent cancellation, paired haptics, muted swim and next prize');
};
