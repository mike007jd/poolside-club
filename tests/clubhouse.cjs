'use strict';
const assert=require('node:assert/strict');
const {createClub,validKey}=require('../src/meta/index.js');
const {CARDS,FACILITIES,GUESTS}=require('../src/meta/clubhouse.js');
const {fresh}=require('../tools/economy.cjs');
const {run}=require('../tools/race-check.cjs');
const {AVATARS}=require('../src/avatars.js');
const {VERSION}=require('../src/meta/profile.js');
async function verify(){
  assert.equal(new Set(CARDS.map(c=>c.id)).size,21);
  assert(CARDS.every(c=>validKey(c.key)&&c.goal>0));
  assert(GUESTS.every(g=>AVATARS.some(a=>a.id===g.face)&&validKey('day.'+g.stat)));
  const w=fresh({ads:true}),c=w.club;
  assert(!c.houseReady()&&!c.serve('beam')&&!c.upgrade('tank',120)&&!c.upgrade('tank',-1));
  assert(!c.decorate('night',true)&&!c.decorate('fish',1));
  assert(!c.albumStamp('sunset_0')&&!c.withdraw());
  assert(c.admit('sunset'));
  c.track('distance',{meters:24.99});c.leave();w.wait(86400);
  assert(!c.clubhouse().cash&&!c.withdraw());
  const second=fresh({ads:true}),house=second.club;
  run(second,'sprint','skilled');
  assert(house.houseReady()&&house.clubhouse().today===35);
  assert(house.serve('beam')&&!house.serve('beam'));
  assert(house.clubhouse().guests.every(g=>g.served||g.full));
  assert.equal(house.clubhouse().today,45);
  assert.equal(house.clubhouse().friends,1);
  second.wait(86400);
  assert.equal(house.clubhouse().cash,45);
  assert.equal(house.clubhouse().today,0);
  assert(!house.clubhouse().occupied);
  const before=house.coins;
  second.host.showAd=()=>false;
  assert(!(await house.watch('house_double')).ok&&house.coins===before);
  second.host.showAd=()=>true;
  assert((await house.watch('house_double')).ok&&house.coins===before+90);
  assert(!house.withdraw()&&!house.clubhouse().cash);
  second.wait(7*86400);
  assert.equal(house.clubhouse().cash,0);
  const seeded=fresh();
  const host={...seeded.host,load:()=>({v:VERSION,coins:10000,hand:'female'})};
  const expanded=createClub(host);
  let cash=expanded.coins;
  for(const f of FACILITIES){
    for(const price of f.costs){
      assert(!expanded.upgrade(f.id,price+1)&&expanded.upgrade(f.id,price)&&!expanded.upgrade(f.id,price));
      cash-=price;assert.equal(expanded.coins,cash);
    }
  }
  assert.equal(expanded.clubhouse().seats,3);
  assert(expanded.decorate('fish',2)&&expanded.ledger.fish===2);
  assert(!expanded.decorate('fish',4)&&!expanded.decorate('cover','sunset_2'));
  assert(expanded.admit('sunset'));
  assert(!expanded.serve('beam')&&!expanded.upgrade('desk',0)&&!expanded.decorate('fish',0));
  expanded.track('note');expanded.track('kick',{grade:1});expanded.track('distance',{meters:250});
  assert(!expanded.albumStamp('sunset_0')&&!expanded.album().find(c=>c.id==='sunset_1').ready);
  expanded.track('kick',{grade:2});expanded.leave();
  assert(expanded.albumStamp('sunset_0')&&!expanded.albumStamp('sunset_0'));
  assert(expanded.albumStamp('sunset_1')&&!expanded.ledger.night);
  assert(expanded.albumStamp('sunset_2').unlocked&&expanded.ledger.night);
  assert(expanded.decorate('cover','sunset_2')&&expanded.clubhouse().cover==='sunset_2');
  const saved=createClub(seeded.host);
  assert(saved.ledger.night&&saved.ledger.fish===2&&saved.clubhouse().stamps===3);
  assert(saved.admit('sunset','sprint')&&!saved.ledger.night&&!saved.ledger.fish);
  saved.leave();
  assert(saved.ledger.night&&saved.ledger.fish===2);
  seeded.wait(3*86400);
  assert.equal(saved.clubhouse().cash,160);
  // Multi-day rollover auto-deposits prior unclaimed cash 1x so house_double never hoards across days.
  const preAuto=saved.coins;
  seeded.wait(86400);
  assert.equal(saved.clubhouse().cash,0);
  assert.equal(saved.coins,preAuto+160);
  assert(!saved.withdraw());
  console.log('Verified real visitor goals, investments, album gates, cash drawer, repeat visits and optional decor');
}
module.exports=verify;
if(require.main===module)verify().catch(err=>{console.error(err);process.exitCode=1;});
