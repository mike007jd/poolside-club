'use strict';
const assert=require('assert');
const {createGame}=require('./src/game-core.js');
const events=[];
const g=createGame(null,null,{control:(x,y)=>y<.1?(x<.5?'music':'ambient'):''},{layers(){},stop(){},play(key){events.push(key);}},require('./src/club.js').createClub({},'sunset'));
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
assert(s.wet&&s.y>-.03&&s.y<.012&&events.includes('exhale'));
assert(s.water.particles.some(a=>a.birth>s.time-.3&&a.y<0));
tap(.22);step(24);
assert(!s.wet&&s.y>.015&&events.includes('surface')&&events.includes('air'));
const wetBeads=s.beads.filter(b=>b.a>0);
assert(wetBeads.length>=6);
const mark=wetBeads[0].y;
step(15);assert(wetBeads[0].y<mark);
step(16);tap(.76);step(35);
assert(s.wet);
step(280);
assert(!s.wet&&s.y>.17&&s.beads.every(b=>b.a===0));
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
const {VENUES,GEAR,BADGES,PACK,VIP}=require('./src/club.js');
// In both generated and authored rooms, a rim face exactly in the plane
// of a tile wall produces noisy horizontal bands when seen through the water.
function verifyApron(v,xyz,kind,index){
  const limit=v.length*.5;
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2],y=xyz[a*3+1];
    if(kind[a]===1||y<-.5||y>.12)continue;
    for(const axis of [0,2]){
      const z=xyz[a*3+axis];
      if(Math.abs(Math.abs(z-(axis?0:v.origin))-(axis?limit:v.edge))>.005)continue;
      if(Math.abs(xyz[b*3+axis]-z)>.0001||Math.abs(xyz[c*3+axis]-z)>.0001)continue;
      const lo=Math.min(y,xyz[b*3+1],xyz[c*3+1]),hi=Math.max(y,xyz[b*3+1],xyz[c*3+1]);
      if(lo>=.064||hi<-.5||hi-lo<.002)continue;
      const x=2-axis,span=axis?v.edge:limit,center=axis?v.origin:0;
      const mid=(xyz[a*3+x]+xyz[b*3+x]+xyz[c*3+x])/3;
      assert(Math.abs(mid-center)>=span,v.name+' coplanar rim at '+[axis,z,mid]);
    }
  }
}
for(const room of [world,court,hall])verifyApron(room.venue,room.xyz,room.kind,room.idx);
const {landscape}=require('./src/expeditions.js');
for(const v of VENUES.slice(3)){
  const ridges=v.id==='aurora'?require('fs').readFileSync(__dirname+'/assets/ridges.bin'):null;
  const geo=landscape(T,v,ridges);
  const verts=geo.getAttribute('position').count;
  for(const name of ['position','normal','kind','uv','bakeUV']){
    const a=geo.getAttribute(name);
    assert(a.count===verts&&a.array.every(Number.isFinite));
  }
  assert(geo.index.array.every(i=>i<verts));
  if(!v.loop)verifyApron(v,geo.attributes.position.array,geo.attributes.kind.array,geo.index.array);
  if(v.loop){
    const a=geo.attributes.position,k=geo.attributes.kind;
    let first=-1;
    for(let i=0;i<a.count;i++)if(k.getX(i)===38){first=i;break;}
    assert(first>=0);
    for(let j=0;j<49;j++){
      const i=first+j*769;
      assert(Math.abs(a.getY(i)-a.getY(i+768))<.0001);
    }
  }
  console.log(v.name,geo.index.count/3,'triangles');
  geo.dispose();
}

function visit(club){
  let key='';
  const audio={layers(){},stop(){},play(name){
    assert(require('fs').existsSync(__dirname+'/assets/'+name+'.mp3'),name);
  }};
  const game=createGame(null,null,{control:()=>key},audio,club);
  function press(value,x=.3){
    key=value;
    game.input('down',x,.36,1);game.input('up',x,.68,1);
  }
  function advance(t,swim=false){
    for(let i=0;i<t;i++){
      if(swim&&i%44===0)press('',i%88?.24:.76);
      game.tick(1/60);
    }
  }
  return {press,advance,s:game.s};
}
async function testClub(){
  let data={},show;
  const storage={load:()=>data,save:v=>{data=v;},showAd:()=>show()};
  let club=createClub(storage);
  assert.strictEqual(club.tickets,3);
  const a=visit(club);
  for(const i of [1,2,4,0,3,5])a.press(i);
  assert.strictEqual(club.tickets,3);
  a.press('join');a.advance(261,true);a.press('pause');
  const distance=a.s.distance;
  a.advance(90,true);
  assert(distance===a.s.distance&&club.tickets===2);
  club=createClub(storage);
  const b=visit(club);
  assert(b.s.menu==='resume'&&b.s.canyon);
  b.press('continue');assert(club.tickets===2);
  b.advance(349,true);assert(b.s.chain>=8);
  b.s.portrait=true;const value=b.s.distance;
  b.advance(90,true);assert(b.s.distance===value);b.s.portrait=false;
  b.press('pause');b.press('leave');
  for(let i=0;i<2;i++){b.press(0);b.press('join');b.press('pause');b.press('leave');}
  b.press('join');assert.strictEqual(b.s.menu,'tickets');
  assert(!club.tickets&&!club.admit(BAY));
  for(const failed of [()=>false,()=>undefined,()=>Promise.reject(Error('no fill'))]){
    show=failed;assert(!await club.reward());assert.strictEqual(club.earned,3);
  }
  let resolve;
  show=()=>new Promise(done=>{resolve=done;});
  const pending=club.reward();
  assert(club.busy&&!await club.reward());
  resolve(true);resolve(true);assert(await pending);
  assert.strictEqual(club.tickets,PACK);assert(!await club.reward());
  show=()=>true;
  while(!club.vip){
    for(let j=0;j<PACK;j++){
      assert(club.admit(BATHS));assert(!club.admit(BATHS));club.leave();
    }
    assert(club.earned<VIP);
    assert(await club.reward());
  }
  assert(club.earned===51&&club.ledger.packs===16&&!await club.reward());
  club=createClub(storage);
  assert(club.vip);
  for(const v of VENUES){
    const t=visit(club);
    t.press(v.index);t.press('join');assert(t.s.venue===v);
    if(v===GARDEN){
      t.advance(210,true);t.advance(150);
      assert(t.s.stillness>.64);
    }
    t.advance(v.loop?3420:Math.ceil(60*(v.length/1.8+7)),true);
    assert(t.s.distance>=v.length&&t.s.lengths>=1);
    if(v.loop)assert(!t.s.turn&&t.s.heading===1&&club.ledger.laps===1);
    assert(club.ledger.scenes&(1<<v.index),'Missing scene '+v.id);
    assert.strictEqual(club.tickets,3);
    t.press('pause');t.press('leave');
  }
  const total=club.ledger.total,coins=club.ledger.coins;
  assert(club.progress(5)===6&&club.progress(6)===6);
  assert(club.ledger.longest>30&&club.ledger.seconds>120&&club.ledger.turns>=5);
  assert(!club.equip(900));assert(club.equip(1));
  assert.strictEqual(club.ledger.coins,coins-GEAR[1][1]+6);
  const left=club.ledger.coins;
  assert(club.equip(0)&&club.equip(1)&&club.ledger.coins===left);
  assert.strictEqual(createClub(storage).ledger.gear,1);
  assert(!createClub().equip(1));
  const rewards=club.ledger.medals.reduce((sum,n)=>sum+n*(5+n),0);
  assert.strictEqual(left,Math.floor(total/5)+rewards-GEAR[1][1]);
  const prev=JSON.stringify(data);
  const demo=visit(createClub(storage,'aurora'));
  demo.advance(250,true);assert(demo.s.distance>0&&JSON.stringify(data)===prev);
  const stats=createClub();
  stats.admit(BAY);
  for(let i=0;i<6;i++){stats.record(BAY,5,10,true,8,false);stats.record(BAY,0,4,false,0,false);}
  assert(stats.ledger.longest===10&&stats.ledger.seconds===60&&stats.continuous===0);
  assert.strictEqual(stats.ledger.medals[2],0);
  assert.strictEqual(stats.ledger.medals[1],1);
  assert.strictEqual(stats.ledger.medals[0],1);
  assert.strictEqual(stats.ledger.medals[3],1);
  console.log('Six visits, six discoveries, VIP, all',BADGES.length,'badge groups, interruptions, save and gear verified');
}
async function testBonus(){
  const calls=[];
  let complete=false;
  const host={mileageBonus:true,showAd:key=>{calls.push(key);return complete;}};
  const walk=(c,meters)=>{
    assert(c.admit(BAY));c.record(BAY,meters,15,true,8,false);c.leave();
  };
  const club=createClub(host);
  walk(club,24.99);assert(!club.bonus&&!await club.reward(true));
  walk(club,25);
  const before=club.ledger.coins;
  assert.strictEqual(club.bonus,5);
  assert(!await club.reward(true)&&club.ledger.coins===before);
  complete=true;
  const request=club.reward(true);
  assert(!club.admit(BAY)&&!await club.reward(true));
  assert(await request&&club.ledger.coins===before+5&&!await club.reward(true));
  assert.deepStrictEqual(calls,['swim_mileage','swim_mileage']);
  assert.strictEqual(club.tickets,1);
  walk(club,250);assert.strictEqual(club.bonus,30);
  club.dismiss();assert(!await club.reward(true));
  assert(await club.reward());assert.strictEqual(calls[2],'swim_pass');
  assert.strictEqual(club.tickets,3);
  const vip=createClub({...host,load:()=>({packs:16})});
  const standard=createClub({showAd:host.showAd});
  walk(vip,60);walk(standard,60);
  assert(!vip.bonus&&!standard.bonus);
}

async function testStreams(){
  const fs=require('fs'),path=require('path');
  const pack=require('./tools/pack.cjs'),{unpack}=require('./src/unpack.js');
  const cwd=process.cwd();process.chdir(__dirname);
  const ds=globalThis.DecompressionStream;
  try{
    for(const name of ['sunset','rain','baths']){
      const packed=pack.scene(name),file=fs.readFileSync('assets/'+name+'.glb');
      assert(Buffer.from(await unpack(packed)).equals(file));
      globalThis.DecompressionStream=undefined;
      assert(Buffer.from(await unpack(packed)).equals(file));
      globalThis.DecompressionStream=ds;
    }
    const hands=await unpack(await pack.hands(fs.readFileSync(path.join('libs','three.js'),'utf8')));
    const rigs=[];
    const swimmer=require('./src/swimmer.js').makeSwimmer(T,(geometry,palette)=>{
      rigs.push({geometry,palette});return new T.Mesh(geometry);
    },hands);
    swimmer.update(g.s);
    for(const {geometry,palette} of rigs){
      const {position,rig,normal}=geometry.attributes;
      assert(geometry.index.array.every(i=>i<position.count));
      assert(normal.array.every(Number.isFinite));
      assert(rig.count===position.count&&palette.length===53);
      for(const m of palette)assert(m.elements.every(Number.isFinite));
      for(let j=0;j<rig.count;j++){
        assert(rig.getX(j)<53&&rig.getY(j)<53&&rig.getZ(j)>=0&&rig.getZ(j)<=1);
      }
    }
    const left=rigs[0].geometry.attributes.position,right=rigs[1].geometry.attributes.position;
    assert(left.count>right.count);
    for(let i=0;i<right.count;i++)assert(left.getX(i)===-right.getX(i)&&left.getY(i)===right.getY(i));
  }finally{globalThis.DecompressionStream=ds;process.chdir(cwd);}
}
async function testLoading(){
  let resolve,ready=false,action='join';
  const loading=new Promise(done=>{resolve=done;});
  const club=createClub();
  const test=createGame(null,{prepare:()=>ready?null:loading},{control:()=>action},{layers(){},stop(){},play(){}},club);
  const press=()=>test.input('down',.5,.5,1);
  press();press();assert(club.tickets===3&&test.s.loading);
  test.cancel();ready=true;resolve();await loading;
  assert(!test.s.loading&&!club.ledger.active&&club.tickets===3);
  press();assert(club.tickets===2&&club.ledger.active==='sunset');
}
async function run(){
  await testClub();await testBonus();await testLoading();await testStreams();
  console.log('Verified ad placement isolation, deferred entry, lossless meshes and GPU rig');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
