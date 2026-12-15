'use strict';
const assert=require('node:assert/strict');
const {fittingView}=require('../src/fitting.js');
const {createClub}=require('../src/meta/index.js');
const {VERSION}=require('../src/meta/profile.js');
const {wardrobe}=require('../src/app/model.js');
const {CATALOG}=require('../src/meta/shop.js');

module.exports=async function fitting(visit){
  {
    let now=Date.now(),resolve;
    const user=createClub({load:()=>({v:VERSION,hand:'female',coins:500,stats:{all:{visits:3}}})});
    assert(user.buy('coral_cord')&&user.buy('jade_ring'));
    const t=visit(user,{host:{now:()=>now},view:{prepare(v,fit){
      if(fit?.id==='jade_ring')return new Promise(done=>{resolve=done;});
    }}});
    const select=id=>t.press('preview',id);
    t.press('open','locker');
    select('coral_cord');select('jade_ring');
    assert(t.view.loading&&!t.layer('pop')&&t.s.fitting.id==='coral_cord');
    t.press('equip','coral_cord');assert.equal(user.ledger.band,'deep_weave');
    select('deep_weave');resolve();await new Promise(done=>setImmediate(done));
    assert.equal(t.s.fitting.id,'deep_weave');
    select('jade_ring');now+=100;t.app.frame();assert(!t.layer('pop'));
    resolve();await new Promise(done=>setImmediate(done));
    assert.equal(t.s.fitting.id,'jade_ring');assert(!t.calls.renders.renderLoading);
    select('deep_weave');select('jade_ring');now+=300;t.app.frame();
    assert.equal(t.layer('pop').screen,'renderLoading');
    t.press('cancel-load');resolve();await new Promise(done=>setImmediate(done));
    assert(!t.layer('pop')&&!t.view.loading&&t.s.fitting.id==='deep_weave');
  }
  let grant=false,request,save={v:VERSION,coins:300,tickets:2,hand:'female',stats:{all:{meters:102,visits:2}}};
  const c=createClub({load:()=>save,save:x=>save=x,showAd:()=>grant});
  const view={prepare(v,fit){
    if(fit?.id==='jade_ring')return new Promise((resolve,reject)=>{request={resolve,reject};});
  }};
  const events=[],t=visit(c,{view,host:{event(name,data){
    require('../tools/tap-events.cjs').validate(name,data);
    if(name==='wait')events.push(data.action);
  }}}),use=t.press,s=t.s;
  const next=()=>new Promise(resolve=>setImmediate(resolve));
  const same=JSON.stringify([c.shop(),c.wallet(),s.arms]);
  use('open','shop');use('preview','jade_ring');use('inspect','jade_ring');
  assert(!s.fitting&&t.view.loading);
  use('cancel-load');request.resolve();await next();
  assert(!s.fitting&&t.view.panel==='shop');
  use('inspect','jade_ring');request.reject(Error('network'));await next();
  assert.equal(t.view.pop,'renderLoadFail');
  use('retry');request.resolve();await next();
  assert.equal(t.view.panel,'fitting');
  assert.deepEqual(events,['cancel','error','ready']);
  t.app.pointer('down',.23,.45,4);t.app.pointer('move',.71,.51,4);
  assert(s.fitting.angle>1);use('zoom');assert.equal(s.fitting.zoom,2);
  use('change','next');assert.equal(s.fitting.id,'tide_chain');
  use('close');assert.equal(t.layer('panel').d.selected,'tide_chain');
  delete view.prepare;
  for(const slot of ['band','watch','nail']){
    use('slot',slot);
    const items=wardrobe(c,{slot}).items.filter(i=>i.slot===slot);
    use('inspect',items[0].id);
    for(const item of items){
      assert.equal(s.fitting.id,item.id);
      const f=fittingView(s),arm=f.arms[slot==='watch'?1:0];
      assert(f!==s&&f.stage==='fitting'&&s.stage==='gallery');
      assert(arm.pose.length===9&&arm.pose.every(Number.isFinite)&&arm.bones.every(Number.isFinite));
      assert([f.pitch,f.yaw,f.photo.zoom].every(Number.isFinite));
      use('change','next');
    }
    assert.equal(s.fitting.id,items[0].id);
    use('close');
  }
  assert(!s.fitting&&!c.active&&JSON.stringify([c.shop(),c.wallet(),s.arms])===same);
  assert(CATALOG.every(i=>i.look));
  use('slot','watch');use('inspect','rain_dial');
  use('tryon','rain_dial');await next();assert(!c.ledger.watch&&s.fitting);
  grant=true;use('tryon','rain_dial');await next();
  assert.equal(c.ledger.watch,'rain_dial');assert(t.layer('panel').d.item.trying);
  use('close');use('close');use('open','locker');
  use('slot','watch');assert(s.fitting.locker&&s.fitting.id==='watch_none');
  use('preview','rain_dial');use('equip','rain_dial');
  assert.equal(s.fitting.id,'watch_none','trial gear cannot enter the owned selection');
  assert.equal(c.shop().items.find(x=>x.id==='rain_dial').owned,false);
  use('close');use('join');assert(!s.fitting&&c.ledger.watch==='rain_dial');
  t.stroke(.28);t.advance(150);t.exit();
  assert.equal(c.ledger.watch,'');
  console.log('Verified interactive wrist and nail poses, preview cancellation, denied and successful trials, inventory isolation');
};
