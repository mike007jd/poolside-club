'use strict';
const assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {createGame}=require('../src/game-core.js');
const {probe}=require('../src/stroke.js');
const {marker,feedback}=require('../src/app/race-hud.js');
const {fresh}=require('../tools/economy.cjs');
const {REEF}=require('../src/venues.js');
const {VERSION}=require('../src/meta/profile.js');
const sound={layers(){},play(){},stop(){}};
function lengths(interval,hold){
  const c=fresh().club,g=createGame(sound,c),s=g.s;
  c.setSetting('breast',true);
  assert(c.admit('sunset')&&g.dive());
  let last=0,yaw=0,gap=Infinity,wall=0;
  for(let i=0;i<44*60;i++){
    if(s.mode!=='turn'&&i%interval===0)g.input('down',.3,.62,1);
    if(i%interval===hold)g.input('up',.3,.62,1);
    if(s.turn>=1.51&&!s.entry.tap){
      assert.equal(marker(s).label,'蹬壁');
      g.input('down',.63,.69,4);
      assert.equal(s.entry.tap.grade,2);wall++;
    }
    g.tick(1/60);
    assert(s.distance>=last&&s.arms[0].phase===s.arms[1].phase);
    assert(Math.abs(s.yaw-yaw)<.073&&s.somersault===0&&s.twist===0);
    last=s.distance;yaw=s.yaw;
    if(s.mode==='turn'){
      for(let j=0;j<2;j++){
        const f=probe(s,j,s.arms[j].pose,.18);
        gap=Math.min(gap,s.venue.length/2-Math.abs(f.z));
      }
    }
  }
  assert(wall>=1&&gap>=0&&gap<.025);
  assert.equal(c.standings().chain,0);
  assert.equal(c.read('all.kicks'),wall);
  return c.session();
}
function dive(){
  const c=createClub({load:()=>({v:VERSION,hand:'male',tickets:2,signin:{total:2},settings:{breast:true}})});
  const g=createGame(sound,c),s=g.s;
  const wait=n=>{for(let i=0;i<n;i++)g.tick(1/60);};
  g.show(REEF);assert(c.admit('reef')&&g.dive());
  g.input('down',.24,.62,5);wait(37);
  assert(!s.depth&&marker(s).perfect);
  g.input('up',.24,.62,5);wait(59);
  assert(!s.depth&&c.session().glides===1);
  g.input('down',.21,.62,1);wait(118);
  assert.equal(s.depth,1);
  const m=s.distance;
  for(let i=0;i<5;i++){
    g.input('move',i%2?.23:.78,.59,1);wait(100);
  }
  assert(s.distance-m>9&&s.seen.includes('turtle')&&s.holding);
  g.input('up',.24,.62,1);wait(65);
  assert.equal(s.depth,0);assert.equal(c.session().glides,1);
}
function verify(visit){
  const {breath}=require('../src/breaststroke.js');
  const lift=breath({time:.5,scull:{at:0}}),glide=breath({time:1.3,scull:{at:0}});
  assert.deepEqual(lift,{lift:1,glide:0});
  assert.deepEqual(glide,{lift:0,glide:1});
  const w=fresh(),c=w.club;
  c.setHand('female');
  const t=visit(c);
  t.press('style');assert(c.settings.breast);t.press('join','sunset');
  assert(t.s.scull&&!t.s.race&&c.tickets===2);
  const go=(kind,id)=>t.app.pointer(kind,.34,.64,id);
  go('down',1);t.advance(28);go('down',2);go('up',2);
  assert(marker(t.s).ready);t.advance(9);assert(marker(t.s).perfect);
  go('up',1);go('up',1);assert(feedback(t.s).perfect);
  t.advance(57);
  assert.equal(c.session().glides,1);assert.equal(c.session().strokes,1);
  go('down',1);t.advance(37);go('cancel',1);t.advance(60);
  assert(!marker(t.s)&&c.session().glides===1);
  go('down',2);t.advance(37);t.press('pause');go('up',2);t.press('resume');t.advance(64);
  assert.equal(c.session().glides,1);
  c.flush();
  const again=createClub(w.host),r=visit(again);
  assert.equal(r.s.stage,'paused');assert(r.s.scull);r.press('resume');
  assert.equal(again.tickets,2);assert.equal(again.session().glides,1);
  const before=r.s.distance;
  r.press('pause');r.press('style');assert(!r.s.scull&&!again.ledger.breast);
  assert.equal(r.s.stage,'swim');assert.equal(r.s.distance,before);
  r.stroke(.3);r.advance(47);
  r.press('pause');r.press('style');
  assert(r.s.scull&&again.tickets===2&&r.s.distance>before);
  r.exit();
  assert(again.admit('sunset','sprint')&&r.game.dive());
  assert(!r.s.scull&&r.s.race&&again.settings.breast);
  r.game.input('down',.22,.54,4);
  assert(r.s.arms[0].active&&!r.s.arms[1].active);
  const skilled=lengths(105,37),easy=lengths(105,0),mash=lengths(12,6);
  assert.equal(mash.glides,0);assert(!easy.glides);
  assert(skilled.meters>easy.meters*1.15&&skilled.meters>mash.meters);
  assert(skilled.breaths>=16&&skilled.notes&&skilled.glides>=16);
  dive();
  console.log('Verified one-finger breaststroke, dual-hand touch, open turns, submerged sweep, cancellations and separate ranked strokes');
}
module.exports=verify;
