'use strict';
const assert=require('node:assert/strict');
const {fresh}=require('../tools/economy.cjs');
const {createSwimKeys}=require('../src/platform/swim-keys.js');
const {keyboardDefault}=require('../src/platform/environment.js');
const {dock,kick}=require('../src/swim-state.js');
const {createClub}=require('../src/meta/index.js');
const {VERSION}=require('../src/meta/profile.js');
module.exports=function keys(visit){
  assert(keyboardDefault({navigator:{maxTouchPoints:0}}));
  assert(!keyboardDefault({navigator:{maxTouchPoints:5}}));
  assert(!keyboardDefault({matchMedia:q=>({matches:q.includes('coarse')})}));
  const c=fresh().club;
  c.setHand('female');
  function setup(c,hz){
    let demo;
    const t=visit(c,{screens:{updateLesson(n,id,keys){demo={id,keys};}}});
    const s=t.s,k=createSwimKeys(s,t.app);
    const down=(code,opt={})=>k.key({type:'keydown',code,...opt});
    const up=code=>k.key({type:'keyup',code});
    const step=()=>{k.step(1/hz);t.game.tick(1/hz);t.app.frame();};
    const wait=sec=>{for(let n=0;n<Math.round(sec*hz);n++)step();};
    return {t,s,k,down,up,step,wait,get demo(){return demo;}};
  }
  for(const hz of [30,60,120]){
    const club=fresh().club;club.setHand('male');
    const a=setup(club,hz),{t,s,down,up,wait,step}=a;
    assert(!down('KeyD'));
    t.press('join','sunset');step();
    assert(!down('KeyA',{ctrlKey:true}));assert(!down('KeyA',{isComposing:true}));
    assert(!down('KeyD',{target:{tagName:'INPUT'}}));assert(!down('KeyS'));
    assert(down('KeyA'));up('KeyA');wait(.07);
    assert.equal(s.arms[0].power,.69);assert.deepEqual(a.demo,{id:'right',keys:true});
    wait(.55);assert(down('ArrowRight'));wait(.21);up('ArrowRight');assert.equal(s.arms[1].power,1.25);
    wait(1.12);
    down('KeyA');down('KeyD');wait(.235);
    assert.equal(s.pace.duo,'双臂合划');assert.equal(club.session().duos,1);
    const serial=()=>s.arms.map(a=>a.serial),first=serial();
    for(let i=0;i<10;i++){down('KeyA',{repeat:true});down('ArrowRight');wait(.2);}
    assert.deepEqual(serial(),first);up('KeyA');up('KeyD');
    for(let i=0;s.mode!=='turn'&&i<40;i++){
      const id=i%2?'KeyD':'KeyA';down(id);wait(.25);up(id);wait(.43);
    }
    assert.equal(s.mode,'turn');
    // On a keyboard both arms can be held just before the independent push.
    const early=hz===120;
    if(early){
      while(s.turn<dock-.20)step();
      down('KeyA');down('KeyD');
      assert(!s.entry.tap);
    }
    while(s.turn<dock)step();
    const push=hz===60?'Space':'KeyW';
    down(push);up(push);assert.equal(s.entry.tap.grade,2);
    if(!early){down('KeyA');down('KeyD');}
    wait(.235);up('KeyA');up('KeyD');
    while(s.turn<kick+.4)step();
    assert.equal(s.pace.duo,'蹬壁接双划');assert.equal(club.session().wallDuos,1);
    down('Escape');assert.equal(t.view.panel,'pause');assert(!down('KeyA'));
    down('Escape',{repeat:true});assert.equal(t.view.panel,'pause');
    down('Escape');assert.equal(s.stage,'swim');wait(2);
    t.app.pointer('down',.2,.35,2);t.app.pointer('up',.2,.68,2);step();
    assert(s.speed>0);
  }
  const a=setup(c,60);
  a.t.press('style');a.t.press('join','sunset');a.step();
  a.down('Space');a.wait(.62);a.up('Space');a.wait(.3);assert.equal(a.s.scull.grade,2);
  const reef=createClub({load:()=>({v:VERSION,hand:'male',signin:{total:2}})});
  const b=setup(reef,60);b.t.press('join','reef');b.down('KeyS');b.wait(1.6);
  assert.equal(reef.session().strokes,0);
  assert(b.s.depth>.95);b.down('KeyD');b.wait(.25);b.up('KeyD');
  assert.equal(reef.session().strokes,1);
  assert(b.s.depth>.95);b.up('KeyS');b.wait(1);assert.equal(b.s.depth,0);
  b.down('KeyS');b.wait(.48);b.down('KeyP');b.down('KeyP');b.wait(.7);
  assert.equal(b.s.depth,0);
  b.down('KeyP');b.t.press('style');b.t.press('resume');
  b.down('Space');b.wait(1.3);b.up('Space');
  assert(b.s.scull);assert.equal(b.s.depth,0);
  b.down('KeyS');b.wait(1.2);b.down('Space');b.wait(.62);b.up('Space');
  assert.equal(b.s.scull.grade,2);assert(b.s.depth>.95);
  b.up('KeyS');b.wait(1);assert.equal(b.s.depth,0);
  console.log('Verified desktop controls, active key hints, multi-key combos, wall timing, breaststroke, diving, and repeat suppression');
};
