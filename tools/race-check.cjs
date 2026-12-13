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
// Accept a swimmer's invitation with real touch input, including the dive and timed turns.
function visitFriend(w,l){
  const {game:g,club:c}=w,s=g.s;
  g.show(venue(l.venue));
  assert(c.admit(l.venue,'',l.face)&&g.dive());
  assert.equal(!!s.scull,l.stat==='glides');
  // Run the input, physics and sensor loop. Water ripples do not contribute to the goals.
  s.water.tick=()=>{};
  const tap=(x,id)=>{g.input('down',x,.25,id);g.input('up',x,.61,id);};
  if(l.stat==='sightings')g.input('down',.76,.46,4);
  let side=.76;
  for(let f=0;f<82*60;f++){
    if(l.stat==='sightings'&&f===246)g.input('up',.76,.46,4);
    if(s.mode==='turn'){
      if(s.turn>=1.51&&!s.entry.tap)tap(.74,1);
    }else if(s.scull){
      if(f%100===0)g.input('down',.34,.42,1);
      if(f%100===37)g.input('up',.34,.42,1);
    }else if(f%34===0&&(l.stat!=='float'||s.advance<5.2))tap(side=1-side,1);
    g.tick(1/60);w.wait(1/60);
    if(f%20===0&&c.invitation().progress>=l.goal)break;
  }
  const result=c.leave();
  g.show(s.venue);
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
module.exports={run,visitFriend};
if(require.main===module)compare();
