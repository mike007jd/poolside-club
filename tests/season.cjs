'use strict';
const assert=require('node:assert/strict');
const {DAY,dayOf,weekOf}=require('../src/meta/calendar.js');
const {createClub}=require('../src/meta/index.js');
const {normalize,view,programme,finish}=require('../src/meta/season.js');
const Cup=require('../src/app/competition.js');
const {fresh}=require('../tools/economy.cjs');
const {run}=require('../tools/race-check.cjs');

function calendar(){
  const state=normalize();
  let previous=null;
  for(let y=2024;y<=2036;y++){
    const day=dayOf(Date.UTC(y,5,1));
    for(let q=0;q<4;q++){
      const season=programme(state,day,q);
      assert.equal(season.year,y);assert.equal(season.quarter,q);
      assert.equal(new Date(season.first*DAY).getUTCDay(),1);
      assert.equal(new Date(season.first*DAY).getUTCMonth(),q*3);
      assert(new Date(season.first*DAY).getUTCDate()<=7);
      assert(season.total>=12&&season.total<=14);
      for(const w of season.weeks){
        if(previous){assert.equal(w.from,previous.to+1);assert.notEqual(w.id,previous.id);}
        const a=view(state,w.from),b=view(state,w.to);
        assert.equal(a.index+1,w.number);assert.equal(a.event,w.id);assert.equal(a.event,b.event);
        assert.equal(weekOf(w.from),weekOf(w.to));
        assert.equal(a.quarter,q);assert.equal(b.quarter,q);
        const grant=finish(state,w.from,w.id);
        assert.equal(grant.count,w.number);
        assert.equal(grant.coins,({3:120,6:200,10:360,12:500})[w.number]||60);
        assert(!finish(state,w.to,w.id));
        previous=w;
      }
      // The calendar can be reopened on any previous quarter of the same year.
      const saved=normalize(state);
      assert(saved.weeks.length<=53);
      for(let i=0;i<=q;i++)assert(programme(saved,day,i).weeks.every(w=>w.won));
      const club={season:()=>view(saved,day),programme:q=>programme(saved,day,q)};
      const range=Cup.programme(club,q).range;
      assert.equal(range.includes('次年'),new Date((season.end-1)*DAY).getUTCFullYear()!==y);
    }
  }
  const cut=Date.UTC(2027,0,3,16);
  assert.equal(view(state,dayOf(cut-1)).year,2026);
  assert.equal(view(state,dayOf(cut)).year,2027);
}
function ledger(visit){
  const w=fresh({ads:true}),c=w.club;
  c.setHand('male');
  assert.equal(c.tickets,3);
  assert.equal(c.season().event,'daily');
  assert(!run(w,'sprint').event.season);
  assert.equal(c.season().count,0);
  const first=run(w,'daily');assert(first.event.valid&&first.event.season.coins===60);
  const later=run(w,'daily');assert(!later.event.season&&c.season().count===1);
  assert.equal(c.tickets,3);
  w.wait(7*86400);assert.equal(c.season().event,'sprint');
  assert(run(w,'sprint').event.season);assert.equal(c.season().due,120);
  w.wait(7*86400);assert(run(w,'lake').event.season.coins===120);
  assert.equal(c.season().due,240);assert.equal(c.season().count,3);c.flush();
  const again=createClub(w.host);assert.equal(again.season().count,3);
  w.wait(7*12*86400);assert.equal(again.season().count,0);
  assert.equal(again.season().due,240);
  const t=visit(again,{host:{now:w.host.now}});t.ok();
  const panel=()=>t.layer('panel').d;
  assert(t.layer('base').d.rewards.slots.some(g=>g.id==='season'&&g.coins===240));
  t.press('calendar');assert.equal(t.view.panel,'calendar');
  assert(panel().weeks.some(x=>x.active&&x.id===again.season().event));
  const q=panel().quarter;t.press('quarter',13);assert.equal(panel().quarter,q);
  t.press('quarter',0);assert.equal(panel().quarter,0);
  const bank=again.coins,turnover=again.standings().turnover;
  t.press('claim-season');t.ok();t.press('claim-season');
  assert.equal(again.coins,bank+240);assert.equal(again.standings().turnover,turnover);
  assert.equal(createClub(w.host).season().due,0);
  const balance=again.tickets;t.press('feature');
  assert(t.s.race.featured);assert.equal(t.s.race.id,again.season().event);assert.equal(again.tickets,balance);
  t.advance(5,true);t.exit();assert.equal(again.season().count,0);
}
function cards(visit){
  const w=fresh(),c=w.club;c.setHand('female');
  const t=visit(c,{host:{now:w.host.now}}),base=()=>t.layer('base').d,panel=()=>t.layer('panel').d;
  assert.deepEqual(base().rewards.slots.map(g=>g.id),['sign']);
  t.press('rewards','sign');assert.equal(t.view.panel,'checkin');t.press('close');
  run(w,'daily');
  t.app.refresh();t.ok();
  const summary=base().rewards;
  assert(summary.slots.length>=3);
  assert.equal(new Set(summary.slots.map(s=>s.icon)).size,summary.slots.length);
  assert.equal(summary.slots.reduce((n,x)=>n+x.count,0),summary.count);
  for(const slot of summary.slots.filter(x=>x.id!=='sign')){
    t.press('rewards',slot.id);assert.equal(panel().rows[0].source,slot.id);t.press('close');
  }
  t.press('rewards');t.press('all',c.today);t.ok();t.press('close');t.ok();
  assert.equal(c.season().due,0);assert.equal(base().rewards.slots.length,0);
}
module.exports=visit=>{
  calendar();ledger(visit);cards(visit);
  console.log('Verified 52 seasons, Monday and year transitions, real race eligibility, unclaimed prizes, gift slots and deep links');
};
