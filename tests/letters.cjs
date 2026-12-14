'use strict';
const assert=require('node:assert/strict');
const {fresh}=require('../tools/economy.cjs');
const {createClub,validKey}=require('../src/meta/index.js');
const {VERSION}=require('../src/meta/profile.js');
const {dayOf}=require('../src/meta/calendar.js');
const {LETTERS}=require('../src/meta/letters.js');
const {CARDS,GUESTS}=require('../src/meta/clubhouse.js');
const {createGame}=require('../src/game-core.js');
const {visitFriend}=require('../tools/race-check.cjs');
const {lobby}=require('../src/app/model.js');

function swim(l){
  const day=dayOf(Date.now()),breast=l.stat==='chain'||l.stat==='swift0';
  const c=createClub({load:()=>({v:VERSION,hand:'male',letters:{[l.face]:{day}},day,tickets:0,settings:{breast}})});
  const game=createGame({play(){},layers(){},stop(){}},c);
  assert(c.entry(l.venue)==='tickets'||c.entry(l.venue)==='locked');
  const result=visitFriend({club:c,game,wait(){}},l);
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
  assert.equal(next.tickets,3);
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
