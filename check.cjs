'use strict';
const assert=require('assert');
const {createGame}=require('./src/game-core.js');
const events=[];
const g=createGame(null,null,{control:(x,y)=>y<.1?(x<.5?'music':'ambient'):''},{layers(){},stop(){},play(key){events.push(key);}});
const s=g.s;
function step(n){
  for(let j=0;j<n;j++)g.tick(1/60);
}
function tap(x,y=.5){
  g.input('down',x,y,1);
  g.input('up',x,y,1);
}
g.standby();step(400);assert.strictEqual(s.distance,0);
tap(.25);assert(s.arms[0].active&&!s.arms[1].active);step(600);
const glide=s.distance;
assert(glide>.75&&s.speed===0);
g.standby();g.input('down',.75,.33,1);step(9);g.input('move',.74,.64,1);g.input('up',.75,.66,1);
assert(s.arms[1].active&&!s.arms[0].active);
step(600);const pull=s.distance;assert(pull>glide*1.25&&s.speed===0);
g.standby();g.input('down',.19,.5,1);step(36);g.input('move',.78,.5,1);
assert(s.arms[0].active&&s.arms[1].active);step(39);g.input('move',.19,.5,1);
assert.strictEqual(s.arms[0].serial,2);step(42);assert(s.breathe<-.8);
g.cancel();g.standby();
events.length=0;
tap(.21,.05);tap(.8,.05);tap(.21);step(180);assert(!s.ambient&&!s.music&&!events.length);
tap(.21,.05);tap(.8,.05);g.standby();g.startRound();g.startRound();
const T=require('vm').runInNewContext(require('fs').readFileSync(require('path').join(__dirname,'libs/three.js'),'utf8')+';PoolThree');
const {dock,kick,cameraPitch}=require('./src/turn.js');
const {joints}=require('./src/kick.js');
const orientation=()=>new T.Quaternion().setFromEuler(new T.Euler(cameraPitch(s),-s.yaw,s.roll+s.twist,'YXZ'));
function sequence(interval,hz){
  const turns=[];let peakRoll=0,peakSpeed=0,peakTurn=0,leftBank=0,rightBank=0;
  g.standby();events.length=0;
  let prev=orientation(),down=false,back=false,entries=0,pushes=0;
  for(let i=0;i<60*hz;i++){
    const old=s.mode,dist=s.distance,z=s.z,h=s.heading;
    if(i%interval===0)tap(i%(interval*2)? .25:.75);
    g.tick(1/hz);
    const q=orientation(),angularSpeed=2*Math.acos(Math.min(1,Math.abs(q.dot(prev))))*hz;
    prev=q;
    assert(s.distance>=dist&&Math.abs(s.z)<=12.501&&s.speed<=2.861);
    assert(Math.abs(s.z-z)*hz<3.95&&Math.abs(s.roll)<=.0698);
    assert(angularSpeed<5.7,'view discontinuity '+angularSpeed);
    if(s.mode!==old){
      turns.push([s.mode,+(i/hz).toFixed(2)]);
      if(s.mode==='turn'){down=back=false;entries++;}
      else if(old==='turn')assert(h===-s.heading&&down&&back&&!s.wet&&s.speed>.52);
    }
    if(s.mode==='turn'){
      const look=new T.Vector3(0,0,-1).applyQuaternion(q);
      if(look.y<-.985&&s.wet)down=true;
      if(look.z*h>.94&&s.wet)back=true;
      if(s.turn>dock&&s.turn<kick){
        assert(s.wet&&s.speed===0&&s.distance===25*s.lengths&&down&&back);
        for(const side of [-1,1])assert(Math.abs(joints(s,side).ankle[2]-.081)<.00001);
      }
      if(s.turn>kick+.26&&s.turn<=kick+.26+1/hz){
        assert(s.streamline>.99&&s.speed>2.76&&s.wet&&(s.z-z)*h>0);
        pushes++;
      }
    }
    leftBank=Math.min(leftBank,s.bank);rightBank=Math.max(rightBank,s.bank);
    peakTurn=Math.max(peakTurn,angularSpeed*180/Math.PI);
    peakRoll=Math.max(peakRoll,Math.abs(s.roll)*180/Math.PI);
    peakSpeed=Math.max(peakSpeed,s.speed);
  }
  assert(s.distance>50&&s.lengths>=2&&pushes>=2);
  if(interval>10)assert(leftBank<-.30&&rightBank>.30);
  const sounds=events.filter(k=>['tumble','plant','surge'].includes(k));
  assert.deepStrictEqual(sounds,Array.from({length:entries},()=>['tumble','plant','surge']).flat().slice(0,sounds.length));
  assert.strictEqual(sounds.filter(k=>k==='plant').length,s.lengths);
  assert(sounds.filter(k=>k==='surge').length>=pushes);
  console.log({interval,hz,distance:s.distance,turns,peakRoll,leftBank,rightBank,peakSpeed,peakTurn});
}
sequence(42,60);sequence(5,60);sequence(63,90);sequence(84,120);
console.log('Glide distance in meters', {tap:glide,pull});
g.standby();assert.strictEqual(s.distance,0);assert.strictEqual(s.mode,'idle');
// The two sides of the pool must disturb independently. Test events against
// the camera crossing, rather than just checking a timer.
g.standby();events.length=0;
tap(.23);step(14);
const left=s.arms[0],right=s.arms[1];
assert(left.active&&!right.active);
assert(left.bones[11]-right.bones[11]>.075);
assert(left.bones[16]>left.bones[1]+.1&&left.bones[17]!==left.bones[16]);
assert(left.bones[21]>right.bones[21]&&left.bones[22]>right.bones[22]);
const energy=[0,0],w=s.water;w.texture();
for(let j=w.N*15;j<w.N*(w.N-15);j++){
 const x=j%w.N;
 if(Math.abs(x-w.N/2)>3)
   energy[x<w.N/2?0:1]+=Math.abs(w.pixels[4*j]-128)+Math.abs(w.pixels[4*j+1]-128);
}
assert(energy[0]>energy[1]*1.35);
step(38);
assert(!s.wet&&!events.includes('exhale'));
tap(.77);step(38);
assert(s.wet&&s.y<-.05&&events.includes('exhale'));
assert(s.water.particles.some(a=>a.birth>s.time-.3&&a.y<0));
tap(.22);step(20);
assert(!s.wet&&s.y>.015&&events.includes('surface')&&events.includes('air'));
const wetBeads=s.beads.filter(b=>b.a>0);
assert(wetBeads.length>=10);
const mark=wetBeads[0].y;
step(15);assert(wetBeads[0].y<mark);
step(20);tap(.76);step(35);
assert(s.wet);
step(280);
assert(!s.wet&&s.y>.19&&s.beads.every(b=>b.a===0));
console.log('Wave energy, left and right',energy,'Breath events',events);
for(const hz of [60,90,120]){
  g.standby();let intakes=0,dips=0,elapsed=0;
  const lengths=[1.01,.83,.75,.797,.71,.98,.79,.78,.713,1.03];
  for(let i=0;i<lengths.length;i++){
    tap(i%2?.74:.23);
    elapsed+=lengths[i];
    while(s.time<elapsed){
      const y=s.y,old=s.wet;
      g.tick(1/hz);
      assert(Math.abs(s.y-y)*hz<1.32);
      if(!old&&s.wet)dips++;
      if(old&&!s.wet)intakes++;
      for(const a of s.arms)assert(a.pose.every(Number.isFinite)&&a.bones.every(Number.isFinite));
    }
  }
  step(300);
  assert(dips>=3&&intakes>=3&&!s.wet);
  console.log('Gesture playback',hz,'Hz',dips,'dives',intakes,'breaths in motion');
}

// Check the shipped GLB against the loader, including the offset of lane one.
const {makeWorld,canopy}=require('./src/world.js');
const {createClub,BAY,GARDEN,BATHS}=require('./src/club.js');
const WALL=BAY.length/2,LANE=BAY.origin;
const binary=require('fs').readFileSync(require('path').join(__dirname,'assets/sunset.glb'));
const world=makeWorld(binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.byteLength));
assert(world.idx.length%3===0&&world.idx.every(i=>i<world.kind.length));
assert(world.norm.every(Number.isFinite)&&world.xyz.every(Number.isFinite));
const waterline=[];
for(let i=0;i<world.kind.length;i++){
  if(world.kind[i]===1)waterline.push([world.xyz[i*3]-LANE,world.xyz[i*3+2]]);
}
assert(waterline.length===20&&waterline.every(([x,z])=>Math.abs(Math.abs(x)-5)<1e-5&&Math.abs(z)===WALL));
const tree=canopy(T,world.shoots);
assert(tree.getAttribute('position').count>0);
assert(tree.getIndex().array.every(i=>i<tree.getAttribute('position').count));
tree.dispose();

// Only a surface crossing on a seaward length can trigger the sun path.
g.standby();
const moments=[];
for(let i=0;i<60*63;i++){
  if(!(i%46))tap(i%92?.27:.73);
  const old=s.glintAt,submerged=s.wet;
  g.tick(1/60);
  if(s.glintAt!==old){
    assert(s.heading>0&&s.advance>=8&&s.advance<=18&&submerged&&!s.wet);
    moments.push(s.glintLength);
  }
  assert(s.glint>=0&&s.glint<=1&&(!s.wet||s.glint===0));
}
assert.deepStrictEqual(moments.slice(0,2),[0,2]);
g.standby();
assert(s.glint===0&&s.glintLength===-1);
console.log('Sun path triggered on lengths',moments.map(i=>i+1));
console.log('Sunset Bay',world.idx.length/3,'triangles plus',world.shoots.length/4,'branch tips');

// Use real input, turns and the host's save boundary to tour both venues.
const file=require('fs').readFileSync(require('path').join(__dirname,'assets/rain.glb'));
const court=makeWorld(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),GARDEN);
let waterVertices=0;
assert(court.idx.length%3===0&&court.idx.every(i=>i<court.kind.length));
assert(court.norm.every(Number.isFinite)&&court.xyz.every(Number.isFinite));
court.kind.forEach((id,i)=>{
  if(id!==1)return;
  waterVertices++;
  assert(Math.abs(court.xyz[i*3])===GARDEN.edge&&Math.abs(court.xyz[i*3+2])===GARDEN.length/2);
});
assert.strictEqual(waterVertices,20);
const leaves=canopy(T,court.shoots,GARDEN);
assert(leaves.getIndex().array.every(i=>i<leaves.getAttribute('position').count));
leaves.dispose();
let date='first',late=false,save={};
const host={load:()=>save,save:value=>{save=value;},date:()=>date,late:()=>late};
const club=createClub(host);
const sounds=[],breaths=[];
const tour=createGame(null,null,{control:(x,y)=>y<.1?'menu':y>.9?(trip.venue===GARDEN?BAY:GARDEN):''},
  {stop(){},layers(){},play(name,gain,rate){
    sounds.push(name);
    if(name==='air'||name==='air2')breaths.push([gain,rate]);
  }},club);
const trip=tour.s;
function press(x,y){
  tour.input('down',x,y,1);tour.input('up',x,y,1);
}
function waitFrames(n){
  for(let j=0;j<n;j++)tour.tick(1/60);
}
function swimTo(until){
  for(let f=0;f<60*150;f++){
    if(until())return;
    if(!(f%47))press(f%94?.74:.26,.4);
    tour.tick(1/60);
  }
  assert.fail('Destination not reached at '+trip.distance);
}
function transfer(destination){
  const total=club.ledger.total;
  press(.5,.97);waitFrames(120);
  assert.strictEqual(trip.venue,destination);
  assert.strictEqual(club.ledger.total,total);
}
transfer(BAY);
swimTo(()=>trip.distance>49);
assert(!club.admitted(GARDEN));
swimTo(()=>trip.distance>51&&trip.mode==='swim');
assert(trip.offer&&!club.needed(GARDEN)&&club.admitted(GARDEN));
transfer(GARDEN);
swimTo(()=>trip.advance>=5);
waitFrames(200);
assert(trip.stillness>.9&&club.ledger.rain);
press(.1,.05);
const held=trip.distance;
waitFrames(150);
assert(trip.menu&&trip.distance===held);
const reload=createClub(host);
assert(!reload.needed(GARDEN)&&reload.admitted(GARDEN)&&reload.ledger.rain);
assert(Math.abs(reload.remaining(GARDEN)-(60-held))<.00001);
press(.1,.05);sounds.length=0;
swimTo(()=>trip.landed);
assert(trip.menu&&trip.speed===0&&trip.distance===60);
assert.strictEqual(sounds.filter(k=>k==='plant').length,3);
assert.strictEqual(sounds.filter(k=>k==='surge').length,3);
assert(!club.admitted(GARDEN)&&club.remaining(GARDEN)<.00001);
transfer(BAY);
transfer(BAY);
assert(!createClub(host).admitted(GARDEN));
swimTo(()=>club.pass&&trip.mode==='swim');
assert(!trip.offer&&club.admitted(GARDEN)&&club.admitted(BATHS)&&trip.passNotice>0);
assert(breaths.every(([gain,rate])=>gain>0&&gain<=1.05&&rate>.9&&rate<1.1));
assert(breaths.some(([gain,rate])=>gain<.8&&rate>1));
assert(breaths.some(([gain,rate])=>gain>.9&&rate<1));
transfer(GARDEN);
swimTo(()=>trip.distance>16);
assert.strictEqual(trip.mode,'turn');
press(.5,.97);
swimTo(()=>trip.mode==='swim');
assert.strictEqual(trip.venue,GARDEN);
assert(!trip.landed);
date='second';club.refresh();
assert(club.carry&&club.unlimited&&!club.pass&&club.ledger.today===0);
transfer(BAY);
assert(!club.admitted(GARDEN)&&!club.needed(GARDEN));
late=true;club.refresh();
assert(club.admitted(GARDEN)&&club.unlimited);
const persisted=JSON.stringify(save);
const practice=createClub(host,"rain");
practice.visit(GARDEN);practice.record(72);practice.collect('rain');practice.flush();
assert.strictEqual(JSON.stringify(save),persisted);
assert.strictEqual(practice.remaining(GARDEN),60);
console.log('Rain Garden',court.idx.length/3,'triangles. Trial, re-entry, daily pass and midnight verified.');

// Either expansion can be the first one. The first choice persists, and the
// other 200 m unlock is permanent without consuming the unvisited trial.
const vault=require('fs').readFileSync(require('path').join(__dirname,'assets/baths.glb'));
const hall=makeWorld(vault.buffer.slice(vault.byteOffset,vault.byteOffset+vault.byteLength),BATHS);
assert(hall.idx.length%3===0&&hall.idx.every(i=>i<hall.kind.length));
assert(hall.norm.every(Number.isFinite)&&hall.xyz.every(Number.isFinite));
assert(hall.lm.every(v=>v>=0&&v<=1));
assert(hall.kind.includes(23)&&hall.kind.includes(24));
assert.strictEqual(hall.kind.filter(id=>id===1).length,20);
hall.kind.forEach((id,i)=>{
  if(id===1)assert(Math.abs(hall.xyz[i*3])===9&&Math.abs(hall.xyz[i*3+2])===17.5);
});
let newSave={date:'a',today:50,total:50};
const site={date:()=>newSave.date,load:()=>newSave,save:v=>{newSave=v;}};
const c=createClub(site);
assert(c.admitted(GARDEN)&&c.admitted(BATHS));
const effects=[];
const h=createGame(null,null,{control:(x,y)=>y>.8?BATHS:y<.12?BAY:''},
  {stop(){},layers(){},play(name){effects.push(name);}},c);
const r=h.s;
function playFrames(count,stroke){
  for(let i=0;i<count;i++){
    if(stroke&&i%47===0&&!r.menu){
      const x=stroke===1||i%94===0?.25:.75;
      h.input('down',x,.35,1);h.input('up',x,.63,1);
    }
    h.tick(1/60);
  }
}
function jump(y){h.input('down',.5,y,1);h.input('up',.5,y,1);playFrames(100);}
jump(.98);
assert.strictEqual(r.venue,BATHS);
assert(!createClub(site).admitted(GARDEN)&&c.needed(GARDEN)===150);
playFrames(770,1);
assert(r.advance>9&&r.advance<22&&!r.shoal&&!c.ledger.fish);
playFrames(165,2);
assert(r.shoal&&c.ledger.fish&&effects.includes('scales'));
const fishMeshes=[];
const animate=require('./src/baths.js').makeShoal(T,geo=>{
  const mesh=new T.Mesh(geo);fishMeshes.push(mesh);return mesh;
});
animate(r);
assert(fishMeshes[0].visible&&fishMeshes[0].geometry.attributes.position.array.every(Number.isFinite));
playFrames(2700,2);
assert(r.landed&&r.menu&&r.distance===70);
assert.strictEqual(effects.filter(v=>v==='surge').length,1);
assert.strictEqual(effects.filter(v=>v==='scales').length,2);
assert(!c.admitted(BATHS)&&!c.admitted(GARDEN)&&c.remaining(BATHS)===0);
jump(.03);
assert.strictEqual(r.venue,BAY);
c.record(80);
assert(c.admitted(GARDEN)&&!c.admitted(BATHS)&&c.remaining(GARDEN)===60);
c.visit(GARDEN);c.record(50);
assert(c.pass&&c.admitted(BATHS)&&c.remaining(GARDEN)===10);
const undecided=createClub({load:()=>({total:200})});
assert(undecided.admitted(BATHS)&&undecided.admitted(GARDEN));
const testSave=JSON.stringify(newSave);
const free=createClub(site,'baths');
free.visit(BATHS);free.record(125);free.collect('fish');free.flush();
assert.strictEqual(JSON.stringify(newSave),testSave);
assert(free.unlimited&&free.remaining(BATHS)===70);
console.log('Azure Baths',hall.idx.length/3,'triangles. Choice, submerged catches, fish, turn and 70 m trial verified.');
