'use strict';
const assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {GOLD}=require('../src/meta/voyages.js');
const {fresh}=require('../tools/economy.cjs');
function move(c,meters){
  c.track('stroke',{side:1});
  c.track('distance',{meters});
}
function open(c){
  c.setHand('female');assert(c.admit('sunset'));
  move(c,75);
  c.leave();c.claimLevel();
  assert(c.receive({id:'class',day:c.today,served:0}));
}
const arg=(c,r)=>({day:c.today,venue:r.id});
const free=c=>c.voyages().routes.find(x=>x.inDays===0);
async function rotation(){
  const w=fresh(),c=w.club;
  assert(!c.embark()&&!c.decorate('fish',GOLD));
  const ids=new Set();
  for(let day=0;day<3;day++){
    if(day)w.wait(86400);
    const trip=free(c),ticket=arg(c,trip);
    ids.add(trip.id);
    assert.equal(c.voyages().stamps,day);
    assert(!c.embark(ticket));open(c);assert(c.business().voyage);
    for(const other of c.voyages().routes){
      assert.equal(c.offer('voyage',arg(c,other)),'unavailable');
      if(other.inDays)assert(!c.embark(arg(c,other)));
    }
    const initial=c.coins,number=c.tickets;
    assert(c.embark(ticket));assert(!c.embark(ticket)&&!c.business().voyage);
    assert.equal(c.entry(trip.id),'ok');assert(c.admit(trip.id));
    assert.equal(c.ledger.fish,trip.fish);move(c,25);
    assert(!c.decorate('fish',GOLD));const done=c.leave().voyage;
    assert(done.done&&done.first);assert.equal(done.stamps,day+1);
    assert.equal(done.unlocked,day===2);
    assert.equal(c.tickets,number);
    assert(c.coins-initial<=3);
    assert(!c.embark(ticket));assert.equal(c.ledger.fish,0);
    assert.deepEqual(createClub(w.host).voyages(),c.voyages());
    if(day<2)assert(!c.decorate('fish',GOLD));
  }
  assert.equal(ids.size,3);assert(c.decorate('fish',GOLD));
  const saved=createClub(w.host);
  assert.equal(saved.clubhouse().fish,GOLD);assert(saved.clubhouse().golden);
  assert.equal(saved.ledger.fish,GOLD);assert(saved.admit('sunset','sprint'));
  assert.equal(saved.ledger.fish,0);saved.leave();assert.equal(saved.ledger.fish,GOLD);
  assert(saved.decorate('fish',0));assert.equal(saved.ledger.fish,0);
  assert.equal(saved.wallet().vipAds,0);
}
async function sponsored(){
  const w=fresh({ads:true}),c=w.club;
  const trip=c.voyages().routes.find(x=>x.inDays&&x.id==='aurora');
  const key=arg(c,trip);
  assert(c.offer('voyage',key));open(c);
  const freeRoute=free(c),marks=c.standings(),balance=c.coins,tickets=c.tickets;
  assert(c.offer('voyage',arg(c,freeRoute)));
  assert(c.offer('voyage',{...key,day:key.day-1})&&c.offer('voyage',{...key,venue:'constructor'}));
  assert.equal(c.entry(trip.id),'locked');
  w.host.showAd=()=>false;
  assert(!(await c.watch('voyage',key)).ok);assert.equal(c.entry(trip.id),'locked');
  assert.equal(c.adStatus('voyage').left,2);
  w.host.showAd=()=>true;
  assert((await c.watch('voyage',key)).ok);
  assert(c.offer('voyage',key)&&c.offer('venue_trial',key));
  assert.deepEqual(c.standings(),marks);assert.equal(c.coins,balance);
  assert(c.admit('aurora','lake'));assert.equal(c.ledger.fish,0);c.leave();
  assert(c.admit('aurora'));assert.equal(c.ledger.fish,3);c.leave();
  assert(c.admit('aurora'));move(c,18);assert(!c.leave().voyage.done);
  assert(c.admit('aurora'));move(c,12);c.flush();
  const resumed=createClub(w.host);assert.equal(resumed.active,'aurora');assert.equal(resumed.ledger.fish,3);
  assert.equal(resumed.tickets,tickets);
  w.wait(86400);move(resumed,13);
  assert(resumed.leave().voyage.first);assert.equal(resumed.tickets,resumed.wallet().ticketCap);
  assert.equal(resumed.entry('aurora'),'locked');assert.equal(resumed.voyages().stamps,1);
  assert.equal(resumed.wallet().vipAds,1);assert.equal(resumed.standings().turnover,0);
}
async function ui(visit){
  const w=fresh({ads:true}),c=w.club;
  open(c);
  const t=visit(c,{host:{now:w.host.now}}),tap=t.press,panel=()=>t.layer('panel').d;
  tap('business');tap('voyages');
  assert.equal(t.view.panel,'voyages');
  assert.equal(panel().routes.filter(x=>x.sponsored).length,2);
  const first=panel().routes.find(r=>!r.inDays);
  const tickets=c.tickets;
  tap('sail',first.token);assert.equal(c.active,first.id);assert.equal(c.ledger.fish,first.fish);
  assert(c.voyageGoal().voyage&&c.voyageGoal().goal===25);
  assert.equal(t.view.base,'hud');t.advance(60,true);tap('pause');tap('leave');
  assert.match(t.layer('pop').d.text,/保留免券资格/);tap('cancel');
  t.advance(1440,true);tap('pause');tap('leave');
  assert.match(t.layer('pop').d.text,/巡游已完成/);tap('leave-now');
  assert.equal(t.view.panel,'result');assert(panel().voyage.done);tap('voyages');
  assert.equal(panel().stamps,1);assert.equal(c.tickets,tickets);
  const next=panel().routes.find(r=>r.sponsored);
  w.host.showAd=()=>false;tap('sponsor',next.token);await new Promise(r=>setImmediate(r));
  assert.equal(t.view.panel,'voyages');assert.equal(c.wallet().vipAds,0);
  w.host.showAd=()=>true;tap('sponsor',next.token);await new Promise(r=>setImmediate(r));
  assert.equal(c.active,next.id);assert.equal(c.ledger.fish,next.fish);assert.equal(c.wallet().vipAds,1);
}
module.exports=async function voyages(visit){
  await rotation();await sponsored();
  if(visit)await ui(visit);
  console.log('Verified three free routes, reserved tickets, early close, racing, short swims, resume and gold companion');
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1;});
