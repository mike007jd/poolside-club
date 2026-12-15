'use strict';
const assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {fresh}=require('../tools/economy.cjs');
function tests(visit){
  const w=fresh(),c=w.club;
  const {lesson}=require('../src/app/lesson.js');
  const state={mode:'swim',venue:{loop:true},lengths:0,distance:11,speed:1,time:12,
    scull:{grade:2,at:8},lessonStart:{time:10,serial:[0,0]}};
  assert.equal(lesson(state,c),'hold');
  state.scull.at=10.2;
  assert.equal(lesson(state,c),'again');
  state.venue.loop=false;assert.equal(lesson(state,c),'glide');
  state.venue.loop=true;state.scull=null;state.arms=[{serial:1},{serial:1}];
  state.pace={duoAt:-10};state.lessonStart=null;
  assert.equal(lesson(state,{lesson:'turn',ledger:{},setLesson(){}}),'');
  let prompt='';
  const t=visit(c,{screens:{updateLesson(n,step){prompt=step;}}});
  t.press('confirm-swimmer','male');assert(t.layer('base').d.learn);
  t.press('join','sunset');t.advance(1);
  assert.equal(prompt,'alternate');
  const touch=(type,id,y=.3)=>t.app.pointer(type,id===1?.25:.75,y,id);
  touch('down',1);touch('up',1);t.advance(27);assert.equal(prompt,'right');
  touch('down',2);touch('up',2);t.advance(51);assert.equal(prompt,'pull');
  touch('down',1);touch('up',1,.64);t.advance(72);assert.equal(prompt,'pair');
  assert.equal(createClub(w.host).lesson,'pair');
  touch('down',1);touch('down',2);touch('up',1,.66);touch('up',2,.71);t.advance(25);
  assert.equal(prompt,'success');assert(t.s.speed>2.8&&t.s.pace.stamina<.95);
  for(let i=0;i<60&&t.s.mode!=='turn';i++){t.advance(44);if(t.s.mode!=='turn')t.stroke(i%2?.2:.8);}
  assert.equal(t.s.mode,'turn');
  while(t.s.turn<1.51)t.advance(1);
  assert.equal(prompt,'kick');touch('down',1);touch('up',1);t.advance(5);assert.equal(prompt,'link');
  touch('down',1);touch('down',2);touch('up',1,.68);touch('up',2,.68);t.advance(45);
  assert.equal(prompt,'linked');t.advance(100);assert.equal(prompt,'pause');
  t.press('pause');t.press('leave');t.press('leave-now');
  assert(t.layer('panel').d.rewards.learn);
  t.press('rewards');assert.equal(c.lesson,'done');assert.equal(createClub(w.host).lesson,'done');
  t.press('close');t.press('claim-result');t.ok();
  t.press('open','settings');t.press('teach');assert.equal(c.lesson,'tap');
  t.press('join','sunset');t.advance(1);assert.equal(prompt,'alternate');
  t.press('skip-lesson');t.advance(1);assert.equal(prompt,'');assert.equal(createClub(w.host).lesson,'done');
  t.stroke(.25);t.advance(55);t.stroke(.75);t.advance(35);
  t.press('pause');t.press('open','settings');t.press('teach');t.advance(1);
  assert.equal(prompt,'alternate');
  console.log('Verified first swim coaching, gesture advancement, kick, prize handoff, reload, replay and skip');
}
module.exports=tests;
