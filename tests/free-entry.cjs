'use strict';
// Permanent free entry, promised at 15 videos to players who joined by
// 19 December 2026 (UTC+8), survives the change to a one-off gift.
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {createClub}=require('../src/meta/index.js');
const {dayOf}=require('../src/meta/calendar.js');
const {gate}=require('../src/app/clubhouse.js');
const {deviceStore,createArchive}=require('../src/platform/archive.js');
const {covers,canReplace}=require('../src/platform/save-safety.js');
const {storageKey}=require('../src/meta/profile.js');
const {freeEntry:entitled}=require('../src/meta/ads.js');
const {page}=require('../tools/page.cjs');
const beijing=(...a)=>Date.UTC(...a)-8*3600000;
const now=beijing(2026,11,25,12),today=dayOf(now),last=dayOf(beijing(2026,11,19));
const copy=v=>JSON.parse(JSON.stringify(v));
// A save written by 1.0.5: videos counted, no entitlement recorded.
function legacy({rewarded=15,firstDay=null,openedAt=0,...rest}={}){
  const c=createClub({now:()=>now});c.setHand('male');
  assert(c.admit('sunset'));c.track('stroke');c.track('distance',{meters:400});c.leave();c.dismiss();
  const d=c.archive().data;
  delete d.ads.freeEntry;
  Object.assign(d,{openedAt,tickets:0,...rest});d.ads.rewarded=rewarded;d.house.firstDay=firstDay;
  return d;
}
function open(data,extra={}){
  const box={data};
  box.club=createClub({now:()=>now,load:()=>box.data,save:d=>{box.data=d;},showAd:()=>true,...extra});
  return box;
}
// What the page announces before the club script is there to decide.
const boot=page({title:'',css:'',opening:'',club:'club.js',world:'world.js',defaults:{},assets:{}}).match(/<script>(.*?)<\/script>/s)[1];
function cover(save){
  const window={};
  vm.runInNewContext(boot,{window,URLSearchParams,setTimeout(){},clearTimeout(){},Date:{now:()=>now},Image:class{},
    location:{search:''},localStorage:{getItem:()=>JSON.stringify(save)},document:{createElement:()=>({}),head:{appendChild(){}}}});
  return window.poolSavedHint.entry;
}
module.exports=async function freeEntry(visit){
  const base=legacy();
  for(const decided of [undefined,true,false])for(const rewarded of [0,14,15,20])for(const firstDay of [undefined,null,last-5,last,last+1])
    for(const openedAt of [undefined,0,beijing(2026,11,19,23,59),beijing(2026,11,20)])for(const day of [today,today-1])for(const tickets of [0,1]){
      const save={...base,openedAt,day,tickets,ads:{...base.ads,rewarded,freeEntry:decided},house:{...base.house,firstDay}};
      assert.equal(cover(save),entitled(save)?'free':day<today||tickets?'ticket':'topup',JSON.stringify({decided,rewarded,firstDay,openedAt,day,tickets}));
    }
  for(const [name,save,free] of [
    ['joined on the last day',{firstDay:last},true],
    ['joined a day later',{firstDay:last+1},false],
    ['first day outranks the opening time',{firstDay:last,openedAt:beijing(2026,11,23)},true],
    ['opened 23:59 on the last day',{openedAt:beijing(2026,11,19,23,59)},true],
    ['opened at midnight',{openedAt:beijing(2026,11,20)},false],
    ['no date at all',{},true],
    ['fourteen videos',{firstDay:last-5,rewarded:14},false]
  ]){
    const box=open(legacy(save)),c=box.club;
    assert.equal(c.freeEntry,free,name);assert.equal(c.wallet().freeEntry,free,name);
    assert.equal(c.notices.filter(n=>n.type==='free').length,+free,name);
    c.flush();assert.equal(box.data.ads.freeEntry,free,name);
    const again=open(box.data).club;
    assert.equal(again.freeEntry,free,name);assert(!again.notices.length,name+' twice');
  }
  // The restored rules.
  const box=open(legacy({firstDay:last-5})),c=box.club;
  assert.equal(c.tickets,0);assert.equal(c.entry('sunset'),'ok');
  assert.equal(c.offer('tickets'),'vip');assert.equal(c.raceTicket,false);
  const door=gate(c,c.venues().find(v=>v.id==='sunset'));
  assert(door.free&&!door.needTicket);
  const t=visit(c);t.ok();
  const lobby=t.layer('base').d;
  assert.equal(t.ui.toasts.filter(x=>x.text==='永久免券已恢复，感谢一直支持').length,1);
  assert(lobby.freeEntry&&!lobby.topup.ticket&&!lobby.tickets);
  t.press('join');assert.equal(c.active,'sunset');assert.equal(c.tickets,0);
  c.track('stroke');c.track('distance',{meters:30});c.leave();c.dismiss();
  assert.equal(c.tickets,0);assert.equal(box.data.transactions.tickets,1,'only the ticket spent before');
  assert(c.admit('sunset'));assert.equal(c.session().paid,'');c.leave();
  assert.equal(c.tickets,0,'nothing to refund');
  // Free entry covers the ticket, never the ads.
  assert(c.admit('sunset'));c.track('stroke');c.track('time',{dt:200,moving:true});
  assert(c.leave().interstitial&&c.offer('leave_break')===null);c.dismiss();
  const drill=visit(open(copy(box.data)).club);drill.ok();drill.press('training','dive');
  const ask=drill.layer('pop').d.text;
  assert(ask.includes('永久免券')&&!ask.includes('1 张泳券'),ask);
  // A visit left open by the older build resumes in the water. The notice waits for the lobby.
  {
    const left=open({...legacy({firstDay:last-5}),tickets:1,ads:{}});
    assert(left.club.admit('sunset'));left.club.track('distance',{meters:30});left.club.flush();
    const data=copy(left.data);delete data.ads.freeEntry;
    data.ads.rewarded=15;
    const resumed=visit(open(data).club),shown=()=>resumed.ui.toasts.filter(x=>x.text==='永久免券已恢复，感谢一直支持').length;
    assert.equal(resumed.view.panel,'pause');
    resumed.press('resume');resumed.stroke(.4);resumed.advance(60);
    assert.equal(resumed.s.stage,'swim');
    resumed.exit();assert.equal(shown(),1);
    resumed.press('join');resumed.advance(60);resumed.exit();assert.equal(shown(),1);
  }
  // The decision is made once. Reaching 15 now pays the gift, whoever reaches it.
  for(const firstDay of [last-5,today]){
    const late=open(legacy({firstDay,rewarded:14,tickets:3})),coins=late.club.coins;
    assert((await late.club.watch('tickets')).ok);
    assert(late.club.vip&&!late.club.freeEntry);
    assert.equal(late.club.coins,coins+200);assert.equal(late.club.tickets,9);
    const again=open(late.data).club;
    assert(!again.freeEntry&&!again.notices.length&&again.entry('sunset')==='ok');
    assert(again.admit('sunset'));assert.equal(again.tickets,8);
  }
  // An unmarked save from the cloud or an older mirror holds the same right.
  const old=legacy({firstDay:last-5}),marked=copy(box.data);
  assert(covers(marked,old)&&canReplace(marked,old));
  assert(covers(old,{...copy(old),ads:{...old.ads,freeEntry:true}}),'an unmarked copy is not a step back');
  const without={...copy(marked),ads:{...marked.ads,freeEntry:false}};
  assert(!covers(without,old)&&!covers(without,marked)&&covers(marked,without));
  const kv=new Map([[storageKey(false),JSON.stringify(marked)]]);
  let reloads=0;
  const win={localStorage:{getItem:k=>kv.get(k)??null,setItem:(k,v)=>kv.set(k,v),removeItem:k=>kv.delete(k)},location:{reload(){reloads++;}}};
  const start=()=>{const d=deviceStore(win);return {d,c:createClub({now:()=>now,load:d.load,save:d.save})};};
  let s=start();
  assert(s.c.freeEntry&&s.d.ok);
  // Played further on another device still running 1.0.5.
  const grown=copy(marked);delete grown.ads.freeEntry;grown.stats.all.meters+=500;grown.level.xp+=500;
  assert(s.d.restart(grown)&&reloads===1);
  s=start();assert(s.c.freeEntry&&s.d.ok&&!s.d.unsafe);
  assert.equal(JSON.parse(kv.get(storageKey(false))).ads.freeEntry,true);
  assert.equal(createArchive({},s.d).unsafe,false);
  console.log('Verified permanent free entry for early players, its cut-off, single notice and unmarked saves');
};
