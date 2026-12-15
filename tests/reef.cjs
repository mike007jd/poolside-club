'use strict';
const assert=require('node:assert/strict');
const {createGame}=require('../src/game-core.js');
const {createClub}=require('../src/meta/index.js');
const {fresh}=require('../tools/economy.cjs');
const {FAUNA,DEPTH,hint,jump,breaker}=require('../src/reef-route.js');
const {inFrame,photograph}=require('../src/reef/portrait.js');
const {guidePage,speciesCard}=require('../src/app/nature.js');
const {REEF}=require('../src/venues.js');
const {R,land,beacon}=require('../src/reef/terrain.js');
const {garden,COUNT}=require('../src/reef/coral.js');
const forms=require('../src/reef/animals.js');
const {course}=require('../src/race.js');
const {VERSION}=require('../src/meta/profile.js');
const model=require('../src/app/model.js');
function inspect(T){
  let triangles=0;
  function check(g,water=false){
    const p=g.attributes.position;
    if(water)assert(p.count<=65535,'each island patch must fit in a 16-bit batch');
    for(const name of ['position','normal','color','part','uv']){
      const a=g.getAttribute(name);
      assert(a.count===p.count&&a.array.every(Number.isFinite),name);
    }
    assert(g.index.array.every(i=>i>=0&&i<p.count));
    if(water)for(let i=0;i<p.count;i++){
      const y=p.getY(i);
      if(y>1||y< -DEPTH-.55)continue;
      assert(Math.abs(Math.hypot(p.getX(i),p.getZ(i))-R)>.8,'the swimming corridor must stay clear');
    }
    triangles+=g.index.count/3;
    g.dispose();
  }
  let horizon=0,station=0,trunks=0,fronds=0;
  for(const patch of land(T)){
    const {part,position,color,bakeUV}=patch.attributes;
    for(let i=0;i<part.count;i++){
      const k=part.getX(i),x=position.getX(i),z=position.getZ(i);
      if(k===24||k===15){
        assert(bakeUV?.normalized&&bakeUV.count===position.count);
        assert(bakeUV.array[2*i]>0&&bakeUV.array[2*i+1]>0,'tower and boathouse light charts');
      }
      if(k===68){
        trunks++;
        assert(Math.hypot(x,z)<R-9,'palm trunks should stay inland');
        const angle=Math.atan2(-z,x);
        assert(angle<.52||angle>1.39,'palm trunks must not cross the lighthouse steps');
      }
      if(k===69){
        fronds++;
        assert(Math.hypot(x,z)<R-7,'keep fronds well beyond the lenses at the waterline');
      }
    }
    if(part.getX(0)===2){
      horizon++;
      assert(patch.index.count/3<=256,'distant cliffs should fit in one strip batch');
      for(let i=0;i<part.count;i++){
        assert.equal(part.getX(i),2);
        assert(Math.hypot(position.getX(i),position.getZ(i))>R+15);
        assert([0,.25,.5,.75].includes(color.getX(i))&&[0,.5].includes(color.getY(i)));
      }
    }
    if(part.array.includes(7)){
      station++;
      for(let axis=0;axis<3;axis++){
        const points=[];
        for(let i=0;i<part.count;i++)if(part.getX(i)===7)points.push(position.array[3*i+axis]);
        const centre=(Math.min(...points)+Math.max(...points))/2;
        assert(Math.abs(centre-beacon[axis])<.001,'the night beam must leave the lens');
      }
    }
    check(patch,true);
  }
  assert(horizon===1&&station===1&&trunks>0&&fronds>0);
  for(let slot=0;slot<COUNT;slot++)check(garden(T,slot),true);
  const whale=forms.cetacean(T,true);
  assert(whale.index.count/3<5000);
  assert.deepEqual([...new Set(whale.attributes.part.array)],[20,21,22,23]);
  assert(whale.attributes.normal.normalized&&whale.attributes.uv.normalized);
  assert.equal(whale.attributes.uv.array.at(-1),65535,'packed UV must reach the bottom row');
  check(forms.turtle(T));check(whale);check(forms.cetacean(T,false));
  check(forms.manta(T));check(forms.jellyfish(T));check(forms.yellowtail(T));check(forms.gull(T));
  const coast=require('../src/regatta.js').regatta(T,()=>new T.RawShaderMaterial(),'');
  const before=triangles;
  assert.equal(coast.layer.children.length,1);
  const skiff=coast.layer.children[0];
  check(skiff.geometry);
  assert(triangles-before<2200,'bay sailing scene exceeds one background batch');
  skiff.material.dispose();
  return before;
}
const advance=(game,n)=>{for(let i=0;i<n;i++)game.tick(1/60);};
function sign(){
  const w=fresh(),c=w.club;
  assert.equal(c.entry('reef'),'locked');
  assert.equal(c.signIn().island,false);
  assert.match(model.checkin(c).next,/明天.*鲸歌岛/);
  assert(!c.signIn());
  w.wait(3*86400); // Cumulative stamps, no loss of the second-day keepsake if a day is missed.
  assert.match(model.checkin(c).next,/今天.*鲸歌岛/);
  const reward=c.signIn();
  assert(reward.island&&reward.reward.items.includes('sea_glass'));
  assert.equal(c.entry('reef'),'ok');
  assert(c.level().unlocks.find(v=>v.venue==='reef').unlocked);
  assert.equal(c.offer('venue_trial',{venue:'reef'}),'unavailable');
  const next=createClub(w.host);
  assert(next.venues().find(v=>v.id==='reef').signedOpen);
  assert(next.equip('sea_glass')&&next.ledger.band==='sea_glass');
  const fast=createClub({load:()=>({v:VERSION,level:{xp:2900}})});
  assert.equal(fast.entry('reef'),'ok');assert(!model.checkin(fast).next.includes('鲸歌岛'));
  return w;
}
function active(w){
  const game=w.game;
  game.show(REEF);assert(w.club.admit('reef')&&game.dive());
  return game;
}
function gestures(){
  const w=sign(),g=active(w),s=g.s;
  assert(!w.club.setTide(true)&&!w.club.ledger.tide);
  assert.match(hint(s),/长按下潜/);
  g.input('down',.3,.4,1);advance(g,17);assert.equal(s.depth,0);
  g.input('move',.3,.52,1);advance(g,50);assert(!s.depth&&!s.seen.length);
  g.input('up',.3,.52,1);advance(g,5);
  g.input('down',.3,.4,1);advance(g,114);
  assert.equal(s.depth,1);assert(s.y<-1);assert.deepEqual(s.seen,['turtle']);
  assert(!hint(s).includes('长按下潜'));
  const here=s.distance;
  advance(g,1500);
  assert(s.distance-here<5&&s.speed===0);
  const a=w.club.totals();
  advance(g,1000);assert.deepEqual(w.club.totals(),a,'resting underwater cannot grind metres or time');
  for(let k=0;k<6;k++){g.input('move',k%2?.26:.74,.46,1);advance(g,42);}
  assert(s.distance-here>4&&s.holding&&s.depth===1);
  const before=s.time;assert(g.pause());advance(g,900);
  assert.equal(s.time,before);assert(g.dive());advance(g,130);assert(!s.holding&&!s.depth);
  g.input('down',.25,.4,2);advance(g,76);g.input('cancel',.25,.4,2);advance(g,64);
  assert(!s.depth&&!s.holding);
  assert.equal(w.club.read('session.notes'),1);
}
function circuit(T){
  const w=sign();
  let c=w.club,g=active(w),loaded=false;
  let held=false,saw=false,pulls=0;
  const sounds=[],sound={layers(){},stop(){},play(id){sounds.push(id);}};
  for(let frame=0;frame<7800;frame++){
    const x=g.s.distance;
    if(x>58&&!loaded){
      loaded=true;c.flush();const known=g.s.seen.slice();
      assert.deepEqual(known,['turtle','dolphin','ray']);
      c=createClub(w.host);g=createGame(sound,c);g.s.water.tick=()=>{};
      assert.equal(g.s.stage,'paused');assert.equal(g.s.distance,x);assert.deepEqual(g.s.seen,known);
      assert.equal(c.nature().count,3);
      assert(!c.setTide(true));
      assert(c.readSpecies('ray')&&!c.readSpecies('ray'));
      assert(g.dive());held=false;
    }
    if(x>149&&!saw){
      assert.deepEqual(g.s.seen,FAUNA.map(f=>f.id));
      assert.equal(g.s.lengths,0);assert.equal(c.read('all.sightings:reef'),6);
      assert.equal(c.read('all.notes:reef'),1);
      assert.equal(c.achievements().find(a=>a.id==='reef_guide').tier,3);
      assert(c.nature().complete&&c.nature().unread===5);
      saw=true;
    }
    if(x>=151)break;
    const wet=x<8||x>=39&&x<57||x>=63&&x<81||x>=87&&x<114||x>=120&&x<139;
    if(held!==wet){g.input(wet?'down':'up',.18,.68,4);held=wet;}
    if(frame%39===0){
      const hand=pulls++%2?.35:.75;
      g.input('down',hand,.3,9);g.input('up',hand,.63,9);
    }
    g.tick(1/60);
  }
  assert(loaded&&saw&&sounds.includes('humpback')&&sounds.includes('shellbell'));
  assert.equal(g.s.lengths,1);assert.equal(g.s.seen.length,0);
  assert.equal(c.session().seen.length,0);assert(!c.session().discovered);
  assert.equal(c.read('all.sightings:reef'),6);
  assert(!c.read('all.fastest:reef'),'a reload must not count half a lap as a record');
  assert.equal(c.album().filter(card=>card.venue==='reef'&&card.ready).length,2);
  c.leave();assert(c.albumStamp('reef_0')&&c.albumStamp('reef_1')&&!c.albumStamp('reef_2'));
  const date=c.today;
  assert(c.setTide(true)&&c.ledger.tide);
  w.wait(8*86400);
  c=createClub(w.host);
  assert(c.ledger.tide&&c.nature().list.every(f=>f.first===date));
  assert.match(guidePage(c,{animal:'dolphin'},x=>x.id,[],true).hint,/松开 S/);
  const photo=guidePage(c,{animal:'whale'},x=>x.id,[{venue:'reef',subject:'turtle',src:'wrong'},
    {venue:'reef',subject:'whale',src:'mine'}]);
  assert(photo.personal&&photo.multiple&&photo.photo==='mine');
  const card=speciesCard(photo);assert.equal(card.score,'6 / 6');assert.equal(card.day,date);
  while(course('daily',c.today).venue!=='reef')w.wait(86400);
  assert(c.admit('reef','daily'));
  assert(!c.ledger.tide&&!c.setTide(false));
  const rooms=[];
  const soundings=createGame({play(){},stop(){},layers:(a,b,id)=>rooms.push(id)},c);
  assert.equal(soundings.s.soundscape,'reef');
  c.leave();assert(c.ledger.tide);
  soundings.show(REEF);
  const sparks=require('../src/reef/tide.js').plankton(T,()=>new T.RawShaderMaterial());
  const {palmL,palmR}=sparks.mesh.material.uniforms;
  const {fittingView}=require('../src/fitting.js');
  for(const slot of ['nail','band','watch']){
    soundings.s.fitting={slot,at:soundings.s.time,zoom:1,angle:0};
    sparks.update(fittingView(soundings.s));
    assert.equal(palmL.value.w+palmR.value.w,0,'trying on gear must not light up plankton');
  }
  soundings.s.fitting=null;
  assert(c.admit('reef')&&soundings.dive());
  soundings.input('down',.3,.5,4);soundings.input('up',.3,.6,4);
  advance(soundings,5);
  sparks.update(soundings.s);
  assert(palmL.value.w>0||palmR.value.w>0,'a real stroke should still light up plankton');
  sparks.mesh.geometry.dispose();sparks.mesh.material.dispose();
  assert.deepEqual(rooms,['tide','tide','tide']);
  assert(c.setTide(false));soundings.audio();assert.equal(rooms.at(-1),'reef');
  c.leave();
}
function daily(){
  const w=fresh(),g=w.game;
  while(course('daily',w.club.today).venue!=='reef')w.wait(86400);
  g.show(REEF);assert.equal(w.club.entry('reef'),'locked');
  assert(w.club.admit('reef','daily')&&g.dive());
  g.input('down',.2,.3,3);advance(g,200);
  assert(!g.s.depth&&!g.s.seen.length&&!g.s.dove&&!w.club.read('all.sightings:reef'));
  assert(!w.club.read('all.notes:reef'));
}
function verify(T,visit){
  assert.equal(REEF.length,150);
  const triangles=inspect(T);
  const state={time:1.2,dolphinAt:0,z:-5};
  const poses=[jump(state,0),jump(state,1)],waves=[breaker(state,11,0,R),breaker(state,11,1,R)];
  assert.notEqual(poses[0].q,poses[1].q);
  assert.deepEqual(waves.map(w=>w.strength),[.68,1]);
  const work={};
  assert.equal(jump(state,0,work),work);
  assert.deepEqual(work,poses[0]);
  for(let i=0;i<2;i++)for(let j=0;j<=264;j++){
    const p=jump({time:j/60,dolphinAt:0},i);
    assert(Object.values(p).every(Number.isFinite)&&p.y<=1.65&&p.y>=-2.15);
  }
  gestures();circuit(T);daily();
  const blank=new Uint8Array(160*90*4),pixels=blank.slice();
  assert(!inFrame(blank,pixels));
  pixels.fill(255,0,160*6*4);
  assert(!inFrame(blank,pixels),'a fragment at the edge cannot label a photograph');
  pixels.fill(219,160*40*4,160*41*4);
  assert(inFrame(blank,pixels));
  const f=FAUNA.find(a=>a.id==='whale'),doc=global.document;
  let shown=true,subject='';
  const mesh={visible:true,layers:{disable(){shown=false;},enable(){shown=true;}}};
  const ctx={drawImage(){},getImageData:()=>({data:shown?pixels:blank})};
  try{
    global.document={createElement:()=>({getContext:()=>ctx})};
    photograph([{f,meshes:[mesh]}],{venue:REEF,advance:f.at-26},()=>({}),id=>{subject=id;});
    assert.equal(subject,'whale');assert(shown);
  }finally{if(doc)global.document=doc;else delete global.document;}
  const bad=createClub({load:()=>({v:VERSION,nature:{first:{fantasy:14,whale:1e90},tide:true}})});
  assert(!bad.nature().count&&!bad.setTide(true)&&!bad.ledger.tide);
  if(visit){
    const w=fresh(),c=w.club,app=visit(c,{host:{now:w.host.now}});
    app.press('first-swim');app.advance(2530,true);
    assert.equal(app.view.panel,'podium');
    assert.equal(app.layer('panel').d.island,'first');
    const initial=c.coins;
    app.press('see-island');assert.equal(app.view.panel,'checkin');
    assert.equal(c.coins,initial);
    app.press('checkin');app.ok();app.press('close');
    assert.equal(app.layer('panel').d.island,'tomorrow');
    assert.equal(c.signin().total,1);
    app.advance(1);w.wait(86400*2);app.advance(1);
    assert.equal(app.layer('panel').d.island,'today');
    app.press('see-island');app.press('checkin');
    assert.equal(c.signin().total,2);assert(!c.signin().previewIsland);
    const pop=app.layer('pop').d;
    assert(pop.island&&pop.gear.id==='sea_glass'&&pop.rewards.length===3&&app.view.pops===1);
    const n=c.tickets;
    app.press('equip',pop.gear.id);
    assert.equal(c.ledger.band,'sea_glass');assert.equal(c.tickets,n);assert(!c.active&&app.s.reef&&!app.view.panel);
    app.press('join','reef');assert.equal(c.tickets,n-1);
    app.app.pointer('down',.24,.69,3);app.advance(126);app.app.pointer('up',.24,.69,3);
    app.press('pause');app.press('nature');
    assert.equal(app.view.panel,'nature');assert.equal(app.layer('panel').d.animal.id,'turtle');
    assert.equal(c.nature().count,1);assert.equal(c.nature().unread,0);
    app.press('card');assert.equal(app.view.panel,'report');assert.equal(app.layer('panel').d.score,'1 / 6');
    app.press('close');app.press('close');app.press('resume');
    assert.equal(c.tickets,n-1);
  }
  console.log('Whalesong Isle',triangles,'triangles. Verified sign-in, single-finger dive, all six encounters, reload, lap reset and daily fairness');
}
module.exports=verify;
if(require.main===module)verify(require('../tools/bundle.cjs').three());
