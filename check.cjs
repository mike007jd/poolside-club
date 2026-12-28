'use strict';
const assert=require('assert');
const {createGame,PACE}=require('./src/game-core.js');
require('./tests/water.cjs')();
const {createApp}=require('./src/app/controller.js');
const model=require('./src/app/model.js');
const events=[];
const g=createGame({layers(){},stop(){},play(key){events.push(key);}},require('./src/meta/index.js').createClub({},'sunset'));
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
// With water sounds and music switched off in the settings a stroke plays nothing.
const mute=off=>{for(const k of ['music','ambient'])s.club.setSetting(k,!off);g.audio();};
mute(true);events.length=0;
tap(.21);step(180);assert(!s.ambient&&!s.music&&!events.length);
mute(false);assert(s.ambient&&s.music);g.standby();g.startRound();g.startRound();
const T=require('./tools/bundle.cjs').three();
assert.equal(T.WebGLRenderer,undefined,'offline portrait renderer in the game');
const {dock,kick,cameraPitch}=require('./src/turn.js');
const {joints}=require('./src/kick.js');
const orientation=()=>new T.Quaternion().setFromEuler(new T.Euler(cameraPitch(s),-s.yaw,s.roll+s.twist,'YXZ'));
// Taps every `interval` frames; `pull` drags each one down for full power.
function sequence(interval,hz,pull){
  const turns=[];let peakRoll=0,peakSpeed=0,peakTurn=0,peakSwim=0,leftBank=0,rightBank=0;
  g.standby();events.length=0;
  let prev=orientation(),down=false,back=false,entries=0,pushes=0;
  for(let i=0;i<60*hz;i++){
    const old=s.mode,dist=s.distance,z=s.z,h=s.heading;
    if(old!=='turn'&&i%interval===0){
      const x=i%(interval*2)? .25:.75;
      if(pull){g.input('down',x,.4,1);g.input('move',x,.7,1);g.input('up',x,.7,1);}
      else tap(x);
    }
    g.tick(1/hz);
    const q=orientation(),angularSpeed=2*Math.acos(Math.min(1,Math.abs(q.dot(prev))))*hz;
    prev=q;
    // A passive push stays under 2.86 m/s. Pulling out of it can reach the swim limit.
    assert(s.distance>=dist&&Math.abs(s.z)<=12.501&&s.speed<=(s.mode==='turn'&&s.entry.pullAt==null?2.861:PACE.top));
    assert(Math.abs(s.z-z)*hz<3.95&&Math.abs(s.roll)<=.0698);
    assert(angularSpeed<5.7,'view discontinuity '+angularSpeed);
    // Between the walls the view turns far slower than in a tumble, at any stroke rate.
    if(s.mode==='swim'&&old==='swim'){
      assert(angularSpeed<.8,'swim view '+angularSpeed);
      peakSwim=Math.max(peakSwim,angularSpeed*180/Math.PI);
    }
    if(s.mode!==old){
      turns.push([s.mode,+(i/hz).toFixed(2)]);
      // Every tumble starts within the cruise speed, however fast the approach.
      if(s.mode==='turn'){down=back=false;entries++;assert(s.entry.speed<=PACE.cruise);}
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
  console.log({interval,hz,pull:!!pull,distance:s.distance,turns,peakRoll,leftBank,rightBank,peakSpeed,peakTurn,peakSwim});
  return peakSpeed;
}
sequence(42,60);sequence(5,60);sequence(63,90);sequence(84,120);
// Even full-power pulls at a sprint tempo: the same turn, the same view limits, a higher top speed.
assert(sequence(24,60,true)>2.95&&sequence(36,90,true)>2.95&&sequence(48,120,true)>2.95);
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

// Tempo, rhythm and sprint. A swimmer is a fresh preview visit driven by a plan that returns
// the gap to the next beat ({gap, pull, rest}); beats alternate sides and fall on whole frames.
function swimmer(plan,{venue='sunset',seconds=30,hz=60,calm=false,watch}={}){
  const club=require('./src/meta/index.js').createClub({},venue);
  if(calm)club.setSetting('calm',true);
  const game=createGame({layers(){},stop(){},play(){}},club),s=game.s;
  game.standby();
  const view=()=>new T.Quaternion().setFromEuler(new T.Euler(cameraPitch(s),-s.yaw,s.roll+s.twist,'YXZ'));
  const m={s,club,peak:0,mean:0,frames:0,gears:[0,0,0,0],spin:0,spinRms:0,roll:0,phase:1,low:1,rhythm:0,tempo:1,lengths:[]};
  let prev=view(),due=0,k=0;
  for(let i=0;i<seconds*hz;i++){
    const t=i/hz,mode=s.mode,lengths=s.lengths,stamina=s.pace.stamina;
    if(t>=due-1e-9){
      const b=plan(s,k,t);
      if(!b.rest){
        const x=k++%2?.75:.25;
        if(mode!=='turn'){
          game.input('down',x,.4,1);if(b.pull)game.input('move',x,.7,1);game.input('up',x,b.pull?.7:.4,1);
        }
      }
      due+=b.gap;
    }
    game.tick(1/hz);
    const q=view(),spin=2*Math.acos(Math.min(1,Math.abs(q.dot(prev))))*hz,p=s.pace;prev=q;
    assert(['glide','cruise','sprint'].includes(p.zone)&&p.gear===(p.gear|0)&&p.gear>=0&&p.gear<=3);
    assert(p.stamina>=0&&p.stamina<=1&&p.rhythm>=0&&p.rhythm<=1&&p.tempo>=PACE.floor-1e-9&&p.tempo<=1&&p.spm>=0&&p.max===PACE.top);
    // Through a turn and through a sprint the only stamina that comes back is a breath's worth.
    if((mode==='turn'&&s.mode==='turn')||p.gear===3){
      const gain=p.stamina-stamina;
      assert(gain<=1e-12||Math.abs(gain-PACE.breath)<1e-9||p.stamina===1,'stamina '+gain);
    }
    if(s.mode==='swim'&&mode==='swim'){
      m.peak=Math.max(m.peak,s.speed);m.mean+=s.speed;m.frames++;m.gears[p.gear]++;
      m.spin=Math.max(m.spin,spin);m.spinRms+=spin*spin;m.roll=Math.max(m.roll,Math.abs(s.roll));
      m.low=Math.min(m.low,p.stamina);m.rhythm=Math.max(m.rhythm,p.rhythm);m.tempo=Math.min(m.tempo,p.tempo);
      assert(Math.abs(p.top-m.peak)<1e-12);
      const [a,b]=s.arms;
      if(a.active&&b.active)m.phase=Math.min(m.phase,Math.abs(a.phase-b.phase));
      for(const arm of s.arms)assert(arm.pose.every(Number.isFinite)&&arm.bones.every(Number.isFinite));
    }
    if(s.mode==='turn'&&mode==='swim')assert(s.entry.speed<=PACE.cruise);
    if(s.lengths>lengths)m.lengths.push(t);
    if(watch)watch(s,t,m);
  }
  m.mean/=m.frames;m.spinRms=Math.sqrt(m.spinRms/m.frames);
  m.speed=club.read('all.speed');m.fastest=club.read('all.fastest:'+venue);
  // Kept up: metres in one go at each pace, strokes in one even run at each rate (src/meta/stats.js).
  const kept=require('./src/meta/stats.js');
  m.swift=kept.SWIFT.map((_,i)=>club.read('all.swift'+i));m.brisk=kept.BRISK.map((_,i)=>club.read('all.brisk'+i));
  return m;
}
const steady=(gap,pull)=>()=>({gap,pull});
// Quicken into a sprint, ease to the boost tempo before the stamina runs out until half of it is
// back, cruise if winded anyway.
function racer(fast,{pull=true,greedy=false}={}){
  let gap=.6,eased=false;
  return s=>{
    const p=s.pace;
    if(p.stamina<.14)eased=!greedy;
    if(p.stamina>.5)eased=false;
    const goal=p.winded?(greedy?fast:.72):eased?.52:fast;
    gap=goal>gap?goal:Math.max(goal,gap*.9);
    return {gap,pull};
  };
}
{
  // Slow swimming is the pre-tempo game to the last digit: these are its distances and peaks.
  assert.strictEqual(glide,1.0210519401254619);assert.strictEqual(pull,1.8161021354619957);
  const calm=(m,distance,peak)=>{
    assert.strictEqual(m.s.distance,distance);assert.strictEqual(m.peak,peak);
    assert(m.gears[2]+m.gears[3]===0&&m.tempo===1&&m.low===1&&!m.s.pace.perfects&&!m.s.pace.sprints);
  };
  calm(swimmer(steady(.8),{seconds:45}),53.028733730904676,1.49486155986936);
  calm(swimmer(steady(.8,true),{seconds:45}),71.79902532907548,2.24);
  calm(swimmer(steady(.7),{seconds:45}),56.4402512669913,1.5892802791847949);
  calm(swimmer(steady(1.2),{seconds:45}),41.00543087413338,1.2467643309526464);
  // Rapid mashing bunches up the two pulls. It cannot sustain the cruise speed or a steady stroke rate.
  const mash=swimmer(steady(5/60,true),{seconds:45});
  calm(mash,70.33860366189532,2.24);
  assert(mash.brisk[0]===0&&mash.swift[0]===0&&mash.swift[1]===0&&mash.s.pace.rhythm===0&&mash.s.pace.rushedAt>40);

  // Three gears from the same full-power pulls: the quicker and more even the beats, the faster.
  const cruise=swimmer(steady(.7,true)),boost=swimmer(steady(.52,true)),sprint=swimmer(racer(.4));
  const first=m=>m.lengths[0];
  assert(cruise.peak===2.24&&cruise.gears[2]===0);
  assert(boost.gears[2]>boost.frames*.6&&boost.gears[3]===0&&boost.peak>2.45&&boost.peak<2.75&&boost.low===1);
  assert(sprint.gears[3]>sprint.frames*.25&&sprint.peak>2.95&&sprint.peak<PACE.top&&sprint.low<.2);
  assert(first(mash)>first(cruise)*.93&&first(boost)<first(cruise)*.92&&first(boost)<first(mash)*.95&&first(sprint)<first(boost)*.94);
  assert(boost.mean>cruise.mean*1.08);
  // What each keeps up: the cruise no quick rate at all, the boost its rate and pace for whole lengths
  // without a sprint's, the sprint both until the stamina is spent.
  assert(cruise.brisk[0]===0&&cruise.swift[0]>20&&cruise.swift[1]===0,'cruise '+cruise.brisk+' '+cruise.swift);
  assert(boost.brisk[1]>=14&&boost.brisk[2]===0&&boost.swift[1]>18&&boost.swift[2]===0,'boost '+boost.brisk+' '+boost.swift);
  assert(sprint.brisk[2]>=12&&sprint.swift[2]>12,'sprint '+sprint.brisk+' '+sprint.swift);
  assert(boost.s.pace.perfects>=1&&boost.s.pace.sprints===0&&sprint.s.pace.sprints>=1&&sprint.s.pace.perfects>=1);
  // Light taps follow the same ladder lower down.
  const taps=[.8,.52,.4].map(gap=>swimmer(gap<.5?racer(gap,{pull:false}):steady(gap)));
  assert(taps[0].peak<1.6&&taps[1].peak>1.75&&taps[2].peak>2&&taps[2].peak<2.4&&first(taps[2])<first(taps[1])&&first(taps[1])<first(taps[0]));

  // Rhythm: the same number of beats, unevenly spaced, wastes the quicker arms.
  const ragged=swimmer((s,k)=>({gap:k%2?.36:.68,pull:true}));
  assert(ragged.rhythm<PACE.lock&&ragged.s.pace.perfects===0&&ragged.s.pace.sprints===0&&ragged.gears[3]===0);
  assert(ragged.peak<2.4&&ragged.mean<boost.mean*.96&&first(ragged)>first(boost)*1.04);
  // The cue fires once when the rhythm fills, not on every beat that keeps it full.
  let cues=0,stamp=-10;
  const even=swimmer(steady(.52,true),{seconds:9,watch(s){
    if(s.pace.perfectAt!==stamp){stamp=s.pace.perfectAt;cues++;assert(s.pace.perfect&&s.pace.rhythm===1&&s.pace.gear===2);}
  }});
  assert(cues===1&&even.s.pace.perfects===1&&even.s.pace.perfect&&Math.abs(even.s.pace.spm-60/.52)<4);

  // Sprint: on the lake, with no walls, a full tank lasts a few seconds of all-out strokes.
  let began=-1,winded=-1,cleared=-1,again=-1,breaths=0,slowed=0;
  const lake=swimmer(s=>{
    const p=s.pace;
    return {gap:p.winded||(winded>0&&again<0&&p.stamina<.9)?.75:.4,pull:true};
  },{venue:'aurora',seconds:40,watch(s,t,m){
    const p=s.pace;
    if(began<0&&p.gear===3){began=t;assert(s.time-p.sprintAt<.05&&p.sprints===1&&p.rhythm>=PACE.lock-PACE.fade);}
    if(began>0&&winded<0){
      // One held breath: the head stays down for the whole sprint.
      if(t>began+1.4&&Math.abs(s.breathe)>.01)breaths++;
      if(p.winded){winded=t;assert(s.time-p.windedAt<.05&&p.stamina<PACE.cost);}
    }
    if(winded>0&&cleared<0){
      assert(p.gear<3);
      // Winded, the rhythm stops counting: the pace falls back under the cruise limit.
      if(t>winded+1.5){assert(s.speed<=PACE.cruise+1e-9);slowed++;}
      if(!p.winded){cleared=t;assert(p.stamina>=PACE.second);}
    }
    if(cleared>0&&again<0&&p.gear===3)again=t;
  }});
  assert(began>1&&began<4&&winded-began>5&&winded-began<9&&breaths===0&&slowed>60,'sprint '+[began,winded,breaths,slowed]);
  assert(cleared-winded>2&&cleared-winded<6&&again>cleared&&lake.s.pace.sprints>=2&&lake.peak>2.95,'recovery '+[winded,cleared,again,lake.s.pace.sprints,lake.peak]);
  // Stopping to float brings the stamina back fastest; a boost holds it, give or take a breath.
  const rest=swimmer((s,k,t)=>t<12?{gap:.4,pull:true}:{gap:.5,rest:true},{venue:'aurora',seconds:24});
  assert(rest.low<.1&&rest.s.pace.stamina===1&&!rest.s.pace.winded&&rest.s.pace.gear===0&&rest.s.pace.zone==='glide'&&rest.s.pace.spm<1);
  // Easing off in time keeps the rhythm, and beats sprinting until winded.
  const spent=swimmer(racer(.4,{greedy:true}),{venue:'station',seconds:36});
  const paced=swimmer(racer(.4),{venue:'station',seconds:36});
  assert(spent.s.pace.windedAt>0&&paced.s.pace.windedAt<0&&first(paced)<first(spent)-.3,'pacing '+[first(paced),first(spent)]);

  // The view: quicker strokes roll the head less, so it turns no faster than at a cruise.
  for(const hz of [60,90,120]){
    const slow=swimmer(steady(.7,true),{hz,seconds:20}),quick=swimmer(racer(.37),{hz,seconds:20}),wild=swimmer(steady(.12,true),{hz,seconds:20});
    assert(quick.gears[3]>quick.frames*.3&&quick.tempo<PACE.floor+.01);
    for(const m of [slow,quick,wild])assert(m.spin<.8&&(m===wild?m.phase<.3:m.phase>.3),'view '+[hz,m.spin,m.phase]);
    assert(quick.spin<=slow.spin*1.05&&quick.spinRms<slow.spinRms&&wild.spinRms<slow.spinRms*1.15,'spin '+[hz,slow.spin,quick.spin,slow.spinRms,quick.spinRms,wild.spinRms]);
    // The calm setting still cuts roll and pan at a sprint.
    const still=swimmer(racer(.37),{hz,seconds:20,calm:true});
    assert(still.roll<=.0698*.32+1e-9&&still.spinRms<quick.spinRms*.75&&quick.roll>still.roll*2,'calm '+[still.roll,still.spinRms,quick.spinRms]);
    if(hz===60)console.log('Swim view, peak and rms rad/s',{cruise:[slow.spin,slow.spinRms],sprint:[quick.spin,quick.spinRms],mash:[wild.spin,wild.spinRms],calmSprint:[still.spin,still.spinRms]});
  }

  // One finger sweeping side to side: quicker sweeps make quicker and harder strokes.
  const sweep=(gap,seconds=20)=>{
    const club=require('./src/meta/index.js').createClub({},'aurora'),powers=[],track=club.track;
    club.track=(type,data)=>{if(type==='stroke')powers.push(data.power);return track(type,data);};
    const game=createGame({layers(){},stop(){},play(){}},club);
    game.standby();game.input('down',.25,.5,1);
    for(let i=1;i<=seconds*60;i++){game.input('move',.5-.25*Math.cos(Math.PI*i/60/gap),.5,1);game.tick(1/60);}
    return {distance:game.s.distance,power:powers.reduce((a,b)=>a+b,0)/powers.length,top:game.s.pace.top,sprints:game.s.pace.sprints};
  };
  const lazy=sweep(.9),brisk=sweep(.5),flat=sweep(.4);
  assert(Math.abs(lazy.power-.95)<.03&&lazy.top<2.1&&!lazy.sprints&&brisk.power>1.03&&brisk.distance>lazy.distance*1.2&&flat.power>1.12&&flat.sprints>=1&&flat.top>2.8,'sweep '+JSON.stringify([lazy,brisk,flat]));
  console.log('Tempo',{firstLength:{cruise:first(cruise),mash:first(mash),ragged:first(ragged),boost:first(boost),sprint:first(sprint)},
    peak:{cruise:cruise.peak,boost:boost.peak,sprint:sprint.peak},sprintSeconds:winded-began,recoverSeconds:cleared-winded,sweep:[lazy.distance,brisk.distance,flat.distance]});
}

// Check the shipped GLB against the loader, including the offset of lane one.
const {makeWorld,canopy}=require('./src/world.js');
const {BAY,GARDEN,BATHS}=require('./src/venues.js');
const {createClub,validKey}=require('./src/meta/index.js');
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
{
  const batch=require('./src/world.js').roomBatch(T,world);
  const g=batch.geometry,camera=new T.PerspectiveCamera(67,2,.035,174);
  const whole=world.idx.length+tree.index.count;
  assert.strictEqual(g.drawRange.count,whole);
  assert.strictEqual(g.userData.bakeCount,whole);
  assert(g.index.array.every(i=>i<g.attributes.position.count));
  for(const mirror of [true,false]){
    camera.position.set(0,mirror?-.14:.14,0);camera.updateMatrixWorld();
    batch.trim(camera,mirror);
    const {start,count}=g.drawRange;
    assert(start>=0&&count>0&&start+count<=whole&&count%3===0);
    assert(count<.8*whole,'湾中段应剔除视野外的树冠');
    assert(g.index.array.subarray(start,start+count).some(i=>g.attributes.kind.getX(i)===1));
  }
  batch.trim(camera,true);
  assert.equal(g.drawRange.start,whole);
  assert(g.drawRange.count>0&&g.drawRange.count<whole/8);
  const under=g.index.array.subarray(whole);
  const vertex=i=>g.attributes.position.getY(g.index.array[i]);
  let n=0;
  for(let i=0;i<whole;i+=3){
    if(Math.min(vertex(i),vertex(i+1),vertex(i+2))>=.06)continue;
    for(let j=0;j<3;j++)assert.equal(under[n++],g.index.array[i+j]);
  }
  assert.equal(under.length,n);
  g.dispose();
}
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
// The lantern transmission chart uses the empty strip above all baked
// surfaces. Keep bilinear taps clear even after an atlas repack.
const paperHeight=require('./src/lightmap.js').paper.height;
court.kind.forEach((k,i)=>{
  if([0,3,4,20,23].includes(k))assert(court.lm[2*i+1]*1024>paperHeight+.5,'lantern atlas overlap');
});
let waterVertices=0;
assert(court.idx.length%3===0&&court.idx.every(i=>i<court.kind.length));
assert(court.norm.every(Number.isFinite)&&court.xyz.every(Number.isFinite));
court.kind.forEach((id,i)=>{
  if(id!==1)return;
  waterVertices++;
  assert(Math.abs(court.xyz[i*3])===GARDEN.edge&&Math.abs(court.xyz[i*3+2])===GARDEN.length/2);
});
assert.strictEqual(waterVertices,20);
// Both long eaves and the return beam must carry grain along their span.
// The material reads the second UV coordinate along the wood fibres.
const beamAxes=new Set();
for(let j=0;j<court.idx.length;j+=3){
  const a=court.idx[j];
  if(court.kind[a]!==3||court.xyz[a*3+1]<2.84||Math.abs(court.norm[a*3+1])>.01)continue;
  for(const b of [court.idx[j+1],court.idx[j+2]]){
    if(court.xyz[a*3+1]!==court.xyz[b*3+1])continue;
    for(const axis of [0,2]){
      if(Math.abs(court.xyz[a*3+axis]-court.xyz[b*3+axis])<10)continue;
      assert.equal(court.uv[a*2],court.uv[b*2]);
      assert.notEqual(court.uv[a*2+1],court.uv[b*2+1]);
      beamAxes.add(axis);
    }
  }
}
assert.equal(beamAxes.size,2);
const leaves=canopy(T,court.shoots,GARDEN);
assert(leaves.getIndex().array.every(i=>i<leaves.getAttribute('position').count));
assert(leaves.getAttribute('position').count<70000);
const shoots=leaves.getAttribute('position');
const perTip=shoots.count/(court.shoots.length/4);
assert.equal(perTip,27);
for(let i=0;i<court.shoots.length;i+=4){
  // Every folded maple spray has a fixed 3D attachment at the base.
  for(const start of [1,10,19]){
    const root=perTip*i/4+start;
    assert(Math.hypot(shoots.getX(root)-court.shoots[i],shoots.getY(root)-court.shoots[i+1],
      shoots.getZ(root)-court.shoots[i+2])<.00001);
  }
}
assert(leaves.getAttribute('uv').array.every(x=>x>=0&&x<=1));
assert(court.shoots.every((v,i)=>i%4!==1||v<3.1),'庭树不穿入檐顶');
leaves.dispose();
const vault=require('fs').readFileSync(require('path').join(__dirname,'assets/baths.glb'));
const hall=makeWorld(vault.buffer.slice(vault.byteOffset,vault.byteOffset+vault.byteLength),BATHS);
assert(hall.idx.length%3===0&&hall.idx.every(i=>i<hall.kind.length));
assert(hall.norm.every(Number.isFinite)&&hall.xyz.every(Number.isFinite));
assert(hall.lm.every(v=>v>=0&&v<=1));
assert(hall.kind.includes(23)&&hall.kind.includes(24));
assert(hall.kind.some((id,i)=>id===0&&Math.abs(hall.xyz[3*i])>13.3&&Math.abs(hall.xyz[3*i+1]-.68)<.001));
for(let i=0;i<hall.idx.length;i+=3){
  const [a,b,c]=hall.idx.subarray(i,i+3);
  if(hall.kind[a]===23)assert(Math.min(hall.xyz[3*a+1],hall.xyz[3*b+1],hall.xyz[3*c+1])<=8.1,
    'opaque blue shell would cover the glass vault');
}
assert.strictEqual(hall.kind.filter(id=>id===1).length,20);
hall.kind.forEach((id,i)=>{
  if(id===1)assert(Math.abs(hall.xyz[i*3])===9&&Math.abs(hall.xyz[i*3+2])===17.5);
});
const {VENUES}=require('./src/venues.js');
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
for(const v of VENUES.slice(3).filter(v=>v.id!=='reef')){
  const ridges=v.id==='aurora'?require('fs').readFileSync(__dirname+'/assets/ridges.bin'):null;
  const geo=landscape(T,v,ridges);
  const verts=geo.getAttribute('position').count;
  for(const name of ['position','normal','kind','uv','bakeUV']){
    const a=geo.getAttribute(name);
    assert(a.count===verts&&a.array.every(Number.isFinite));
  }
  assert(geo.index.array.every(i=>i<verts));
  const bakedKinds=require('./src/lightmap.js').layouts[v.id][2];
  let shaded=0;
  for(let i=0;i<verts;i++){
    const k=geo.attributes.kind.getX(i);
    if(!bakedKinds.includes(k))continue;
    const chart=geo.attributes.bakeUV;
    assert(chart.getX(i)>0&&chart.getX(i)<1&&chart.getY(i)>0&&chart.getY(i)<1,v.id+' light chart');
    shaded++;
  }
  assert(shaded>0);
  if(!v.loop)verifyApron(v,geo.attributes.position.array,geo.attributes.kind.array,geo.index.array);
  if(v.loop){
    const a=geo.attributes.position,k=geo.attributes.kind;
    let first=-1;
    for(let i=0;i<a.count;i++)if(k.getX(i)===38){first=i;break;}
    assert(first>=0);
    assert(!k.array.includes(39)&&!k.array.includes(32),'lake has no suspended falls or luminous gates');
    const {columns,radii,levels}=require('./src/ridge.js');
    assert.equal(ridges.length,columns*radii.length);
    assert(Math.min(...ridges)>0,'every azimuth needs a nonempty profile');
    assert.equal(k.array.filter(x=>x===38).length,2*(columns+1)*radii.length);
    for(const [layer,r] of radii.entries())for(let row=0;row<=1;row++){
      const i=first+(layer*2+row)*(columns+1);
      assert(Math.abs(a.getY(i)-a.getY(i+columns))<.0001);
      for(let j=0;j<columns;j++){
        assert(Math.abs(Math.hypot(a.getX(i+j),a.getZ(i+j))-r)<.001);
        assert(Math.abs(a.getY(i+j)-(row*ridges[layer*columns+j]/levels-1))<.0001);
      }
    }
  }
  console.log(v.name,geo.index.count/3,'triangles');
  geo.dispose();
}

// Club calendar follows the same UTC+8 midnight on every device.
const clubTime=(...a)=>Date.UTC(...a)-8*3600000;
const SAVE=require('./src/meta/profile.js').VERSION;
const M={
  normalize:require('./src/meta/index.js').normalize,
  calendar:require('./src/meta/calendar.js'),profile:require('./src/meta/profile.js'),stats:require('./src/meta/stats.js'),
  achievements:require('./src/meta/achievements.js'),tasks:require('./src/meta/tasks.js'),signin:require('./src/meta/signin.js'),
  shop:require('./src/meta/shop.js'),level:require('./src/meta/level.js'),ads:require('./src/meta/ads.js')
};
// A returning player with two completed visits.
const COIN=require('./src/meta/index.js').COIN_METERS;
const SEASONED={all:{visits:2,'visits:sunset':2}};
function clock(...date){
  let t=clubTime(...(date.length?date:[2026,0,5,12]));
  return {now:()=>t,set:(...a)=>{t=clubTime(...a);},add:ms=>{t+=ms;}};
}
function store(c,extra={}){
  const box={data:null,saves:0};
  box.host={now:c.now,load:()=>box.data,save:v=>{box.data=v;box.saves++;},...extra};
  return box;
}
// Every view an interface reads, for save round trips.
const views=club=>JSON.stringify([club.wallet(),club.venues(),club.achievements(),club.tasks(),club.signin(),
  club.shop(),club.level(),club.badges(),club.totals(),club.settings,club.active,club.hand,club.hands()]);
// The interface as the controller sees it: a container that records what is on each layer and the
// toasts, and screen functions that return their data instead of DOM.
function fakeUi(){
  const log={layers:{base:null,panel:null,pop:null},again:{},shows:0,toasts:[]};
  return {log,setCapsule(){},
    show(layer,node,again){log.layers[layer]=node;log.again[layer]=!!again;log.shows++;},
    toast(text,o={}){const t={text,...o,removed:false,remove(){t.removed=true;}};log.toasts.push(t);return t;}};
}
function fakeScreens(extra={}){
  const calls={renders:{},updates:0,fx:[]};
  const special={
    createHud:require('./src/app/hud.js').createHud,
    updateHud(node,d){node.d=d;calls.updates++;},
    hudFeedback(node,f){calls.fx.push(f);},
    updatePlacing(node,r){node.d.feature.rank=r;},
    updateLobby:undefined,updateTopup:undefined,updateTaskClock:undefined,updateLoading:undefined,...extra
  };
  const screens=new Proxy({},{get:(o,k)=>k in special?special[k]:d=>{calls.renders[k]=(calls.renders[k]||0)+1;return {screen:k,d};}});
  return {screens,calls};
}
// A game, its club and the controller between them, driven the way the page drives them:
// press(act,arg) is a tap on an interface element, stroke(x) a tap on the pool.
function visit(club,{view={},host={},screens:extra,hear}={}){
  const audio={layers(){},stop(){},play(name,volume,rate){
    hear?.(name,volume,rate);
    assert(require('fs').existsSync(__dirname+'/assets/'+name+'.mp3'),name);
  }};
  const game=createGame(audio,club),ui=fakeUi(),{screens,calls}=fakeScreens(extra);
  const app=createApp({club,game,ui,screens,view,sound:audio,host:{event:require('./tools/tap-events.cjs').validate,...host}});
  const press=(act,arg)=>app.act(act,arg);
  function stroke(x){app.pointer('down',x,.36,1);app.pointer('up',x,.68,1);}
  function advance(t,swim=false){
    for(let i=0;i<t;i++){
      if(swim&&i%44===0)stroke(i%88?.24:.76);
      game.tick(1/60);app.frame();
    }
  }
  // Dismiss whatever pop-ups are queued (rewards, level-ups).
  function ok(){for(let i=0;i<20&&app.view.pop;i++)press(app.view.pop==='renderReward'?'ok':'cancel');}
  // Pause, leave, confirm, and take the settlement if there is one.
  function exit(){
    press('pause');press('leave');
    if(!club.preview){assert.strictEqual(app.view.pop,'renderConfirm');press('leave-now');}
    if(app.view.panel==='result')press('claim-result');
    ok();
  }
  const layer=name=>ui.log.layers[name];
  return {press,stroke,advance,ok,exit,layer,app,game,calls,s:game.s,ui:ui.log,get view(){return app.view;}};
}
function testTables(){
  const {ACHIEVEMENTS,TOTAL_TIERS,BY_ID}=M.achievements,{CATALOG,ITEMS,SLOTS}=M.shop;
  const ids=new Set(ACHIEVEMENTS.map(a=>a.id));
  assert.strictEqual(ids.size,ACHIEVEMENTS.length);
  assert(TOTAL_TIERS>=150);
  const groups=new Set(ACHIEVEMENTS.map(a=>a.group));
  for(const g of ['distance','venue','lengths','speed','endurance','explore','collect','club','secret'])assert(groups.has(g),g);
  for(const a of ACHIEVEMENTS){
    a.tiers.forEach((t,i)=>{
      assert(validKey(t.stat)&&t.desc,a.id+' '+t.stat);
      // Goals rise along a stat; a ladder that changes stat (a faster pace) may start lower again.
      if(i&&t.stat===a.tiers[i-1].stat)assert(a.order==='min'?t.goal<a.tiers[i-1].goal:t.goal>a.tiers[i-1].goal,a.id);
      assert(t.reward.coins>0&&t.reward.xp>0);
      // Flat next to mileage: one tier is never worth more than 1500 m of coins, and the first three 25 m each.
      assert(t.reward.coins<=300&&(i>2||a.hidden||a.group==='collect'||a.id==='level'||t.reward.coins<=10),a.id+' pays '+t.reward.coins);
      if(t.reward.item)assert(ITEMS[t.reward.item],t.reward.item);
    });
  }
  for(const v of VENUES)for(const k of ['meters_','fastest_','notes_'])assert(ids.has(k+v.id));
  assert(ACHIEVEMENTS.filter(a=>a.hidden).length>=3&&ACHIEVEMENTS.some(a=>a.order==='min'));
  // Nothing is an achievement for a momentary peak: speed and stroke rate count what was kept up
  // (testPaceTiers holds their goals, and the fastest lengths, to simulated swimmers).
  assert(ACHIEVEMENTS.every(a=>a.tiers.every(t=>!/\.(speed|cadence)$/.test(t.stat))));
  // Each pace is held once in one go, then added up: the odd tiers are a stretch, the even ones (but the last) a total.
  for(const id of ['speed','cadence'])assert(BY_ID[id].tiers.every((t,i)=>(i%2&&i<7?/^all\.(fleet|pulse)\d$/:/^all\.(swift|brisk)\d$/).test(t.stat)&&/以上/.test(t.desc)&&/累计/.test(t.desc)===(i%2===1&&i<7)));
  // A turn resets the chain (about 20 strokes per 25 m), so straight pools cap it per length.
  for(const a of ACHIEVEMENTS){
    const v=a.stat.split(':')[1];
    if(a.stat.startsWith('all.chain:')&&v!=='aurora')assert(a.tiers.every(t=>t.goal<=VENUES.find(x=>x.id===v).length*.8),a.id);
  }
  // A lacquer's swatch is pearly exactly when the renderer's preset is.
  for(const i of CATALOG.filter(i=>i.slot==='nail'))assert.strictEqual(i.look.finish==='pearl',require('./src/hands.js').NAILS[i.look.nail].pearl>=.5,i.id);
  for(const t of [...M.tasks.DAILY,...M.tasks.WEEKLY])if(t.stat==='chain')assert(t.goal<=20||t.level>=9,t.id);
  assert(CATALOG.length>=20&&new Set(CATALOG.map(i=>i.id)).size===CATALOG.length);
  for(const i of CATALOG){
    assert(SLOTS.some(s=>s.id===i.slot)&&i.rarity>=1&&i.rarity<=5&&M.shop.SOURCES.includes(i.source));
  }
  const bands=CATALOG.filter(i=>i.slot==='band'),models=require('./art/gear.json');
  assert(bands.every(i=>i.look.model===i.id));
  const worn=CATALOG.filter(i=>i.look.model);
  assert.deepStrictEqual(worn.map(i=>i.look.model).sort(),Object.keys(models).sort());
  for(const i of worn)assert(i.look.model===i.id&&models[i.id].slot===i.slot,i.id+' 的模型与栏位对不上');
  assert(CATALOG.every(i=>i.look)&&CATALOG.filter(i=>i.slot==='watch').length===8);
  // Lacquers: one item per preset in src/hands.js, one of them free for everybody, the rest sold from 精良 to 史诗.
  const nails=CATALOG.filter(i=>i.slot==='nail'),presets=require('./src/hands.js');
  assert.deepStrictEqual(nails.map(i=>i.look.nail).sort(),Object.keys(presets.NAILS).filter(k=>k!=='none').sort());
  assert(nails.every(i=>/^#[0-9a-f]{6}$/.test(i.look.color)&&(i.source==='starter'||(i.source==='shop'&&i.rarity>=2&&i.rarity<=4))));
  assert.deepStrictEqual(M.shop.STARTERS,['deep_weave','nail_nude']);
  // The wardrobe opens on slots[0]; only the band is always worn.
  assert(SLOTS[0].id==='band'&&SLOTS.filter(s=>!s.optional).length===1&&!SLOTS.find(s=>s.id==='nail').wrist);
  const prices=CATALOG.filter(i=>i.price!=null).map(i=>i.price);
  assert(Math.min(...prices)<100&&Math.max(...prices)>=3000);
  for(const pool of [M.tasks.DAILY,M.tasks.WEEKLY]){
    assert(new Set(pool.map(t=>t.id)).size===pool.length);
    for(const t of pool)assert(validKey((pool===M.tasks.DAILY?'day.':'week.')+t.stat),t.id);
  }
  assert(M.tasks.DAILY.length>=16&&M.tasks.WEEKLY.length>=3);
  for(const r of [...M.signin.CYCLE,...M.tasks.CHESTS.map(c=>c.reward),...Object.values(M.tasks.CHEST_ITEMS).map(item=>({item}))])
    if(r.item)assert(ITEMS[r.item]);
  // Items that non-shop sources hand out today must be wearable.
  assert(ITEMS[M.signin.CYCLE[6].item].look&&ITEMS[M.signin.CYCLE[6].item].rarity===3);
  for(const p of M.ads.PLACEMENTS)assert(p.daily>0&&['rewarded','interstitial'].includes(p.type));
  assert.strictEqual(M.ads.PLACEMENTS.filter(p=>p.type==='interstitial').length,1);
  console.log('Achievements',ACHIEVEMENTS.length,'with',TOTAL_TIERS,'tiers; catalog',CATALOG.length,'items; tasks',M.tasks.DAILY.length,'+',M.tasks.WEEKLY.length);
}
function testCalendar(){
  const {dayOf,weekOf,nextDay}=M.calendar;
  const a=dayOf(clubTime(2026,2,28,23,59)),b=dayOf(clubTime(2026,2,29,0,1));
  assert.strictEqual(b-a,1);
  assert.strictEqual(dayOf(clubTime(2026,9,25,23))+1,dayOf(clubTime(2026,9,26,1)));
  const mon=dayOf(clubTime(2026,0,5)),sun=dayOf(clubTime(2026,0,11));
  assert(weekOf(mon)===weekOf(sun)&&weekOf(mon)===weekOf(mon-1)+1);
  assert.strictEqual(nextDay(clubTime(2026,0,5,13)),clubTime(2026,0,6));
}
function testProfile(){
  const c=clock(),box=store(c);
  let p=M.profile.createProfile(box.host,{normalize:o=>({n:o.n||0})});
  p.data.n=1;p.touch();p.data.n=2;p.touch();
  assert(box.saves===1&&box.data.n===1&&p.dirty);
  c.add(2000);p.touch();assert(box.saves===2&&box.data.n===2&&box.data.v===SAVE);
  p.data.n=3;p.flush();assert(box.saves===3&&box.data.n===3);
  assert.strictEqual(M.profile.createProfile(box.host,{normalize:o=>({n:o.n||0})}).data.n,3);
  box.data={v:99,n:5};
  assert.strictEqual(M.profile.createProfile(box.host,{normalize:o=>({n:o.n||0})}).data.n,0);
  // So does a save from before the hand type was stored and the achievements were re-laid.
  assert(SAVE===4&&createClub({now:c.now,load:()=>({v:3,coins:500,active:'sunset',achievements:{speed:{reached:12,claimed:12}}})}).coins===0);
  assert(createClub({now:c.now,load:()=>({v:SAVE,coins:500})}).coins===500);
  const preview=M.profile.createProfile({load:()=>{throw Error('no load');},save:()=>{throw Error('no save');}},{preview:true});
  preview.touch();preview.flush();
}
// Which goals each kind of swimmer reaches: easy strokes the first ones, mashing never more than
// the old top pace, the boost tempo in rhythm the next, and only a well-spent sprint the last.
function testPaceTiers(){
  const {ACHIEVEMENTS}=M.achievements,E=require('./tools/economy.cjs');
  const tiers=id=>ACHIEVEMENTS.find(a=>a.id===id).tiers.map(t=>t.goal);
  const reached=(goals,value)=>goals.filter(g=>value<=g).length;
  const report={},ladder={};
  for(const v of VENUES){
    // The lake has no wall to brake for, so its second lap, with a running start, is the fast one.
    const goals=M.stats.LENGTH_TIMES[v.id],seconds=v.loop?goals[2]*1.85:goals[1]+1;
    assert(goals.length===5&&goals[0]>=v.length&&goals.every((g,i)=>!i||g<goals[i-1]));
    // The ladder: two times once, then each of the next three once and often; the counts are 1000 m of lengths
    // (250 m for the top), more than a first visit holds.
    const a=ACHIEVEMENTS.find(x=>x.id==='fastest_'+v.id),n=Math.max(5,Math.round(1000/v.length/5)*5);
    assert.deepStrictEqual(a.tiers.map(t=>[t.order,t.goal,t.stat.split(/[.:]/)[1]]),
      [['min',goals[0],'fastest'],['min',goals[1],'fastest'],['max',n,'quick0'],['min',goals[3],'fastest'],['max',n,'quick1'],
        ['min',goals[4],'fastest'],['max',Math.max(3,Math.round(250/v.length)),'quick2']],v.id);
    assert(a.tiers.every(t=>t.order==='min'?t.unit==='s'&&/最快单[趟圈]用时$/.test(t.desc):t.unit===(v.loop?'圈':'趟')&&/不超过 [\d.]+ 秒的[趟圈]数$/.test(t.desc)));
    const mash=swimmer(steady(5/60,true),{venue:v.id,seconds}),boost=swimmer(steady(.52,true),{venue:v.id,seconds});
    const sprint=swimmer(racer(.4),{venue:v.id,seconds});
    const lengths=[mash,boost,sprint].map(m=>reached(goals,m.fastest));
    assert(lengths[0]>=1&&lengths[0]<=3&&lengths[1]===4&&lengths[2]===5,v.id+' lengths '+lengths+' '+[mash.fastest,boost.fastest,sprint.fastest]);
    // The last goal leaves a simulated sprinter 1.5–4% to spare.
    assert(sprint.fastest<goals[4]*.985&&sprint.fastest>goals[4]*.96,v.id+' margin '+sprint.fastest/goals[4]);
    report[v.id]=[mash.fastest,boost.fastest,sprint.fastest].map(x=>+x.toFixed(2));
    // Kept-up speed and stroke rate, [speed tier, rate tier]: mashed pulls, quick taps, steady cruise pulls, the
    // boost tempo, a sprint at the fastest even beat, and a sprint eased to last (just inside the sprint tempo).
    ladder[v.id]=[E.trial(v.id,steady(5/60,true)),E.trial(v.id,steady(.6)),E.trial(v.id,steady(.7,true)),E.trial(v.id,steady(.52,true)),
      E.trial(v.id,E.pacer(.35),150),E.trial(v.id,E.pacer(29/60),150)].map(m=>[m.speed,m.cadence]);
  }
  // How far each way of swimming gets in the end (a goal that adds up counts once that pace adds up at all):
  // mashing earns neither, cruising stops after 1.8 m/s and gets no rate; quick steady taps the 100-a-minute goals
  // and no speed; the boost tempo the 2.15 m/s and 112-a-minute goals. The 15 m pool is too short for any speed goal.
  for(const v of VENUES){
    const [mash,taps,cruise,boost,flat,paced]=ladder[v.id],room=v.id==='rain'?0:2;
    assert.deepStrictEqual([mash,taps,cruise],[[0,0],[0,2],[room,0]],v.id+' '+JSON.stringify(ladder[v.id]));
    assert.deepStrictEqual(boost,v.id==='rain'?[0,2]:[4,4],v.id+' boost '+boost);
    // Past that it is a sprint, and how far it goes is stamina: spending the tank at the fastest beat
    // stops at the sixth goals wherever it is swum.
    assert(flat[0]<=6&&flat[1]<=6&&paced[0]>=flat[0]&&paced[1]>=flat[1],v.id+' sprint '+flat+' '+paced);
  }
  // Eased to last, the sprint goes as far as the pool lets it: the seventh speed goal takes the 40 and 50 m
  // pools, the last the lake alone.
  assert.deepStrictEqual(VENUES.map(v=>ladder[v.id][5][0]),[6,0,6,7,8,7,8],JSON.stringify(ladder));
  assert(ladder.sunset[5][1]>=6&&ladder.sunset[5][1]<8&&ladder.aurora[5][1]===8&&ladder.station[5][1]===8);
  // The last two goals are close to what a full tank gives at the best tempo found.
  const best={swift:0,brisk:0};
  for(const frames of [27,28,29,30])for(const pull of [true,false]){
    const m=E.trial('aurora',E.pacer(frames/60,pull),150);
    best.swift=Math.max(best.swift,m.swift[2]);best.brisk=Math.max(best.brisk,m.brisk[2]);
  }
  for(const [id,top] of [['speed',best.swift],['cadence',best.brisk]]){
    const goals=tiers(id);
    assert(goals.length===8&&goals[7]<=top*.97&&goals[7]>=top*.9&&goals[6]>=top*.8,id+' '+goals.slice(6)+' of '+top);
  }
  // Unhurried and quick taps, then steady and uneven pulls, on the first pool.
  const goals=M.stats.LENGTH_TIMES.sunset;
  const row=[swimmer(steady(1),{seconds:27}),swimmer(steady(.8),{seconds:23}),swimmer(steady(.6),{seconds:20}),swimmer(steady(.7,true),{seconds:16}),swimmer((s,k)=>({gap:k%2?.36:.68,pull:true}),{seconds:16})];
  assert.deepStrictEqual(row.map(m=>reached(goals,m.fastest)),[1,1,2,3,3]);
  console.log('Fastest lengths, mash / boost / sprint',report);
  console.log('Kept-up speed and rate tiers, mash / taps / cruise / boost / flat sprint / paced sprint',ladder,'full tank',best);
}
function testStats(){
  const state=M.stats.normalize({}),st=M.stats.createStats(state);
  st.apply('enter',{},{venue:'sunset'});
  const brisk=()=>[0,1,2].map(i=>st.get('all','brisk'+i)),swift=()=>[0,1,2].map(i=>+st.get('all','swift'+i).toFixed(2));
  const strokes=(n,interval,extra={})=>{for(let i=0;i<n;i++)st.apply('stroke',{alternating:true,interval,chain:i+1,...extra},{venue:'sunset'});};
  // Stroke rate is the run of even strokes at a rate or above, not a moment: 75 a minute is no brisk rate.
  strokes(6,.8);
  assert.deepStrictEqual(brisk(),[0,0,0]);assert(st.get('day','chain','sunset')===6);
  strokes(5,.58);strokes(4,.5);
  assert.deepStrictEqual(brisk(),[8,4,0]);
  // A stroke out of turn, a rushed beat, an uneven one or a winded swimmer each start the run over.
  st.apply('stroke',{alternating:false,interval:3,chain:1},{venue:'sunset'});
  for(let i=0;i<8;i++)st.apply('stroke',{alternating:true,interval:.4,chain:i+1,rushed:i%3===2},{venue:'sunset'});
  assert.deepStrictEqual(brisk(),[8,4,2]);
  strokes(4,.4);st.apply('stroke',{alternating:true,interval:.47,chain:5},{venue:'sunset'});strokes(3,.47);
  assert.deepStrictEqual(brisk(),[8,6,6]);
  strokes(6,.47,{winded:true});
  assert.deepStrictEqual(brisk(),[8,6,6]);
  strokes(7,.47);
  assert.deepStrictEqual(brisk(),[8,7,7]);assert(st.get('session','brisk2')===7&&st.get('all','brisk2','sunset')===7);
  // Every stroke that counted is also added up, per rate.
  assert.deepStrictEqual([0,1,2].map(i=>st.get('all','pulse'+i)),[28,24,20]);
  // Speed is the metres swum in one go while the mean of the last two seconds stays at a pace or above.
  const swim=(seconds,mps)=>{for(let i=0;i<seconds*60;i++){st.apply('time',{dt:1/60,moving:true},{venue:'sunset'});st.apply('speed',{mps,dt:1/60},{venue:'sunset'});}};
  swim(1.5,3);assert.deepStrictEqual(swift(),[0,0,0]);assert(st.get('all','speed')===3);
  // The stretch starts with the two seconds that brought the mean up, and ends when the mean drops.
  swim(1.5,3);assert.deepStrictEqual(swift(),[9,9,9]);
  swim(2,2.2);assert.deepStrictEqual(swift(),[13.4,13.4,12.3]);
  swim(3,1.9);assert.deepStrictEqual(swift(),[19.1,14.03,12.3]);
  // A turn (no speed samples for a while) ends it too.
  for(let i=0;i<120;i++)st.apply('time',{dt:1/60,moving:true},{venue:'sunset'});
  swim(3,1.9);assert.deepStrictEqual(swift(),[19.1,14.03,12.3]);
  swim(8,1.9);assert.deepStrictEqual(swift(),[20.9,14.03,12.3]);
  // So are the metres: 19.1 m of the first stretch and 20.9 of the second at 1.8 m/s or more.
  assert.deepStrictEqual([0,1,2].map(i=>+st.get('all','fleet'+i).toFixed(2)),[40,14.03,12.3]);
  st.apply('length',{seconds:22},{venue:'sunset'});st.apply('length',{seconds:25},{venue:'sunset'});
  st.apply('length',{seconds:0},{venue:'sunset'});
  assert(st.get('all','fastest','sunset')===22&&st.get('all','fastest','rain')===undefined);
  assert(st.get('session','lengths')===3&&st.get('all','sessionLengths')===3);
  st.apply('enter',{},{venue:'aurora'});st.apply('length',{seconds:70},{venue:'aurora'});
  assert(st.get('all','laps','aurora')===1&&st.get('all','laps')===1&&st.get('session','lengths')===1&&st.get('all','sessionLengths')===3);
  st.apply('distance',{meters:30},{venue:'aurora',night:true});
  assert(st.get('all','nightMeters')===30&&st.get('week','meters','aurora')===30);
  st.resetDay();assert(st.get('day','meters')===0&&st.get('week','meters')===30);
  assert(st.take().includes('all.meters:aurora')&&!st.take().length);
}
function testLevel(){
  const {levelOf,START,MAX,need}=M.level;
  for(let l=1;l<MAX;l++){assert.strictEqual(levelOf(START[l-1]),l);assert.strictEqual(levelOf(START[l]-.5),l);assert(need(l+1)>need(l)||l+1===MAX);}
  assert.strictEqual(levelOf(1e9),MAX);
  // Venues open at levels 2, 4, 6, 9 and 12. Swimming alone, even at a steady 2.24 m/s cruise, half an hour
  // does not reach level 6 (two new venues at most); at an easy 1.25 m/s the second venue is there within
  // three minutes and the last after some 21 km.
  assert(START[1]/1.25<180&&START[5]/2.24>1800&&START[11]>20000&&START[11]<25000);
  // A level's own reward is small change next to the mileage that earned it (5 m a coin).
  for(let l=2;l<MAX;l++)assert(M.level.rewardOf(l).coins<=need(l-1)/5);
  const state=M.level.normalize({}),lv=M.level.createLevel(state);
  assert(!lv.unlocked('rain'));
  assert.deepStrictEqual(lv.add(START[3]),[2,3,4]);
  assert(lv.unlocked('baths')&&!lv.unlocked('station'));
  const got=lv.claim();
  assert.deepStrictEqual(got.map(c=>c.level),[2,3,4]);
  assert(got[1].reward.tickets===2&&!lv.claim().length&&lv.claimable()===0);
}
function testShop(){
  const state=M.shop.normalize({owned:{corona:1,sea_glass:1,nope:1},equipped:{band:'sea_glass',watch:'corona'}});
  const shop=M.shop.createShop(state);
  assert(shop.owns('deep_weave')&&shop.owns('corona')&&shop.owns('sea_glass'));
  assert.deepStrictEqual(state.equipped,{band:'sea_glass'});
  assert(shop.priceOf('coral_cord')===60&&shop.priceOf('corona')===null&&shop.priceOf('sea_glass')===null);
  assert(!shop.equip('aurora_trail')&&shop.equip('corona')&&shop.worn('band').look.model==='corona');
  assert.strictEqual(shop.worn('band','aurora_trail').look.model,'aurora_trail');
  assert(shop.worn('watch')===null&&shop.worn('watch','rain_dial').look.model==='rain_dial'&&shop.worn('band','rain_dial').look.model==='corona');
  assert(!shop.grant('corona')&&shop.grant('lighthouse')&&shop.grant('jade_ring'));
  assert(shop.owned()===5&&shop.rare()===2&&shop.complete('band')===5);
  // Nails: an optional slot outside the wrist collection.
  const bare=M.shop.normalize({owned:{nail_red:1,nail_green:1},equipped:{nail:'nail_pearl'}}),polish=M.shop.createShop(bare);
  assert(polish.owns('nail_nude')&&polish.owns('nail_red')&&!polish.owns('nail_pearl')&&polish.worn('nail')===null);
  assert.deepStrictEqual(bare.equipped,{band:'deep_weave'});
  assert(!polish.equip('nail_pearl')&&polish.equip('nail_red')&&polish.worn('nail').look.nail==='red');
  assert(polish.worn('nail','nail_pearl').look.nail==='pearl'&&polish.worn('band','nail_pearl').look.model==='deep_weave');
  assert(polish.owned()===1&&polish.rare()===0&&polish.complete('nail')===3&&polish.priceOf('nail_nude')===null&&polish.priceOf('nail_pearl')>0);
  assert(polish.unequip('nail')&&polish.worn('nail')===null&&!polish.unequip('nail')&&!polish.unequip('band')&&!polish.unequip('watch')&&!polish.unequip('nope'));
}
async function testSwimmer(){
  // The hand and the lacquer are saved with the profile; the platform reads club.hand and club.ledger.
  const c=clock(),box=store(c,{showAd:()=>true});
  let club=createClub(box.host);
  assert(club.hand===''&&club.ledger.hand==='male'&&club.ledger.nail==='none'&&club.hands().length===2&&club.hands().every(h=>!h.selected));
  assert(!club.setHand('nope')&&!club.setHand('')&&!club.setHand('f')&&!club.setHand('constructor')&&club.hand==='');
  // Only the first pick dresses the hand: the female hand starts with the free nude lacquer.
  assert(club.setHand('female')&&club.hand==='female'&&club.ledger.hand==='female'&&club.ledger.nail==='nude');
  assert(box.data.hand==='female'&&box.data.shop.equipped.nail==='nail_nude'&&club.hands().find(h=>h.selected).id==='female');
  assert(club.unequip('nail')&&club.ledger.nail==='none'&&!box.data.shop.equipped.nail&&!club.unequip('nail')&&!club.unequip('band'));
  assert(club.setHand('male')&&club.setHand('female')&&club.ledger.nail==='none');
  assert(createClub(store(c).host).setHand('male')&&(()=>{const m=createClub(store(c).host);m.setHand('male');return m.ledger.nail;})()==='none');
  // Lacquers are bought, worn and tried on like any item, on either hand, and stay out of the wrist collection.
  box.data={v:SAVE,coins:3000,hand:'male',stats:SEASONED,shop:{owned:{nail_red:1,nail_pearl:1},equipped:{nail:'nail_red'}}};
  club=createClub(box.host);
  assert(club.hand==='male'&&club.ledger.hand==='male'&&club.ledger.nail==='red'&&club.read('shop.owned')===1&&club.read('shop.rare')===0);
  assert(!club.buy('nail_red')&&!club.buy('nail_nude')&&club.buy('nail_green')&&club.coins===3000-M.shop.ITEMS.nail_green.price&&club.equip('nail_green')&&club.ledger.nail==='green');
  assert(club.read('shop.owned')===1&&club.read('shop.rare')===0&&club.read('all.buys')===1&&club.read('all.equips')===1);
  assert(club.shop().slots.find(s=>s.id==='nail').equipped==='nail_green'&&club.shop().items.find(i=>i.id==='nail_green').look.nail==='green');
  assert((await club.watch('try_on',{item:'nail_green'})).reason==='invalid'&&(await club.watch('try_on',{item:'nail_tea'})).ok);
  assert(club.ledger.nail==='tea'&&club.ledger.band==='deep_weave'&&club.ledger.watch===''&&club.admit('sunset'));
  club.track('stroke');club.leave();assert(club.ledger.nail==='green');
  const again=createClub(box.host);
  assert(again.hand==='male'&&again.ledger.nail==='green'&&views(again)===views(club));
  // 腕饰模型款：买了能戴，左腕手环、右腕手表各走各的；手表能摘，手环不能。
  const purse=again.coins;
  assert(again.buy('jade_ring')&&again.buy('rain_dial')&&again.coins===purse-180-1000);
  assert(again.equip('jade_ring')&&again.equip('rain_dial')&&again.ledger.band==='jade_ring'&&again.ledger.watch==='rain_dial');
  assert.deepStrictEqual([createClub(box.host).ledger.band,createClub(box.host).ledger.watch],['jade_ring','rain_dial']);
  assert(again.unequip('watch')&&again.ledger.watch===''&&!again.unequip('band')&&again.ledger.band==='jade_ring');
  assert(again.equip('deep_weave')&&again.ledger.band==='deep_weave'&&createClub(box.host).ledger.watch==='');
  // A damaged save falls back to "not picked" and bare nails.
  for(const hand of ['f','constructor',7,null,{}])assert.strictEqual(createClub({load:()=>({...box.data,hand})}).hand,'');
  assert.strictEqual(createClub({load:()=>({...box.data,shop:{owned:{nail_red:1},equipped:{nail:'coral_cord'}}})}).ledger.nail,'none');
  // A preview keeps its choice in memory only.
  const saves=box.saves,preview=createClub(box.host,'sunset');
  assert(preview.hand===''&&preview.setHand('female')&&preview.ledger.nail==='nude'&&box.saves===saves);
}
// Setting the device clock back does not bring the day's ad counts, sign-in or tickets back.
async function testClockBack(){
  const c=clock(),box={data:null};
  const host={now:c.now,load:()=>box.data,save:v=>{box.data=JSON.parse(JSON.stringify(v));},showAd:()=>true};
  let club=createClub(host);
  const day=club.today;
  assert(club.signIn()&&club.admit('sunset'));club.track('distance',{meters:60});club.leave();club.dismiss();
  assert(club.admit('sunset'));club.track('distance',{meters:60});club.leave();club.dismiss();
  const cap=M.ads.PLACEMENT.tickets.daily;
  for(let i=0;i<cap;i++){while(club.tickets>0){club.admit('sunset');club.track('stroke');club.leave();club.dismiss();}assert((await club.watch('tickets')).ok,'tickets '+i);}
  while(club.tickets>0){club.admit('sunset');club.track('stroke');club.leave();club.dismiss();}
  assert(club.offer('tickets')==='cap'&&club.tickets===0&&!club.signin().canSign);
  // Two days back, in the same run and after a restart: still the day it was.
  c.add(-2*86400000);
  assert(club.today===day&&club.offer('tickets')==='cap'&&club.tickets===0&&!club.signin().canSign);
  club.flush();club=createClub(host);
  assert(club.today===day&&club.offer('tickets')==='cap'&&club.tickets===0&&!club.signin().canSign&&!club.signIn());
  // Time moving on past that day rolls it as usual.
  c.add(3*86400000);
  assert(club.today===day+1&&club.tickets===require('./src/meta/index.js').TICKET_CAP&&club.signin().canSign&&!club.offer('tickets'));
}
function testAds(){
  const state=M.ads.normalize({}),ads=M.ads.createAds(state),t=1e12,chest=M.ads.PLACEMENT.free_chest,cd=chest.cooldown*1000;
  assert.strictEqual(ads.check('nope',t),'unknown');
  assert.strictEqual(ads.check('free_chest',t),null);
  ads.record('free_chest',t);
  assert(ads.check('free_chest',t+cd-1000)==='cooldown'&&ads.wait('free_chest',t+5000)===chest.cooldown-5&&!ads.check('free_chest',t+cd));
  for(let i=1;i<chest.daily;i++)ads.record('free_chest',t+i*(cd+1000));
  assert.strictEqual(ads.check('free_chest',t+1e9),'cap');
  ads.rollDay();assert(!ads.check('free_chest',t+1e9));
  // A clock set back does not stretch a cooldown beyond its length.
  assert(ads.wait('free_chest',t-9e9)===chest.cooldown);
  // Only rewarded ads count towards VIP.
  assert(!ads.record('leave_break',t)&&state.rewarded===chest.daily);
  for(let i=chest.daily;i<M.ads.VIP_ADS-1;i++)ads.record('tickets',t);
  assert(!ads.vip&&ads.record('tickets',t)&&ads.vip);
}
function testTaskDraw(){
  const make=()=>{
    const state=M.tasks.normalize({}),stats={};
    return {state,stats,tasks:M.tasks.createTasks(state,{read:k=>stats[k]||0,unlocked:()=>['sunset','rain'],shopOpen:()=>true,level:()=>2})};
  };
  const a=make(),b=make(),days=new Set();
  for(let day=20000;day<20010;day++){
    a.tasks.rollDay(day);b.tasks.rollDay(day);
    assert.deepStrictEqual(a.state.daily,b.state.daily);
    assert.strictEqual(a.state.daily.length,4);
    assert.strictEqual(new Set(a.state.daily.map(t=>M.tasks.DAILY.find(d=>d.id===t.id).stat)).size,4);
    for(const t of a.state.daily)assert(!t.venue||['sunset','rain'].includes(t.venue));
    days.add(a.state.daily.map(t=>t.id).join());
  }
  assert(days.size>=8);
  a.tasks.rollWeek(2900);assert.strictEqual(a.state.weekly.length,3);
  // Summed tasks count from assignment; finished tasks claim once and fill the chests.
  assert(![...days].some(d=>d.includes('chain_40')));
  const t=a.state.daily[0],def=M.tasks.DAILY.find(d=>d.id===t.id),key='day.'+def.stat+(t.venue?':'+t.venue:'');
  a.stats[key]=def.goal;
  assert.deepStrictEqual(a.tasks.refresh().map(x=>x.slot),[0]);
  assert(!a.tasks.swap(0));
  const c=a.tasks.claim('daily',0);
  assert(c.reward.coins>0&&a.state.activity===25&&c.chests.join()==='20');
  assert(!a.tasks.claim('daily',0)&&a.tasks.claimChest(20).coins===M.tasks.CHESTS[0].reward.coins&&!a.tasks.claimChest(20)&&!a.tasks.claimChest(40));
  const before=a.state.daily[1].id;
  assert(a.tasks.swap(1)&&a.state.daily[1].id!==before&&a.state.swaps===1);
}
function testSignin(){
  const state=M.signin.normalize({}),g=M.signin.createSignin(state);
  const days=[];
  for(let d=100;d<108;d++){days.push(g.sign(d).day);assert(!g.sign(d));}
  assert.deepStrictEqual(days,[1,2,3,4,5,6,7,1]);
  assert.strictEqual(g.sign(110).day,2);
  assert(state.total===9&&state.streak===1&&state.best===8);
  assert(g.status(110).signed&&g.status(111).canSign&&g.status(111).day===3&&g.status(113).day===3);
}
async function testClubFlow(){
  const c=clock(),box=store(c);
  let show;box.host.showAd=(id,type)=>show(id,type);
  let club=createClub(box.host);
  assert.strictEqual(club.tickets,3);
  const a=visit(club);
  // A new save opens on the swimmer screen and nothing behind it answers until a hand is picked.
  assert(a.view.panel==='swimmer'&&a.layer('panel').d.first&&club.hand==='');
  a.press('venue','rain');a.press('join','sunset');a.press('close');
  assert(a.view.panel==='swimmer'&&!club.active&&club.tickets===3&&a.s.venue===BAY);
  a.press('pick','male');a.press('confirm-swimmer','male');
  assert(club.hand==='male'&&a.view.panel===''&&a.view.base==='lobby');
  for(const i of [1,2,4,5,3,0])a.press('venue',VENUES[i].id);
  const strip=a.layer('base').d.venues.map(v=>v.id);
  assert.deepStrictEqual(strip,['sunset','rain','baths','reef','station','aurora','canyon']);
  for(const step of [1,-1]){
    for(let i=1;i<=strip.length;i++){
      a.app.pointer('down',.5,.45,1);a.app.pointer('up',.5-.2*step,.45,1);
      assert.equal(a.s.venue.id,strip[(i*step+strip.length)%strip.length]);
    }
  }
  assert(club.tickets===3&&a.s.venue===BAY&&a.s.stage==='gallery');
  a.press('join','sunset');assert(a.view.base==='hud'&&a.s.stage==='swim');
  a.advance(261,true);a.press('pause');
  const distance=a.s.distance;
  a.advance(90,true);
  assert(distance>0&&distance===a.s.distance&&club.tickets===2&&club.active==='sunset'&&a.view.panel==='pause');
  // Reopening the page with a visit under way lands on the pause panel; going on takes no ticket.
  club=createClub(box.host);
  const b=visit(club);
  assert(b.view.panel==='pause'&&b.s.stage==='paused'&&b.s.venue===BAY&&b.layer('panel').d.distance===Math.floor(club.session().meters));
  b.press('resume');assert(club.tickets===2&&b.s.stage==='swim'&&b.view.panel==='');
  b.advance(349,true);assert(b.s.chain>=8);
  b.s.portrait=true;const value=b.s.distance;
  b.advance(90,true);b.press('pause');assert(b.s.distance===value&&b.s.stage==='swim');b.s.portrait=false;
  // Leaving asks first, then settles: the coins shown are the ones the swim already paid.
  b.press('pause');b.press('leave');
  assert(b.view.pop==='renderConfirm'&&club.active==='sunset');
  b.press('cancel');assert(!b.view.panel&&b.s.stage==='swim'&&club.active==='sunset');
  b.press('pause');b.press('leave');b.press('leave-now');
  const settled=b.layer('panel').d;
  assert(b.view.panel==='result'&&b.view.base==='lobby'&&b.s.stage==='gallery'&&!club.active);
  assert(settled.distance===Math.floor(club.read('all.meters'))&&settled.coins===club.coins&&settled.coins===Math.floor(club.read('all.meters')/COIN+1e-7));
  assert(settled.xp===settled.distance&&settled.topSpeed>1&&!!settled.sponsor===(settled.distance>=10)&&settled.venue.id==='sunset');
  b.press('join','sunset');assert(!club.active,'the settlement has to be taken first');
  b.press('claim-result');b.ok();
  assert(b.view.panel===''&&club.read('all.meters')>5&&club.read('all.visits:sunset')===1);
  b.press('venue','rain');assert.strictEqual(b.layer('base').d.venues[1].state,'trial');
  assert(b.layer('base').d.chest&&b.layer('base').d.boost&&!club.offer('free_chest')&&!club.offer('venue_trial',{venue:'rain'}));
  b.press('venue','sunset');assert(club.admit('sunset'));club.track('stroke');club.leave();club.dismiss();b.app.refresh();
  // Locked venues neither take a ticket nor open without the trial ad.
  b.press('venue','rain');assert.strictEqual(club.entry('rain'),'locked');
  assert.strictEqual(b.layer('base').d.venues[1].state,'trial');
  show=()=>false;b.press('trial','rain');await new Promise(r=>setImmediate(r));
  assert(b.view.base==='lobby'&&club.tickets===1&&!club.active&&!club.busy&&b.ui.toasts.pop().tone==='warn');
  b.press('venue','sunset');
  b.press('join','sunset');b.stroke(.2);b.exit();
  // Out of tickets: the entry offers the ad top-up and does not admit.
  b.press('join','sunset');assert.strictEqual(b.view.pop,'renderTopup');
  assert(!club.tickets&&!club.active&&!club.admit('sunset'));
  b.press('cancel');
  for(const failed of [()=>false,()=>undefined,()=>Promise.reject(Error('no fill')),()=>'true']){
    show=failed;const r=await club.watch('tickets');
    assert(!r.ok&&club.tickets===0&&club.wallet().vipAds===0);
  }
  let resolve;
  show=()=>new Promise(done=>{resolve=done;});
  const pending=club.watch('tickets');
  assert(club.busy&&(await club.watch('free_chest')).reason==='busy'&&!club.admit('sunset'));
  resolve(true);resolve(true);assert((await pending).ok);
  assert(club.tickets===3&&club.wallet().vipAds===1&&!club.busy);
  // Fifteen completed rewarded ads grant the honorary milestone (+200 coins, +3 tickets once),
  // while keeping normal ticket economy, voluntary rewarded ads, and interstitials intact.
  show=()=>true;
  while(!club.vip){
    const id=['tickets','free_chest'].find(p=>!club.offer(p));
    if(id)assert((await club.watch(id)).ok);
    else c.add(club.offer('free_chest')==='cooldown'?M.ads.PLACEMENT.free_chest.cooldown*1000+1000:86400000);
  }
  assert(club.wallet().vipAds===15&&club.notices.some(n=>n.type==='vip'));
  club=createClub(box.host);
  assert(club.vip&&!club.freeEntry&&!club.wallet().freeEntry&&club.offer('tickets')!=='vip');
  assert(!club.notices.some(n=>n.type==='free'));
  // Milestone keeps voluntary rewarded placements and normal ticket/interstitial rules.
  c.add(86400000);
  const coins=club.coins;
  assert((await club.watch('free_chest')).ok&&club.coins>coins&&club.wallet().vipAds===15);
  const tBefore=club.tickets;
  assert(club.admit('sunset')&&club.tickets===tBefore-1);
  club.track('time',{dt:200,moving:true});assert(club.leave().interstitial&&club.offer('leave_break')===null);
  assert(!club.track('buy')&&!club.read('all.buys'));
  // A seeded save unlocks every venue; normal ticket consumption applies.
  club.flush();box.data.level.xp=M.level.START[11];box.data.tickets=VENUES.length;
  club=createClub(box.host);
  for(const v of VENUES){
    // Back in the lobby the pending level rewards are paid with one pop-up.
    const level=club.level().claimable,t=visit(club);
    assert.strictEqual(t.view.pop,level?'renderReward':'');
    t.ok();assert(!club.level().claimable);
    const tickets=club.tickets;
    t.press('venue',v.id);t.press('join',v.id);assert(t.s.venue===v&&club.active===v.id);
    if(v===GARDEN){
      t.advance(210,true);t.advance(150);
      assert(t.s.stillness>.64&&club.read('all.float:rain')>0);
    }
    if(v.id==='reef'){
      t.app.pointer('down',.3,.38,4);t.advance(124);t.app.pointer('up',.3,.38,4);
      assert(t.s.y<-.9&&t.s.seen.includes('turtle'));
    }
    if(v.id==='station'){
      // The lights follow a passive glide. Extra hand pulls now end it.
      for(let n=0;n<60&&t.s.mode!=='turn';n++)t.advance(44,true);
      t.advance(245);
    }else t.advance(Math.ceil(60*(v.length/1.8+7)),true);
    assert(t.s.distance>=v.length&&t.s.lengths>=1);
    if(v.loop)assert(!t.s.turn&&t.s.heading===1&&club.read('all.laps:'+v.id)===1);
    assert(club.read('all.notes:'+v.id)>=1,'Missing scene '+v.id);
    assert(club.read('all.fastest:'+v.id)>0);
    assert.strictEqual(club.tickets,tickets-1);
    t.exit();assert(!club.active);
  }
  assert(club.read('meta.venues')===VENUES.length&&club.read('meta.notes')===VENUES.length);
  assert(club.read('all.streak')>30&&club.read('all.seconds')>120&&club.read('all.turns')>=5&&club.read('all.breaths')>10);
  assert(club.read('all.swift0')>10&&club.read('all.brisk0')<=1&&club.read('all.speed')>1&&club.read('all.strokes')>50);
  const list=club.achievements(),venues=list.find(x=>x.id==='venues');
  // The first venue is where everybody starts: the goals count from the second.
  assert(venues.tier===VENUES.length-1&&venues.claimable===venues.tier&&venues.done);
  // Claimed rewards plus mileage coins minus purchases is the whole balance change.
  const before=club.coins,claimed=[];
  // Claimed experience can level up and unlock the level achievement in turn.
  while(club.badges().achievements)claimed.push(...club.claimAchievements());
  const paid=claimed.reduce((n,x)=>n+x.reward.coins,0);
  assert(claimed.length>5&&club.coins===before+paid);
  assert(!club.buy('nope')&&!club.buy('corona')&&!club.buy('sea_glass'));
  const cash=club.coins;
  assert(club.buy('coral_cord')&&club.coins===cash-60&&!club.buy('coral_cord'));
  assert(club.equip('coral_cord')&&club.ledger.band==='coral_cord');
  assert(club.equip('deep_weave')&&club.equip('coral_cord')&&club.coins===cash-60);
  assert(!club.equip('jade_ring'));
  assert.strictEqual(createClub(box.host).ledger.band,'coral_cord');
  assert(!createClub({now:c.now}).buy('coral_cord'));
  // Previews neither read nor write the save and may enter any venue.
  const saved=JSON.stringify(box.data);
  const demo=visit(createClub(box.host,'canyon'));
  demo.advance(250,true);assert(demo.s.distance>0&&demo.s.canyon&&JSON.stringify(box.data)===saved);
  // Continuous swimming breaks after more than three seconds at rest.
  const st=createClub({now:c.now});
  st.admit('sunset');
  for(let i=0;i<6;i++){st.track('distance',{venue:'sunset',meters:5});st.track('time',{venue:'sunset',dt:10,moving:true});st.track('time',{venue:'sunset',dt:4,moving:false});}
  st.track('distance',{venue:'rain',meters:500});
  assert(st.read('all.streak')===10&&st.read('all.seconds')===60&&st.continuous===0&&st.read('all.meters')===30&&st.coins===30/COIN);
  const ach=Object.fromEntries(st.achievements().map(x=>[x.id,x]));
  // Thirty metres and a minute in the water are not achievements yet.
  assert(ach.distance.tier===0&&ach.seconds.tier===0&&ach.streak.tier===0&&ach.distance.goal===100&&ach.distance.value===30);
  console.log('Club flow: entry, resume, tickets, ad isolation, VIP, seven venues, claims, shop, preview and interruptions verified');
}
// New accounts played by simulated swimmers (tools/economy.cjs): achievements are long goals, not a welcome gift.
async function testEconomy(){
  const E=require('./tools/economy.cjs');
  // A novice's first length, tapped slowly, unevenly, mashed, or mashed with full pulls: three banners at
  // most (the water moment, the timed length, one kept-up pace), worth no more than 150 m of mileage coins.
  // Whoever arrives able to sprint gets no more than that either: one tier of speed, one of rate, two of the timed length.
  for(const kind of ['casual','skilled','expert']){
    const f=E.firstLength(kind,1);
    assert(f.banners<=3&&f.list.filter(x=>/^(speed|cadence) /.test(x)).every(x=>/ 0→1$/.test(x))&&f.coins<=25,JSON.stringify(f));
    assert(f.list.filter(x=>/^fastest_/.test(x)).every(x=>/ 0→[12]$/.test(x)),JSON.stringify(f.list));
  }
  // A whole first visit leaves the best sprinter on the second tier of the timed lengths: the third is 40 of them.
  const first=await E.session('expert',{minutes:6});
  assert(first.visits===1&&first.reached.fastest_sunset===2,JSON.stringify(first.reached));
  const firsts=[];
  for(const kind of E.NOVICES)for(const seed of [1,2,3]){
    const f=E.firstLength(kind,seed);
    firsts.push(f.kind+' '+f.banners+'/'+f.coins);
    assert(f.banners<=3&&f.tiers<=4&&f.coins<=25,JSON.stringify(f));
    // Of speed and stroke rate a novice gets the lowest tier at most.
    assert(f.list.filter(x=>/^(speed|cadence) /.test(x)).every(x=>/ 0→1$/.test(x)),JSON.stringify(f.list));
  }
  // The first half hour, five visits of five minutes with everything claimed in between. Without ads nobody
  // opens more than three new venues (level 6 is the fourth) or can pay for an epic item (2400 and up).
  const epic=Math.min(...M.shop.CATALOG.filter(i=>i.rarity===4&&i.price!=null).map(i=>i.price));
  const rows=[];
  for(const kind of ['slow','casual','skilled','expert']){
    const r=await E.session(kind);
    rows.push(r);
    assert(r.visits===5&&r.level>=3&&r.level<=5&&r.venues<=4&&r.coins>=350&&r.coins<=1000&&r.coins<epic,JSON.stringify(r));
    // The swimming itself and the day's tasks pay most of it.
    assert(r.from.achievements<=r.coins*.45,JSON.stringify(r.from));
  }
  const [slow,casual,,expert]=rows,tier=(r,id)=>r.reached[id]||0;
  assert(tier(slow,'speed')===0&&tier(slow,'cadence')===0&&tier(casual,'speed')===2&&tier(casual,'cadence')===0);
  assert(slow.coins<casual.coins&&casual.coins<expert.coins&&slow.tiers<=30&&expert.tiers<=70,JSON.stringify(rows.map(r=>[r.coins,r.tiers])));
  // A swimmer who arrives with the rhythm has one tier of each after the first visit and is in the middle of the
  // ladders after five: the totals take lengths, not skill.
  assert(expert.steps[0]==='sunset 1/1'&&tier(expert,'speed')>=3&&tier(expert,'speed')<=5&&tier(expert,'cadence')>=3&&tier(expert,'cadence')<=5,expert.steps.join());
  // Ads are the fast lane. Taking the lobby and settlement bonuses pays about three times the coins and
  // no experience: no level skipped, no venue opened. A minute in the water is what an unhurried swimmer's mileage
  // pays without ads; one ad is worth at least four of them on average, and this route takes at most 20.
  const minute=casual.from.mileage/casual.minutesInWater,watched=[];
  for(const base of rows){
    const ads=await E.session(base.kind,{ads:true});
    watched.push(ads);
    assert(ads.coins>=base.coins*2.3&&ads.coins<=base.coins*5.0&&ads.coins<3500,base.kind+' '+base.coins+' → '+ads.coins);
    assert(ads.xp===base.xp&&ads.level===base.level&&ads.venues===base.venues,JSON.stringify(ads));
    assert(ads.adCount<=30&&ads.from.ads/ads.adCount>=4*minute,base.kind+' '+ads.adCount+' ads, '+ads.perAd+' each');
    // The bonus lasts across short swims. A single kilometre has a fixed ceiling.
    assert(ads.watched.swim_sponsor===5&&ads.watched.swim_boost>=1&&ads.watched.swim_boost<=4&&ads.watched.signin_double===1,JSON.stringify(ads.watched));
    assert(ads.by.swim_boost<=ads.watched.swim_boost*100);
  }
  // What each placement pays, against that minute: the chest ten or more, a doubled visit as much as the visit
  // (five minutes of it, boosted or not), a doubled claim never less than the 20-coin floor.
  const P=M.ads.PLACEMENT;
  assert(P.free_chest.reward.coins[0]>=10*minute&&P.free_chest.cooldown>=15&&P.free_chest.cooldown<=60&&P.free_chest.daily>=6&&P.free_chest.daily<=8);
  assert(P.swim_sponsor.reward.cap>=20*minute&&P.swim_sponsor.daily>=10&&P.swim_boost.reward.boost===2&&P.swim_boost.daily>=5);
  assert(P.task_double.reward.min>=5&&P.achievement_double.reward.min>=5);
  // Keep the swim offers bounded separately from rewards that require a booking,
  // an outstanding expense or a completed service goal.
  const operating=['booking_sponsor','opening_gift','service_goal','wish_fund','build_fund','voyage','shop_gap'];
  assert(M.ads.PLACEMENTS.every(p=>p.daily>=1&&p.daily<=12));
  assert(M.ads.PLACEMENTS.filter(p=>p.type==='rewarded'&&!operating.includes(p.id)).reduce((n,p)=>n+p.daily,0)<=74);
  assert.deepEqual(operating.map(id=>P[id].daily),[10,1,8,5,8,2,8]);
  // Two days of 25 minutes: with ads the cheapest epic item is in reach, without them not half of it.
  const [plain2,ads2]=[await E.week('casual',{days:2}),await E.week('casual',{days:2,ads:true})];
  assert(plain2.total<epic*.5&&ads2.total>=epic&&ads2.rows[1].coins>=plain2.rows[1].coins*2.5&&ads2.rows[1].coins<=plain2.rows[1].coins*4.5,
    JSON.stringify([plain2.rows,ads2.rows]));
  console.log('First length, banners/coins',firsts.join(', '));
  console.log('First half hour, coins / xp / level / tiers',Object.fromEntries([...rows,...watched].map(r=>[r.kind+(r.ads?'+ads':''),[r.coins,r.xp,r.level,r.tiers].join(' / ')])));
  console.log('Two days, casual: coins a day without / with ads',plain2.rows.map(r=>r.coins),ads2.rows.map(r=>r.coins));
}
async function testSettlement(){
  const calls=[],c=clock();
  let complete=false;
  const host={now:c.now,showAd:(id,type)=>{calls.push(id+':'+type);return complete;}};
  const walk=(club,meters,seconds=15)=>{
    assert(club.admit('sunset'));club.track('distance',{meters});club.track('time',{dt:seconds,moving:true});return club.leave();
  };
  const club=createClub(host);
  // A short but real swim qualifies for the sponsor floor. No race can claim this award.
  assert(!walk(club,9.9).sponsor&&(await club.watch('swim_sponsor')).reason==='none');
  assert.strictEqual(walk(club,10.1).sponsor,40);
  assert.strictEqual(club.offer('race_sponsor'),'none');
  const before=club.coins;
  assert(!(await club.watch('swim_sponsor')).ok&&club.coins===before);
  complete=true;
  const request=club.watch('swim_sponsor');
  assert(!club.admit('sunset')&&(await club.watch('swim_sponsor')).reason==='busy');
  assert((await request).ok&&club.coins===before+40&&(await club.watch('swim_sponsor')).reason==='none');
  assert.deepStrictEqual(calls,['swim_sponsor:rewarded','swim_sponsor:rewarded']);
  assert.strictEqual(club.tickets,1);
  c.add(86400000);
  const cap=M.ads.PLACEMENT.swim_sponsor.reward.cap;
  assert(cap>=200&&walk(club,600).sponsor===60);
  club.dismiss();assert((await club.watch('swim_sponsor')).reason==='none');
  assert.strictEqual(walk(club,cap*COIN+500).sponsor,cap);club.dismiss();
  // A kilometre can span as many visits as needed. Crossing the end of the benefit
  // inside a single simulation sample must only double the metres that qualified.
  c.add(86400000);
  assert(!club.boostLeft&&(await club.watch('swim_boost')).ok&&club.boostLeft===1000&&club.offer('swim_boost')==='held');
  let coins=club.coins;
  assert(club.admit('sunset'));club.track('distance',{meters:100});
  assert(club.coins===coins+20&&club.session().coins===20&&club.session().boostCoins===10);
  const boosted=club.leave();
  assert(boosted.coins===20&&boosted.sponsor===40&&club.boostLeft===900&&(await club.watch('swim_sponsor')).ok&&club.coins===coins+60);
  c.add(86400000);
  assert(club.admit('rain'));club.track('distance',{meters:927.55});
  const end=club.leave();
  assert(end.coins===182&&end.boostCoins===90&&club.boostLeft===0);
  coins=club.coins;
  const plain=walk(club,100);assert(plain.coins===10&&!plain.boostCoins&&club.coins===coins+10);club.dismiss();
  assert((await club.watch('swim_boost')).ok);
  c.add(86400000);
  let bonus=0;
  for(const m of [2.45,333.73,663.82])bonus+=walk(club,m).boostCoins;
  assert.equal(bonus,100);assert.equal(club.boostLeft,0);
  assert(M.normalize({boostTo:1e10}).boostTo===1000&&M.normalize({boostTo:'x'}).boostTo===0);
  c.add(86400000);
  // Interstitials follow visits of three minutes or more, respect the gap, and pay nothing.
  assert(!walk(club,10,179).interstitial);
  c.add(86400000);
  const long=walk(club,10,200),held=club.coins,seen=club.wallet().vipAds;
  assert(long.interstitial&&(await club.watch('leave_break')).ok&&club.coins===held&&club.wallet().vipAds===seen);
  assert(!walk(club,10,200).interstitial);
  c.add(301000);assert(walk(club,10,200).interstitial);
  // Previews and hosts without an ad bridge never offer ads.
  const preview=createClub(host,'sunset');
  assert(preview.admit('aurora')&&!preview.leave().interstitial&&preview.offer('free_chest')==='preview');
  assert.strictEqual(createClub({now:c.now,showAd:host.showAd,adReady:()=>false}).offer('free_chest'),'unavailable');
}
async function testCalendarRules(){
  const c=clock(2026,0,5,23,50),box=store(c,{showAd:()=>true});
  let club=createClub(box.host);
  assert(club.tickets===3&&club.signin().canSign);
  const day1=club.tasks().daily.map(t=>t.id);
  assert(club.admit('sunset')&&club.tickets===2);club.track('stroke');club.leave();
  assert(club.signIn().day===1&&!club.signIn()&&!club.signin().canSign&&!club.badges().signin);
  // Same day after a reload: identical tasks and no second sign-in.
  club=createClub(box.host);
  assert.deepStrictEqual(club.tasks().daily.map(t=>t.id),day1);
  assert(!club.signin().canSign&&club.tickets===2);
  assert(!club.offer('signin_double')&&club.admit('sunset'));club.track('stroke');club.leave();club.dismiss();
  // Midnight refills tickets, redraws tasks and reopens sign-in.
  c.set(2026,0,6,0,5);
  assert(club.tickets===3&&club.signin().canSign&&club.signin().day===2&&club.today===M.calendar.dayOf(c.now()));
  const day2=club.tasks().daily.map(t=>t.id);
  assert.notDeepStrictEqual(day2,day1);
  const coins=club.coins,double=await club.watch('signin_double');
  assert(double.ok&&double.reward.day===2&&club.coins===coins+2*M.signin.CYCLE[1].coins&&club.tickets===5);
  assert((await club.watch('signin_double')).reason==='cap');
  // More than three tickets are kept across midnight.
  c.set(2026,0,7,9);
  assert(club.tickets===5);
  assert.notDeepStrictEqual(club.tasks().daily.map(t=>t.id),day2);
  // A task swap is persisted and offered once a day.
  const before=club.tasks().daily[1].id;
  assert((await club.swapTask(1)).ok&&club.tasks().daily[1].id!==before);
  const swapped=club.tasks().daily.map(t=>t.id);
  assert((await club.swapTask(2)).reason==='cap');
  assert.deepStrictEqual(createClub(box.host).tasks().daily.map(t=>t.id),swapped);
  // A missed day resets the streak only. The second stamp and the seventh give wearable bracelets.
  c.set(2026,0,9,9);
  assert.strictEqual(club.signin().day,3);
  assert(club.shop().items.find(i=>i.id==='sea_glass').owned);
  for(let d=9;d<16;d++){c.set(2026,0,d,9);assert(club.signIn());}
  assert(club.shop().items.find(i=>i.id==='corona').owned&&club.signin().total===9);
  // Views show an owned or unmodelled item reward as the coins actually paid.
  const day7=club.signin().days[6].reward;
  assert(day7.refund==='corona'&&!day7.item&&day7.coins===M.signin.CYCLE[6].coins+M.shop.refund(M.shop.ITEMS.corona));
  for(let d=16;d<20;d++){c.set(2026,0,d,9);assert(club.signIn());}
  c.set(2026,0,20,9);
  const cash=club.coins,seventh=club.signIn();
  assert(seventh.day===7&&seventh.reward.refunds[0]==='corona'&&club.coins===cash+M.signin.CYCLE[6].coins+M.shop.refund(M.shop.ITEMS.corona));
  c.set(2026,0,21,9);
  assert(club.signIn().day===1&&club.read('signin.total')===15&&club.read('signin.best')===13);
  // Weekly tasks and week stats reset on Monday; lifetime stats carry over.
  c.set(2026,0,26,9);
  assert(club.tasks().weekly.length===3&&club.read('week.meters')===0);
  club.admit('sunset');club.track('distance',{meters:50});club.leave();
  c.set(2026,0,27,9);
  assert(club.read('day.meters')===0&&club.read('week.meters')===50&&club.read('all.meters')===50);
}
async function testAchievementRules(){
  const c=clock(),box=store(c,{showAd:()=>true});
  const club=createClub(box.host);
  club.admit('sunset');
  club.track('distance',{meters:600});
  const n=club.notices.find(x=>x.type==='achievement'&&x.achievement==='distance');
  assert(n&&n.from===0&&n.to===2&&typeof n.id==='number');
  assert(club.notices.some(x=>x.type==='level'&&x.level===2)&&club.notices.some(x=>x.type==='unlock'&&x.venue==='rain')&&!club.notices.some(x=>x.type==='level'&&x.level===3));
  assert(club.describe(n).includes('逐浪千里'));
  const a=club.achievements().find(x=>x.id==='distance');
  assert(a.tier===2&&a.claimable===2&&a.goal===1500&&a.value===600);
  // Fastest length: smaller is better, unset counts as nothing.
  const fast=()=>club.achievements().find(x=>x.id==='fastest_sunset');
  assert(fast().tier===0&&fast().value===null);
  club.track('length',{seconds:30});assert(fast().tier===0);
  club.track('length',{seconds:21});assert(fast().tier===1);
  club.track('length',{seconds:25});assert(fast().tier===1&&fast().value===21);
  // A time swum once is one tier; the next asks for that pace often: 40 lengths of the 25 m pool inside 15 s.
  club.track('length',{seconds:14});
  assert(fast().tier===2&&fast().order==='max'&&fast().unit==='趟'&&fast().goal===40&&fast().value===1&&fast().desc==='在落日湾用时不超过 15 秒的趟数');
  // One 12-second length is the fastest there is and still two tiers: the rest is lengths.
  club.track('length',{seconds:12});assert(fast().tier===2&&fast().value===2);
  for(let i=0;i<38;i++)club.track('length',{seconds:14.9});
  // The fortieth brings the count and, with it, the 13.4 s already swum; the next count has the one 12-second length.
  assert(fast().tier===4&&fast().goal===40&&fast().value===1&&fast().desc.includes('13.4 秒'));
  for(let i=0;i<39;i++)club.track('length',{seconds:13});
  assert(fast().tier===6&&fast().goal===10&&fast().value===1&&!fast().done);
  for(let i=0;i<9;i++)club.track('length',{seconds:12.2});
  assert(fast().tier===7&&fast().done);
  // The kept-up ladders read a stat per tier: the row shows the next tier's own goal, progress and wording.
  const speed=()=>club.achievements().find(x=>x.id==='speed');
  assert(speed().tier===0&&speed().goal===15&&speed().desc.includes('1.8 m/s 以上一口气')&&speed().descs.length===8);
  const hold=(mps,seconds)=>{for(let i=0;i<seconds*60;i++){club.track('time',{dt:1/60,moving:true});club.track('speed',{mps,dt:1/60});}};
  // A momentary 3.3 m/s is no tier at all.
  hold(3.3,1.5);assert(speed().tier===0&&club.read('all.speed')===3.3);
  // Held for 20 m in one go it is the first tier and no more: the second is 500 m added up at that pace.
  club.track('time',{dt:5,moving:true});hold(3.3,6.1);
  assert(speed().tier===1&&speed().goal===500&&Math.abs(speed().value-20.1)<.2&&speed().desc==='保持 1.8 m/s 以上累计游过的距离'&&club.read('all.swift2')>18);
  // With the total in, the stretches already swum count at once, up to the next total.
  hold(2,241);
  assert(speed().tier===3&&speed().goal===1000&&speed().desc.includes('2.15 m/s 以上累计')&&speed().value>20&&speed().value<30);
  // Secrets stay hidden until reached.
  const secret=()=>club.achievements().find(x=>x.id==='kilometre');
  assert(secret().secret&&secret().name==='？？？'&&secret().descs.every(x=>x==='？？？'));
  club.track('distance',{meters:400});
  assert(!secret().secret&&secret().name==='千米一游'&&secret().claimable===1);
  club.track('distance',{meters:700});
  assert(club.notices.some(x=>x.type==='level'&&x.level===4)&&club.notices.some(x=>x.type==='unlock'&&x.venue==='baths'));
  club.leave();
  // After a full swim the offer is available with the lowered threshold (min 5 coins).
  const tiers=id=>M.achievements.BY_ID[id].tiers,min=M.ads.PLACEMENT.achievement_double.reward.min;
  const pay=tiers('distance').slice(0,3).reduce((s,t)=>s+t.reward.coins,0),payXp=tiers('distance').slice(0,3).reduce((s,t)=>s+t.reward.xp,0);
  assert(pay>=min&&!club.offer('achievement_double',{id:'distance'})&&!club.offer('achievement_double',{all:true}));
  assert(club.admit('sunset')&&club.leave());club.dismiss();
  assert(!club.offer('achievement_double',{id:'distance'}));
  let coins=club.coins,xp=club.level().xp;
  const claim=club.claimAchievement('distance');
  assert(claim.from===0&&claim.to===3&&club.coins===coins+pay&&club.level().xp===xp+payXp);
  assert((await club.watch('achievement_double',{id:'distance'})).reason==='invalid'&&!club.claimAchievement('distance'));
  // Everything waiting can be claimed at once for double the coins and the experience once.
  const waiting=club.achievements().filter(a=>a.claimable),due=waiting.reduce((n,a)=>n+a.due.coins,0),dueXp=waiting.reduce((n,a)=>n+a.due.xp,0);
  assert(waiting.length>3&&due>=min&&waiting.some(a=>a.id==='kilometre')&&!club.offer('achievement_double',{all:true}));
  coins=club.coins;xp=club.level().xp;
  const all=await club.watch('achievement_double',{all:true});
  assert(all.ok&&all.reward.length===waiting.length&&club.coins===coins+2*due&&club.level().xp===xp+dueXp);
  assert(!club.achievements().some(a=>a.claimable)&&club.offer('achievement_double',{all:true})==='invalid');
  // Night swims count between midnight and five.
  c.set(2026,0,6,3);club.admit('sunset');club.track('distance',{meters:60});club.leave();
  assert(club.achievements().find(x=>x.id==='night').tier===1);
  // Level rewards and venue unlocks.
  const lv=club.level();
  assert(lv.level>=4&&lv.claimable===lv.level-1&&club.badges().level===lv.claimable);
  const got=club.claimLevel();
  assert(got.length===lv.level-1&&!club.claimLevel().length&&club.venues().find(v=>v.id==='baths').unlocked);
  // Save round trip keeps every view.
  const view=views(club);
  club.flush();
  assert(box.data.v===SAVE&&box.data.shop.owned.deep_weave===1&&!Array.isArray(box.data.achievements));
  assert.strictEqual(views(createClub(box.host)),view);
}
async function testTrials(){
  const c=clock(),club=createClub({now:c.now,showAd:()=>true,load:()=>({v:SAVE,stats:SEASONED})});
  assert(club.entry('station')==='locked'&&!club.admit('station'));
  assert((await club.watch('venue_trial',{venue:'sunset'})).reason==='invalid');
  assert((await club.watch('venue_trial',{venue:'station'})).ok&&club.venues().find(v=>v.id==='station').pass);
  const tickets=club.tickets;
  assert(club.admit('station')&&club.tickets===tickets);club.track('stroke');club.leave();
  assert(club.entry('station')==='locked');
  // Try-on lasts one visit and changes only the rendered band.
  assert((await club.watch('try_on',{item:'deep_weave'})).reason==='invalid');
  assert((await club.watch('try_on',{item:'aurora_trail'})).ok);
  assert(club.admit('sunset')&&club.ledger.band==='aurora_trail'&&!club.shop().items.find(i=>i.id==='aurora_trail').owned);
  club.track('stroke');club.leave();assert(club.ledger.band==='deep_weave');
  // 手表试戴只换右腕，手环照旧。
  assert((await club.watch('try_on',{item:'abyss_gauge'})).ok&&club.admit('sunset')&&club.ledger.watch==='abyss_gauge'&&club.ledger.band==='deep_weave');
  club.track('stroke');club.leave();assert(club.ledger.watch==='');
  // Free chest: random coins within the table range, with a cooldown.
  const before=club.coins,r=await club.watch('free_chest');
  const chest=M.ads.PLACEMENT.free_chest;
  assert(r.ok&&club.coins-before>=chest.reward.coins[0]&&club.coins-before<=chest.reward.coins[1]&&(await club.watch('free_chest')).reason==='cooldown');
  assert.equal(club.adStatus('free_chest').wait,chest.cooldown);
  // Weekly tasks, daily tasks and activity chests meeting the lowered min (5 coins) can be claimed for double coins.
  {
    const day=M.calendar.dayOf(c.now()),min=M.ads.PLACEMENT.task_double.reward.min;
    const t=createClub({now:c.now,showAd:()=>true,load:()=>({v:SAVE,day,week:M.calendar.weekOf(day),stats:{...SEASONED,week:{seconds:4000},day:{seconds:400}},
      tasks:{day,week:M.calendar.weekOf(day),activity:100,daily:[{id:'time_5',base:0}],weekly:[{id:'w_time',base:0}]}})});
    const daily=t.tasks().daily[0],weekly=t.tasks().weekly[0],chests=t.tasks().chests;
    assert(daily.done&&weekly.done&&daily.reward.coins>=min&&weekly.reward.coins>=min&&chests.every(x=>x.open));
    assert(!t.offer('task_double',{kind:'daily',slot:0})&&!t.offer('task_double',{kind:'weekly',slot:0})&&t.offer('task_double',{kind:'weekly',slot:1})==='invalid');
    assert(!t.offer('task_double',{at:20})&&!t.offer('task_double',{at:100})&&t.offer('task_double',{at:55})==='invalid');
    let coins=t.coins,xp=t.level().xp;
    assert((await t.watch('task_double',{kind:'weekly',slot:0})).ok&&t.coins===coins+2*weekly.reward.coins&&t.level().xp===xp+weekly.reward.xp);
    assert(t.offer('task_double',{kind:'weekly',slot:0})==='invalid'&&!t.claimTask('weekly',0));
    coins=t.coins;
    const top=chests.find(x=>x.at===100).reward;
    assert((await t.watch('task_double',{at:100})).ok&&t.coins>=coins+2*top.coins&&t.offer('task_double',{at:100})==='invalid'&&!t.claimChest(100));
  }
  // The shop discount: a fifth off the next thing bought that day, once.
  {
    const t=createClub({now:c.now,showAd:()=>true,load:()=>({v:SAVE,coins:1000,stats:SEASONED})});
    const price=id=>t.shop().items.find(i=>i.id===id);
    assert(price('jade_ring').price===180&&!price('jade_ring').was&&(await t.watch('shop_discount')).ok&&t.offer('shop_discount')==='cap');
    assert(price('jade_ring').price===144&&price('jade_ring').was===180&&price('tide_chain').price===288&&price('deep_weave').price===null&&!price('deep_weave').was);
    assert(t.buy('jade_ring')&&t.coins===856&&price('tide_chain').price===360&&!price('tide_chain').was&&t.offer('shop_discount')==='cap');
    // Unspent, it is gone the next day.
    const u=createClub({now:c.now,showAd:()=>true,load:()=>({v:SAVE,coins:1000,stats:SEASONED})});
    assert((await u.watch('shop_discount')).ok&&u.shop().items.find(i=>i.id==='jade_ring').price===144);
    c.add(86400000);assert(u.shop().items.find(i=>i.id==='jade_ring').price===180&&!u.offer('shop_discount'));
  }
}
async function testBundle(){
  // esbuild resolves modules by path: same-named files stay distinct, CommonJS and src/ui ES modules mix.
  const B=require('./tools/bundle.cjs'),vm=require('vm');
  const release=await B.bundle({config:{}});
  const trial=await B.bundle({config:{},playtest:true});
  assert.deepStrictEqual(B.forbidden(release.js),[],'release bundle carries playtest or fixture code');
  assert(release.js.includes('createRewardedVideoAd({orientation:"landscape"})'));
  assert(!/tapEnabled|adUnitId|selected_space_id/.test(release.js));
  assert(B.PLAYTEST_MARKS.every(m=>trial.js.includes(m))&&!release.inputs.includes('playtest.cjs'));
  // The frame-stepping handle behind tools/closeup.cjs ships only in `node build.cjs --dev`.
  const dev=await B.bundle({config:{},dev:true});
  assert(dev.inputs.includes('tools/debug-handle.cjs')&&B.DEV_MARKS.every(m=>dev.js.includes(m))&&B.forbidden(dev.js).length===B.DEV_MARKS.length);
  assert(!release.inputs.some(f=>f.startsWith('tools/'))&&!trial.inputs.includes('tools/debug-handle.cjs'));
  assert(!B.DEV_MARKS.some(m=>release.js.includes(m)||trial.js.includes(m)),'release bundle carries the frame-stepping handle');
  // ?hold must include both asynchronous boot frames, even if the GPU was late.
  {
    const frames=[],seen=[],win={location:{search:'?hold'},cancelAnimationFrame(){},
      requestAnimationFrame(f){return frames.push(f);}};
    const sandbox={window:win,URLSearchParams,game:{},module:{}};
    vm.runInNewContext(require('fs').readFileSync('tools/debug-handle.cjs','utf8'),sandbox);
    const sim={tick:dt=>seen.push(dt)};
    await sandbox.module.exports(async()=>{
      for(const ms of [23,107]){
        win.requestAnimationFrame(t=>seen.push(t));frames.shift()(ms);
      }
      return {game:sim,app:{}};
    });
    const debug=sandbox.game.debug;
    frames.shift()(200);frames.shift()(300);await debug.ready;
    sim.tick(.2);debug.tick(.01);
    win.requestAnimationFrame(t=>seen.push(t));assert(!frames.length);
    debug.hold(false);frames.shift()(400);sim.tick(.3);
    assert.deepStrictEqual(seen,[0,0,.01,400,.3]);
  }
  for(const f of ['src/platform-web.js','src/app/controller.js','src/app/model.js','src/ui/shell.js','src/ui/screens/lobby.js',
    'src/meta/index.js','src/platform/ads.js','src/platform/pool.js'])
    assert(release.inputs.includes(f),f);
  // The game ships the interface layer but never its preview fixtures, and the canvas interface is gone.
  assert(!release.inputs.includes('src/ui/fixtures.js')&&!release.inputs.includes('src/hud.js')&&!trial.inputs.includes('src/ui/fixtures.js'));
  assert(!release.js.includes('PoolThree=('),'three.js ships as its own script');
  const panels=await B.panelScript();
  const lazy=require('./src/platform/scripts.js').panelLoader;
  let requests=0,updates=0;
  const kit={},extra=lazy('panels.js',kit,()=>updates++,async(url,name)=>{
    assert.equal(url,'panels.js');assert.equal(name,'PoolPanels');
    if(++requests===1)throw Error('offline');
    return {renderTasks:()=>42};
  });
  assert.equal(extra(),'loading');extra();assert.equal(requests,1);
  await Promise.resolve();
  assert.equal(extra(),'failed');assert.equal(requests,1);
  assert.equal(extra(true),'loading');extra(true);await Promise.resolve();
  assert.equal(extra(),'ready');assert.equal(updates,2);assert.equal(requests,2);assert.equal(kit.renderTasks(),42);
  for(const file of ['calendar','rewards','wardrobe','achievements','tasks','checkin','avatar','rank','clubhouse','business','camera','cafe','logbook']){
    const path='src/ui/screens/'+file+'.js';
    assert(!release.inputs.includes(path)&&panels.inputs.includes(path),path);
  }
  assert(!panels.inputs.includes('src/ui/fixtures.js'));
  assert.deepStrictEqual(B.forbidden(panels.js),[]);
  const engine=await B.worldScript();
  for(const f of ['src/render.js','src/world.js','src/expeditions.js','src/shaders.js','src/unpack.js','libs/tiny-inflate.js',
    'src/turn.js','src/breaststroke.js','src/reef-route.js',
    'src/game-core.js','src/ripples.js','src/stroke.js','src/app/hud.js','src/app/race-hud.js','src/ui/screens/hud.js','src/ui/screens/race-hud.js']){
    assert(!release.inputs.includes(f)&&engine.inputs.includes(f),'noncritical dependency '+f);
  }
  assert(engine.js.startsWith('/*! tiny-inflate')&&engine.js.includes('Devon Govett'),'tiny-inflate license header');
  assert.deepStrictEqual(B.forbidden(engine.js),[]);
  const engineModule=vm.runInNewContext(engine.js+';PoolWorld',{PoolThree:T});
  assert.equal(typeof engineModule.makeRenderer,'function');
  assert.equal(typeof engineModule.hud.renderRaceHud,'function');
  assert.equal(typeof engineModule.hud.createHud,'function');
  let mixes=0;
  const stage=require('./src/stage.js').createStage({layers(){mixes++;},stop(){},play(){}},createClub());
  const state=stage.s;
  assert.equal(state.water,undefined);
  stage.s.club.setSetting('music',false);stage.audio();
  assert(!state.music&&!mixes,'选手页调整配乐不应启动场馆音频');
  stage.show(BAY);assert(stage.s.club.admit('sunset'));assert(!stage.dive());
  stage.tick(.016);
  stage.install(engineModule.createMotion);
  assert.equal(stage.s,state);
  assert(state.water&&stage.dive());
  stage.input('down',.25,.31,1);stage.input('up',.25,.69,1);
  for(let i=0;i<60;i++)stage.tick(1/60);
  assert(state.distance>0);
  stage.install(()=>{throw Error('duplicate install');});
  assert(stage.pause()&&stage.switchStroke()&&stage.dive()&&state.scull);
  const html=require('./tools/page.cjs').page({title:'晴湾泳社',playtest:false,...release,club:"club.test.js",world:"world.test.js",
    assets:Object.fromEntries(VENUES.map(v=>['tile_'+v.id,{url:v.id+'.webp'}]))});
  assert(html.includes('ui/img/swimmer-male.webp')&&!html.includes('ui/img/bay')&&!html.includes('url(img/')&&!html.includes('<script src='));
  assert(!release.css.includes('img/bay.webp')&&!release.css.includes('img/pick-'));
  assert.equal(html.match(/<\/script>/g).length,3);
  assert(html.includes('PoolShell.opening(')&&html.includes('club.test.js'));
  assert(Buffer.byteLength(html)<80000,'first visit must not depend on the club bundle');
  assert(!release.shellInputs.includes('src/ui/screens/lobby.js'));
  assert(!release.shellInputs.includes('src/meta/index.js'));
  assert(!html.includes('createRewardedVideoAd({')&&!html.includes('PoolWorld='));
  assert(release.js.includes('PoolClub=')&&release.opening.includes('reportScene'));
  assert(!release.opening.includes('downlink>=5')&&release.opening.includes('downlink<5'));
  assert.deepStrictEqual(B.forbidden(html),[]);
  const sampleManifest={hands:{size:10719,mesh:{layout:[['ns',3,14]]}},sunset:{url:'assets/海湾.webp',size:37}};
  const sheet=require('./tools/page.cjs').stylesheet(release.css,sampleManifest);
  const head={count:0,appendChild(node){this.count++;this.text=node.textContent;}};
  const ctx=vm.createContext({PoolThree:T,atob,TextDecoder,document:{head,createElement:()=>({})}});
  const decoded=vm.runInContext(sheet+';JSON.stringify(PoolPage.assets)',ctx);
  assert.deepStrictEqual(JSON.parse(decoded),sampleManifest);
  assert.equal(head.text,release.css.replace(/url\((["']?)img\//g,'url($1ui/img/'));
  assert(sheet.includes('Devon Govett')&&sheet.length<release.css.length/2);
  // Reconstruct the original GLSL bytes, including escapes and interpolated
  // chunks. Leave tagged templates, non-shader strings and UI copy intact.
  const shader='uniform vec3 eye;\n'+'float x=0.1;\n'.repeat(30);
  const raw='(x=>[`'+shader+'${x}\\n'+shader+'`,String.raw`'+shader+'\\n`,`'+('池水'.repeat(100))+'`])(4.5)';
  const packed=B.packShaders(raw);
  assert(packed.includes('PoolPage.decode('));
  assert.deepStrictEqual(vm.runInContext(raw,ctx),vm.runInContext(packed,ctx));
  const compressed=B.packShaders(engine.js);
  assert(Buffer.byteLength(compressed)<Buffer.byteLength(engine.js)-45000);
  assert.strictEqual(typeof vm.runInContext(compressed+';PoolWorld.makeRenderer',ctx),'function');
  assert(release.css.includes('.pc')&&release.css.length>20000);
  for(const name of ['.return-link','.welcome','.photo-goto','.hud-pause','.slist'])assert(release.css.includes(name),name);
  assert(release.compCss.includes('.kempty')&&release.js.includes('PoolPage.install('));
  vm.runInContext(panels.js,ctx);
  const stylesBefore=head.count;
  vm.runInContext(panels.js,ctx);
  assert.equal(head.count,stylesBefore,'retrying panels.js must not inject duplicate stylesheets');
  for(const name of ['.wardrobe','.ach-total','.krow-av','.house-wrap','.log-plan','ui/img/bar/tide.webp'])
    assert(!release.css.includes(name)&&head.text.includes(name),name);
  assert.equal(typeof ctx.PoolPanels.renderBar,'function');
  assert.equal(typeof ctx.PoolPanels.renderBusiness,'function');
  assert.equal(typeof ctx.PoolPanels.renderVoyages,'function');
  // CommonJS modules and the interface layer's ES modules resolve into one script.
  const probe=await B.script(`module.exports={ui:require('./ui/index.js'),app:require('./app/controller.js'),
    meta:require('./meta/index.js'),core:require('./game-core.js'),a:require('./venues.js'),b:require('./meta/ads.js')};`,{globalName:'probe'});
  assert(probe.inputs.includes('src/ui/index.js')&&probe.inputs.includes('src/ui/screens/hud.js')&&!probe.inputs.includes('src/ui/fixtures.js'));
  assert.deepStrictEqual(B.forbidden(probe.js),[]);
  const m=vm.runInNewContext(probe.js+';probe',{PoolThree:T,console});
  assert(typeof m.ui.createUI==='function'&&typeof m.ui.renderHud==='function'&&typeof m.app.createApp==='function');
  const club=m.meta.createClub({});
  assert(club.admit('sunset')&&m.core.createGame({layers(){},stop(){},play(){}},club).s.venue.id==='sunset');
  // The fixture check is not vacuous.
  const fixtures=await B.script(`module.exports=require('./ui/fixtures.js');`);
  assert(B.forbidden(fixtures.js).length>=10);
  // Interface images: CSS url(img/…) stays relative to ui/ui.css, JS imports land in the same ui/img/.
  const os=require('os'),fs=require('fs'),path=require('path');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pool-ui-'));
  try{
    assert.deepStrictEqual(B.uiImages(dir),[]);
    fs.mkdirSync(path.join(dir,'ui','img','icons'),{recursive:true});
    fs.writeFileSync(path.join(dir,'ui','competition.css'),'');
    fs.writeFileSync(path.join(dir,'ui','clubhouse.css'),'');
    fs.writeFileSync(path.join(dir,'ui','cafe.css'),'');
    fs.writeFileSync(path.join(dir,'ui','ui.css'),'.a{background:url(img/coin.webp)}');
    fs.writeFileSync(path.join(dir,'ui','screens.css'),'.b{background:url("img/icons/tab.png")}');
    fs.writeFileSync(path.join(dir,'ui','img','coin.webp'),'RIFF');
    fs.writeFileSync(path.join(dir,'ui','img','icons','tab.png'),'PNG');
    fs.writeFileSync(path.join(dir,'ui','img','.coin.webp.tmp'),'');
    fs.writeFileSync(path.join(dir,'ui','art.js'),"import coin from './img/coin.webp';export const art=coin;");
    const css=await B.styles({dir});
    assert(css.includes('url(img/coin.webp)')&&css.includes('url(img/icons/tab.png)')&&!css.includes('base64'));
    assert.deepStrictEqual(B.uiImages(dir).map(i=>i.path),['ui/img/coin.webp','ui/img/icons/tab.png']);
    const js=await B.script(`module.exports=require('./ui/art.js');`,{dir,globalName:'art'});
    assert.deepStrictEqual(js.files.map(f=>f.path),['ui/img/coin.webp']);
    assert.strictEqual(vm.runInNewContext(js.js+';art').art,'./ui/img/coin.webp');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
function fakeWindow(extra={}){
  let now=0,serial=0;
  const timers=new Map(),listeners=new Map();
  return Object.assign({
    setTimeout(f,ms){timers.set(++serial,{f,at:now+ms});return serial;},
    clearTimeout(id){timers.delete(id);},
    addEventListener(type,f){(listeners.get(type)||listeners.set(type,new Set()).get(type)).add(f);},
    removeEventListener(type,f){if(listeners.has(type))listeners.get(type).delete(f);},
    advance(ms){now+=ms;for(const [id,t] of [...timers])if(t.at<=now){timers.delete(id);t.f();}},
    fire(type,e){for(const f of [...(listeners.get(type)||[])])f(e);},
    listening:type=>(listeners.get(type)||new Set()).size
  },extra);
}
// A TapTap ad component: one instance per type, show()/load() resolve or reject as scripted.
function fakeTapAd(script={}){
  const ad={shows:0,loads:0,closes:[],errors:[],
    onClose(f){ad.closes.push(f);},onError(f){ad.errors.push(f);},
    show(){ad.shows++;const r=(script.show||[]).shift();return r==='fail'?Promise.reject(Error('not loaded')):Promise.resolve();},
    load(){ad.loads++;return script.load==='fail'?Promise.reject(Error('no fill')):Promise.resolve();},
    close(res){for(const f of ad.closes)f(res);},
    error(e){for(const f of ad.errors)f(e);}
  };
  return ad;
}
const settle=()=>new Promise(r=>setImmediate(r));
async function testAdHost(){
  const {createAds,PLAY_MS,TAP_LOAD_MS,BREAK_START_MS}=require('./src/platform/ads.js');
  function host(win,state={}){
    const log=[];
    const ads=createAds({win,blocked:()=>!!(state.portrait||state.hidden||state.off),closed:()=>!!state.off,
      changed:()=>log.push(ads.busy),own:el=>el==='game'});
    return {ads,log,state};
  }
  function tapWith(ad,inter){
    const made=[];
    return {made,createRewardedVideoAd(o){made.push(o);return ad;},
      ...(inter?{createInterstitialAd(o){made.push(o);return inter;}}:{})};
  }
  // A build made with no access to the developer portal must still work
  // when the host enables ads. Availability can change on the same page.
  {
    const {tapConfig}=require('./tools/taptap.cjs');
    const queries=[],config=tapConfig(k=>{queries.push(k);return null;});
    assert.deepEqual(queries,['leaderboard','share-template']);
    assert.deepEqual(Object.keys(config).sort(),['leaderboards','shareTemplate']);
    const ad=fakeTapAd(),tt=tapWith(ad),win=fakeWindow({tap:{}});
    const {ads}=host(win);
    assert(!ads.ready()&&ads.show('tickets')===false&&!tt.made.length);
    assert(!host(fakeWindow({tap:{}})).ads.ready());
    const club=createClub({now:clock().now,showAd:ads.show,adReady:ads.ready});
    assert.strictEqual(club.offer('free_chest'),'unavailable');
    win.tap=tt;
    assert(ads.ready()&&!tt.made.length);
    const show=ad.show;
    ad.show=()=>Promise.reject({errno:'1007'});
    assert.equal(await ads.show('tickets'),false);
    assert(!ad.loads&&!ads.busy&&ads.ready());
    ad.show=()=>new Promise(()=>{});
    const rejected=ads.show('tickets');
    ad.error({errCode:'2004',errno:-1});
    assert(!ads.busy&&ads.ready());
    assert.equal(await rejected,false);
    ad.show=show;
    const run=ads.show('tickets');await settle();ad.close({isEnded:true});
    assert.equal(await run,true);
    assert.deepEqual(tt.made,[{orientation:'landscape'}]);
    delete win.tap;
    assert(!ads.ready()&&!ads.show('tickets'));
  }
  // Watched to the end: pauses, pays once, resumes; created once with only landscape orientation.
  {
    const ad=fakeTapAd(),tt=tapWith(ad),win=fakeWindow({tap:tt}),{ads,log}=host(win);
    assert(ads.ready());
    const run=ads.show('tickets');
    assert(run instanceof Promise&&ads.busy&&ads.show('free_chest')===false);
    await settle();assert(ad.shows===1&&win.listening('pointerdown')===1);
    ad.close({isEnded:true});ad.close({isEnded:true});
    assert.strictEqual(await run,true);
    assert.deepStrictEqual(log,[true,false]);
    assert.deepStrictEqual(tt.made,[{orientation:'landscape'}]);
    assert(!ads.busy&&win.listening('pointerdown')===0);
    // Early close on the same singleton instance.
    const again=ads.show('tickets');await settle();ad.close({isEnded:false});
    assert(await again===false&&tt.made.length===1&&ad.closes.length===1);
    // Close without a result object.
    const bare=ads.show('tickets');await settle();ad.close();assert(await bare===false);
    const truthy=ads.show('tickets');await settle();ad.close({isEnded:1});assert(await truthy===false);
  }
  // Not loaded: load() then show() once more, per the official guidance — even if the host also emits onError during the initial show().
  {
    const ad=fakeTapAd({show:['fail']}),win=fakeWindow({tap:tapWith(ad)}),{ads}=host(win);
    const run=ads.show('tickets');await settle();
    assert(ad.loads===1&&ad.shows===2);
    ad.close({isEnded:true});assert(await run===true);
    const syncErr=fakeTapAd();
    let tries=0;
    syncErr.show=()=>{
      syncErr.shows++;
      if(++tries===1){const e={errCode:1002};syncErr.error(e);return Promise.reject(e);}
      return Promise.resolve();
    };
    const w2=fakeWindow({tap:tapWith(syncErr)}),h2=host(w2);
    const r2=h2.ads.show('tickets');await settle();
    assert(syncErr.loads===1&&syncErr.shows===2);
    syncErr.close({isEnded:true});assert(await r2===true);
    // Empty errCode falls back to errno for terminal error detection.
    const emptyCode=fakeTapAd();
    emptyCode.show=()=>Promise.reject({errCode:'',errno:1004});
    const h3=host(fakeWindow({tap:tapWith(emptyCode)}));
    assert.equal(await h3.ads.show('tickets'),false);
    assert.equal(emptyCode.loads,0);
    assert.equal(h3.ads.failure(),'no_fill');
  }
  // Load failure: no reward, game released, next request allowed.
  {
    const ad=fakeTapAd({show:['fail'],load:'fail'}),win=fakeWindow({tap:tapWith(ad)}),{ads,log}=host(win);
    assert(await ads.show('tickets')===false&&!ads.busy&&ads.ready());
    assert.deepStrictEqual(log,[true,false]);
    // A host error after the video appears also ends the play.
    const run=ads.show('tickets');await settle();ad.error({errCode:'2004'});
    assert(await run===false);
  }
  // Rotated to portrait while loading: the retry does not show.
  {
    const ad=fakeTapAd({show:['fail']}),win=fakeWindow({tap:tapWith(ad)}),{ads,state}=host(win);
    const run=ads.show('tickets');state.portrait=true;
    assert(await run===false&&ad.shows===1);
    assert(ads.show('tickets')===false);state.portrait=false;
    state.hidden=true;assert(ads.show('tickets')===false&&ad.shows===1);
  }
  // Never shown and no callback: released after the load limit.
  {
    const ad=fakeTapAd(),win=fakeWindow({tap:tapWith(ad)}),{ads}=host(win);
    ad.show=()=>new Promise(()=>{});
    const run=ads.show('tickets');win.advance(TAP_LOAD_MS);
    assert(await run===false&&!ads.busy&&ads.ready());
    ad.show=()=>Promise.resolve();
    const retry=ads.show('tickets');await settle();ad.close({isEnded:true});assert(await retry);
  }
  // An incomplete component is not cached. A replacement host supplies its own instance.
  {
    const ad=fakeTapAd(),win=fakeWindow({tap:tapWith({onClose(){}})}),{ads}=host(win);
    assert.equal(await ads.show('tickets'),false);
    win.tap.createRewardedVideoAd=()=>ad;
    const first=ads.show('tickets');await settle();ad.close({isEnded:false});assert(!await first);
    const other=fakeTapAd();win.tap=tapWith(other);
    const next=ads.show('tickets');await settle();ad.close({isEnded:true});
    assert(ads.busy&&other.shows===1);
    other.close({isEnded:false});assert(!await next);
  }
  // A timed-out request actually opens after a retry. Never pay that stale close to the new caller.
  {
    const ad=fakeTapAd(),win=fakeWindow({tap:tapWith(ad)}),{ads}=host(win);
    let late;
    ad.show=()=>new Promise(resolve=>{late=resolve;});
    const first=ads.show('tickets');win.advance(TAP_LOAD_MS);assert(!await first);
    ad.show=()=>Promise.resolve();
    const retry=ads.show('tickets');await settle();
    late();await settle();assert(!ads.busy&&!ads.ready()&&!await retry);
    ad.close({isEnded:true});assert(ads.ready()&&!win.listening('pointerdown'));
    const after=ads.show('tickets');await settle();ad.close({isEnded:true});assert(await after);
    // Even if that late-opened video never emits onClose, PLAY_MS still unlocks the slot.
    let late2;
    ad.show=()=>new Promise(resolve=>{late2=resolve;});
    const f2=ads.show('tickets');win.advance(TAP_LOAD_MS);assert(!await f2);
    late2();await settle();assert(!ads.ready());
    win.advance(PLAY_MS);assert(ads.ready());
  }
  // Shown but the host drops onClose: released after PLAY_MS so the slot recovers immediately,
  // the next show() works and pays, and any late onClose({isEnded:true}) never pays or corrupts it.
  {
    const evs=[],ad=fakeTapAd(),win=fakeWindow({tap:tapWith(ad)});
    const log=[];
    const ads=createAds({win,event:k=>evs.push(k),changed:()=>log.push(ads.busy),own:el=>el==='game'});
    const run=ads.show('tickets');await settle();
    win.advance(PLAY_MS-1);assert(ads.busy);win.advance(1);
    assert(await run===false&&!ads.busy&&ads.ready()&&win.listening('pointerdown')===0);
    assert.deepStrictEqual(log,[true,false]);
    // No onClose ever arrived for `run`: the player can immediately watch again and earn the reward.
    const next=ads.show('tickets');assert(next instanceof Promise&&ads.busy);
    await settle();ad.close({isEnded:true});
    assert.strictEqual(await next,true);
    assert(ads.ready()&&!ads.busy);
    // A late onClose({isEnded:true}) arriving after PLAY_MS timeout (while idle) must not double-pay.
    const completes=()=>evs.filter(e=>e==='ad_finished').length;
    assert.strictEqual(completes(),1);
    const timed=ads.show('tickets');await settle();
    win.advance(PLAY_MS);assert.strictEqual(await timed,false);assert(ads.ready());
    ad.close({isEnded:true});
    assert.strictEqual(completes(),1);assert(ads.ready());
    // A late onClose({isEnded:true}) arriving while the next request is still loading must not pay or abort it.
    const timed2=ads.show('tickets');await settle();
    win.advance(PLAY_MS);assert.strictEqual(await timed2,false);assert(ads.ready());
    let resolveNext;
    ad.show=()=>{ad.shows++;return new Promise(r=>{resolveNext=r;});};
    const loading=ads.show('tickets');assert(ads.busy);
    ad.close({isEnded:true});
    assert(ads.busy&&completes()===1);
    resolveNext();await settle();
    ad.close({isEnded:true});
    assert.strictEqual(await loading,true);
    assert.strictEqual(completes(),2);
    ad.close({isEnded:true});
    assert.strictEqual(completes(),2);
    // Cancel (e.g. destroy) while showing also cleans up the pointerdown listener and releases the slot.
    ad.show=()=>{ad.shows++;return Promise.resolve();};
    const aborted=ads.show('tickets');await settle();assert(win.listening('pointerdown')===1);
    ads.cancel();assert(await aborted===false&&ads.ready()&&win.listening('pointerdown')===0);
    ad.close({isEnded:true});assert.strictEqual(completes(),2);
  }
  // Player double-taps the game after the grace period (trusted, foreground): release without reward and recover slot.
  {
    const {mock}=require('node:test');
    let perfNow=1000;
    const perfMock=mock.method(performance,'now',()=>perfNow);
    try{
      const ad=fakeTapAd(),win=fakeWindow({tap:tapWith(ad),document:{hidden:false}}),{ads}=host(win);
      const c=clock(),club=createClub({now:c.now,showAd:ads.show,adReady:()=>ads.ready(),load:()=>({v:SAVE,stats:SEASONED})});
      const coins0=club.coins;
      const run=club.watch('free_chest');await settle();
      // Single tap, untrusted tap, hidden tap, and tap inside 3s grace period must NOT abort the ad.
      win.fire('pointerdown',{target:'ad-close-button',isTrusted:true});assert(ads.busy);
      win.fire('pointerdown',{target:'game',isTrusted:false});assert(ads.busy);
      win.fire('pointerdown',{target:'game',isTrusted:true});assert(ads.busy);
      perfNow+=3500;
      win.document.hidden=true;
      win.fire('pointerdown',{target:'game',isTrusted:true});assert(ads.busy);
      win.document.hidden=false;
      // First trusted foreground tap arms escape; second within 250..4000ms releases cleanly.
      win.fire('pointerdown',{target:'game',isTrusted:true});assert(ads.busy);
      perfNow+=400;
      win.fire('pointerdown',{target:'game',isTrusted:true});
      assert(!(await run).ok&&club.coins===coins0&&!ads.busy&&ads.ready()&&win.listening('pointerdown')===0);
      // Late onClose({isEnded:true}) from the interrupted ad must never grant a reward.
      ad.close({isEnded:true});
      assert.strictEqual(club.coins,coins0);assert(ads.ready());
      // Without needing any extra onClose, a second interrupted play can immediately be retried and rewarded.
      const run2=club.watch('free_chest');await settle();
      perfNow+=3500;win.fire('pointerdown',{target:'game',isTrusted:true});
      perfNow+=400;win.fire('pointerdown',{target:'game',isTrusted:true});
      assert(!(await run2).ok&&ads.ready());
      const run3=club.watch('free_chest');await settle();
      ad.close({isEnded:true});
      assert((await run3).ok&&club.coins>coins0);
      const coins1=club.coins;
      ad.close({isEnded:true});
      assert.strictEqual(club.coins,coins1);
      // errCode: 0 must NOT fall back to errno via ||.
      const zeroCode=fakeTapAd();
      zeroCode.show=()=>Promise.reject({errCode:0,errno:1004});
      const hz=host(fakeWindow({tap:tapWith(zeroCode)}));
      assert.equal(await hz.ads.show('tickets'),false);
      assert.equal(zeroCode.loads,1,'errCode 0 must not be treated as terminal 1004');
      // PLAYED_REJECT_MS: show() rejecting after 3s must NOT retry load()+show().
      const lateRej=fakeTapAd();
      lateRej.show=()=>{lateRej.shows++;return new Promise((_,rej)=>{perfNow+=3500;rej({errno:-1});});};
      const hl=host(fakeWindow({tap:tapWith(lateRej)}));
      assert.equal(await hl.ads.show('tickets'),false);
      assert.equal(lateRej.loads,0,'late show() reject must not re-load/re-show');
    }finally{perfMock.mock.restore();}
  }
  // Destroyed during the ad: no reward even if it completes.
  {
    const ad=fakeTapAd(),win=fakeWindow({tap:tapWith(ad)}),{ads,state}=host(win);
    const run=ads.show('tickets');await settle();state.off=true;ad.close({isEnded:true});
    assert(await run===false);
  }
  // TapTap's H5 host does not support interstitials, even when another SDK exposes a method.
  {
    const tt=tapWith(fakeTapAd(),fakeTapAd()),{ads}=host(fakeWindow({tap:tt}));
    assert(!ads.ready('interstitial')&&!ads.show('leave_break','interstitial')&&!tt.made.length);
  }
  // Through the club: only an explicit completion pays.
  {
    const ad=fakeTapAd(),win=fakeWindow({tap:tapWith(ad)}),{ads}=host(win);
    const c=clock(),club=createClub({now:c.now,showAd:ads.show,adReady:()=>ads.ready(),load:()=>({v:SAVE,stats:SEASONED})});
    let coins=club.coins,r=club.watch('free_chest');await settle();ad.close({isEnded:false});
    assert(!(await r).ok&&club.coins===coins);
    c.add(2500000);coins=club.coins;r=club.watch('free_chest');await settle();ad.close({isEnded:true});
    assert((await r).ok&&club.coins>coins);
  }
  // The native H5 close event is authoritative, even with a second SDK present.
  {
    const calls=[],ad=fakeTapAd();
    const bridge={showRewarded(o){calls.push('bridge');o.onClose();o.onRewarded();}};
    const adBreak=()=>calls.push('adBreak');
    const win=fakeWindow({PoolsideAds:bridge,tap:tapWith(ad),adBreak});
    const {ads}=host(win);
    assert(!ads.ready('interstitial'));
    const viaTap=ads.show('tickets');await settle();assert(ad.shows===1&&!calls.length);
    ad.close({isEnded:true});assert(await viaTap);
    delete win.tap;
    assert(await ads.show('tickets')===false&&calls[0]==='bridge');
    delete win.PoolsideAds;
    ads.show('tickets');assert.deepStrictEqual(calls,['bridge','adBreak']);
  }
  // Bridge: first terminal callback wins; rejected promise counts as failure; timeout releases.
  {
    let last;
    const win=fakeWindow({PoolsideAds:{showRewarded(o){last=o;},showInterstitial(o){last=o;}}}),{ads}=host(win);
    let run=ads.show('tickets');last.onRewarded();last.onClose();assert(await run===true);
    run=ads.show('tickets');last.onError();last.onRewarded();assert(await run===false);
    run=ads.show('leave_break','interstitial');last.onClose();assert(await run===true);
    run=ads.show('tickets');win.advance(180000);assert(await run===false);
    win.PoolsideAds.showRewarded=()=>Promise.reject(Error('no fill'));
    assert(await ads.show('tickets')===false);
  }
  // adBreak: viewed only with adViewed and a viewed status; portrait at beforeReward never shows.
  {
    let opts;
    const win=fakeWindow({adBreak(o){opts=o;}}),{ads,state}=host(win);
    let shown=0,run=ads.show('tickets');
    opts.beforeReward(()=>shown++);opts.adViewed();opts.adBreakDone({breakStatus:'viewed'});
    assert(await run===true&&shown===1);
    run=ads.show('tickets');opts.beforeReward(()=>shown++);opts.adDismissed();opts.adBreakDone({breakStatus:'dismissed'});
    assert(await run===false);
    run=ads.show('tickets');state.portrait=true;opts.beforeReward(()=>shown++);
    assert(await run===false&&shown===2);state.portrait=false;
    run=ads.show('tickets');win.advance(BREAK_START_MS);assert(await run===false);
    run=ads.show('leave_break','interstitial');opts.beforeAd();win.advance(BREAK_START_MS);assert(ads.busy);
    opts.adBreakDone({breakStatus:'viewed'});assert(await run===true);
  }
}
function testTapHost(){
  const {vibrate}=require('./src/platform/tap.js');
  const {readCapsule,isTapHost}=require('./src/platform/environment.js');
  const calls=[];
  assert(!vibrate({})&&vibrate({tap:{vibrateShort:o=>{calls.push(o.type);return Promise.reject(Error('style is not support'));}}},'medium'));
  assert(!vibrate({tap:{vibrateShort(){throw Error('x');}}})&&calls[0]==='medium');
  const view={innerWidth:844,innerHeight:390,devicePixelRatio:3,navigator:{userAgent:'Mozilla/5.0'}};
  assert(!isTapHost(view)&&readCapsule(view)===null);
  // Host rectangle in CSS pixels.
  const rect={left:740,top:16,right:828,bottom:48,width:88,height:32};
  assert.deepStrictEqual(readCapsule({...view,tap:{getMenuButtonBoundingClientRect:()=>rect}}),rect);
  // Only right/bottom given.
  assert.deepStrictEqual(readCapsule({...view,tap:{getMenuButtonBoundingClientRect:()=>({right:828,bottom:48,width:88,height:32})}}),rect);
  // Physical pixels fold back by dpr.
  const physical={left:2220,top:48,right:2484,bottom:144,width:264,height:96};
  assert.deepStrictEqual(readCapsule({...view,tap:{getMenuButtonBoundingClientRect:()=>physical}}),rect);
  // Unreadable: estimate 88x34 at the top right, at least 16 from the safe edge.
  const guess={left:844-16-88,top:16,right:844-16,bottom:50,width:88,height:34};
  for(const get of [undefined,()=>null,()=>({width:0,height:0,left:1,top:1}),()=>{throw Error('x');},()=>({left:10,top:300,width:88,height:34}),()=>({left:740,top:-10,width:88,height:34})])
    assert.deepStrictEqual(readCapsule({...view,tap:get?{getMenuButtonBoundingClientRect:get}:{}}),guess);
  assert.deepStrictEqual(readCapsule({...view,navigator:{userAgent:'Mozilla/5.0 TapTap/2.80'}},{right:44,top:8}),
    {left:844-44-88,top:16,right:844-44,bottom:50,width:88,height:34});
}
// The player's TapTap name and picture: probed at every step, silent whenever a step is missing or fails.
function testTapPlayer(){
  const {createPlayer,cleanName,cleanAvatar}=require('./src/platform/tap.js');
  const user={nickName:'  阿澈\u200b<b>x</b>\n ',avatarUrl:'https://img.example.com/avatar/abc/46'};
  const rect={left:24,top:12,width:36,height:36};
  function host({granted=false,answer={userInfo:user},...over}={}){
    const log={settings:0,infos:[],buttons:[],destroyed:0,timers:[]};
    const tap={
      getSetting(o){log.settings++;o.success({authSetting:granted?{'scope.userInfo':true}:{}});},
      getUserInfo(o){log.infos.push(o);granted?o.success({userInfo:user}):o.fail({errCode:6});},
      createUserInfoButton(o){
        const b={o,onTap(f){b.tap=()=>f(typeof answer==='function'?answer():answer);},show(){},destroy(){log.destroyed++;}};
        log.buttons.push(b);return b;
      },...over};
    for(const k in tap)if(tap[k]===undefined)delete tap[k];
    const changes=[];
    const win={tap,setTimeout(f,ms){log.timers.push([f,ms]);return log.timers.length;},clearTimeout(){}};
    return {log,changes,player:createPlayer(win,info=>changes.push(info))};
  }
  // Authorised before: fetched silently at start, without credentials, cleaned up.
  let h=host({granted:true});
  assert(h.player.get()===null);h.player.start();
  assert.deepStrictEqual(h.player.get(),{name:'阿澈<b>x</b>',avatar:'https://img.example.com/avatar/abc/132'});
  assert(h.log.settings===1&&h.log.infos.length===1&&h.log.infos[0].withCredentials===false&&h.changes.length===1&&!h.log.buttons.length);
  // With the name in hand a tap on the picture is the lobby's own again.
  assert(h.player.request(rect)===false&&!h.log.buttons.length);
  // Not authorised: nothing is fetched and nothing is shown until the player taps the picture.
  h=host();h.player.start();
  assert(h.player.get()===null&&h.log.settings===1&&!h.log.infos.length&&!h.log.buttons.length&&!h.changes.length);
  // The tap puts the host's own button over the picture, once; the player's tap on that brings the name.
  assert(h.player.request(rect)===true&&h.log.buttons.length===1&&h.player.asking);
  const style=h.log.buttons[0].o.style;
  assert(h.log.buttons[0].o.withCredentials===false&&style.left===24&&style.top===12&&style.width===36&&style.height===36);
  h.log.buttons[0].tap();
  assert(h.player.get().name==='阿澈<b>x</b>'&&h.log.destroyed===1&&!h.player.asking&&h.changes.length===1&&h.player.request(rect)===false);
  // Refused (103): the button goes and this session does not ask again.
  h=host({answer:{errCode:103,errMsg:'auth deny'}});h.player.start();
  assert(h.player.request(rect)===true);h.log.buttons[0].tap();
  assert(h.player.get()===null&&h.log.destroyed===1&&h.player.request(rect)===false&&h.log.buttons.length===1&&!h.changes.length);
  // Asked once a session. Left alone, the button is taken away after a while (or when the player does something else).
  h=host();assert(h.player.request(rect)===true&&h.log.timers.length===1&&h.log.timers[0][1]>=5000);
  h.log.timers[0][0]();assert(h.log.destroyed===1&&!h.player.asking);
  assert(h.player.request(rect)===false&&h.log.buttons.length===1);
  // A second tap that reaches the page while the button is up means the host's button did not cover the
  // picture (not drawn, or drawn elsewhere): it goes, and the tap opens the lobby's own panel.
  h=host();assert(h.player.request(rect)===true&&h.player.request(rect)===false&&h.log.destroyed===1&&!h.player.asking);
  assert(h.player.request(rect)===false&&h.log.buttons.length===1);
  h=host();assert(h.player.request(rect)===true);h.player.dismiss();assert(h.log.destroyed===1&&h.player.request(rect)===false);
  // Missing pieces: no host, no settings call, no button call, calls that throw. All fall back without a word.
  for(const win of [{},{tap:{}},{tap:{getUserInfo(){throw Error('x');},getSetting(){throw Error('x');},createUserInfoButton(){throw Error('x');}}}]){
    const p=createPlayer(win);p.start();
    assert(p.get()===null&&p.request(rect)===false&&!p.asking);p.dismiss();
  }
  h=host({granted:true,getSetting:undefined});h.player.start();assert(h.player.get()===null&&!h.log.infos.length);
  h=host({createUserInfoButton:undefined});h.player.start();assert(h.player.request(rect)===false);
  h=host({createUserInfoButton:()=>null});assert(h.player.request(rect)===false&&h.player.request(rect)===false);
  assert(host().player.request(null)===false&&host().player.request({left:0,top:0,width:0,height:0})===false);
  // No picture: the name alone. Neither: nothing. Only http(s) addresses are taken; long names are cut.
  const only=u=>{const x=host({granted:true});const t={...user};Object.assign(user,u);x.player.start();Object.assign(user,t);return x.player.get();};
  assert.deepStrictEqual(only({avatarUrl:''}),{name:'阿澈<b>x</b>',avatar:''});
  assert.deepStrictEqual(only({nickName:'',avatarUrl:'javascript:alert(1)'}),null);
  assert.deepStrictEqual(only({nickName:null}),{name:'',avatar:'https://img.example.com/avatar/abc/132'});
  assert(cleanAvatar('data:image/png;base64,AAAA')===''&&cleanAvatar('https://a.example/x.png" onerror="x')===''&&cleanAvatar('http://a.example/x/0')==='http://a.example/x/132'&&cleanAvatar(7)==='');
  assert([...cleanName('一二三四五六七八九十一二三四五')].length===12&&cleanName('一二三四五六七八九十一二三四五').endsWith('…')&&cleanName('😀'.repeat(12))==='😀'.repeat(12)&&cleanName(undefined)==='');
  // The lobby is told the name and the picture; without them the name is empty and the preset that goes with the hand stands in.
  const club=createClub({now:()=>0});
  assert.deepStrictEqual([model.lobby(club,{}).player.name,model.lobby(club,{}).player.photo,model.lobby(club,{}).player.face],['','','goggles']);
  const told=model.lobby(club,{player:{name:'阿澈',avatar:'https://a.example/x/132'}}).player;
  assert(told.name==='阿澈'&&told.photo==='https://a.example/x/132'&&told.face==='goggles');
  // The controller reads it from the host each time the lobby is drawn.
  let who=null;
  const t=visit(createClub({now:()=>0,load:()=>({v:SAVE,hand:'male'})}),{host:{player:()=>who}});
  assert(t.layer('base').d.player.name==='');
  who={name:'阿澈',avatar:''};t.app.refresh();
  assert(t.layer('base').d.player.name==='阿澈'&&t.layer('base').d.player.photo==='');
  // Avatars: the account picture is a choice only while there is one; presets open with the club's level.
  const {AVATARS}=require('./src/avatars.js');
  t.press('profile');assert(t.view.panel==='avatar'&&t.layer('panel').d.photo===''&&t.layer('panel').d.selected==='goggles');
  t.press('avatar','host');assert(t.layer('panel').d.selected==='goggles');
  const high=AVATARS.find(a=>a.level>1);
  t.press('locked',high.id);t.press('avatar',high.id);assert(t.layer('panel').d.selected==='goggles'&&t.ui.toasts.some(x=>x.text.includes(high.level+' 级')));
  t.press('avatar','dawn');assert(t.layer('panel').d.selected==='dawn'&&t.view.panel==='avatar');
  t.press('close');assert(t.view.panel===''&&t.layer('base').d.player.face==='dawn');
  t.press('profile');
  who={name:'阿澈',avatar:'https://a.example/x/132'};t.app.refresh();
  // A picked preset beats the account picture until the account picture is picked back.
  assert(t.layer('panel').d.photo==='https://a.example/x/132'&&t.layer('panel').d.selected==='dawn');
  t.press('close');assert(t.layer('base').d.player.photo===''&&t.layer('base').d.player.face==='dawn');
  t.press('profile');
  t.press('avatar','host');assert(t.layer('panel').d.selected==='host');
  t.press('close');assert(t.view.panel===''&&t.layer('base').d.player.photo==='https://a.example/x/132');
  // The pick is saved; a preset the level has not reached and unknown ids are not.
  const box={data:{v:SAVE,avatar:'medal',hand:'female'}};
  let saved=createClub({now:()=>0,load:()=>box.data,save:x=>{box.data=JSON.parse(JSON.stringify(x));}});
  assert(saved.avatar==='medal'&&!saved.setAvatar('medal')&&!saved.setAvatar('nope')&&!saved.setAvatar(high.id));
  assert(saved.setAvatar('bob')&&box.data.avatar==='bob');
  saved=createClub({now:()=>0,load:()=>box.data});
  assert(saved.avatar==='bob'&&model.lobby(saved,{}).player.face==='bob'&&createClub({now:()=>0,load:()=>({v:SAVE,avatar:'nope'})}).avatar==='');
  assert(model.lobby(createClub({now:()=>0,load:()=>({v:SAVE,hand:'female'})}),{}).player.face==='whitecap');
  assert(saved.avatars().length===AVATARS.length&&saved.avatars().filter(a=>!a.locked).length===AVATARS.filter(a=>a.level<=1).length);
}
async function testAssets(){
  const {createAssets}=require('./src/platform/assets.js');
  const manifest={wave:{url:'assets/wave.1.webp',size:3},hull:{url:'assets/hull.2.bin',size:4,mesh:{layout:[],start:4,size:4}}};
  const asked=[];let script=[];
  const fetch=async url=>{
    asked.push(url);const r=script.shift()||'ok';
    if(r==='throw')throw Error('offline');
    const body=r==='short'?new Uint8Array(2):r==='404'?new Uint8Array(9):new Uint8Array(url.endsWith('.bin')?4:3);
    return {ok:r!=='404',status:r==='404'?404:200,arrayBuffer:async()=>body.buffer,blob:async()=>({size:body.length})};
  };
  const assets=createAssets(manifest,{fetch,base:'x/',wait:async()=>{}});
  assert(assets.url('wave')==='x/assets/wave.1.webp'&&(await assets.blob('wave')).size===3);
  assert(assets.has('wave')&&!assets.has('half_wave'));
  script=['throw','404'];
  const mesh=await assets.mesh('hull');
  assert(mesh.bytes.length===4&&mesh.start===4&&asked.slice(-3).every(u=>u==='x/assets/hull.2.bin'));
  script=['short','short','short'];asked.length=0;
  await assert.rejects(assets.bytes('hull'));assert(asked.length===3);
  await assert.rejects(async()=>assets.bytes('nope'));
  // A failed request leaves nothing behind: the next call fetches again.
  assert((await assets.bytes('hull')).length===4&&asked.length===4);
  let stalled=true,signal;
  const interrupted=createAssets(manifest,{fetch:(url,opts)=>{
    signal=opts.signal;return stalled?new Promise(()=>{}):fetch(url);
  },timeout:30});
  await assert.rejects(interrupted.bytes('wave'),/中断/);
  assert(signal.aborted);
  stalled=false;
  assert.equal((await interrupted.bytes('hull')).length,4);
  stalled=true;
  const pending=interrupted.blob('wave');
  interrupted.close();
  await assert.rejects(pending,/中断/);
  await assert.rejects(interrupted.blob('wave'),/已关闭/);
}
// View models: what the interface is told, for a host with rewarded ads and one without.
function testModel(){
  const c=clock(),ads=createClub({now:c.now,showAd:()=>true,load:()=>({v:SAVE,stats:SEASONED})}),bare=createClub({now:c.now});
  const thumb=id=>'t/'+id;
  // Fresh accounts can immediately opt in to lobby rewards.
  {
    const fresh=model.lobby(createClub({now:c.now,showAd:()=>true}),{selected:'sunset',thumb,now:c.now()});
    assert(fresh.chest&&fresh.boost&&fresh.tickets===3&&fresh.topup.coin&&fresh.topup.ticket&&fresh.venues.slice(1).every(v=>v.state==='trial'));
  }
  let d=model.lobby(ads,{selected:'sunset',thumb,now:c.now()});
  assert(d.player.name===''&&d.player.level===1&&d.player.xp===0&&d.player.xpNext>0&&!d.banner&&d.entries.rank&&d.badges.rank===0);
  assert.deepStrictEqual([d.wallet,d.vip,d.ticketCost,d.selected,d.topup],[{coins:0,tickets:3},false,1,'sunset',{coin:true,ticket:true}]);
  assert.deepStrictEqual(d.venues.map(v=>v.state),VENUES.map(v=>v===BAY?'open':'trial'));
  assert(d.venues.every(v=>v.thumb==='t/'+v.id&&v.best===0)&&d.venues[1].unlock==='泳社 2 级开放'&&d.venues[0].unlock==='');
  assert(d.chest.state==='ad'&&d.chest.seconds===0&&d.chest.left===M.ads.PLACEMENT.free_chest.daily&&d.badges.checkin===true);
  assert.deepStrictEqual(d.boost,{state:'ad',mult:2,meters:1000});
  // Nothing that needs an ad is offered where no ad can play, and nothing is given in its place.
  d=model.lobby(bare,{selected:'nope',now:c.now()});
  assert(d.chest===null&&d.selected==='sunset'&&!d.topup.coin&&!d.topup.ticket);
  assert.deepStrictEqual(d.venues.map(v=>v.state),VENUES.map(v=>v===BAY?'open':'locked'));
  assert(!model.checkin(bare).canDouble&&model.checkin(ads).canDouble);
  assert(!model.topup(bare,'coin').offers.length&&!model.topup(bare,'ticket').offers.length);
  assert(model.tasks(bare,{now:c.now()}).list.every(t=>!t.swap)&&!model.tasks(bare,{now:c.now()}).swapsLeft);
  assert(model.tasks(ads,{now:c.now()}).list.every(t=>t.swap)&&model.tasks(ads,{now:c.now()}).swapsLeft===1);
  assert(model.wardrobe(bare).items.every(i=>!i.trial)&&model.wardrobe(ads).items.some(i=>i.trial));
  // The ticket top-up names what the ad pays; a full wallet is told so.
  assert.deepStrictEqual(model.topup(ads,'ticket').offers.map(o=>[o.id,o.reward,o.left]),[['tickets',{kind:'ticket',amount:3},M.ads.PLACEMENT.tickets.daily]]);
  assert(model.topup(ads,'coin').offers[0].reward.amount===M.ads.PLACEMENT.free_chest.reward.coins[0]);
  assert(model.topup(ads,'coin').offers.every(o=>o.state==='ready'&&!o.disabled&&o.seconds===0));
  // A full ticket wallet, a chest on cooldown and a spent daily cap are listed but cannot be tapped.
  {
    const clubOf=seed=>createClub({now:c.now,showAd:()=>true,load:()=>({stats:SEASONED,...seed})});
    const day=M.calendar.dayOf(c.now()),states=(club,kind)=>model.topup(club,kind).offers.map(o=>[o.state,o.disabled,o.seconds]);
    assert.deepStrictEqual(states(ads,'ticket'),[['ready',false,0]]);
    assert.deepStrictEqual(states(clubOf({v:SAVE,day,tickets:8}),'ticket'),[['full',true,0]]);
    assert.deepStrictEqual(states(clubOf({v:SAVE,day,tickets:2}),'ticket'),[['ready',false,0]]);
    assert.deepStrictEqual(states(clubOf({v:SAVE,day,ads:{used:{free_chest:1},last:{free_chest:c.now()-5000}}}),'coin'),[['wait',true,M.ads.PLACEMENT.free_chest.cooldown-5]]);
    assert.deepStrictEqual(states(clubOf({v:SAVE,day,ads:{used:{free_chest:M.ads.PLACEMENT.free_chest.daily,tickets:6}}}),'coin'),[['out',true,0]]);
  }
  // Monday noon: the daily list resets at midnight, the weekly one next Monday.
  assert.strictEqual(model.tasks(ads,{now:c.now()}).resetSeconds,43200);
  assert.strictEqual(model.tasks(ads,{tab:'weekly',now:c.now()}).resetSeconds,43200+6*86400);
  const tasks=model.tasks(ads,{now:c.now()});
  assert(tasks.list.length===ads.tasks().daily.length&&tasks.list.every(t=>/^daily:\d$/.test(t.id)&&t.state==='doing'&&t.go&&t.goal>0));
  assert.deepStrictEqual(tasks.activity.nodes.map(n=>n.state),['locked','locked','locked','locked','locked']);
  // Progress is told in the task's own unit: an hour of swimming reads 60/60 minutes, not 3,600/3,600.
  const timed=Object.create(ads),drawn=ads.tasks();
  timed.tasks=()=>({...drawn,daily:[{...drawn.daily[0],stat:'seconds',unit:'min',goal:300,progress:299,done:false},{...drawn.daily[1],stat:'streak',unit:'s',goal:90,progress:45.6}],
    weekly:[{...drawn.weekly[0],stat:'seconds',unit:'min',goal:3600,progress:3600,done:true}]});
  const told=t=>[t.value,t.goal,t.unit];
  assert.deepStrictEqual(model.tasks(timed,{tab:'weekly',now:c.now()}).list.map(told),[[60,60,'分钟']]);
  assert.deepStrictEqual(model.tasks(timed,{now:c.now()}).list.map(told),[[4,5,'分钟'],[45,90,'秒']]);
  assert.deepStrictEqual(told(model.hudTask(timed)),[4,5,'分钟']);
  assert(tasks.list.every(t=>typeof t.unit==='string'));
  for(const t of [...M.tasks.DAILY,...M.tasks.WEEKLY])assert(t.stat==='seconds'?t.unit==='min'&&t.goal%60===0:['streak','float'].includes(t.stat)?t.unit==='s':!t.unit,t.id);
  // Seven days, today first; the seventh carries the band.
  const days=model.checkin(ads).days;
  assert(days.length===7&&days[0].state==='today'&&days.slice(1).every(x=>x.state==='future')&&days[6].big&&days[6].reward.kind==='gear');
  // 更衣室：手表上架后有页签；美甲「本色」、手表「不戴」各是一件物品，没戴的时候它就是穿着的那件。
  let w=model.wardrobe(ads,{mode:'locker',slot:'watch'});
  assert.deepStrictEqual([w.slots.map(x=>x.id),w.slot,w.mode],[['band','watch','nail'],'watch','locker']);
  assert(w.items.find(i=>i.id===model.BARE).equipped&&w.items.find(i=>i.id===model.UNWORN.watch).equipped);
  assert.deepStrictEqual(w.items.filter(i=>i.slot==='watch').map(i=>i.id).slice(0,2),['watch_none','dive_basic']);
  ads.setHand('female');w=model.wardrobe(ads,{slot:'nail'});
  assert(w.slot==='nail'&&!w.items.find(i=>i.id===model.BARE).equipped&&w.items.find(i=>i.id==='nail_nude').equipped);
  // The swimmer screen shows what the first pick will be wearing.
  let sw=model.swimmer(bare,{first:true,selected:'female'});
  assert(sw.first&&sw.nail==='nail_nude'&&sw.options.length===2&&sw.nails.map(n=>n.id).join()==='nail_none,nail_nude');
  assert(model.swimmer(bare,{first:true,selected:'male'}).nail===model.BARE&&model.swimmer(bare,{first:true,selected:'female',nail:model.BARE}).nail===model.BARE);
  // Achievements: one row a record, a tab for each group, timed ones without a backwards bar.
  let a=model.achievements(ads);
  assert(a.rows.length===ads.achievements().length&&a.done===0&&a.total>a.rows.length&&a.claimTotal.amount===0&&a.tab==='all');
  assert(a.rows.every(r=>a.tabs.some(t=>t.id===r.cat)&&r.state==='doing'&&r.goal>0&&r.tier===1));
  // The description is the table's own wording; the best time so far travels in its own field.
  assert(a.rows.filter(r=>r.order==='min').every(r=>r.value===0&&r.best===null&&/最快单[趟圈]用时$/.test(r.desc)));
  assert(a.tabs.slice(1).every(t=>a.rows.some(r=>r.cat===t.id))&&model.achievements(ads,{tab:'nope'}).tab==='all');
  // In the pool the numbers are the club's: a reloaded page keeps the visit although game.s starts over.
  const game=createGame({layers(){},stop(){},play(){}},ads),s=game.s;
  ads.admit('sunset');const before={level:ads.level(),speed:ads.read('all.speed'),meters:ads.read('all.sessionMeters')};
  ads.track('distance',{venue:'sunset',meters:61});ads.track('length',{venue:'sunset',seconds:25});ads.track('speed',{venue:'sunset',mps:1.84});
  ads.track('time',{venue:'sunset',dt:42,moving:true});
  const h=model.hud(s,ads,{task:model.hudTask(ads),hint:'x'});
  assert(h.distance===61&&h.coins===Math.floor(61/COIN)&&h.lap.index===ads.session().lengths+1&&h.lap.length===25&&h.speed.best>=1.84&&h.hint==='x');
  {
    const rain=createClub({now:c.now});rain.admit('sunset');rain.track('length',{venue:'sunset',seconds:31.26});
    const row=model.achievements(rain).rows.find(r=>r.id==='fastest_sunset');
    assert(row.state==='doing'&&row.best===31.3&&row.value===0&&row.desc==='落日湾最快单趟用时'&&row.unit==='s');
  }
  assert(h.pace.gear===0&&h.pace.gearName==='滑行'&&h.pace.stamina===1&&h.speed.zone==='glide'&&h.speed.max===s.pace.max);
  assert(h.task&&h.task.name&&h.task.goal>0&&!h.task.name.startsWith('每日 · 今日'));
  const p=model.pause(s,ads);
  assert(p.distance===61&&p.coins===Math.floor(61/COIN)&&p.seconds===42&&!p.trial&&!p.preview&&p.venue.name==='落日湾');
  assert.strictEqual(model.result(ads),null);
  ads.leave();
  let r=model.result(ads,{before,thumb});
  assert(r.distance===61&&r.coins===Math.floor(61/COIN)&&r.xp===61&&r.seconds===42&&r.topSpeed===1.84&&r.venue.thumb==='t/sunset'&&r.sponsor===40);
  // A first visit has nothing to beat: no record is called against an empty best.
  assert(!r.records.distance&&!r.records.topSpeed&&r.level.level===1&&r.level.start===0&&r.level.xp===61);
  // Without the snapshot nothing is called a record and the bar does not move.
  r=model.result(ads);
  assert(!r.records.distance&&!r.records.topSpeed&&r.level.start===r.level.xp&&r.level.level===ads.level().level);
  // From the second visit on a record is a better mark than the one before; equalling the best
  // (top speed is capped, so that is where good swimmers end up) is not.
  const again=(meters,mps)=>{
    const snap={level:ads.level(),speed:ads.read('all.speed'),meters:ads.read('all.sessionMeters')};
    if(!ads.tickets)c.add(86400000);
    assert(ads.admit('sunset'));ads.track('distance',{venue:'sunset',meters});ads.track('speed',{venue:'sunset',mps});ads.leave();
    return model.result(ads,{before:snap}).records;
  };
  assert.deepStrictEqual(again(70,PACE.top),{distance:true,topSpeed:true});
  assert.deepStrictEqual(again(70,PACE.top),{distance:false,topSpeed:false});
  assert.deepStrictEqual(again(80,2),{distance:true,topSpeed:false});
  a=model.achievements(ads);
  const row=a.rows.find(x=>x.state==='claim'),real=ads.achievements().find(x=>x.id===row.id);
  assert(row.reward.amount===real.due.coins&&real.due.coins>0&&a.claimTotal.amount===a.rows.filter(x=>x.state==='claim').reduce((n,x)=>n+x.reward.amount,0));
  assert(a.tabs[0].badge>0&&a.tabs[0].badge===ads.badges().achievements&&model.lobby(ads,{now:c.now()}).badges.achievements===a.tabs[0].badge);
  // Sound is on or off; the five-step slider shows the two ends.
  bare.setSetting('music',false);
  assert.deepStrictEqual(model.settings(bare),{music:0,ambient:100,vibrate:false,calm:false,zen:false,quiet:false,analytics:true,canVibrate:false,quality:'auto',fps:60,scale:100,scales:require('./src/platform/quality.js').SCALES,qualities:require('./src/platform/quality.js').QUALITIES,version:'',playerId:''});
  assert(model.settings(bare,{canVibrate:true}).vibrate);
  assert.deepStrictEqual(model.rewards(ads,{coins:5,xp:7,tickets:1,item:'coral_cord'}).map(x=>x.kind),['coin','ticket','xp','gear']);
  for(const why of ['unavailable','preview','busy','active','cap','cooldown','full','vip','signed','none','invalid'])assert(model.adReason(why));
}
// The controller: what each tap on the interface does to the club and the game.
async function testApp(){
  const c=clock();
  const fresh=(extra={},seed)=>{
    const box=store(c,{showAd:()=>true,...extra});
    if(seed)box.data=seed;
    const club=createClub(box.host);
    return {box,club,t:visit(club,{host:{now:c.now,canVibrate:true}})};
  };
  // First visit: pick the hand first, then the lacquer the player chose goes on top of the starter one.
  let {club,t,box}=fresh();
  assert(t.view.panel==='swimmer'&&t.layer('panel').d.selected==='female'&&t.layer('panel').d.nail==='nail_nude');
  t.press('pick','nope');t.press('pick','male');assert(t.layer('panel').d.selected==='male'&&t.layer('panel').d.nail===model.BARE&&club.hand==='');
  t.press('open','settings');assert.equal(t.layer('panel').d.fps,60);
  t.press('quality','eco');assert.equal(t.layer('panel').d.fps,60);
  t.press('fps','30');t.press('fps','120');t.press('close');
  assert.equal(t.layer('panel').d.selected,'male');assert(!club.hand);
  assert.equal(createClub(box.host).ledger.fps,30);
  t.press('pick','female');t.press('nail',model.BARE);t.press('confirm-swimmer','female');
  assert(club.hand==='female'&&club.ledger.nail==='none'&&t.view.panel===''&&box.data.hand==='female');
  // (This player signed in twice long ago: the third time is an achievement.)
  ({club,t}=fresh({},{v:SAVE,signin:{last:M.calendar.dayOf(c.now())-10,step:1,total:2,streak:2,best:2}}));
  t.press('confirm-swimmer','female');assert(club.hand==='female'&&club.ledger.nail==='nude');
  // Later the same screen is reached from the locker's swimmer tab and can be closed; the avatar opens the avatar picker.
  t.press('profile');assert(t.view.panel==='avatar');t.press('close');
  t.press('open','swimmer');assert(t.view.panel==='swimmer'&&!t.layer('panel').d.first);
  t.press('pick','male');t.press('close');assert(club.hand==='female'&&t.view.panel==='');
  // Entries without data do nothing.
  for(const [act,arg] of [['open','nope'],['quality','high'],['skin','1']]){t.press(act,arg);assert(t.view.panel===''&&!t.view.pop);}
  // Sign-in: the reward shows once and the second tap is nothing.
  t.press('open','checkin');assert(t.view.panel==='checkin'&&t.layer('panel').d.days[2].state==='today'&&!t.ui.again.panel);
  t.press('checkin');
  assert(t.view.pop==='renderReward'&&club.coins===M.signin.CYCLE[2].coins&&t.layer('pop').d.rewards[0].amount===M.signin.CYCLE[2].coins&&t.layer('panel').d.days[2].state==='claimed');
  // The panel was redrawn with new data, not opened again; the achievement line waits for the pop-up to go.
  assert(t.ui.again.panel&&!t.ui.again.pop&&!t.ui.toasts.some(x=>x.ic==='trophy'));
  t.press('checkin');t.press('close');assert(t.view.pop==='renderReward'&&t.view.panel==='checkin','a pop-up takes the taps first');
  t.ok();t.press('checkin');assert(club.coins===M.signin.CYCLE[2].coins&&!t.view.pop&&t.ui.toasts.some(x=>x.ic==='trophy'&&x.text.includes('晨泳打卡')));
  t.press('close');assert(t.view.panel===''&&t.layer('base').d.badges.checkin===false);
  // The doubled sign-in is the ad's reward; a failed ad signs nothing.
  let adOk=false;
  ({club,t}=fresh({showAd:()=>adOk},{v:SAVE,hand:'male',stats:SEASONED}));
  t.press('open','checkin');t.press('checkin-double');await settle();
  assert(club.coins===0&&club.signin().canSign&&!t.view.pop&&t.ui.toasts.pop().tone==='warn');
  adOk=true;t.press('checkin-double');await settle();
  assert(club.coins===2*M.signin.CYCLE[0].coins&&!club.signin().canSign&&t.view.pop==='renderReward'&&t.layer('pop').d.rewards[0].amount===2*M.signin.CYCLE[0].coins);
  t.ok();t.press('close');
  // A save that is in the pool without a hand picked (none can be made any more: the pick comes before the first
  // entry): leaving shows the settlement, then the level reward, and only then asks for the hand.
  {
    const first=fresh({},{v:SAVE,active:'sunset'}),v=first.t;
    assert(first.club.hand===''&&v.view.base==='hud'&&v.view.panel==='pause');
    first.club.track('distance',{venue:'sunset',meters:260});
    v.press('leave');v.press('leave-now');await settle();
    assert.deepStrictEqual(v.view.panels,['result']);assert(!v.view.pop);
    v.press('claim-result');
    assert(v.view.pop==='renderReward'&&v.layer('pop').d.kind==='levelup'&&v.view.panel==='');
    v.press('ok');
    assert(!v.view.pop&&v.view.panel==='swimmer'&&v.layer('panel').d.first);
    v.press('close');v.press('confirm-swimmer','male');assert(first.club.hand==='male'&&v.view.panel==='');
  }
  // Without an ad host the double entry is refused with a line of text and pays nothing.
  ({club,t}=fresh({showAd:undefined}));t.press('confirm-swimmer','male');
  t.press('open','checkin');assert(!t.layer('panel').d.canDouble);
  t.press('checkin-double');await settle();assert(club.coins===0&&club.signin().canSign&&t.ui.toasts.pop().text==='广告暂不可用');
  t.press('close');t.press('chest');t.press('topup','coin');t.press('topup','ticket');await settle();
  assert(club.coins===0&&club.tickets===3&&!t.view.pop&&t.layer('base').d.chest===null);

  // Tasks and achievements are claimed from their panels; what was granted is shown once.
  ({club,t}=fresh({},{v:SAVE,coins:1000,hand:'male'}));
  assert(t.view.panel===''&&club.coins===1000);
  club.admit('sunset');club.track('distance',{venue:'sunset',meters:400});club.track('time',{venue:'sunset',dt:300,moving:true});club.leave();club.dismiss();
  club.notices.length=0;t.app.refresh();
  assert(t.view.pop==='renderReward'&&t.layer('pop').d.kind==='levelup'&&t.layer('pop').d.level===club.level().level);
  t.press('open','tasks');assert(t.view.panel==='');t.ok();
  t.press('open','tasks');
  let list=t.layer('panel').d.list;const done=list.find(x=>x.state==='claim');
  assert(done&&t.layer('base').d.badges.tasks>0&&t.layer('panel').d.tabs[0].badge>0);
  let coins=club.coins;const due=club.tasks().daily.find(x=>x.kind+':'+x.slot===done.id).reward.coins;
  t.press('claim-task',done.id);
  if(t.layer('pop').d.canDouble){assert(club.coins===coins);t.press('ok');}
  assert(club.coins===coins+due&&t.view.pop==='renderReward'&&t.layer('panel').d.list.find(x=>x.id===done.id).state==='done');
  assert.deepStrictEqual(t.layer('pop').d.rewards.find(x=>x.kind==='bolt'),{kind:'bolt',amount:club.tasks().activity});
  t.ok();t.press('claim-task',done.id);assert(club.coins===coins+due&&!t.view.pop);
  const node=t.layer('panel').d.activity.nodes.find(n=>n.state==='ready');
  if(node){coins=club.coins;t.press('claim-node',node.at);if(t.layer('pop').d.canDouble)t.press('ok');assert(club.coins>coins&&t.view.pop);t.ok();}
  t.press('tab','weekly');assert(t.layer('panel').d.tab==='weekly'&&t.layer('panel').d.list.every(x=>x.id.startsWith('weekly:')));
  // "Go" leaves the panel for the place the task is done at.
  t.press('tab','daily');t.press('go','shop');assert(t.view.panel==='shop'&&t.view.panels.length===1);
  t.press('close');assert(t.view.panel==='');
  // With an ad on offer a claim asks first, because the doubled reward is the claim itself.
  t.press('open','achievements');t.press('tab','swim');
  let rows=t.layer('panel').d.rows.filter(x=>x.state==='claim');
  const minAch=M.ads.PLACEMENT.achievement_double.reward.min,single=rows.find(x=>x.reward.amount>=minAch);
  assert(rows.length>1&&single&&rows.every(x=>x.reward.amount>=minAch)&&t.layer('panel').d.tab==='swim');
  // Taking the ordinary claim from the double prompt pays base coins once.
  coins=club.coins;
  t.press('claim-ach',single.id);
  assert(t.view.pop==='renderReward'&&t.layer('pop').d.canDouble&&club.coins===coins);
  t.press('ok');
  assert(t.view.pop==='renderReward'&&!t.layer('pop').d.canDouble&&club.coins===coins+single.reward.amount);
  t.ok();
  // A 400 m swim unlocks the offer. Taking the ordinary claim is always possible.
  coins=club.coins;const rest=t.layer('panel').d.claimTotal.amount;
  assert(rest>=minAch&&!club.offer('achievement_double',{all:true}));
  t.press('claim-all');
  assert(club.coins===coins&&t.view.pop==='renderReward'&&t.layer('pop').d.canDouble);
  t.press('ok');assert(club.coins===coins+rest&&!t.layer('pop').d.canDouble);
  t.ok();assert(!t.layer('panel').d.rows.some(x=>x.state==='claim'));
  t.press('close');t.ok();
  assert(t.view.panel===''&&!club.level().claimable&&t.layer('base').d.badges.achievements===0,'level rewards are paid back in the lobby');
  {
    // Past that, claiming everything at once is worth an ad: nothing is paid before the choice, and taps wait for it.
    const {club,t}=fresh({},{v:SAVE,hand:'male',stats:{...SEASONED,all:{...SEASONED.all,meters:5000}},achievements:{distance:{reached:5,claimed:0}}});
    t.press('open','achievements');t.press('tab','swim');
    const coins=club.coins,rest=t.layer('panel').d.claimTotal.amount;
    assert(rest>=M.ads.PLACEMENT.achievement_double.reward.min&&!club.offer('achievement_double',{all:true}),'seasoned '+rest+' '+club.offer('achievement_double',{all:true})+' '+club.achievements().filter(a=>a.claimable).map(a=>a.id));
    t.press('claim-all');
    assert(t.view.pop==='renderReward'&&t.layer('pop').d.canDouble&&!t.layer('pop').d.totals&&club.coins===coins,'nothing is paid before the choice');
    t.press('double');assert(club.busy);
    t.press('ok');t.press('close');assert(t.view.pop&&club.coins===coins,'taps wait for the ad');
    await settle();
    assert(club.coins===coins+2*rest&&t.view.pop==='renderReward'&&!t.layer('pop').d.canDouble&&t.layer('pop').d.totals.coin===club.coins&&t.view.pops===1);
  }

  // Shop: a price is confirmed before it is paid; the new band can go straight on.
  t.press('open','shop');
  assert(t.view.panel==='shop'&&t.layer('panel').d.slot==='band'&&t.layer('panel').d.wallet.coins===club.coins);
  coins=club.coins;
  t.press('preview','coral_cord');assert(t.layer('panel').d.selected==='coral_cord');
  t.press('buy','coral_cord');assert(t.view.pop==='renderConfirm'&&t.layer('pop').d.cost.amount===60&&club.coins===coins);
  t.press('cancel');assert(!t.view.pop&&club.coins===coins&&!club.shop().items.find(i=>i.id==='coral_cord').owned);
  t.press('buy','coral_cord');t.press('buy-now','coral_cord');
  assert(club.coins===coins-60&&t.view.pop==='renderReward'&&t.layer('pop').d.kind==='gear'&&club.ledger.band==='deep_weave');
  t.press('equip','coral_cord');assert(club.ledger.band==='coral_cord'&&!t.view.pop&&t.layer('panel').d.items.find(i=>i.id==='coral_cord').equipped);
  t.press('buy','coral_cord');assert(!t.view.pop&&club.coins===coins-60);
  // Lacquers: bought and worn like a band, taken off through the bare item.
  t.press('slot','nail');assert(t.layer('panel').d.slot==='nail'&&t.layer('panel').d.items.find(i=>i.id===model.BARE).equipped);
  t.press('buy','nail_tea');t.press('buy-now','nail_tea');t.press('ok');
  assert(club.ledger.nail==='none'&&club.shop().items.find(i=>i.id==='nail_tea').owned);
  t.press('equip','nail_tea');assert(club.ledger.nail==='tea'&&!t.layer('panel').d.items.find(i=>i.id===model.BARE).equipped);
  t.press('equip',model.BARE);assert(club.ledger.nail==='none'&&t.layer('panel').d.items.find(i=>i.id===model.BARE).equipped);
  // The same swim enabled try-on and the daily discount.
  t.press('slot','band');
  assert(!club.offer('try_on',{item:'aurora_trail'})&&t.layer('panel').d.items.some(i=>i.trial&&i.discount));
  {
    // Past that, a try-on is an ad and the item stays unowned; the discount ad takes a fifth off the next buy today.
    const {club,t}=fresh({},{v:SAVE,hand:'male',coins:5000,stats:SEASONED});
    t.press('open','shop');t.press('slot','band');t.press('tryon','aurora_trail');await settle();
    assert(t.layer('panel').d.items.find(i=>i.id==='aurora_trail').trying&&!club.shop().items.find(i=>i.id==='aurora_trail').owned);
    const list=M.shop.ITEMS.tide_chain.price,cut=Math.round(list*M.ads.PLACEMENT.shop_discount.reward.discount);
    assert(t.layer('panel').d.items.find(i=>i.id==='tide_chain').discount);
    t.press('discount');await settle();
    let g=t.layer('panel').d.items.find(i=>i.id==='tide_chain');
    assert(g.price===cut&&g.was===list&&!g.discount&&club.offer('shop_discount'));
    const coins=club.coins;t.press('buy','tide_chain');t.press('buy-now','tide_chain');t.ok();
    g=t.layer('panel').d.items.find(i=>i.id==='shell_braid');
    assert(club.coins===coins-cut&&g.price===M.shop.ITEMS.shell_braid.price&&!g.was,'the discount is spent on one item');
  }
  // The wardrobe's shortcut to the other half replaces the panel instead of stacking.
  t.press('open','locker');assert(t.view.panel==='locker'&&t.view.panels.length===1);
  assert(t.s.fitting?.locker&&t.s.fitting.slot==='band'&&!t.app.shadesPool);
  const worn=club.shop().items.filter(x=>x.equipped).map(x=>x.id);
  t.press('slot','watch');assert(t.s.fitting.slot==='watch');
  t.press('preview','watch_none');assert.equal(t.s.fitting.id,'watch_none');
  t.press('zoom');assert.equal(t.s.fitting.zoom,2);
  t.press('slot','nail');assert(t.s.fitting.slot==='nail'&&t.s.fitting.zoom===1);
  t.press('preview','nail_none');assert.equal(t.s.fitting.id,'nail_none');
  assert.deepStrictEqual(club.shop().items.filter(x=>x.equipped).map(x=>x.id),worn);
  t.press('open','swimmer');assert(t.view.panels.join()==='locker,swimmer');
  t.press('close');t.press('close');assert(t.view.panel==='');
  assert(!t.s.fitting);

  // Settings are the saved ones and the sound follows at once.
  t.press('open','settings');
  assert(t.layer('panel').d.music===100&&t.layer('panel').d.vibrate===true);
  t.press('quality','eco');t.press('quality','unknown');
  assert.equal(t.layer('panel').d.quality,'eco');
  t.press('scale','80');t.press('scale','105');
  assert.equal(t.layer('panel').d.scale,80);
  t.press('quality','auto');
  t.press('volume','music:0');t.press('volume','ambient:25');t.press('toggle','calm');t.press('toggle','vibrate');t.press('toggle','nope');t.press('volume','nope:0');
  assert(!club.settings.music&&club.settings.ambient&&club.settings.calm&&!club.settings.vibrate&&!t.s.music&&t.s.ambient);
  assert.deepStrictEqual([t.layer('panel').d.music,t.layer('panel').d.ambient,t.layer('panel').d.calm,t.layer('panel').d.vibrate],[0,100,true,false]);
  t.press('volume','music:50');t.press('close');assert(club.settings.music&&t.s.music&&t.view.panel==='');

  // In the lobby a sideways drag on the pool picture changes the venue; on a panel it does nothing.
  const drag=(from,to)=>{t.app.pointer('down',from,.5,3);t.app.pointer('move',(from+to)/2,.5,3);t.app.pointer('up',to,.5,3);};
  drag(.7,.3);assert(t.s.venue===GARDEN&&t.view.selected==='rain'&&t.layer('base').d.selected==='rain');
  drag(.5,.53);assert(t.s.venue===GARDEN);
  drag(.3,.7);assert(t.s.venue===BAY);
  t.press('open','tasks');drag(.7,.3);assert(t.s.venue===BAY);t.press('close');
  // The top-up pop-up runs the ad and stays until it has paid.
  while(['full','early'].includes(club.offer('tickets'))){t.press('join','sunset');assert(club.active);t.stroke(.25);t.exit();}
  const tickets=club.tickets;
  t.press('topup','ticket');assert(t.view.pop==='renderTopup'&&t.layer('pop').d.offers[0].id==='tickets');
  t.press('offer','tickets');assert(club.busy);
  t.press('join','sunset');assert(!club.active,'nothing else starts while an ad plays');
  await settle();
  assert(club.tickets===tickets+3&&t.view.pop==='renderReward'&&t.layer('pop').d.rewards[0].kind==='ticket');
  t.ok();
  // The free chest pays within its range and then counts down.
  const FC=M.ads.PLACEMENT.free_chest,CD=FC.cooldown,[FLO,FHI]=FC.reward.coins;
  coins=club.coins;t.press('chest');await settle();
  assert(club.coins-coins>=FLO&&club.coins-coins<=FHI&&t.view.pop==='renderReward');
  t.ok();assert(t.layer('base').d.chest.state==='wait'&&t.layer('base').d.chest.seconds===CD);
  t.press('chest');await settle();assert(!t.view.pop&&t.ui.toasts.pop().text.includes('后可以再开'));
  // While it does, the coin top-up lists it greyed out with the time left: the button takes no tap,
  // the countdown runs by itself, and the entry comes back when the wait is over.
  t.press('topup','coin');
  let offer=()=>t.layer('pop').d.offers[0];
  assert(t.view.pop==='renderTopup'&&offer().state==='wait'&&offer().disabled&&offer().seconds===CD&&offer().note===model.clock(CD)+' 后可以再领');
  coins=club.coins;const said=t.ui.toasts.length;t.press('offer','free_chest');await settle();
  assert(!club.busy&&club.coins===coins&&t.view.pop==='renderTopup'&&t.ui.toasts.length===said);
  c.add(4000);t.app.frame();assert(offer().seconds===CD-4&&offer().note===model.clock(CD-4)+' 后可以再领'&&t.ui.again.pop,'redrawn in place of itself, without the entrance');
  c.add((CD-4)*1000);t.app.frame();assert(offer().state==='ready'&&!offer().disabled&&offer().seconds===0&&offer().note.startsWith('今天还可以领 '+(FC.daily-1)+' 次'));
  t.press('offer','free_chest');await settle();
  assert(club.coins>coins&&t.view.pop==='renderReward');t.ok();
  // An interface that can patch the pop-up is not asked to rebuild it for a second gone by, only when an entry changes state.
  {
    const patched=[],v=visit(club,{host:{now:c.now},screens:{updateTopup(node,d){patched.push(d.offers[0].seconds);return node.d.offers[0].state===d.offers[0].state;}}});
    v.press('topup','coin');
    const builds=v.calls.renders.renderTopup,was=v.layer('pop');
    c.add(1000);v.app.frame();c.add(1000);v.app.frame();v.app.frame();
    assert.deepStrictEqual(patched,[CD-1,CD-2]);assert(v.calls.renders.renderTopup===builds&&v.layer('pop')===was);
    c.add((CD-2)*1000);v.app.frame();
    assert(v.calls.renders.renderTopup===builds+1&&v.layer('pop').d.offers[0].state==='ready');
    v.press('cancel');assert(!v.view.pop);
  }
  t.app.refresh();
  const shows=t.ui.shows;
  c.add(1000);t.app.frame();assert(t.ui.shows===shows,'the countdown alone does not rebuild the lobby every second');
  c.add(2400000);t.app.frame();assert(t.layer('base').d.chest.state==='ad');

  // The reset timer must never discard the task button under a held finger.
  // Changing tabs or rolling the Beijing day still replaces the actual list.
  {
    const w=clock(),user=createClub({now:w.now,load:()=>({v:SAVE,hand:'male',stats:SEASONED}),showAd:()=>true});
    const ticks=[],a=visit(user,{host:{now:w.now},screens:{updateTaskClock(node,d){ticks.push(d.resetSeconds);}}});
    a.press('open','tasks');
    const daily=a.layer('panel'),sec=daily.d.resetSeconds;
    w.add(1000);a.app.frame();w.add(1000);a.app.frame();
    assert.equal(a.layer('panel'),daily);
    assert.deepEqual(ticks,[sec-1,sec-2]);
    a.press('tab','weekly');const week=a.layer('panel');assert.notEqual(week,daily);
    w.add(1000);a.app.frame();assert.equal(a.layer('panel'),week);
    w.add(86400000);a.app.frame();assert.notEqual(a.layer('panel'),week);
  }

  // Three minutes in the pool: the interstitial follows the leave and the settlement can then be doubled.
  const shown=[];
  ({club,t}=fresh({showAd:(id,type)=>{shown.push(id+':'+type);return true;}},{v:SAVE,hand:'male',stats:SEASONED}));
  t.press('join','sunset');
  assert(t.view.base==='hud'&&club.tickets===2);
  club.track('distance',{venue:'sunset',meters:230});club.track('time',{venue:'sunset',dt:200,moving:true});
  t.press('pause');assert(t.layer('panel').d.distance===230&&t.layer('panel').d.coins===230/COIN);
  t.press('open','settings');assert(t.view.panels.join()==='pause,settings');
  t.press('close');assert(t.view.panel==='pause');
  t.press('leave');t.press('leave-now');
  assert(club.busy&&t.view.panel==='result'&&shown.join()==='leave_break:interstitial');
  await settle();
  let res=t.layer('panel').d;
  assert(res.coins===230/COIN&&res.sponsor===40&&res.distance===230&&!res.records.distance&&res.level.from===1&&res.level.level===2&&res.level.xp===30&&res.level.start===0&&club.coins===230/COIN);
  t.press('swim-sponsor');await settle();
  assert(t.view.panel===''&&shown[1]==='swim_sponsor:rewarded'&&t.ui.toasts.pop().text==='赞助金  +40');
  // The level reward waited for the settlement to close.
  assert(t.view.pop==='renderReward'&&t.layer('pop').d.kind==='levelup'&&t.layer('pop').d.level===club.level().level);
  assert.strictEqual(club.coins,230/COIN+40+t.layer('pop').d.rewards.filter(x=>x.kind==='coin').reduce((n,x)=>n+x.amount,0));
  assert(t.layer('pop').d.unlocks.join()==='新场馆开放 · 听雨庭');
  t.press('view-venue');assert(t.s.venue.id==='rain'&&club.tickets===2&&!club.active);
  t.ok();assert(!club.level().claimable);
  // A venue behind a level opens once for an ad; that visit takes no ticket.
  ({club,t}=fresh({},{v:SAVE,hand:'male',stats:SEASONED}));
  // Both small and large shortfalls offer cancellable shop_gap funding (partial subsidy capped at 140).
  t.press('open','shop');t.press('buy','coral_cord');
  assert(t.view.pop==='renderConfirm'&&t.layer('pop').d.placement==='shop_gap'&&!club.busy);
  t.press('cancel');t.press('buy','moon_well');
  assert(t.view.pop==='renderConfirm'&&t.layer('pop').d.placement==='shop_gap'&&!club.shop().items.find(i=>i.id==='coral_cord').owned);
  t.press('cancel');
  t.press('close');
  assert(t.layer('base').d.venues[2].state==='trial');
  t.press('trial','baths');await settle();await settle();
  assert(club.active==='baths'&&club.tickets===3&&t.s.venue.id==='baths'&&t.s.stage==='swim');
  t.press('pause');assert(t.layer('panel').d.trial);
  t.press('resume');t.stroke(.25);t.exit();assert(club.entry('baths')==='locked');

  // In the pool the club's notices become HUD feedback; the lobby never sees them twice.
  ({club,t}=fresh({},{v:SAVE,hand:'male',stats:SEASONED}));
  t.press('join','sunset');t.advance(30,true);
  club.track('distance',{venue:'sunset',meters:100});t.advance(2);
  const fx=t.calls.fx.filter(f=>f.kind==='achievement');
  assert(fx.length>=1&&fx[0].name&&fx[0].reward.amount>0&&!club.notices.length&&!t.ui.toasts.length);
  // A single-venue preview shows no achievements, tasks or settlement, and leaving starts it over.
  const saved=JSON.stringify(box.data);
  const demo=visit(createClub(box.host,'canyon'));
  assert(demo.view.base==='hud'&&demo.view.panel===''&&demo.s.stage==='swim'&&demo.s.venue.id==='canyon');
  demo.advance(30,true);demo.s.club.track('distance',{venue:'canyon',meters:300});demo.advance(40,true);
  assert(!demo.calls.fx.some(f=>f.kind==='achievement'||f.kind==='coin')&&!demo.ui.toasts.length&&!demo.s.club.notices.length);
  assert(demo.layer('base').d.task===null);
  demo.press('pause');assert(demo.view.panel==='pause'&&demo.layer('panel').d.preview);
  demo.press('leave');
  assert(!demo.view.pop&&demo.view.panel===''&&demo.s.stage==='swim'&&demo.s.distance===0&&demo.s.club.active==='canyon'&&JSON.stringify(box.data)===saved);
}
// The swim HUD is refreshed every frame without being rebuilt every frame.
function testHudDriver(){
  const c=clock(),buzz=[];
  const run=extra=>{
    const club=createClub({now:c.now,load:()=>({v:SAVE,hand:'male'})});
    const t=visit(club,{screens:extra,host:{vibrate:type=>buzz.push(type)}});
    t.press('join','sunset');t.advance(1500,true);
    return t;
  };
  // Single-pass in-place updateHud: a rebuild only when the hint goes or the task bar changes.
  let t=run();
  const d=t.layer('base').d,session=t.s.club.session();
  assert(t.s.distance>20&&d.distance===Math.floor(session.meters)&&d.coins===session.coins&&d.combo===t.s.chain);
  assert(t.calls.renders.renderHud<=4&&t.calls.updates>300&&t.calls.updates<1500,JSON.stringify([t.calls.renders,t.calls.updates]));
  const kinds=()=>t.calls.fx.map(f=>f.kind+(f.kind==='achievement'?'':':'+(f.text||f.amount)));
  assert(kinds().includes('coin:1')&&kinds().includes('combo:蹬壁后可双手下划')&&kinds().includes('combo:发现 · 拾光'),kinds().join());
  assert(buzz.includes('light')&&buzz.includes('medium'));
  // A new save's first length shows three banners at most, one at a time: the water moment, the timed length, a kept-up pace.
  const banners=t.calls.fx.filter(f=>f.kind==='achievement');
  assert(banners.length>=1&&banners.length<=3&&!banners.some(f=>/项成就$/.test(f.name)),JSON.stringify(banners));
  assert(banners.some(f=>f.name==='破水而出 Ⅰ'&&f.text.includes('1.8 m/s')));
  // A venue's first timed length has nothing to beat, so it is not called a record; a faster one after it is.
  assert(t.s.lengths===1&&!kinds().some(k=>k.startsWith('record')),kinds().join());
  t.s.club.track('length',{venue:'sunset',seconds:60});t.advance(2);assert(!kinds().some(k=>k.startsWith('record')));
  t.s.club.track('length',{venue:'sunset',seconds:9});t.advance(2);assert(kinds().includes('record:本馆最快单趟 9.0 秒'),kinds().join());
  // When several do land together the backlog is merged into one banner.
  t.calls.fx.length=0;
  t.s.club.track('distance',{venue:'sunset',meters:1600});t.advance(600);
  const merged=t.calls.fx.filter(f=>f.kind==='achievement');
  assert(merged.length>=1&&merged.length<=2&&merged.some(f=>/^\d+ 项成就$/.test(f.name)&&f.reward.amount>0),JSON.stringify(merged));
  // The pace events of the swim become one line each, one at a time.
  t.calls.fx.length=0;
  const pace=t.s.pace;pace.perfects++;pace.sprints++;pace.windedAt=t.s.clock;pace.rushedAt=t.s.clock;
  t.advance(1);pace.rushedAt=t.s.clock;t.advance(1);
  assert.deepStrictEqual(kinds().filter(k=>k.startsWith('combo')),['combo:节奏完美']);
  t.advance(400);
  assert.deepStrictEqual(kinds().filter(k=>k.startsWith('combo')),['combo:节奏完美','combo:冲刺！','combo:岔气了，放慢缓一缓','combo:太快了，手臂跟不上']);
  assert(buzz.includes('heavy'));
  // Each stroke buzzes once; switched off, none do.
  buzz.length=0;t.s.club.setSetting('vibrate',false);t.advance(200,true);assert(!buzz.length);
  // Paused and resumed, the same node carries on without extra rebuilds.
  const renders=t.calls.renders.renderHud;
  t.press('pause');t.advance(60);t.press('resume');t.advance(3,true);
  assert(t.s.stage==='swim'&&t.calls.renders.renderHud<=renders+1);
}
// The real interface functions fed the real view models: nothing prints as a hole, and every tappable
// element is an action the controller answers on that screen.
async function testScreens(){
  const B=require('./tools/bundle.cjs'),vm=require('vm');
  const ui=await B.script("module.exports=require('./ui/index.js');",{globalName:'screens',minify:false});
  const node=markup=>({markup,querySelector:()=>null,querySelectorAll:()=>[]});
  const document={createElement:()=>{const t={content:{firstElementChild:null}};
    Object.defineProperty(t,'innerHTML',{set(v){t.content.firstElementChild=node(v);}});return t;}};
  const real=vm.runInNewContext(ui.js+';screens',{document,console,queueMicrotask,setTimeout(){}});
  const screens={updateHud(){},hudFeedback(){}};
  for(const k in real)if(k.startsWith('render'))screens[k]=d=>Object.assign(real[k](d),{d});
  const c=clock(2026,0,5,12);
  const seen=new Set();
  function check(t,where){
    for(const layer of ['base','panel','pop']){
      const n=t.layer(layer);
      if(!n)continue;
      assert(!n.markup.includes('ic-missing'),where+' '+layer+': missing icon');
      const text=n.markup.replace(/<svg[\s\S]*?<\/svg>/g,'');
      assert(!/undefined|NaN|\[object |null/.test(text),where+' '+layer+': '+(text.match(/.{0,60}(undefined|NaN|\[object |null).{0,40}/)||[''])[0]);
      for(const m of text.matchAll(/data-act="([^"]*)"(?:[^>]*?data-arg="([^"]*)")?/g)){
        const [,act,arg]=m,key=act+':'+(arg||'');
        seen.add(act);
        if(layer!==(t.view.pop?'pop':t.view.panel?'panel':'base'))continue;
        assert(t.app.handles(act),where+': nothing answers '+key);
      }
    }
    return t.layer(t.view.pop?'pop':t.view.panel?'panel':'base').markup;
  }
  // The default first swim ends on the podium, not the free-swim result.
  for(const ads of [true,false]){
    const box=store(c,ads?{showAd:()=>true}:{}),club=createClub(box.host),tickets=club.tickets;
    const t=visit(club,{screens,host:{now:c.now}});
    t.s.water.tick=()=>{};
    t.press('first-swim');t.advance(3000,true);
    assert.equal(t.view.panel,'podium');
    const finish=check(t,'first sprint');
    assert.match(finish,/<button class="[^"]*btn-main[^"]*" data-act="business"/);
    assert.equal((finish.match(/data-act="business"/g)||[]).length,1);
    assert(finish.includes('接待 2 位客人')&&finish.includes('每游 25 米，新增 1 位客人'));
    assert(finish.includes('data-act="training" data-arg="escort"')&&finish.includes('免券陪游'));
    for(const act of ['standings','report','race','rewards','see-island'])assert(finish.includes('data-act="'+act+'"'));
    assert.equal(finish.includes('data-act="sponsor"'),ads);
    t.press('business');
    assert.equal(t.layer('panel').d.tab,'orders');
    assert(check(t,'first order').includes('直接接待'));
    const {orderToken,choice}=t.layer('panel').d,before=club.coins;
    t.press('serve',orderToken);t.press('serve',orderToken);
    assert.equal(club.business().served,1);assert.equal(club.coins,before+choice.coins);
    assert.equal(t.layer('panel').d.tab,'gifts');
    assert(check(t,'first gift').includes('data-act="prize"'));
    t.press('close');
    assert.match(check(t,'after first order'),/<button class="[^"]*btn-main[^"]*" data-act="training"/);
    assert.equal(club.tickets,tickets);
    if(ads)continue;
    t.press('training','escort');t.press('begin');t.advance(3200,true);
    t.press('lemonade');
    const o=club.order('beam');
    t.press('pour','down');t.advance(Math.round((.18+o.duration*(o.target-.05))*60));t.press('pour','up');
    t.press('next');
    assert.match(check(t,'cafe price'),/dialog-cost[^\n]*ic-coin[^\n]*90/);
    const coins=club.coins;
    t.press('cancel');
    assert(check(t,'save the coins').includes('营业台还有 2 位客人'));
    t.press('cancel');
    assert.equal(t.view.base,'lobby');assert(!t.view.panel&&!t.view.pop);
    assert.equal(club.coins,coins);assert.equal(club.tickets,tickets);
  }
  // A day-one swimmer can leave before the first 25 m, just after it, or
  // after unlocking the companion at 50 m. All paths use the actual result controls.
  for(const ads of [true,false])for(const metres of [6,27,52]){
    const box=store(c,ads?{showAd:()=>true}:{}),club=createClub(box.host),events=[];
    const host={now:c.now,event:(k,v)=>events.push([k,v])};
    const t=visit(club,{screens,host});
    t.press('confirm-swimmer','female');t.press('join','sunset');
    t.stroke(.27);t.advance(2);club.track('distance',{meters:metres});
    t.press('pause');t.press('leave');t.press('leave-now');
    assert.equal(t.view.panel,'result');
    const result=check(t,'first exit '+metres);
    assert.equal((result.match(/data-act="business"/g)||[]).length,metres>=25?1:0);
    assert.equal(result.includes('data-arg="escort"'),metres>=50);
    assert.equal(result.includes('data-act="swim-sponsor"'),!!t.layer('panel').d.sponsor);
    assert(result.includes('data-act="claim-result"'));
    if(metres>=50){
      t.press('business');assert.equal(t.view.panel,'business');
      const token=t.layer('panel').d.orderToken;
      t.press('serve',token);t.press('serve',token);
      assert.equal(club.business().served,1);
      assert.deepEqual(events.filter(([k])=>k==='business').map(([,v])=>v.action),['open','book']);
      t.press('close');
    }
    t.press('claim-result');t.ok();
    const reloaded=visit(createClub(box.host),{screens,host});
    const lobby=check(reloaded,'first return '+metres);
    assert.equal(lobby.includes('米迎客'),metres<25);
    assert.equal(lobby.includes('去接待'),metres===27);
    assert.equal(events.filter(([k,v])=>k==='business'&&v.source==='arrival').length,0);
  }
  for(const ads of [true,false]){
    const box=store(c,ads?{showAd:()=>true}:{});
    box.data={v:SAVE,coins:2000,stats:SEASONED};
    const club=createClub(box.host),t=visit(club,{screens,host:{now:c.now,canVibrate:true,thumb:id=>'t/'+id+'.webp',version:'1.0'}});
    const tag=ads?'ads':'no ads';
    let m=check(t,tag+' first swimmer');
    assert(m.includes('男选手')&&m.includes('女选手'));
    t.press('pick','female');check(t,tag+' swimmer');t.press('confirm-swimmer','female');
    m=check(t,tag+' lobby');
    assert(m.includes('落日湾')&&m.includes('t/sunset.webp')&&m.includes('2,000')&&m.includes('data-act="join"'));
    assert.strictEqual(m.includes('data-act="chest"'),ads);
    assert(m.includes('>签到</span>')&&!m.includes('双倍签到')&&m.includes('gift-art rocking'));
    t.press('calendar');m=check(t,tag+' calendar');
    assert(m.includes('泳赛赛程')&&m.includes('本周主赛')&&m.includes('待开赛'));
    t.press('quarter','3');check(t,tag+' winter');t.press('close');
    t.press('rewards');m=check(t,tag+' rewards');
    assert(m.includes('奖励中心')&&m.includes('一键领取')&&m.includes('data-act="extra"')===ads);
    t.press('close');
    for(const id of ['rain','aurora']){t.press('venue',id);check(t,tag+' lobby '+id);}
    t.press('venue','sunset');
    for(const panel of ['checkin','tasks','achievements','shop','locker','settings','avatar','rank','events','club']){
      t.press('open',panel);m=check(t,tag+' '+panel);
      assert.strictEqual(t.view.panel,panel);
      if(panel==='checkin')assert.strictEqual(m.includes('checkin-double'),ads);
      if(panel==='avatar')assert(m.includes('av-whitecap')&&m.includes('data-act="locked"')&&!m.includes('avc-host'));
      if(panel==='locker'){
        assert(m.includes('mirror-rail')&&!m.includes('ggrid')&&!m.includes('data-act="buy"'));
        t.press('preview','jade_ring');assert.notEqual(t.s.fitting.id,'jade_ring');
        t.press('preview','coral_cord');assert.equal(t.s.fitting.id,'coral_cord');
        t.press('equip','coral_cord');assert.equal(club.ledger.band,'coral_cord');
      }
      if(panel==='tasks'){assert.strictEqual(m.includes('data-act="swap"'),ads);t.press('tab','weekly');check(t,tag+' weekly');}
      if(panel==='achievements')for(const tab of ['swim','skill','explore','collect','club','secret']){t.press('tab',tab);check(t,tag+' achievements '+tab);}
      if(panel==='shop'){
        t.press('preview','jade_ring');assert.strictEqual(check(t,tag+' shop item').includes('data-act="tryon"'),ads);
        t.press('inspect','jade_ring');
        m=check(t,tag+' on hand');assert(m.includes('碧玉金环')&&m.includes('data-act="zoom"')&&m.includes('data-act="buy"'));
        t.press('close');
        t.press('buy','coral_cord');assert(check(t,tag+' confirm').includes('60'));
        t.press('buy-now','coral_cord');check(t,tag+' new gear');t.press('equip','coral_cord');
        t.press('slot','nail');m=check(t,tag+' nails');assert(m.includes('本色')&&m.includes('人鱼姬'));
        // Two lacquers are pearly, and it is the shop that says which: the swatch gets its extra sheen for those two
        // only, and again on the big picture when one of them is looked at.
        assert.deepStrictEqual(t.layer('panel').d.items.filter(i=>i.finish==='pearl').map(i=>i.id),['nail_pearl','nail_mermaid']);
        assert.strictEqual((m.match(/#ffd9f4/g)||[]).length,2);
        t.press('preview','nail_mermaid');assert.strictEqual((check(t,tag+' pearly nails').match(/#ffd9f4/g)||[]).length,7);
        t.press('wish','nail_mermaid');assert(check(t,tag+' saved wish').includes('取消心愿'));
        t.press('preview','nail_red');assert.strictEqual((check(t,tag+' red nails').match(/#ffd9f4/g)||[]).length,2);
      }
      if(panel==='rank'){
        assert(m.includes('个人纪录')&&m.includes('本机'));
        for(const b of require('./src/race.js').BOARDS){t.press('tab',b.id);check(t,tag+' rank '+b.id);}
      }
      if(panel==='events'){
        for(const e of ['sprint','lake','daily']){t.press('event',e);check(t,tag+' race '+e);}
      }
      if(panel==='club'){
        t.press('tab','build');check(t,tag+' build');
        t.press('tab','album');check(t,tag+' album');t.press('cards','sunset_0');check(t,tag+' cards');
        t.press('close');
      }
      if(panel==='settings')assert(m.includes('data-act="volume"')&&m.includes('data-act="toggle"'));
      t.press('close');
    }
    t.press('open','checkin');t.press('checkin');assert(check(t,tag+' sign-in reward').includes('pr-paid'));t.ok();t.press('close');
    t.press('topup','ticket');if(ads){check(t,tag+' top-up');t.press('cancel');}else assert(!t.view.pop);
    // Into the pool.
    t.press('join','sunset');t.advance(900,true);
    m=check(t,tag+' hud');assert(m.includes('data-act="pause"')&&t.view.base==='hud');
    club.track('distance',{venue:'sunset',meters:420});club.track('time',{venue:'sunset',dt:200,moving:true});t.advance(40,true);
    check(t,tag+' hud later');
    t.press('pause');m=check(t,tag+' pause');assert(m.includes('data-act="resume"')&&m.includes('data-act="leave"'));
    t.press('open','settings');check(t,tag+' settings in the pool');t.press('close');
    t.press('leave');check(t,tag+' leave?');t.press('leave-now');await settle();
    m=check(t,tag+' result');assert(t.view.panel==='result'&&m.includes('claim-result'));
    assert.strictEqual(m.includes('swim-sponsor'),ads);
    assert(m.includes('人鱼姬')&&m.includes('see-wish'));
    t.press('claim-result');
    assert(t.view.pop==='renderReward'&&t.layer('pop').d.kind==='levelup');check(t,tag+' level up');t.ok();
    t.press('open','achievements');m=check(t,tag+' achievements to claim');
    // Timed rows: the plain description, and the best time next to the goal.
    assert(!m.includes('不超过')&&!m.includes('（最好')&&/≤ [\d.]+ s/.test(m)&&m.includes('听雨庭最快单趟用时</span>'));
    const row=t.layer('panel').d.rows.find(r=>r.state==='claim'),worth=row.reward.amount>=M.ads.PLACEMENT.achievement_double.reward.min;
    t.press('claim-ach',row.id);check(t,tag+' achievement reward');assert.strictEqual(t.layer('pop').d.canDouble,ads&&worth);
    t.ok();t.press('claim-all');check(t,tag+' all achievements');t.ok();t.press('close');t.ok();
    t.press('open','tasks');check(t,tag+' tasks to claim');
    for(const x of t.layer('panel').d.list.filter(x=>x.state==='claim')){t.press('claim-task',x.id);check(t,tag+' task reward');t.ok();}
    check(t,tag+' tasks claimed');t.press('close');t.ok();
    check(t,tag+' lobby after');
    if(ads){
      // A chest just opened: the coin top-up lists it with the wait and a button that cannot be tapped.
      t.press('chest');await settle();t.ok();t.press('topup','coin');m=check(t,tag+' top-up on cooldown');
      assert(m.includes(model.clock(M.ads.PLACEMENT.free_chest.cooldown)+' 后可以再领')&&/<button[^>]*data-act="offer"[^>]*disabled/.test(m)&&!/adtag/.test(m));
      t.press('cancel');
    }
  }
  // Waiting for a venue and failing to get it are the interface's own full-screen states.
  {
    let fail;
    const club=createClub({now:c.now,load:()=>({v:SAVE,hand:'male'})});
    const t=visit(club,{screens,view:{prepare:(v,swim)=>v.id==='rain'?new Promise((_,no)=>{fail=no;}):swim?new Promise(()=>{}):null},host:{now:c.now,thumb:id=>'t/'+id+'.webp'}});
    t.press('venue','rain');
    check(t,'loading');let m=t.layer('pop').markup;
    assert(m.includes('pop-load')&&m.includes('正在前往 · 听雨庭')&&m.includes(GARDEN.hint)&&m.includes('load-bar idle')&&m.includes('data-act="cancel-load"'));
    fail(Error('offline'));await settle();
    m=check(t,'load failed');
    assert(m.includes('载入失败')&&m.includes('data-act="retry"')&&m.includes('data-act="cancel"')&&m.includes('取消'));
    t.press('cancel');t.press('join','sunset');
    check(t,'loading the swimmer');m=t.layer('pop').markup;
    assert(m.includes('准备入水 · 落日湾')&&m.includes('width:50.0%')&&!m.includes('idle'));
  }
  for(const act of ['retry','profile','topup','open','venue','join','trial','locked','chest','tickets','pause','resume','leave','volume','toggle','close','claim-result','swim-sponsor',
    'slot','preview','wish','see-wish','buy','equip','tryon','tab','claim-ach','claim-all','claim-task','go','swap','claim-node','checkin','checkin-double','pick','nail',
    'confirm-swimmer','ok','double','cancel','offer','buy-now','leave-now'])assert(seen.has(act),'never drawn: '+act);
}
async function testStreams(){
  const fs=require('fs'),path=require('path');
  const pack=require('./tools/pack.cjs'),{unpack}=require('./src/unpack.js');
  const cwd=process.cwd();process.chdir(__dirname);
  const ds=globalThis.DecompressionStream;
  try{
    // 3D 贴图由 tools/tex.json 出 ASTC 和兜底，构建不再转码它们。
    for(const file of fs.readdirSync('assets/astc'))assert(!pack.ships(path.parse(file).name),file+' 由 tools/tex.json 下发');
    for(const name of ['sunset','rain','baths']){
      const packed=pack.scene(name),file=fs.readFileSync('assets/'+name+'.glb');
      assert(Buffer.from(await unpack(packed)).equals(file));
      globalThis.DecompressionStream=undefined;
      assert(Buffer.from(await unpack(packed)).equals(file));
      globalThis.DecompressionStream=ds;
    }
    // 两种手型都是扫描模型：art/hands/<手型>.glb 经 art/scan.cjs 转换，底色贴图随网格文件下发。
    for(const type of ['male','female']){
    // 第二个参数：贴图不转码，测试不依赖 cwebp 和 out/。
    const packed=await pack.hands(type,true);
    const hands=await unpack(packed);
    const packedAttrs=Object.fromEntries(hands.attributes.map(([key,array,n])=>[key,{array,n}]));
    assert.equal(packedAttrs.bakeUV.n,2);
    assert(!packedAttrs.uv);
    for(const [key,bits] of Object.entries({position:20,normal:12,atlas:16})){
      assert(packedAttrs[key].array.every(x=>Number.isInteger(x*2**bits)),type+' '+key);
    }
    const rigs=[];
    const swimmer=require('./src/swimmer.js').makeSwimmer(T,(geometry,palette)=>{
      const mesh=new T.Mesh(geometry);
      rigs.push({geometry,palette,mesh});return mesh;
    },hands);
    require('./tests/stroke.cjs')(T,swimmer,rigs,type,hands);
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
    assert.equal(left.count,right.count);
    const side=rigs.map(r=>r.geometry.attributes.bakeUV);
    for(let i=0;i<right.count;i++){
      assert(side[0].getX(i)<0&&side[1].getX(i)===-side[0].getX(i));
      assert.equal(side[0].getY(i),side[1].getY(i));
    }
    for(let i=0;i<right.count;i++)assert(left.getX(i)===-right.getX(i)&&left.getY(i)===right.getY(i));
    // 手型标记里的动画修饰（女手有、男手没有）原样随网格下发。
    const marks=JSON.parse(fs.readFileSync('art/hands/'+type+'.json','utf8'));
    assert.deepStrictEqual(hands.style,marks.style,type+' 的动画修饰没有随网格下发');
    // 拇指自己的朝向（单位四元数）：甲面朝桡背侧，与四指甲面成 30°–90°（女手约 47°、男手约 36°），掌指、指间关节按它屈曲。
    assert(hands.thumb.length===4&&Math.abs(Math.hypot(...hands.thumb)-1)<1e-3);
    {const [x,y,z,w]=hands.thumb,up=1-2*(x*x+z*z);assert(up>0&&up<.87,type+' 拇指甲面朝向不对：'+up);}
    assert(hands.albedo&&/^image\//.test(hands.albedo.type)&&hands.albedo.bytes.length>20000,type+' 底色贴图要随网格下发');
    assert(hands.tone.length===3&&hands.tint.length===3&&[...hands.tone,...hands.tint].every(v=>v>0&&Number.isFinite(v)));
    const {attributes,index}=rigs[0].geometry,bare=rigs[1].geometry.attributes.position.count;
    const {anatomy,atlas,kind,rig,position,normal}=attributes;
    assert(index.count/3<=25000,type+' 三角形数超过 25000：'+index.count/3);
    assert(anatomy.count===position.count&&anatomy.array.every(Number.isFinite));
    assert(atlas.count===position.count&&atlas.array.every(v=>v>=0&&v<=1));
    // 甲面坐标：五指各有一片落在甲板内的顶点，且都在末节（绑在指尖那根骨上）。
    const nails=new Set();
    for(let i=0;i<bare;i++){
      assert(kind.getX(i)===15&&anatomy.getZ(i)>=0&&anatomy.getZ(i)<=1);
      if(Math.abs(anatomy.getX(i))<.8&&anatomy.getY(i)>.2&&anatomy.getY(i)<.8){
        assert((rig.getY(i)-34)%4===2&&rig.getZ(i)>.8,'甲面落到了末节之外');
        nails.add(Math.floor((rig.getY(i)-34)/4));
      }
    }
    assert.strictEqual(nails.size,5);
    // 图集接缝把一个点拆成几个顶点：同位的必须同骨、同权重、同法线，否则一弯就裂、接缝发黑。
    const seen=new Map();
    let seams=0;
    for(let i=0;i<bare;i++){
      const key=position.getX(i)+','+position.getY(i)+','+position.getZ(i);
      const value=[rig.getX(i),rig.getY(i),rig.getZ(i),normal.getX(i),normal.getY(i),normal.getZ(i)].join(',');
      if(!seen.has(key))seen.set(key,value);
      else{seams++;assert.strictEqual(value,seen.get(key),'图集接缝两侧的蒙皮或法线不一致');}
    }
    assert(seams>1000);
    // 点名补洞的手型：生成器留下的小破洞补上了，手和袖筒连成一张皮，悬空的边只剩袖筒末端那一圈和甲沟里个别折进去的缝。
    if(marks.repair){
      const id=v=>position.getX(v)+','+position.getY(v)+','+position.getZ(v),count=new Map();
      let end=-1e9;for(let i=0;i<bare;i++)end=Math.max(end,position.getZ(i));
      for(let i=0;i<index.count;i+=3){
        const t=[0,1,2].map(e=>index.array[i+e]);
        if(t.some(v=>v>=bare))continue;
        for(let e=0;e<3;e++){
          const [u,v]=[t[e],t[(e+1)%3]],k=[id(u),id(v)].sort().join('|');
          if(position.getZ(u)<end-1e-4||position.getZ(v)<end-1e-4)count.set(k,(count.get(k)||0)+1);
        }
      }
      const open=[...count.values()].filter(c=>c===1).length;
      assert(open<=20,type+' 裸手上有 '+open+' 条悬空的边');
    }
    // 过了指根的指段只跟自己那根手指的骨头。
    const free=i=>rig.getX(i)>=33&&(rig.getX(i)-33)%4>0;
    for(let i=0;i<index.count;i+=3){
      const [a,b,c]=[index.array[i],index.array[i+1],index.array[i+2]];
      if(a<bare&&b<bare&&c<bare&&free(a)&&free(b)&&free(c)){
        const f=j=>Math.floor((rig.getX(j)-33)/4);
        assert(f(a)===f(b)&&f(a)===f(c),'已分开的指段不能跨指绑骨');
      }
    }
    // 左右手给同一组手指角度（张开、扭转按侧取反），蒙皮后逐顶点镜像：拇指朝向的左右换算不能错。
    const pose=side=>({side,phase:.5,pose:[.2,0,.4,0,0,0,.2,0,.1],
      bones:Float32Array.from({length:25},(_,k)=>(k%5>2?side:1)*(.2+.03*k))});
    swimmer.update({...g.s,arms:[pose(-1),pose(1)],x:0,y:0,z:0,streamline:0,somersault:0,body:0,twist:0});
    const skinned=({geometry,palette},i)=>{
      const {position:P,rig:R}=geometry.attributes,a=palette[R.getX(i)].elements,b=palette[R.getY(i)].elements,k=R.getZ(i);
      const m=a.map((v,e)=>v+(b[e]-v)*k),x=P.getX(i),y=P.getY(i),z=P.getZ(i);
      return [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];
    };
    for(let i=0;i<bare;i+=7){
      const l=skinned(rigs[0],i),r=skinned(rigs[1],i);
      assert(Math.abs(l[0]+r[0])<1e-5&&Math.abs(l[1]-r[1])<1e-5&&Math.abs(l[2]-r[2])<1e-5,'左右手蒙皮不镜像');
    }
    assert(kind.array.every(k=>k===15));
    }
    // 腕饰：art/gear.json 每一款都打成 gear_<id> 随包下发，贴图原样塞在头部，两种手型各有一套贴合后的位置和法线；
    // 贴合不穿皮、不悬空太远；商店有它的物品图和 .g-<id>。
    const models=require('./art/gear.json'),fit=require('./art/gear.cjs'),css=fs.readFileSync('src/ui/ui.css','utf8');
    for(const [id,c] of Object.entries(models)){
      const built=await fit.build(id);
      const g=await unpack(await pack.gear(id,built)),a=Object.fromEntries(g.attributes.map(([k,v])=>[k,v])),n=a.atlas.length/2;
      assert(g.slot===c.slot&&g.alloy.length===32&&g.alloy.every(Number.isFinite),id);
      assert(Buffer.from(g.albedo.bytes).equals(fs.readFileSync('art/gear/'+id+'.webp')),id+' 贴图没有原样下发');
      assert(a.index.length/3<=c.tris&&a.index.every(i=>i<n),id+' 三角形超标或索引越界');
      for(const type of ['male','female']){
        assert(a['position_'+type].length===n*3&&a['normal_'+type].length===n*3&&a['normal_'+type].every(Number.isFinite),id+' '+type);
        const {report}=built.fitted[type];
        assert(report.clear>=.5&&report.float<6,id+' 在 '+type+' 手上贴合不对：'+JSON.stringify(report));
      }
      const img='src/ui/img/'+(c.slot==='band'?'band':'watch')+'-'+id+'.webp';
      assert(fs.existsSync(img)&&css.includes('.g-'+id+'{background-image:url(img/'+img.slice(11)+')}'),id+' 缺商店物品图');
    }
  }finally{globalThis.DecompressionStream=ds;process.chdir(cwd);}
}
// 3D 贴图：ASTC（KTX2）加半尺寸 WebP 兜底，由共用贴图脚本按 tools/tex.json 离线生成。
async function testCompressedTextures(){
  const fs=require('fs'),{createHash}=require('crypto'),{readKtx2}=require('./src/ktx2.js');
  const cwd=process.cwd();process.chdir(__dirname);
  try{
    const sha=b=>createHash('sha256').update(b).digest('hex').slice(0,16);
    const report=require('./tools/tex-report.json').textures,names=new Set(report.map(t=>t.name));
    // Every 3D map has both copies. Cards are interface images and stay WebP.
    for(const f of fs.readdirSync('assets')){
      const m=f.match(/^(.+)\.(png|webp)$/);
      if(m&&!m[1].startsWith('card_'))assert(names.has(m[1]),m[1]+' 不在 tools/tex.json 里');
    }
    const flat=new Set(['tradecloud','loggia','court','vault']);
    for(const t of report){
      assert.equal(sha(fs.readFileSync(t.src)),t.srcSha,t.name+' 的母版改了：用共用贴图脚本重跑 tex.mjs tools/tex.json');
      for(const o of t.outputs)assert.equal(sha(fs.readFileSync('assets/astc/'+o.file)),o.sha,o.file+' 和报告里的不是同一份');
      const k=readKtx2(new Uint8Array(fs.readFileSync('assets/astc/'+t.name+'.ktx2')));
      // Chart gutters and the cloud strip are sampled at level zero only.
      const levels=flat.has(t.name)||t.name.startsWith('light_')?1:1+Math.floor(Math.log2(Math.max(k.width,k.height)));
      assert.equal(k.mipmaps.length,levels,t.name+' mip 级数');
    }
    const sample=new Uint8Array(fs.readFileSync('assets/astc/acer.ktx2'));
    const empty=sample.slice();empty.fill(0,20,24);
    assert.throws(()=>readKtx2(empty),/尺寸/);
    const array=sample.slice();array[32]=1;
    assert.throws(()=>readKtx2(array),/vkFormat/);
    const srgb=sample.slice();srgb[12]++;
    const parsedSrgb=readKtx2(srgb);
    assert.equal(parsedSrgb.srgb,true,'sRGB ASTC vkFormat is supported');
    assert.equal(parsedSrgb.internalFormat,readKtx2(sample).internalFormat+0x20);
    const badVk=sample.slice();badVk[12]=37;
    assert.throws(()=>readKtx2(badVk),/vkFormat/);
    const unaligned=sample.slice();
    const uv=new DataView(unaligned.buffer,unaligned.byteOffset,unaligned.byteLength);
    uv.setUint32(80,uv.getUint32(80,true)+4,true);
    assert.throws(()=>readKtx2(unaligned),/16/);
    assert.throws(()=>readKtx2(sample.subarray(0,sample.length-16)),/长度/);
  }finally{process.chdir(cwd);}
  // Which file each map loads: the draft, then ASTC; without ASTC only the half-size WebP.
  const {mapFile}=require('./src/platform/pool.js');
  assert.deepStrictEqual(mapFile('bay',{full:false,twin:true,astc:true}),{id:'low_bay',packed:false});
  assert.deepStrictEqual(mapFile('bay',{full:true,twin:true,astc:true}),{id:'bay',packed:true});
  assert.deepStrictEqual(mapFile('acer',{full:false,twin:true,astc:true}),{id:'acer',packed:true});
  assert.deepStrictEqual(mapFile('bay',{full:false,twin:true,astc:false}),{id:'half_bay',packed:false});
  assert.deepStrictEqual(mapFile('acer',{full:true,twin:false,astc:true}),{id:'acer',packed:false});
  // The device stores the file's own levels and never regenerates them.
  const {createDevice}=require('./src/device.js');
  function fakeGL(astc){
    const calls=[];
    const gl=new Proxy({},{get(_,name){
      if(typeof name!=='string')return undefined;
      if(/^[A-Z0-9_]+$/.test(name))return name;
      if(name==='getExtension')return ext=>ext==='WEBGL_compressed_texture_astc'?(astc?{}:null):null;
      if(name==='getParameter')return ()=>1;
      if(name==='isContextLost')return ()=>false;
      return (...a)=>{calls.push([name,...a]);return {};};
    }});
    return {gl,calls};
  }
  const k=readKtx2(new Uint8Array(require('fs').readFileSync(__dirname+'/assets/astc/acer.ktx2')));
  for(const astc of [true,false]){
    const {gl,calls}=fakeGL(astc),device=createDevice(T,{getContext:()=>gl});
    const tex=new T.Texture();tex.image=k;tex.asset=new Uint8Array(1);tex.flipY=false;tex.needsUpdate=true;
    calls.length=0;device.uploadTexture(tex);
    const storage=calls.find(c=>c[0]==='texStorage2D'),levels=calls.filter(c=>c[0]==='compressedTexSubImage2D');
    if(!astc){assert(!storage&&!levels.length&&tex.image,'no ASTC: bind the blank texture, keep the picture');continue;}
    assert.deepStrictEqual(storage.slice(2),[k.mipmaps.length,k.internalFormat,k.width,k.height]);
    assert.deepStrictEqual(levels.map(c=>[c[2],c[5],c[6],c[8].length]),k.mipmaps.map((m,i)=>[i,m.width,m.height,m.data.length]));
    assert(!calls.some(c=>c[0]==='generateMipmap'||c[0]==='texSubImage2D'));
    assert.equal(tex.image,null,'the parsed levels are dropped after upload; the bytes stay for a lost context');
    const flat=new T.Texture();flat.image=k;flat.generateMipmaps=false;flat.needsUpdate=true;
    calls.length=0;device.uploadTexture(flat);
    assert.equal(calls.find(c=>c[0]==='texStorage2D')[2],1);
    assert.equal(calls.filter(c=>c[0]==='compressedTexSubImage2D').length,1);
  }
  // Context restore parses the kept bytes again with the engine's reader.
  const {restoreImage}=require('./src/bitmap.js');
  const lost=new T.Texture();lost.asset=new Uint8Array(require('fs').readFileSync(__dirname+'/assets/astc/fern.ktx2'));
  await restoreImage(lost,readKtx2);
  assert(lost.image.mipmaps.length>1&&lost.flipY===false);
}
// A venue's resources arrive while the player keeps tapping, switches away, or loses the network.
async function testLoading(){
  const c=clock();
  function setup(screens){
    const jobs=[],state={suspended:false,ready:new Set()};
    const view={cancelPrepare(v){state.retained=v;},prepare(v,swim){
      const key=v.id+(swim?':swim':'');
      if(state.ready.has(key))return null;
      let done,fail;
      const p=new Promise((a,b)=>{done=()=>{state.ready.add(key);a();};fail=()=>b(Error('offline'));});
      jobs.push({key,done,fail});
      return p;
    }};
    const club=createClub({now:c.now,load:()=>({v:SAVE,hand:'male'})});
    const t=visit(club,{view,screens,host:{suspended:()=>state.suspended}});
    return {t,club,jobs,state};
  }
  // Adopt a choice made while the controller was downloading. The hidden lobby
  // should only be constructed if the player actually cancels the quick race.
  {
    const choice={selected:'male',nail:'nail_nude'},club=createClub(),calls=[];
    let picked,done;
    const t=visit(club,{host:{choice},view:{
      preselect(id){picked=id;},
      prepare(v,swim,entering){calls.push([v.id,swim,entering]);return new Promise(r=>done=r);}
    }});
    assert.equal(picked,'male');
    assert.equal(t.layer('panel').d.nail,choice.nail);
    t.press('first-swim');
    assert.deepStrictEqual(calls,[['sunset',false,true]]);
    assert.equal(club.hand,'male');
    assert(!t.layer('base')&&!club.active);
    t.press('cancel-load');done();await settle();
    assert.equal(t.layer('base').screen,'renderLobby');
    assert(!club.active);
  }
  // The invitation detail can be dismissed without ever joining a race.
  for(const [id,panel] of [['sprint','events'],['turnover','rank']]){
    const club=createClub();
    let finish;
    const t=visit(club,{view:{prepare(v,swim){
      assert.equal(v.id,'sunset');assert(!swim);
      return new Promise(r=>finish=r);
    }}});
    t.app.invited(id);t.press('confirm-swimmer','female');
    assert.equal(t.view.loading,'venue:sunset');
    finish();await settle();
    assert.equal(t.view.panel,panel);
    t.press('close');
    assert.equal(t.layer('base').screen,'renderLobby');assert(!club.active);
  }
  {
    const club=createClub(),t=visit(club,{view:{prepare:async()=>{
      throw Object.assign(Error('no graphics'),{needsWebGL:true});
    }}});
    t.press('confirm-swimmer','female');await settle();
    assert.match(t.layer('pop').d.text,/WebGL 2/);
    assert(!t.app.handles('retry'));
    t.press('cancel');assert.equal(t.view.panel,'swimmer');assert(!club.hand);
  }
  // Tapping "enter" twice while loading admits once, and the ticket goes only when the pool is ready.
  let {t,club,jobs,state}=setup();
  t.press('join','sunset');t.press('join','sunset');t.stroke(.3);
  // Meanwhile the whole screen is the loading state (no toast, nothing queued): a line and the steps done so far.
  const cover=()=>t.layer('pop')&&t.layer('pop').screen,told=()=>t.layer('pop').d;
  assert(club.tickets===3&&!club.active&&t.view.loading==='join:sunset'&&jobs.length===1&&!t.ui.toasts.length&&!t.view.pop);
  const intro={text:'准备入水 · 落日湾',hint:'双圈重合时轻点蹬壁，接双手下划'};
  assert(cover()==='renderLoading');assert.deepStrictEqual(told(),{...intro,progress:0});
  jobs[0].done();await settle();
  assert(jobs.length===2&&jobs[1].key==='sunset:swim'&&club.tickets===3);
  assert.deepStrictEqual(told(),{...intro,progress:.5});
  jobs[1].done();await settle();
  assert(club.tickets===2&&club.active==='sunset'&&t.s.stage==='swim'&&t.view.base==='hud'&&!t.view.loading&&!t.layer('pop'));
  // Cancelling at either step or while changing venues must also invalidate late results.
  for(const [action,id,stage] of [['join','sunset',0],['join','sunset',1],['venue','rain',0]]){
    const v=setup();
    v.t.press(action,id);
    if(stage){v.jobs[0].done();await settle();}
    assert(v.t.app.handles('cancel-load'));
    v.t.press('cancel-load');v.jobs[stage].done();await settle();
    assert.equal(v.state.retained,BAY);
    assert(!v.t.view.loading&&!v.t.layer('pop')&&!v.club.active&&v.club.tickets===3&&v.t.s.venue===BAY);
  }
  // Slow entry explains the chosen stroke or event without changing admission.
  {
    const {t,club}=setup();
    t.press('style');t.press('join','sunset');
    assert(t.layer('pop').d.hint.includes('松手蹬腿'));
    t.press('cancel-load');t.press('open','events');
    for(const event of require('./src/race.js').EVENTS){
      t.press('race',event.id);
      assert.equal(t.layer('pop').d.hint,event.rule);
      t.press('cancel-load');
    }
    assert(!club.active&&club.tickets===3);
  }
  // Doing something else gives the entry up: nothing is admitted when the load lands later.
  ({t,club,jobs,state}=setup());
  t.press('join','sunset');t.press('open','tasks');
  assert(!t.view.loading&&t.view.panel==='tasks'&&!t.layer('pop'));
  jobs[0].done();await settle();
  assert(!club.active&&club.tickets===3&&t.s.stage==='gallery'&&jobs.length===1);
  t.press('close');
  // Browsing to another venue loads it and shows it; a later pick wins over an earlier one.
  t.press('venue','rain');t.press('venue','baths');
  assert(t.view.selected==='baths'&&t.s.venue===BAY&&t.view.loading==='venue:baths');
  // One step has no fraction to show: the bar just runs.
  assert(t.layer('pop').screen==='renderLoading');assert.deepStrictEqual(t.layer('pop').d,{text:'正在前往 · 蓝穹浴场',hint:BATHS.hint});
  for(const j of jobs.slice(1))j.done();
  await settle();
  assert(t.s.venue.id==='baths'&&!t.view.loading&&t.s.stage==='gallery');
  // The page going to the background does not cancel a load: it is carried through when it lands.
  ({t,club,jobs,state}=setup());
  t.press('join','sunset');
  state.suspended=true;t.game.cancel();club.flush();
  jobs[0].done();await settle();jobs[1].done();await settle();
  assert(club.active==='sunset'&&club.tickets===2&&t.s.stage==='swim');
  // A load that fails in the background is retried by itself on return.
  ({t,club,jobs,state}=setup());
  t.press('join','sunset');
  state.suspended=true;jobs[0].fail();await settle();
  assert(!club.active&&!t.view.pop&&!t.view.loading&&jobs.length===1&&!t.layer('pop'));
  state.suspended=false;t.app.resumed();
  assert(t.view.loading==='join:sunset'&&jobs.length===2&&t.layer('pop').screen==='renderLoading');
  jobs[1].done();await settle();jobs[2].done();await settle();
  assert(club.active==='sunset'&&club.tickets===2);
  // In the foreground a failure says so and offers the retry; declining leaves the lobby as it was.
  ({t,club,jobs,state}=setup());
  t.press('venue','rain');jobs[0].fail();await settle();
  assert(t.view.pop==='renderLoadFail'&&t.layer('pop').d.act==='retry'&&t.layer('pop').d.cancel&&t.s.venue===BAY&&!t.view.loading);
  assert(t.app.handles('retry')&&t.app.handles('cancel')&&!t.app.handles('join'));
  t.press('retry');assert(t.view.loading==='venue:rain'&&jobs.length===2&&!t.view.pop&&t.layer('pop').screen==='renderLoading');
  jobs[1].fail();await settle();assert(t.view.pop==='renderLoadFail');t.press('cancel');
  assert.equal(state.retained,BAY);
  assert(!t.view.pop&&!t.layer('pop')&&t.view.selected==='sunset'&&t.s.venue===BAY&&!club.active&&club.tickets===3);
  // A load that neither lands nor fails would leave the player behind a screen with no button: after 25 seconds
  // it counts as failed, and what arrives later is ignored. Time spent in the background does not count.
  {
    const v=setup();v.t=visit(v.club,{view:{prepare:(venue,swim)=>new Promise(done=>v.jobs.push({done}))},host:{now:c.now,suspended:()=>v.state.suspended}});
    v.t.press('venue','rain');c.add(24000);v.t.app.frame();
    assert(v.t.view.loading==='venue:rain'&&!v.t.view.pop);
    v.state.suspended=true;c.add(60000);v.t.app.frame();assert(v.t.view.loading==='venue:rain');
    v.state.suspended=false;v.t.app.resumed();c.add(24000);v.t.app.frame();assert(v.t.view.loading==='venue:rain');
    c.add(2000);v.t.app.frame();
    assert(!v.t.view.loading&&v.t.view.pop==='renderLoadFail'&&v.t.s.venue===BAY);
    v.jobs[0].done();await settle();assert(v.t.s.venue===BAY&&v.t.view.pop==='renderLoadFail');
    v.t.press('cancel');assert(!v.t.view.pop&&v.t.view.selected==='sunset');
  }
  // Opening a panel while a venue is loading abandons that venue load so late completion does not overwrite the lobby.
  ({t,club,jobs,state}=setup());
  t.press('venue','rain');t.press('open','checkin');
  assert(!t.view.loading&&t.view.panel==='checkin'&&!t.layer('pop'));
  jobs[0].done();await settle();
  assert(t.s.venue===BAY&&t.view.panel==='checkin');
  // A reward waiting to be shown comes first; the loading state is behind it and is there when it is taken.
  {
    const jobs=[],state={suspended:false,ready:new Set()};
    const view={prepare(v,swim){
      const key=v.id+(swim?':swim':'');
      if(state.ready.has(key))return null;
      let done,fail;
      const p=new Promise((a,b)=>{done=()=>{state.ready.add(key);a();};fail=()=>b(Error('offline'));});
      jobs.push({key,done,fail});
      return p;
    }};
    const club=createClub({now:c.now,load:()=>({v:SAVE,hand:'male',level:{xp:190,claimed:1}})});
    const t=visit(club,{view,host:{suspended:()=>state.suspended}});
    t.press('venue','rain');
    assert(club.signIn());
    // Re-tapping the same venue keeps the active load and runs settle(), surfacing the level-up reward above loading.
    t.press('venue','rain');
    assert(t.view.pop==='renderReward'&&t.layer('pop').screen==='renderReward'&&t.view.loading==='venue:rain');
    t.ok();
    assert(!t.view.pop&&t.layer('pop').screen==='renderLoading'&&t.view.loading==='venue:rain');
    jobs[0].done();await settle();assert(!t.layer('pop')&&t.s.venue.id==='rain');
  }
  // An interface that can patch the loading state is not rebuilt for each step.
  {
    const patched=[],v=setup({updateLoading(node,d){patched.push(d.progress);return true;}});
    v.t.press('join','sunset');v.jobs[0].done();await settle();
    assert.deepStrictEqual(patched,[.5]);assert(v.t.calls.renders.renderLoading===1);
    v.jobs[1].done();await settle();assert(v.club.active==='sunset'&&!v.t.layer('pop'));
  }
  // Going on with a visit after a reload waits for the pool the same way and takes no ticket.
  const box=store(c);
  box.data={v:SAVE,hand:'male'};
  const first=createClub(box.host);
  assert(first.admit('sunset'));first.track('distance',{venue:'sunset',meters:30});first.flush();
  const pending=[];
  const again=visit(createClub(box.host),{view:{prepare:()=>new Promise(done=>pending.push(done))}});
  assert(again.view.panel==='pause'&&again.s.stage==='paused');
  again.press('resume');again.press('resume');again.stroke(.4);
  assert(again.s.stage==='paused'&&pending.length===1&&again.view.loading==='resume');
  assert(again.layer('pop').screen==='renderLoading'&&again.layer('pop').d.text==='准备入水 · 落日湾'&&again.view.panel==='pause');
  pending[0]();await settle();pending[1]();await settle();
  assert(again.s.stage==='swim'&&again.view.panel===''&&again.s.club.tickets===2&&again.layer('base')===again.ui.layers.base);
}
async function run(){
  testTables();testPaceTiers();testCalendar();testProfile();testStats();testLevel();testShop();testAds();testTaskDraw();testSignin();
  await require('./tests/first-swim.cjs')(visit);
  require('./tests/training.cjs')(visit,T);
  await require('./tests/rewards.cjs')(visit);
  await require('./tests/boards.cjs')(visit);
  require('./tests/lesson.cjs')(visit);
  require('./tests/keys.cjs')(visit);
  require('./tests/season.cjs')(visit);
  await require('./tests/feedback.cjs')(visit);
  await testSwimmer();await testClubFlow();await testSettlement();await testCalendarRules();await testAchievementRules();await testEconomy();await testTrials();
  await testBundle();testModel();await testApp();testHudDriver();await testScreens();await testLoading();await testStreams();await testCompressedTextures();
  await require('./tests/competition.cjs')();
  await require('./tests/social.cjs')(visit);
  await require('./tests/archive.cjs')(visit);
  await require('./tests/archive-safety.cjs')();
  await require('./tests/free-entry.cjs')(visit);
  require('./tests/redeem.cjs')(visit);
  await require('./tests/clubhouse.cjs')();
  await require('./tests/business.cjs')(visit);
  await require('./tests/voyages.cjs')(visit);
  await require('./tests/letters.cjs')(visit);
  await require('./tests/logbook.cjs')(visit);
  await require('./tests/retention.cjs')();
  require('./tests/goals.cjs')(visit);
  await require('./tests/cafe.cjs')(visit);
  await require('./tests/fitting.cjs')(visit);
  await require('./tests/wish.cjs')(visit);
  await require('./tests/checkout.cjs')(visit);
  require('./tests/reef.cjs')(T,visit);
  require('./tests/breaststroke.cjs')(visit);
  await require('./tests/camera.cjs')(visit);
  await require('./tests/analytics.cjs')();
  require('./tests/quality.cjs')();
  await require('./tests/pool.cjs')();
  await require('./tests/sound.cjs')();
  // Midnight regressions (P0): ad crossing Beijing midnight preserves discount & tickets, fractional task swap settles at 100%, and unstarted >TICKET_CAP refunds cleanly.
  {
    const CAP=require('./src/meta/index.js').TICKET_CAP;
    // 1. Rewarded shop_discount and tickets crossing midnight keep their rewards and persist after roll.
    let resolve;
    const mc=clock(2026,0,5,23,59),mbox=store(mc,{showAd:()=>new Promise(r=>{resolve=r;})});
    mbox.data={v:SAVE,hand:'male',coins:1000,tickets:1,stats:SEASONED};
    let mclub=createClub(mbox.host);
    let pending=mclub.watch('shop_discount');
    mc.set(2026,0,6,0,1);resolve(true);
    assert((await pending).ok);
    assert(mclub.shop().items.find(i=>i.id==='jade_ring').was===180,'midnight shop_discount must survive day roll');
    assert.strictEqual(createClub(mbox.host).shop().items.find(i=>i.id==='jade_ring').was,180);
    // Tickets ad crossing midnight preserves ad-earned tickets above the daily refill.
    mclub=createClub(mbox.host);
    mc.set(2026,0,6,23,59);
    while(mclub.tickets>2){mclub.admit('sunset');mclub.track('stroke');mclub.leave();mclub.dismiss();}
    pending=mclub.watch('tickets');
    mc.set(2026,0,7,0,1);resolve(true);
    assert((await pending).ok&&mclub.tickets===CAP+3,'midnight tickets ad must preserve +3 above daily cap: '+mclub.tickets);
    // 2. Unstarted visit entered with tickets > TICKET_CAP crossing midnight refunds the deducted ticket.
    const tc=clock(2026,0,5,23,59),tbox=store(tc);
    tbox.data={v:SAVE,hand:'male',tickets:CAP+1};
    const tclub=createClub(tbox.host);
    assert(tclub.admit('sunset')&&tclub.tickets===CAP);
    tc.set(2026,0,6,0,1);
    tclub.leave();
    assert.strictEqual(tclub.tickets,CAP+1,'midnight unstarted refund must keep tickets above cap');
    // 3. Fractional stats on swapped/existing summed tasks still complete cleanly without missing integer change boundaries.
    const fc=clock(2026,0,10,12),fbox=store(fc,{showAd:()=>true});
    const day0=M.calendar.dayOf(fc.now());
    fbox.data={v:SAVE,hand:'male',tickets:CAP,day:day0,week:M.calendar.weekOf(day0),stats:{...SEASONED,day:{meters:10.6,'meters:sunset':10.6}},
      tasks:{day:day0,daily:[{id:'venue_meters',venue:'sunset',base:10.6},{id:'swim_300',base:10.6},{id:'lengths_10',base:0},{id:'strokes_200',base:0}],weekly:[]}};
    const fclub=createClub(fbox.host);
    assert(fclub.admit('sunset'));
    fclub.track('stroke');fclub.track('distance',{meters:149.8});
    // Now at 160.4m (still < 160.6m); adding 0.3m stays inside integer 160 so stats.js does not emit touched until leave().
    fclub.track('distance',{meters:0.3});
    fclub.leave();
    const t0=fclub.tasks().daily[0];
    assert(t0.progress>=t0.goal&&t0.done,'fractional task base must settle as done on leave');
    // Swapping while a summed stat is fractional assigns a whole-unit baseline so mid-swim completion fires immediately.
    const swState={day:day0,daily:[{id:'strokes_200',venue:null,base:0,done:false,claimed:false}],weekly:[],swaps:0,activity:0,chests:{},full:0};
    let readVal=10.6;
    const sw=M.tasks.createTasks(swState,{read:k=>k.includes('meters')?readVal:0,unlocked:()=>['sunset'],shopOpen:()=>false,level:()=>1});
    for(let tries=0;tries<20&&swState.daily[0].id!=='swim_300'&&swState.daily[0].id!=='swim_800'&&swState.daily[0].id!=='venue_meters';tries++)sw.swap(0,day0);
    if(['swim_300','swim_800','venue_meters'].includes(swState.daily[0].id)){
      assert.strictEqual(swState.daily[0].base,10,'swapped summed task must floor fractional baseline');
    }
  }
  await testClockBack();await testAdHost();testTapHost();testTapPlayer();await testAssets();
  console.log('Verified meta layer, view models, controller flows, HUD driver, interface screens on real data, ad placement isolation, bundle resolution, ad hosts, TapTap host, asset loader, deferred entry, lossless venue meshes, compact hand attributes, ASTC textures with WebP fallback and GPU rig');
  finished=true;
}
// A promise that never settles would otherwise let Node exit 0 halfway through.
let finished=false;
process.on('exit',()=>{if(!finished&&!process.exitCode){console.error('check.cjs stopped before every test finished');process.exitCode=1;}});
run().catch(e=>{console.error(e);process.exitCode=1;});
