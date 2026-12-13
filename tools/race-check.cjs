'use strict';
// Replay actual touch inputs against the production physics, without graphics.
const assert=require('node:assert/strict');
const {fresh,PLAYERS,rng,pacer}=require('./economy.cjs');
const {course,DAY_SECONDS}=require('../src/race.js');
const {venue,VENUES}=require('../src/venues.js');
const {dock}=require('../src/turn.js');
function run(w,id,kind='casual',{hz=60,seed=8,wall=0,collect=false,target=null}={}){
  const {club,game}=w,s=game.s,event=course(id,club.today);
  const plan=kind==='steady'?pacer(.45):PLAYERS[kind](rng(seed));
  game.show(venue(event.venue));
  assert(club.admit(event.venue,id)&&game.dive());
  const race=s.race;
  if(target)race.target=target;
  let due=0,side=1;
  function stroke(dir,pull){
    const x=dir<0?.25:.75;
    game.input('down',x,.3,1);if(pull)game.input('move',x,.64,1);
    game.input('up',x,pull?.64:.3,1);
  }
  for(let i=0;i<hz*180&&!race.done;i++){
    const elapsed=i/hz;
    if(s.mode==='turn'){
      if(wall!=null&&s.turn>=dock+wall&&!s.entry.tap)stroke(1,false);
    }else if(elapsed>=due-1e-8){
      const b=plan(s),mark=race.marks[race.next];
      if(!b.rest){
        side=collect&&mark&&Math.abs(mark.at-s.distance)<.95?mark.side:-side;
        stroke(side,b.pull);
      }
      due=elapsed+b.gap;
    }
    game.tick(1/hz);w.wait(1/hz);
  }
  assert(race.done,id+' did not finish');
  assert.equal(club.race,race);
  const result=club.leave();
  game.show(s.venue);
  return result;
}
function compare(){
  const rows=[];
  for(const kind of ['slow','mash','mashpull','uneven','casual','skilled','expert','steady']){
    const sprint=run(fresh(),'sprint',kind).event.score;
    const lake=run(fresh(),'lake',kind).event.score;
    const daily=[];
    for(let day=0;day<VENUES.length;day++){
      const w=fresh();w.wait(day*86400);
      const r=run(w,'daily',kind,{collect:true});
      assert(r.event.valid&&Math.abs(r.event.elapsed-DAY_SECONDS)<.001);
      daily.push(r.event.score+' ('+r.event.hits+')');
    }
    rows.push({kind,sprint,lake,...daily});
  }
  console.table(rows);
}
module.exports={run};
if(require.main===module)compare();
