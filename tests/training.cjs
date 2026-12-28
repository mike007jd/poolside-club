'use strict';
const assert=require('node:assert/strict');
const {fresh}=require('../tools/economy.cjs');
const {createClub}=require('../src/meta/index.js');

function dive(hz,hold,manual){
  const {club,game,host}=fresh(),s=game.s;
  assert(!club.admit('sunset','sprint','',null,'dive'));
  assert(!club.admit('rain','','',null,'dive'));
  assert(club.admit('sunset','','',null,'dive')&&game.dive());
  const frames=n=>{for(let i=0;i<n;i++)game.tick(1/hz);};
  frames(1);game.input('down',.3,.2,1);frames(hz/3);
  game.pause();assert(!s.drill.hold);game.dive();
  game.input('up',.3,.26,1);assert(s.drill.block);
  game.input('down',.3,.2,1);frames(Math.round(hz*hold));game.input('up',.3,.26,1);
  frames(hz);assert(s.wet&&s.y<0);
  frames(hz);assert(!s.wet&&!s.drill.air);
  const glide=s.distance;
  for(let i=0;i<hz*45&&s.mode!=='turn';i++){
    if(manual&&s.advance>=23.4)game.input('push',.25,.3,3);
    if(i%Math.round(.6*hz)===0){
      const x=s.arms[0].serial===s.arms[1].serial?.22:.78;
      game.input('down',x,.24,1);game.input('up',x+(x<.5?.05:-.05),manual||s.advance<22?.52:.24,1);
    }
    frames(1);
  }
  assert(s.drill.grips>0&&s.mode==='turn');
  assert.equal(s.drill.flips,manual?1:0);
  frames(Math.round(hz*1.52));game.input('push',.5,.5,1);frames(hz*3);
  assert.equal(s.mode,'swim');assert.equal(s.lengths,1);assert.equal(s.heading,-1);
  club.flush();
  const {progress}=createClub(host).session();
  assert.equal(progress.grips,s.drill.grips);assert.equal(progress.flips,s.drill.flips);
  assert(!club.leave().event);
  return glide;
}
function mesh(T){
  const {pupil}=require('../src/pupil.js');
  const model=pupil(T,(v,f)=>new T.RawShaderMaterial({vertexShader:v,fragmentShader:f}));
  const [guest]=model.layer.children,g=guest.geometry;
  assert.equal(model.layer.children.length,1);
  assert(g.index.count/3<5000);
  for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite));
  const p=g.attributes.position;
  for(let i=0;i<g.index.count;i+=3){
    const [a,b,c]=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(p,g.index.getX(i+k)));
    assert(b.sub(a).cross(c.sub(a)).lengthSq()>1e-16,'nondegenerate triangle');
  }
  model.dispose();guest.material.dispose();
}
module.exports=(visit,T)=>{
  mesh(T);
  for(const hz of [60,90,120])assert(dive(hz,.86,true)>dive(hz,.04,false));
  const w=fresh(),c=w.club,t=visit(c);
  t.s.water.tick=()=>{};
  const tickets=c.tickets;
  assert(!c.canEscort()&&!c.admit('sunset','','',null,'escort'));
  t.press('first-swim');t.advance(3000,true);
  assert.equal(t.view.panel,'podium');assert(t.layer('panel').d.escort);
  t.press('training','escort');t.press('cancel');
  assert.equal(c.tickets,tickets);assert(!c.active);
  t.press('training','escort');t.press('begin');
  assert.equal(t.s.drill.kind,'escort');assert(!t.s.race);
  t.advance(240,true);t.press('pause');
  const restored=createClub(w.host);
  assert.equal(restored.session().drill,'escort');
  const saved=visit(restored);
  assert.equal(saved.s.drill.partner,t.s.drill.partner);
  assert.equal(saved.s.drill.together,t.s.drill.together);
  assert.equal(saved.s.drill.hold,undefined);
  assert(!t.game.switchStroke());t.press('resume');
  t.advance(3200,true);assert.equal(t.view.panel,'result');
  assert.equal(t.layer('panel').d.distance,25);
  assert(t.layer('panel').d.escorted.coins===35);
  assert.equal(c.tickets,tickets);assert(!c.canEscort()&&!c.serve('beam'));
  assert.equal(c.mailbox().tomorrow.face,'beam');
  t.press('lemonade');assert.equal(t.view.panel,'bar');
  const o=c.order('beam');
  t.press('pour','down');t.advance(Math.round((.18+o.duration*(o.target-.05))*60));t.press('pour','up');
  assert(c.order('beam').receipt);
  const before=c.coins;t.press('next');
  assert.deepEqual(t.layer('pop').d.cost,{kind:'coin',amount:90});
  t.press('build');t.press('build');
  assert.equal(c.coins,before-90);assert.equal(t.layer('pop').d.title,'小满 · 明天见');
  assert.equal(t.layer('pop').d.act,'business');
  assert.equal(t.layer('pop').d.cancel,'选馆游泳');
  assert(c.business().ready&&c.business().available===3);
  t.press('business');assert.equal(t.layer('panel').d.tab,'orders');
  t.press('serve',t.layer('panel').d.orderToken);
  assert.equal(c.business().served,3);assert.equal(t.layer('panel').d.tab,'gifts');
  t.press('close');assert.equal(t.view.base,'lobby');assert(!t.view.panel);
  w.wait(86400);const back=createClub(w.host);
  assert(back.mailbox().alert?.face==='beam');
  assert(back.admit('reef','','beam'));assert.equal(back.tickets,tickets);
  console.log('Verified first-day escort, cafe, letter, free admission, dive and manual turn');
};
