'use strict';
const assert=require('node:assert/strict');
const {fresh}=require('../tools/economy.cjs');
const {createClub}=require('../src/meta/index.js');
const {GIFTS,ORDERS,TARGETS}=require('../src/meta/business.js');
const {ITEMS,refund}=require('../src/meta/shop.js');
const {dayOf}=require('../src/meta/calendar.js');
const {rank,report}=require('../src/app/competition.js');
const {createCompetitionHost}=require('../src/platform/competition.js');
const {validate}=require('../tools/tap-events.cjs');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const seats=(c,id='lane')=>({day:c.today,served:c.business().served,id});
const rewards=c=>({day:c.today,goal:c.business().target?.goal});
function earn(c,meters){
  if(!c.hand)c.setHand('female');
  assert(c.admit('sunset'));
  c.track('stroke',{side:1});c.track('distance',{meters});c.leave();c.claimLevel();
}
async function orders(){
  const w=fresh(),c=w.club;
  assert(!c.announceBusiness()&&!c.receive()&&!c.claimBusiness('opening'));
  earn(c,24.99);
  assert(!c.business().available&&!c.receive(seats(c))&&!c.announceBusiness());
  earn(c,.01);
  assert.equal(c.business().available,1);
  assert(c.announceBusiness());
  assert(!c.receive(seats(c,'class'))&&!c.receive(seats(c,'__proto__')));
  const start=seats(c);
  assert.equal(c.offer('booking_sponsor',start),'unavailable');
  assert(!c.claimBusiness('opening',rewards(c)));
  const wallet=c.coins,r=c.receive({...start,coins:90000,bonus:9900});
  assert([15,18].includes(r.coins));assert.equal(c.coins,wallet+r.coins);
  assert(!c.receive(start));assert.equal(c.standings().turnover,r.coins);
  assert.equal(c.standings().praise,1);
  assert(c.business().ready&&c.business().target.ready);
  const gift=rewards(c);
  assert(!c.claimBusiness('goal',{...gift,goal:3}));
  assert(c.claimBusiness('goal',gift)&&!c.claimBusiness('goal',gift));
  assert.deepEqual(c.claimBusiness('opening',gift).items,[GIFTS[0]]);
  assert(!c.claimBusiness('opening',gift));
  c.noticeBusiness();assert(!c.announceBusiness());
  assert.deepEqual(createClub(w.host).business(),c.business());
  const broken=structuredClone(w.host.load());
  Object.assign(broken.business,{sales:111111111,likes:2222222,served:9999});
  const recovered=createClub({...w.host,load:()=>broken,save:()=>{}});
  assert(!recovered.standings().turnover&&!recovered.standings().praise&&!recovered.business().served);
  w.wait(86400);assert(c.announceBusiness());
  assert(!c.receive(start)&&!c.claimBusiness('opening',gift));
  assert.equal(c.business().stamps,1);assert.equal(c.business().served,0);
  assert.equal(c.standings().turnover,0);assert.equal(c.standings().praise,1);
  w.wait(-86400);assert.equal(c.today,start.day+1);
  assert(!c.business().available&&!c.receive(start));

  for(const o of ORDERS){
    const a=fresh().club,b=fresh({ads:true}).club;
    earn(a,25*o.size);earn(b,25*o.size);
    const free=a.receive(seats(a,o.id)),paid=await b.watch('booking_sponsor',seats(b,o.id));
    assert.equal(paid.reward.coins,free.coins+o.bonus);
    assert.equal(a.business().available,0);assert.equal(b.business().available,0);
    assert.deepEqual(a.standings(),b.standings());assert.deepEqual(a.level(),b.level());
    assert.equal(b.standings().praise,o.likes);
  }
  const host=fresh({ads:true}),x=host.club;
  earn(x,50);
  const visitor=x.serve('beam'),drink=x.order('beam'),cup=x.pour('beam',x.today,drink.target);
  assert.equal(x.standings().turnover,visitor.coins+cup.coins);
  assert.equal(x.standings().praise,3);assert(!x.serve('beam')&&!x.pour('beam',x.today,drink.target));
  const board=x.standings();
  assert((await x.watch('group_order',{face:'beam',day:x.today})).ok);
  assert.deepEqual(x.standings(),board);
  host.wait(6*86400);assert.equal(x.standings().praise,3);
  assert((await x.watch('house_double')).ok);assert(!x.standings().turnover);
  host.wait(86400);assert.equal(x.standings().praise,0);
}
async function gifts(){
  const w=fresh({ads:true}),c=w.club;
  for(let i=0;i<5;i++){
    if(i)w.wait(i===2?2*86400:86400);
    earn(c,25);
    if(i===1)assert(c.buy(GIFTS[i]));
    assert(c.receive(seats(c)));
    const arg=rewards(c),preview=c.business().opening,coins=c.coins;
    const result=i%2?c.claimBusiness('opening',arg):(await c.watch('opening_gift',arg)).reward;
    assert.equal(result.coins,preview.coins+(i%2?0:120));
    assert.equal(c.coins,coins+result.coins);
    if(i===1){
      assert.equal(preview.refund,GIFTS[i]);assert.deepEqual(result.refunds,[GIFTS[i]]);
      assert.equal(result.coins,30+refund(ITEMS[GIFTS[i]]));
    }else assert.deepEqual(result.items,i<4?[GIFTS[i]]:[]);
    assert(!c.business().ready&&!c.claimBusiness('opening',arg)&&c.offer('opening_gift',arg));
    assert.equal(createClub(w.host).business().stamps,Math.min(i+1,4));
  }
  const x=fresh({ads:true}).club;
  earn(x,25*54);
  for(let i=0;i<10;i++)assert((await x.watch('booking_sponsor',seats(x))).ok);
  assert.equal(x.offer('booking_sponsor',seats(x)),'cap');
  while(x.business().available)assert(x.receive(seats(x)));
  const before=x.standings();
  for(const t of TARGETS){
    const arg=rewards(x);assert.equal(arg.goal,t.goal);
    assert.equal((await x.watch('service_goal',arg)).reward.coins,t.coins+t.bonus);
    assert(!x.claimBusiness('goal',arg)&&(await x.watch('service_goal',arg)).ok===false);
  }
  assert(!x.business().target);assert.deepEqual(x.standings(),before);
}
async function videos(){
  const w=fresh({ads:true,start:Date.UTC(2026,0,11,15,59,57)}),c=w.club;
  earn(c,25);
  const arg=seats(c),prior=c.business(),coins=c.coins;
  for(const fn of [()=>false,()=>{throw Error('no fill');},()=>({isEnded:true}),()=>1]){
    w.host.showAd=fn;
    assert(!(await c.watch('booking_sponsor',arg)).ok);
    assert.deepEqual(c.business(),prior);assert.equal(c.coins,coins);assert.equal(c.wallet().vipAds,0);
  }
  let finish;
  w.host.showAd=()=>new Promise(resolve=>finish=resolve);
  const pending=c.watch('booking_sponsor',arg);
  arg.id='party';
  assert.equal(c.offer('booking_sponsor',seats(c)),'busy');
  assert(!c.receive(seats(c))&&!c.admit('sunset')&&!c.claimBusiness('opening',rewards(c)));
  w.wait(5);assert.equal(c.today,arg.day);
  finish(true);finish(true);
  const result=await pending;
  // Auto-bank preserves the newly unlocked opening (30) + first goal (20) gifts when settlement crosses midnight.
  assert(result.ok&&result.reward.size===1&&c.coins===coins+result.reward.coins+50);
  assert.equal(c.business().stamps,1);
  assert.equal(c.today,arg.day+1);assert.equal(c.wallet().vipAds,1);
  assert.equal(c.adStatus('booking_sponsor').left,10);
  assert(!c.business().served&&!c.business().available&&!c.standings().turnover&&!c.standings().praise);
  assert.deepEqual(createClub(w.host).business(),c.business());
  const y=fresh({ads:true}).club;
  assert.equal(y.fund('build_fund','desk').amount,110);earn(y,50);
  const build=y.fund('build_fund','desk');
  assert(build&&build.amount===110-y.coins);
  assert.equal(y.offer('build_fund',{...build,amount:999}),'invalid');
  assert((await y.watch('build_fund',build)).ok);
  assert.equal(y.coins,110);assert(!y.fund('build_fund','desk'));
  assert(y.upgrade('desk',110));
  assert.equal(y.clubhouse().seats,2);
  assert.equal(y.fund('wish_fund','moon_well').amount,260);assert(y.setWish('moon_well'));
  const a=y.fund('wish_fund','moon_well');
  assert.equal(a.amount,260);assert((await y.watch('wish_fund',a)).ok);
  assert(!y.fund('wish_fund','moon_well'));earn(y,250);
  assert(y.offer('wish_fund',a));assert(!y.fund('wish_fund','jade_ring'));
  for(let n=0;n<4;n++)assert((await y.watch('wish_fund',y.fund('wish_fund','moon_well'))).ok);
  assert(!y.fund('wish_fund','moon_well')&&y.wish().need>0&&!y.standings().turnover);
  const z=fresh({ads:true}).club;
  earn(z,50);assert(z.setWish('jade_ring'));
  const quote=z.fund('wish_fund','jade_ring');assert((await z.watch('shop_discount')).ok);
  assert.equal(z.offer('wish_fund',quote),'invalid');
  const cheaper=z.fund('wish_fund','jade_ring');
  assert.equal(cheaper.amount,z.wish().need);
  assert((await z.watch('wish_fund',cheaper)).ok);assert.equal(z.wish().need,0);
  assert(z.buy('jade_ring',z.wish().price)&&!z.wish());
}
async function boards(){
  const uploads=[];
  const manager={submitScores({scores,callback}){
    uploads.push(scores);
    callback.onSuccess({results:scores.map(s=>({...s,scoreResult:{rawScore:s.score}}))});
  }};
  const network=createCompetitionHost({tap:{getLeaderboardManager:()=>manager}},{leaderboards:{praise:'P',turnover:'T'}});
  const today=dayOf(Date.now()),scores={turnover:75,praise:5};
  assert(await network.submit(scores,today));
  await network.submit(scores,today);
  await network.submit({turnover:200,praise:30},today-7);
  await network.submit({...scores,praise:9},today);
  assert.deepEqual(uploads,[[{leaderboardId:'T',score:75},{leaderboardId:'P',score:5}],[{leaderboardId:'P',score:9}]]);
  const c=fresh().club;earn(c,155);c.receive(seats(c));
  const data={state:'online',day:c.today,rows:[{rank:1,value:290},{rank:2,value:70},{rank:3,value:12}]};
  const standings=rank(c,{tab:'turnover',data},()=>null);
  assert.equal(standings.storeTarget.score,70);
  assert.equal(standings.storeTarget.need,71-c.business().sales);
  assert.equal(rank(c,{tab:'turnover',data:{...data,me:{value:55}}},()=>null).storeTarget.need,16);
  assert.equal(rank(c,{tab:'turnover',data:{...data,day:c.today-1}},()=>null).storeTarget,null);
  assert.equal(rank(c,{tab:'praise',data:{...data,day:c.today-7}},()=>null).storeTarget,null);
  assert.equal(report(c,'turnover',()=>null).value,c.business().sales);
  let link;
  const share=createCompetitionHost({tap:{showShareboard({sceneParam,success}){link=sceneParam;success();}}},{shareTemplate:'test'});
  const opened=[];
  const receive=share.invitations((id,goal)=>opened.push([id,goal]));
  assert(await share.invite('praise',483,today));
  assert.equal(link,'board=praise');
  for(const sceneParam of [link,link,'board=other','board=turnover&score=99999'])receive({query:{sceneParam}});
  assert.deepEqual(opened,[['praise',null],['turnover',null]]);
}
async function ui(visit){
  const w=fresh({ads:true}),c=w.club;
  c.setHand('female');
  const route=[],sales=[];
  const host={now:w.host.now,event(k,v){validate(k,v);route.push([k,v]);},
    competition:{available:id=>id==='turnover',submit:r=>sales.push(r.turnover),
      load:async()=>({state:'online',rows:[{value:300,rank:1},{value:61,rank:2}]})}};
  const t=visit(c,{host}),tap=t.press,view=()=>t.layer('panel').d;
  const tick=(s=1.3)=>{w.wait(s);t.app.frame();};
  tick();assert(!t.view.panel&&!t.view.pop);earn(c,180);
  tick();assert.equal(t.view.panel,'business');assert.equal(view().available,7);
  tap('select','class');const order=view().orderToken;
  tap('serve',order);assert.equal(sales.length,1);
  assert.equal(view().tab,'gifts');const first=view().goalToken;
  tap('prize',first);assert.equal(view().target.goal,1);
  tick();tap('prize',first);tick();tap('prize',first);
  assert.equal(view().target.goal,3);
  tap('extra',view().openingToken);await flush();assert.equal(t.view.pop,'renderReward');t.ok();
  assert.equal(c.business().stamps,1);
  tap('rank','turnover');await flush();assert.equal(view().storeTarget.rank,2);
  tap('rival','0');assert.equal(view().storeTarget.rank,1);tap('rival','1');
  tap('operate');assert.equal(t.view.panel,'business');assert(view().rival.includes('2 名'));
  tap('serve',order);assert.equal(c.business().served,3);
  tap('quiet');tap('close');tick();assert(!t.view.panel);
  w.wait(86400);tick();tick();assert(!t.view.panel&&!c.announceBusiness());
  tap('business');tap('quiet');tap('close');tick();
  assert.equal(route.filter(([k,v])=>k==='business'&&v.source==='arrival').length,1);
  const next=createClub(w.host),second=visit(next,{host});w.wait(86402);second.app.frame();w.wait(1);second.app.frame();
  assert.equal(second.view.panel,'business');
  second.press('close');w.wait(3);second.app.frame();assert(!second.view.panel);
  const other=fresh();earn(other.club,50);
  const active=visit(other.club,{host:{now:other.host.now}});
  active.press('open','shop');active.press('close');other.wait(3);active.app.frame();
  assert(!active.view.panel);
  assert(other.club.admit('sunset'));
  const saved=createClub(other.host),paused=visit(saved,{host:{now:other.host.now}});
  other.wait(5);paused.app.frame();assert.equal(paused.view.panel,'pause');
  assert(!saved.announceBusiness());
  const invite=fresh(),guest=invite.club;guest.setHand('female');
  const fromLink=visit(guest,{host});
  fromLink.app.invited('turnover',{score:9000});await flush();
  assert.equal(fromLink.view.panel,'rank');assert.equal(fromLink.layer('panel').d.tab,'turnover');
  assert.equal(guest.standings().turnover,0);
}
module.exports=async function business(visit){
  await orders();await gifts();await videos();await boards();
  if(visit)await ui(visit);
  console.log('Verified swim-earned orders, fair business boards, four-day gifts, voluntary funding, midnight and dashboard paths');
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1;});
