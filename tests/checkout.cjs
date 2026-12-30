'use strict';
const assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {dayOf}=require('../src/meta/calendar.js');
const {VERSION}=require('../src/meta/profile.js');
const {PLACEMENT}=require('../src/meta/ads.js');
const {checkout}=require('../src/app/model.js');
const flush=()=>new Promise(setImmediate);

module.exports=async function testCheckout(visit){
  function fixture(coins,{data={},ads=true,held=false}={}){
    let time=Date.UTC(2026,11,14,14),resolve,save={v:VERSION,hand:'female',tickets:3,day:dayOf(time),coins,...data};
    const calls=[],gate={held},host={now:()=>time,load:()=>save,save:x=>save=x,random:()=>0,adReady:()=>!gate.held};
    if(ads)host.showAd=id=>{calls.push(id);return new Promise(done=>resolve=done);};
    const c=createClub(host),t=visit(c,{host:{now:host.now}});
    const panel=()=>t.layer('panel').d,pop=()=>t.layer('pop')?.d;
    const item=id=>c.shop().items.find(x=>x.id===id);
    const shop=id=>{t.press('open','shop');t.press('slot',item(id).slot);t.press('preview',id);};
    const confirm=()=>t.press('cover',pop()?.token);
    return {c,t,gate,panel,pop,item,shop,calls,confirm,tap:t.press,finish:async ok=>{resolve(ok);await flush();},
      wait:ms=>time+=ms,reload:()=>createClub(host)};
  }
  {
    const a=fixture(40),{tap,c,pop,item,calls}=a;
    a.shop('jade_ring');
    assert(a.panel().items.find(i=>i.id==='jade_ring').cover);
    assert(!c.wish()&&!pop());
    tap('buy','jade_ring');assert.equal(pop().placement,'shop_gap');assert.equal(pop().price-pop().balance,140);
    tap('cancel');assert(!pop()&&!calls.length);
    tap('buy','jade_ring');tap('cover','stale');assert(!calls.length&&!pop());
    tap('buy','jade_ring');a.confirm();a.confirm();tap('buy-now');
    assert.deepEqual(calls,['shop_gap']);assert.equal(c.coins,40);
    await a.finish(false);assert.equal(c.coins,40);assert.equal(pop().placement,'shop_gap');
    assert.equal(c.adStatus('shop_gap').left,8);
    a.confirm();await a.finish(true);
    assert.equal(pop().act,'buy-now');assert.equal(c.coins,180);assert(!item('jade_ring').owned);
    assert.equal(c.adStatus('shop_gap').left,7);assert.equal(c.standings().turnover,0);
    tap('cancel');assert.equal(a.reload().coins,180);assert(!item('jade_ring').owned);
    tap('buy','jade_ring');tap('buy-now');tap('buy-now');assert.equal(c.coins,0);assert(item('jade_ring').owned);
    assert(!c.fund('shop_gap','jade_ring'));assert.equal(calls.length,2);
  }
  {
    const a=fixture(39);
    // Multi-step partial top-up: shortfall (141) > cap (140) offers partial 140-coin subsidy instead of hiding.
    assert.equal(a.c.fund('shop_gap','jade_ring').amount,140);
    assert.equal(checkout(a.c,a.item('jade_ring')).label,'视频补贴');
    assert(!a.c.fund('shop_gap','corona'));
    assert(!a.c.fund('shop_gap','__proto__'));
    assert(!a.c.fund('shop_gap',['dive_basic']));
    const quote=a.c.fund('shop_gap','dive_basic');
    for(const bad of [{amount:300},{day:0},{left:0},{item:'shell_braid'}]){
      assert(!(await a.c.watch('shop_gap',{...quote,...bad})).ok);
    }
    assert(!a.calls.length);
  }
  {
    const a=fixture(64);a.shop('dive_basic');a.tap('inspect','dive_basic');
    a.tap('tryon','dive_basic');await a.finish(true);assert(a.panel().item.trying);
    assert(a.panel().item.cover);a.tap('buy','dive_basic');
    assert.equal(a.pop().placement,'shop_discount');a.confirm();await a.finish(true);
    assert.equal(a.pop().cost.amount,64);assert.equal(a.c.coins,64);assert.equal(a.t.view.panel,'fitting');
    a.tap('buy-now');a.tap('equip','dive_basic');assert.equal(a.c.coins,0);assert.equal(a.c.ledger.watch,'dive_basic');
    assert(!a.panel().item.trying&&a.panel().item.owned);
  }
  {
    const a=fixture(109);a.tap('open','club');a.tap('tab','build');
    assert(a.panel().facilities.find(x=>x.id==='desk').cover);
    a.tap('upgrade','desk');assert.equal(a.pop().placement,'build_fund');a.confirm();await a.finish(true);
    assert.equal(a.c.coins,110);assert.equal(a.c.clubhouse().seats,1);
    a.tap('upgrade-now');assert.equal(a.c.coins,0);assert.equal(a.c.clubhouse().seats,2);
    assert.equal(a.c.fund('build_fund','desk').amount,240);
    const desk=checkout(a.c,a.c.clubhouse().facilities.find(f=>f.id==='desk'),true);
    assert.equal(desk.id,'build_fund');assert.equal(desk.label,'视频补贴');assert.equal(desk.arg.amount,240);
  }
  {
    const a=fixture(140,{data:{shop:{wish:'nail_red'}}});
    a.tap('business');a.tap('tab','wish');assert.equal(a.panel().focus.id,'nail_red');
    assert(a.panel().focus.cover);
    a.tap('buy','nail_red');a.confirm();await a.finish(true);assert.equal(a.pop().act,'buy-now');
    a.tap('buy-now');assert(a.item('nail_red').owned&&!a.c.wish());
  }
  {
    const a=fixture(120);
    const partial=checkout(a.c,a.item('tide_chain'));
    assert.equal(partial.id,'shop_gap');assert.equal(partial.label,'视频补贴');assert.equal(partial.arg.amount,140);
    const b=fixture(120,{data:{ads:{used:{shop_gap:PLACEMENT.shop_gap.daily}}}});
    assert(!checkout(b.c,b.item('tide_chain')));
    assert(b.c.admit('sunset'));b.c.track('distance',{meters:50});b.c.leave();
    const quote=checkout(b.c,b.item('tide_chain'));
    assert.equal(quote.id,'wish_fund');assert.equal(quote.arg.amount,360-b.c.coins);assert(!b.c.wish());
  }
  {
    const a=fixture(80,{data:{ads:{used:{shop_gap:PLACEMENT.shop_gap.daily}}}});
    assert.equal(checkout(a.c,a.item('jade_ring')).id,'free_chest');
    a.shop('jade_ring');a.tap('buy','jade_ring');a.confirm();await a.finish(true);
    assert.equal(a.c.coins,180);assert.equal(a.pop().act,'buy-now');
    assert.equal(a.c.adStatus('free_chest').reason,'cooldown');
    const b=fixture(79,{data:{ads:{used:{shop_gap:PLACEMENT.shop_gap.daily}}}});assert(!checkout(b.c,b.item('jade_ring')));
    const off=fixture(75,{ads:false});off.shop('jade_ring');off.tap('buy','jade_ring');
    assert(!off.pop()&&!off.calls.length&&!off.panel().items.some(i=>i.cover));
  }
  {
    // The first minute on TapTap holds back every video entry, voluntary ones included.
    const a=fixture(75,{held:true});a.shop('jade_ring');a.tap('buy','jade_ring');
    assert(!a.pop()&&!a.calls.length&&!a.panel().items.some(i=>i.cover));
    assert.equal((await a.c.watch('shop_gap')).reason,'unavailable');assert(!a.calls.length);
    a.gate.held=false;a.shop('jade_ring');a.tap('buy','jade_ring');a.confirm();
    assert.equal(a.calls.length,1);
    await a.finish(false);a.confirm();assert.equal(a.calls.length,2);
  }
  {
    const a=fixture(80,{data:{discount:dayOf(Date.UTC(2026,11,14,14))}});
    a.shop('jade_ring');a.tap('buy','jade_ring');a.confirm();a.wait(86400000);await a.finish(true);
    assert.equal(a.c.coins,144);assert(!a.pop()&&!a.item('jade_ring').owned);
    assert.equal(a.item('jade_ring').price,180);
  }
  console.log('Verified one-video checkout in shop, fitting, showcase and upgrades, caps, stale prices, double taps and cancellation');
};
