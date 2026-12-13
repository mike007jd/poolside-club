'use strict';
const assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {VERSION}=require('../src/meta/profile.js');
const {wardrobe,lobby}=require('../src/app/model.js');
const next=()=>new Promise(resolve=>setImmediate(resolve));

module.exports=async function wish(visit){
  const watch='dive_basic',seed={v:VERSION,coins:45,tickets:5,hand:'female',stats:{all:{visits:2,meters:110}}};
  for(const id of [42,'constructor','__proto__','deep_weave','corona',watch]){
    const c=createClub({load:()=>({...seed,shop:{owned:{[watch]:1},wish:id}})});
    assert.equal(c.wish(),null);
    assert(!c.setWish(id));
  }
  let save=seed,grant=false,time=Date.UTC(2026,8,7,15,59,30);
  const calls=[],host={now:()=>time,load:()=>save,save:x=>save=x,showAd:id=>{calls.push(id);return grant;}};
  const c=createClub(host),shop=visit(c),use=shop.press;
  use('open','shop');use('preview','jade_ring');use('wish','jade_ring');
  assert.equal(c.wish().need,135);
  use('slot','watch');use('preview',watch);use('inspect',watch);use('wish',watch);
  assert.equal(shop.view.panel,'fitting');
  assert.equal(c.wish().need,35);
  assert(shop.layer('panel').d.item.wished);
  use('wish',watch);assert.equal(c.wish(),null);
  use('wish',watch);use('close');use('close');
  assert.equal(c.coins,seed.coins);
  assert.equal(c.ledger.watch,'');
  assert.equal(c.shop().items.filter(i=>i.wished).length,1);

  // Reload, finish a swim and check the gap after the automatic payout.
  const again=createClub(host),v=visit(again),tap=v.press,panel=()=>v.layer('panel').d;
  assert.deepEqual(c.wish(),again.wish());
  tap('open','shop');assert.equal(panel().selected,watch);
  tap('slot','band');tap('slot','watch');assert.equal(panel().selected,watch);
  tap('close');tap('join','sunset');assert(!again.setWish('jade_ring'));
  v.advance(3100,true);tap('pause');tap('leave');tap('leave-now');
  assert.equal(v.view.panel,'result');
  const cash=again.coins,sponsor=panel().sponsor;
  assert(cash>seed.coins&&cash<80&&cash+sponsor>=80);
  assert.equal(panel().wish.need,80-cash);
  tap('swim-sponsor');await next();
  assert.equal(again.coins,cash);assert.equal(panel().sponsor,sponsor);
  grant=true;tap('swim-sponsor');await next();
  assert.equal(panel().wish.need,0);assert.equal(panel().sponsor,0);
  assert(lobby(again).badges.shop);
  tap('swim-sponsor');await next();
  assert.equal(again.coins,cash+sponsor);
  assert.deepEqual(calls,['swim_sponsor','swim_sponsor']);
  tap('see-wish');assert.equal(panel().selected,watch);
  tap('buy',watch);tap('cancel');assert.equal(again.coins,cash+sponsor);
  tap('buy',watch);tap('buy-now');tap('equip',watch);
  assert.equal(again.ledger.watch,watch);
  assert.equal(again.wish(),null);assert(!again.setWish(watch));
  tap('close');assert.equal(v.view.panel,'result');assert.equal(panel().wish,null);
  assert.equal(panel().island,'first');tap('see-island');assert.equal(v.view.panel,'checkin');
  assert.equal(again.coins,cash+sponsor-80);
  assert.equal(createClub(host).wish(),null);

  // A one-use discount may make the wish affordable, but an expired price cannot be charged.
  save={...seed,coins:67};
  const d=createClub(host);
  assert(d.setWish(watch));
  assert.equal(wardrobe(d).items.find(i=>i.id===watch).discounted,64);
  assert((await d.watch('shop_discount')).ok);
  assert.equal(d.wish().price,64);assert.equal(d.wish().need,0);
  time+=60000;
  assert.equal(d.wish().need,13);assert(!d.buy(watch,64));assert.equal(d.coins,67);
  assert(!lobby(d).badges.shop);
  assert(d.setWish('')&&!d.wish());
  console.log('Verified saved wishes, fitting, live settlement balance, incomplete and repeated sponsorship, purchase and midnight');
};
