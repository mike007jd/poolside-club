'use strict';
const assert=require('node:assert/strict');
const {dayOf,weekOf}=require('../src/meta/calendar.js');
const {VERSION}=require('../src/meta/profile.js');
const {createClub}=require('../src/meta/index.js');
const {createGame}=require('../src/game-core.js');
const {run}=require('../tools/race-check.cjs');
const {createTasks,normalize}=require('../src/meta/tasks.js');
const {hudTask}=require('../src/app/model.js');
const {inWater}=require('../src/app/tasks.js');
function player(){
  let now=Date.UTC(2026,1,2,4);
  const day=dayOf(now);
  let data={v:VERSION,day,week:weekOf(day),hand:'female',level:{xp:4200,claimed:6},tickets:3,
    tasks:{daily:[{id:'swim_meet'},{id:'glide_3'},{id:'light_3'},{id:'island_pair'}],weekly:[{id:'w_tasks'}]}};
  const host={load:()=>data,save:x=>{data=x;},now:()=>now};
  const club=createClub(host),game=createGame({layers(){},play(){},stop(){}},club);
  game.s.water.tick=()=>{};
  return {club,game,host,wait:sec=>{now+=sec*1000;}};
}
module.exports=function(visit){
  const a=player(),c=a.club;
  assert(c.admit('sunset','sprint'));c.track('stroke');c.leave();
  assert(!c.read('day.finishes')&&!c.read('day.hits'));
  const game=run(a,'daily','steady',{collect:true});
  assert(game.event.valid&&game.event.hits>=3);
  assert.equal(c.read('day.finishes'),1);
  assert.equal(c.read('day.hits'),game.event.hits);
  assert(c.tasks().daily[0].done&&c.tasks().daily[2].done);
  assert.equal(c.tasks().weekly[0].progress,2);
  assert(c.claimTask('daily',2)&&!c.claimTask('daily',2));
  assert.equal(createClub(a.host).read('day.hits'),game.event.hits);
  assert(!inWater({stat:'hits'},'sunset',false));
  assert(!inWater({stat:'chain',goal:16},'baths',true));
  assert(!inWater({stat:'turns'},'reef',false));
  const pool=full=>{
    const state=normalize({});
    const t=createTasks(state,{read:()=>0,level:()=>1,shopOpen:()=>false,unlocked:()=>full?['sunset','rain','reef']:['sunset']});
    const all=new Set();
    for(let day=20700;day<20800;day++){
      t.rollDay(day);
      for(const task of t.list().daily)all.add(task.id);
    }
    return all;
  };
  for(const id of ['island_pair','garden_rest'])assert(!pool(false).has(id)&&pool(true).has(id));
  for(const [id,race] of [['swim_meet','sprint'],['light_3','daily']]){
    const {club}=player(),t=visit(club);
    t.press('open','tasks');t.press('go',id);
    assert(t.view.panel==='events'&&t.layer('panel').d.selected.id===race&&!club.active&&club.tickets===3);
  }
  for(const [id,breast] of [['glide_3',true],['island_pair',false]]){
    const {club,host}=player();
    club.setSetting('breast',!breast);
    const t=visit(club);
    t.press('open','tasks');t.press('tab','weekly');t.press('go','daily');
    assert.equal(t.layer('panel').d.tab,'daily');
    t.press('go',id);
    assert(!club.active&&club.tickets===3&&t.layer('base').d.breast===breast);
    t.press('join',breast?'sunset':'reef');
    assert.equal(!!t.s.scull,breast);assert.equal(club.session().task,id);
    const task=hudTask(club,'',id);
    assert.equal(task.name,club.tasks().daily.find(row=>row.id===id).name);
    club.flush();const copy=createClub(host);
    assert.equal(copy.session().task,id);assert.equal(copy.ledger.breast,breast);
    t.exit();
    assert.equal(club.ledger.breast,!breast);
  }
  console.log('Verified task eligibility, race settlement, destinations, private visit settings and focused HUD');
};
