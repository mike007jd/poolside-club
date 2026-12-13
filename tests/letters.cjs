'use strict';
const assert=require('node:assert/strict');
const {fresh}=require('../tools/economy.cjs');
const {createClub,validKey}=require('../src/meta/index.js');
const {VERSION}=require('../src/meta/profile.js');
const {dayOf}=require('../src/meta/calendar.js');
const {LETTERS}=require('../src/meta/letters.js');
const {CARDS,GUESTS}=require('../src/meta/clubhouse.js');
const {createGame}=require('../src/game-core.js');
const {venue}=require('../src/venues.js');
const {lobby}=require('../src/app/model.js');

function swim(l){
  const day=dayOf(Date.now()),breast=l.stat==='chain'||l.stat==='swift0';
  const c=createClub({load:()=>({v:VERSION,hand:'male',letters:{[l.face]:{day}},day,tickets:0,settings:{breast}})});
  const g=createGame({play(){},layers(){},stop(){}},c),s=g.s;
  g.show(venue(l.venue));
  assert(c.entry(l.venue)==='tickets'||c.entry(l.venue)==='locked');
  assert(c.admit(l.venue,'',l.face)&&g.dive());
  assert.equal(!!s.scull,l.stat==='glides');
  // Run the input, physics and sensor loop. Water ripples do not contribute to the goals.
  s.water.tick=()=>{};
  const tap=(x,id)=>{g.input('down',x,.25,id);g.input('up',x,.61,id);};
  if(l.stat==='sightings')g.input('down',.76,.46,4);
  let side=.76;
  for(let f=0;f<82*60;f++){
    if(l.stat==='sightings'&&f===246)g.input('up',.76,.46,4);
    if(s.mode==='turn'){
      if(s.turn>=1.51&&!s.entry.tap)tap(.74,1);
    }else if(s.scull){
      if(f%100===0)g.input('down',.34,.42,1);
      if(f%100===37)g.input('up',.34,.42,1);
    }else if(f%34===0&&(l.stat!=='float'||s.advance<5.2))tap(side=1-side,1);
    g.tick(1/60);
    if(f%20===0&&c.invitation().progress>=l.goal)break;
  }
  const result=c.leave();
  assert.equal(result.delivered,true,l.face+' '+l.task);
  assert.equal(c.ledger.breast,breast);
  assert.equal(c.tickets,0);
  assert(!c.admit(l.venue,'',l.face));
  assert(c.mailbox().completed===1&&c.mailbox().alert.due);
  const before=c.coins;
  assert(c.claimLetter(l.face));
  assert.equal(c.coins,before+l.coins);assert(!c.claimLetter(l.face));
  assert(!c.mailbox().alert);
}

module.exports=async function verify(visit){
  assert.deepEqual(LETTERS.map(l=>l.face).sort(),GUESTS.map(g=>g.face).sort());
  for(const l of LETTERS){
    assert(validKey('session.'+l.stat+':'+l.venue));
    assert(CARDS.some(c=>c.id===l.card));
    swim(l);
  }
  const w=fresh({ads:true}),c=w.club;
  c.setHand('female');assert(!c.mailbox().items.length&&!c.admit('reef','','beam'));
  assert(c.admit('sunset'));c.track('distance',{meters:50});c.leave();
  assert(c.serve('beam').writing&&!c.serve('beam'));
  assert.equal(c.mailbox().tomorrow.face,'beam');
  assert(!c.admit('reef','','beam'));assert(!c.openLetter('beam'));
  w.wait(4*86400);
  const next=createClub(w.host);
  assert.equal(lobby(next).banner.mail,'beam');
  assert(!next.admit('sunset','sprint','beam')&&!next.admit('aurora','','beam'));
  const t=visit(next);
  t.press('banner','beam');assert.equal(t.view.panel,'letters');
  assert.equal(next.mailbox().alert,undefined);
  t.press('accept');assert.equal(t.s.venue.id,'reef');
  assert.equal(next.tickets,5);
  t.exit();
  assert(!next.mailbox().completed&&!next.claimLetter('beam'));
  assert(next.admit('reef','','beam'));
  next.track('distance',{meters:23});
  next.track('sighting',{seen:['turtle','dolphin']});next.flush();
  const saved=createClub(w.host);assert.equal(saved.invitation().progress,2);
  assert(saved.leave().delivered);
  const before=saved.coins;
  w.host.showAd=()=>false;
  assert(!(await saved.watch('letter_double',{face:'beam'})).ok);
  assert.equal(saved.coins,before);assert(saved.mailbox().alert.due);
  w.host.showAd=()=>true;
  assert((await saved.watch('letter_double',{face:'beam'})).ok);
  assert.equal(saved.coins,before+120);
  assert(!saved.claimLetter('beam'));
  w.wait(86400);
  assert(!(await saved.watch('letter_double',{face:'beam'})).ok&&!saved.mailbox().alert);
  assert.equal(createClub(w.host).mailbox().completed,1);
  console.log('Verified 12 next-day letters through real stroke inputs, no-cost retries, delayed returns and one-time gifts');
};
