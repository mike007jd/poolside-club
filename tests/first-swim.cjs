'use strict';
const assert=require('node:assert/strict');
const {fresh}=require('../tools/economy.cjs');
const {createClub}=require('../src/meta/index.js');
const {dock,kick}=require('../src/turn.js');

function wall(hz,hands,{breast=false,calm=false,cancel=false,same=false,early=false,delay=.08}={}){
  const {game:g,club:c}=fresh(),s=g.s;
  c.setSetting('breast',breast);c.setSetting('calm',calm);
  assert(c.admit('sunset',breast?'':'sprint')&&g.dive());
  const input=(type,id,y=.33)=>g.input(type,id===1?.24:.76,y,id);
  const step=()=>g.tick(1/hz);
  for(let f=0;f<60*hz&&s.mode!=='turn';f++){
    if(f%Math.round(.7*hz)===0){
      const id=s.arms[0].serial===s.arms[1].serial?1:2;
      input('down',id);input('up',id,.64);
    }
    step();
  }
  assert.equal(s.mode,'turn');
  while(s.turn<(early?dock-.58:dock))step();
  const serial=s.arms.map(a=>a.serial);
  input('down',1);assert.equal(s.entry.tap.grade,early?0:2);
  if(!same)input('up',1);
  for(let n=0;n<Math.round(delay*hz);n++)step();
  if(hands&&!same)input('down',1);
  if(hands===2)input('down',2);
  for(let i=1;i<=hands;i++)input('up',i,.67);
  if(cancel)g.cancel();
  while(s.turn<kick+.38)step();
  const count=cancel?0:breast&&hands?2:hands;
  assert.deepEqual(s.arms.map((a,i)=>a.serial-serial[i]),[Number(count>0),Number(count>1)]);
  if(!breast){
    if(hands===2&&!cancel)assert.equal(s.pace.duo,'蹬壁接双划');
    assert.equal(s.race.kicks,early?0:1);
    for(const a of s.arms.slice(0,count))assert.equal(a.power,1.25);
  }
  while(s.mode==='turn'){
    const old=s.distance,z=s.z;step();
    assert(s.distance>=old&&Math.abs(s.z-z)*hz<4&&s.speed<=s.pace.max);
  }
  return s.advance;
}

function combo(hz,lead,lag=0){
  const {game:g,club:c}=fresh(),s=g.s;
  assert(c.admit('sunset','sprint')&&g.dive());
  const touch=(kind,id)=>g.input(kind,id===1?.22:.78,kind==='down'?.3:.62,id);
  function run(seconds){for(let n=0;n<Math.round(seconds*hz);n++)g.tick(1/hz);}
  for(let n=0;n<lead;n++){
    const id=n%2+1;
    touch('down',id);touch('up',id);run(n===lead-1?1.22:.65);
  }
  const stamina=s.pace.stamina;
  touch('down',1);run(lag);touch('down',2);
  touch('up',1);touch('up',2);
  run(.36);
  assert.equal(s.pace.duo,lead>=3?'连划爆发':'双臂合划');
  assert.equal(s.pace.duoLimit,lead>=3?3.2:2.94);
  assert(s.pace.stamina<stamina);
  const at=s.pace.duoAt;
  g.cancel();run(.05);
  assert.equal(s.pace.duoAt,at);
  return s.speed;
}

function fingers(){
  const {game:g,club:c}=fresh(),s=g.s;
  assert(c.admit('sunset','sprint')&&g.dive());
  g.input('down',.22,.3,7);
  for(let i=0;i<4;i++)g.tick(1/60);
  g.input('down',.75,.3,8);
  assert(s.arms.every(a=>a.active&&!a.queued&&a.serial===1));
  assert.equal(s.race.form.rushed,0);assert.equal(c.session().strokes,1);
  g.input('move',.74,.6,8);g.input('up',.22,.3,7);g.input('up',.74,.6,8);
  assert.deepEqual(s.arms.map(a=>a.power),[.69,1.25]);
}

async function minute(){
  const {createIntroClock}=require('../src/platform/intro.js');
  let t=0,kept=null,round=false,requests=0;
  const denied=()=>{throw Error('denied');};
  const stores=[{getItem:()=>'0',setItem:denied},{getItem:()=>kept,setItem:(_,v)=>{kept=v;}}];
  const start=()=>createIntroClock({key:'test',stores,now:()=>t});
  let clock=start();
  const play=ms=>{clock.update(true);for(;ms>0;ms-=100){t+=100;clock.update(true);}};
  play(30000);clock.update(false);t+=3600000;clock.update(true);
  assert.equal(clock.ms(),30000);
  t+=3600000;clock.update(true);clock.update(false);
  assert.equal(clock.ms(),34000);
  clock=start();assert.equal(clock.ms(),34000);

  const club=createClub({adReady:()=>clock.ready()&&round,showAd:()=>{requests++;return true;}});
  assert(club.signIn());assert.equal(club.coins,30);
  const blocked=async()=>{
    assert.equal(club.offer('signin_double'),'unavailable');
    assert.equal((await club.watch('signin_double')).reason,'unavailable');
    assert.equal(requests,0);assert.equal(club.coins,30);
  };
  round=true;play(25900);await blocked();
  round=false;play(100);assert(clock.ready());await blocked();
  clock=start();assert(clock.ready());round=true;
  assert((await club.watch('signin_double')).ok);
  assert.equal(requests,1);assert.equal(club.coins,60);

  clock=createIntroClock({key:'broken',stores:[{getItem:denied,setItem:denied}],now:()=>t});
  play(59900);assert(!clock.ready());play(100);assert(clock.ready());
}

async function offers(visit){
  let saved,now=1700000000000,done;
  const calls=[];
  const host={now:()=>now,load:()=>saved,save:x=>{saved=x;},firstVideoDelay:60000,
    showAd:id=>{calls.push(id);return new Promise(r=>{done=r;});}};
  const rollback=createClub(host);
  now-=3600000;assert.equal(rollback.videoWait(),60);
  now+=1000;assert.equal(rollback.videoWait(),59);
  now+=3599000;assert.equal(rollback.videoWait(),0);
  saved=null;const c=createClub(host);

  assert.equal(c.videoWait(),60);
  // Only a completed watch can double the regular sign-in. This test host permits
  // rewarded ads immediately; the TapTap host gates both types through adReady.
  assert(c.signIn(2));assert.equal(c.coins,30);
  now+=59000;
  const again=createClub(host);assert.equal(again.videoWait(),1);
  assert(!again.offer('signin_double'));
  let request=again.watch('signin_double');done(true);assert((await request).ok);
  assert.equal(calls.length,1);
  assert.equal(again.coins,60);assert.equal(again.signin().total,1);assert.equal(again.level().xp,20);
  assert.equal((await again.watch('signin_double')).reason,'cap');
  {
    const {VERSION}=require('../src/meta/profile.js');
    let s2={v:VERSION,openedAt:now,stats:{all:{visits:5}}},n2=now;
    const h2={now:()=>n2,load:()=>s2,save:x=>{s2=x;},firstVideoDelay:60000,showAd:()=>true};
    const c2=createClub(h2);
    assert(c2.admit('sunset'));c2.track('time',{dt:200,moving:true});
    assert.equal(c2.leave().interstitial,false);
    assert.equal((await c2.watch('leave_break')).reason,'opening');
    n2+=60000;assert.equal(c2.videoWait(),0);
    assert(c2.admit('sunset'));c2.track('time',{dt:200,moving:true});
    assert.equal(c2.leave().interstitial,true);
    assert((await c2.watch('leave_break')).ok);
  }
  now+=1000;assert.equal(again.videoWait(),0);
  again.setHand('female');
  const t=visit(again,{host});
  assert.equal(t.layer('base').d.tickets,3);
  t.press('tickets');done(true);await new Promise(setImmediate);t.ok();
  assert.equal(calls.length,2);
  assert.equal(again.tickets,6);assert.equal(t.layer('base').d.tickets,0);
  t.press('join','sunset');t.stroke(.25);
  assert.equal(again.offer('swim_find'),'none');assert.equal(again.offer('free_chest'),'active');
  again.track('distance',{meters:8});t.advance(1);
  assert.equal(t.layer('base').d.find.coins,60);assert.equal(calls.length,2);
  t.press('pause');t.press('zen');t.advance(1);
  assert.equal(t.layer('base').screen,'renderZen');assert.equal(again.offer('swim_find'),null);
  t.press('pause');t.press('zen');t.advance(1);
  const before=again.coins,elapsed=t.s.time;
  t.press('find','find:1');t.press('find','find:1');t.advance(10);
  assert.equal(calls.length,3);assert.equal(t.s.time,elapsed);
  again.track('distance',{meters:100});again.setSetting('quiet',true);
  assert(!again.settings.quiet);assert.equal(again.session().meters,8);
  done(false);await new Promise(setImmediate);assert.equal(again.coins,before);
  t.press('find','find:1');done(true);await new Promise(setImmediate);t.advance(2);
  assert.equal(again.coins,before+60);assert(t.s.time>elapsed);assert.equal(t.layer('base').d.find,null);
  now+=46000;
  const resumed=createClub(host);
  assert.equal(resumed.offer('swim_find'),'none');resumed.track('distance',{meters:50});
  assert.equal(resumed.offer('swim_find'),null);resumed.track('distance',{meters:15});
  assert.equal(resumed.offer('swim_find'),'none');
  const r=resumed.leave();
  assert.equal(r.mileage,7);assert.equal(r.coins,67);assert.equal(r.sponsor,40);
  assert(resumed.admit('sunset','sprint'));resumed.track('distance',{meters:9});assert.equal(resumed.offer('swim_find'),'none');
}
module.exports=async visit=>{
  fingers();
  for(const hz of [60,90,120]){
    for(const lag of [0,1/hz,.1])for(const lead of [2,3])combo(hz,lead,lag);
    assert(combo(hz,4)>combo(hz,0));
    assert(wall(hz,2,{early:true})>wall(hz,0,{early:true}));
    const glide=wall(hz,0),single=wall(hz,1),both=wall(hz,2);
    assert(glide<single&&single<both);
    assert.equal(wall(hz,2,{cancel:true}),glide);
    assert.equal(wall(hz,2,{same:true}),both);
    wall(hz,2,{same:true,delay:.18});
    assert(wall(hz,2,{calm:true})>glide);
    assert(wall(hz,2,{breast:true})>wall(hz,0,{breast:true}));
    console.log('After perfect push, glide / one / both',hz,glide,single,both);
  }
  await minute();
  await offers(visit);
};
