'use strict';
const sin=Math.sin;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ease=t=>t*t*(3-2*t);
const approach=(v,d,k,t)=>v+(d-v)*(1-Math.exp(-k*t));
const {BAY}=require('./venues.js');
const {createStage}=require('./stage.js');
const {makeWater}=require('./ripples.js');
const turn=require('./turn.js');
const {pulse}=turn;
const breast=require('./breaststroke.js');
const reef=require('./reef-route.js');
const race=require('./race.js');
const training=require('./training.js');
// Stroke tempo, rhythm and sprint. `tempo` scales both arm cycles: 1 is the cruise stroke.
const PACE={
  cruise:2.24,top:race.MAX_SPEED,         // swim speed limit at the cruise tempo and at any tempo, m/s
  lead:1.8,                    // arm cycle follows the slower of the last two alternating gaps times this
  link:.9,hold:.75,            // longest gap that counts as a beat; how long the tempo outlives the last beat
  boost:.885,sprint:.74,floor:.57, // tempo below `boost` is the boost gear, below `sprint` can be a sprint; `floor` is the fastest
  quicken:4,settle:1.4,        // tempo slew per second
  tolerance:.15,follow:.5,     // a beat is even within this share of the running gap, which follows each gap by `follow`
  build:1/6,fade:.2,slip:.5,   // rhythm gained per even beat, lost per uneven beat and per rushed one
  rush:.34,                    // a gap shorter than this outruns the fastest arm cycle (1.22 × floor / 2)
  duoGap:.115,duoCost:.14,      // two deliberate downstrokes share a beat and can break into a burst
  lock:.5,                     // rhythm from which a tempo below `sprint` is a sprint
  shorten:.5,waste:1.3,        // a stroke at tempo x keeps (x/boost)^shorten of its push at full rhythm, ^waste at none
  cost:.062,ease:.4,           // stamina per sprint stroke at the fastest tempo; share of it at the sprint threshold
  surge:.15,                   // extra push of a sprint stroke at the fastest tempo
  refill:[.12,.07,0,0],        // stamina per second while gliding, cruising, boosting, sprinting
  breath:.04,second:.3,        // stamina per breath; level at which a winded swimmer finds the rhythm again
  flat:.45,                    // share of camera bank and bob removed at the fastest tempo
  brake:3,                     // deceleration towards the wall from above the cruise limit
  sweep:[.7,1.5]               // single-finger sweep speed (screen widths per second) mapped to power .95–1.25
};
const ZONES=['glide','cruise','cruise','sprint'];

// Node simulations and test tools install motion synchronously. The H5 menu does not need it yet.
function createGame(sound,club){
  const game=createStage(sound,club);
  game.install(createMotion);
  return game;
}
function createMotion(sound,s){
  const club=s.club,pointers=new Map(),breastCycle={};
  s.water=makeWater();
  let lastHand,previous,pullOrder,breath,strokeCounter,breathSide,swivel,cadence,dropIndex,seed,linked,level,breathCount,lengthAt,floating;
  let beatAt,beatHand,beatPointer,beatGap,beatRef,want,aim,sprinting,praised,strokeGap;
  // Report play events to the club for the venue on screen.
  const track=(type,data={})=>club.track(type,{venue:s.venue.id,...data});
  const samplePayload={venue:'',meters:0,dt:0,moving:false,mps:null,drill:null};
  const floatPayload={venue:'',seconds:0};
  function trackSample(meters,dt,moving,mps,drill){
    samplePayload.venue=s.venue.id;
    samplePayload.meters=meters;
    samplePayload.dt=dt;
    samplePayload.moving=moving;
    samplePayload.mps=mps;
    samplePayload.drill=drill;
    club.track('sample',samplePayload);
  }
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
  function emit(key,gain=1,rate=1){if(s.ambient)sound.play(key,gain,rate);}
  function beads(side,count,emerging){
    for(let i=0;i<count;i++){
      const d=s.beads[dropIndex++%s.beads.length];
      const dir=side||((i%2)?1:-1);
      d.x=.5+dir*(.073+random()*.398);
      d.y=emerging?.62+random()*.5:.15+random()*.6;
      d.initial=d.x;d.a=.93;d.life=0;
      d.length=(emerging?1.25:.56)+random()*.81;
      d.r=(emerging?.0046:.0034)+random()**2*(emerging?.014:.0077);
      d.fall=emerging?.165+random()*.227:.04+random()*.093;
      d.seed=random();
    }
  }
  // Drops held pointers and queued strokes: the page lost focus, an ad opened, the view changed.
  function cancel(){
    pointers.clear();
    if(s.drill?.kind==='dive')s.drill.hold=s.drill.swipe=null;
    s.diveHeld=false;
    if(s.scull)s.scull.holding=s.scull.next=null;
    for(const arm of s.arms){arm.queued=arm.queuedDrag=0;}
    offbeat();
  }
  function offbeat(){beatHand=0;beatPointer=null;beatGap=beatRef=0;want=aim=1;sprinting=false;}
  function resetStroke(){
    pullOrder=strokeCounter=lastHand=0;linked=false;previous=-5;breath=4;
  }
  function reset(){
    pointers.clear();seed=28242;
    resetStroke();breathSide=1;
    cadence=0;swivel=0;dropIndex=0;
    level=0;breathCount=0;lengthAt=null;floating=0;
    beatAt=-10;praised=false;strokeGap=9;offbeat();
    s.water.reset(s);
  }
  function startRound(){
    if(s.mode!=='idle'||s.stage!=='swim'||club.active!==s.venue.id)return;
    s.mode='swim';s.started=s.time;lengthAt=s.advance>0?null:s.time;
    sound.layers(s.ambient,s.music,s.soundscape);
  }
  // Two fingers can share one beat. Two short
  // alternating gaps in a row quicken both arms. Even gaps build the rhythm that makes quick
  // strokes count. Each arm recovers on its own.
  function beat(side){
    const p=s.pace,gap=s.time-beatAt,paired=beatHand&&beatHand!==side&&gap<PACE.link;
    let rushed=false;
    beatAt=s.time;beatHand=side;
    if(!paired){beatGap=beatRef=0;want=1;}
    else if(gap<PACE.rush){p.rhythm=Math.max(0,p.rhythm-PACE.slip);p.rushedAt=s.time;rushed=true;}
    else{
      if(beatRef)p.rhythm=clamp(p.rhythm+(Math.abs(gap-beatRef)<=PACE.tolerance*beatRef?PACE.build:-PACE.fade));
      beatRef=beatRef?beatRef+(gap-beatRef)*PACE.follow:gap;
      want=beatGap?PACE.lead*Math.max(gap,beatGap)/1.22:1;
      beatGap=gap;
    }
    retime();
    return rushed;
  }
  // A winded swimmer gets nothing from rhythm until some stamina is back.
  const flow=()=>s.pace.winded?0:s.pace.rhythm;
  // A sprint is a quick tempo held in rhythm. One uneven beat does not end it.
  function retime(){
    aim=clamp(want,PACE.floor,1);
    sprinting=aim<PACE.sprint&&flow()>=PACE.lock-(sprinting?PACE.fade:0);
  }
  function queue(a,power,id){
    if(!a.queued||power>a.queued){
      a.queued=power;a.queuedBy=id;a.queuedAt=s.time;a.queuedDrag=0;
    }
  }
  // Two fingers on opposite sides start two pulls but only one rhythm / race judgement.
  function launch(i,power,id){
    const a=s.arms[i],p=s.pace;
    if(s.mode==='turn'&&!turn.canPull(s)){
      // A second press replaces this arm's preload. Do not turn two distant
      // taps by one swimmer into an unintended simultaneous catch at release.
      const other=s.arms[1-i];
      if(other.queued&&(other.queuedBy===id||!pointers.has(other.queuedBy)&&s.time-other.queuedAt>PACE.rush))
        other.queued=other.queuedDrag=0;
      a.queued=0;queue(a,power,id);return;
    }
    if(!turn.canPull(s)||turn.atWall(s))return;
    const gap=s.time-beatAt;
    const together=beatHand===-a.side&&gap<=PACE.duoGap&&id!==beatPointer;
    if(id!=null&&!together){
      beatPointer=id;
      if(beat(a.side)&&s.race)s.race.form.rushed++;
      // Judge the player's input, even if the finishing arm queues the next pull.
      // Tapping both hands or spamming is never an extra collection attempt.
      if(s.race&&gap>=PACE.rush-1e-6&&race.collect(s,a.side))emit('relay',.42,1+Math.min(.45,.035*s.race.combo));
    }
    if(a.active){
      if(a.phase>=.51)queue(a,power,id);
      return;
    }
    if(s.mode==='turn')s.entry.pullAt??=s.turn;
    const interval=s.time-previous;
    const alternating=lastHand&&lastHand!==a.side&&interval>.18&&interval<2.15;
    // A sprint stroke spends stamina for a harder pull. Running out winds the swimmer.
    let surge=1;
    if(sprinting){
      const depth=(PACE.sprint-aim)/(PACE.sprint-PACE.floor),cost=PACE.cost*(PACE.ease+(1-PACE.ease)*depth);
      if(p.stamina<cost){p.winded=true;p.windedAt=s.time;if(s.race)s.race.form.winded++;retime();}
      else{p.stamina-=cost;surge+=PACE.surge*depth;}
    }
    // Without rhythm the extra tempo is wasted and the push stays that of a cruise; with it most carries over.
    const fast=Math.min(1,aim/PACE.boost),loose=fast**PACE.waste;
    a.boost=(alternating?1.17:1.)*(loose+(fast**PACE.shorten*surge-loose)*flow());
    a.pullOrder=++pullOrder;
    a.leadIn=interval<1.6?s.chain:0;
    a.by=id??a.queuedBy;a.askedAt=id==null?a.queuedAt:s.time;
    a.drag=id==null?a.queuedDrag||0:0;
    a.phase=0;a.active=true;a.entered=false;a.counted=a.paired=a.hit=false;
    a.draw=a.track=a.steer=0;a.power=power;a.queued=a.queuedDrag=0;a.serial++;
    if(interval>.195){
      if(interval>1.59){strokeCounter=0;linked=false;}
      else linked=true;
      s.chain=alternating&&interval<1.6?s.chain+1:1;
      // A queued stroke starts late and the next one on time, so the rate is no faster than the beats.
      strokeGap=Math.max(interval,beatGap);
      track('stroke',{hand:a.side<0?'left':'right',power,interval:strokeGap,alternating:!!alternating,chain:s.chain,rushed:p.rushedAt>previous,winded:p.winded});
      if(s.chain%8===0&&s.canyon)discover();
      strokeCounter++;lastHand=a.side;previous=s.time;
      if(s.race){s.race.lastSide=a.side;s.race.lastPull=s.time;}
      // A sprint is swum on one held breath.
      if(strokeCounter%3===0&&breath>1.62&&(level>.72||level<.067)&&!sprinting){
        breath=0;breathSide=a.side;
      }
    }
    a.variant=(a.variant+1+Math.floor(random()*2))%3;
    if(s.wet){
      const diving=s.reef&&s.depth>.29;
      const voice=diving&&a.variant!==1?'eddy':'muffle';
      emit(voice+(i?'R':'L'),(diving?.5+.09*a.power:.62)+.11*random(),diving?.915+.081*a.variant:1);
    }
    else emit((i===0?'left':'right')+a.variant,.83+.11*random());

  }
  function discover(){
    if(s.race||s.sceneLength===s.lengths)return;
    s.sceneLength=s.lengths;s.sceneAt=s.time;
    track('note');
    if(s.station||s.lake)emit('relay',.8);
  }
  function pullBoth(id,drag=false){
    if(!breast.catchWater(s,id,emit,track,drag))return false;
    previous=s.time;
    if(s.canyon&&s.chain%8===0)discover();
    return true;
  }
  function input(type,x,y,id){
    if(club.busy||s.portrait||s.stage!=='swim'||s.race?.done||!Number.isFinite(x)||!Number.isFinite(y))return;
    if(s.drill&&training.input(s,type,x,y,id,startRound,emit))return;
    // Dedicated controls can operate the legs or dive without starting a pull.
    if(type==='dive'||type==='surface'){
      if(!s.reef||s.race)return;
      s.diveHeld=type==='dive';
      if(s.diveHeld)startRound();
      return;
    }
    if(type==='down'||type==='pull'||type==='push'){
      if(pointers.has(id))return;
      let kickOnly=false;
      if(s.mode==='turn'&&type!=='pull'){
        const tap=club.preview?null:race.push(s);
        if(tap)track('kick',{grade:tap.grade});
        // A tap only pushes. Dragging that same finger or pressing again can preload a catch.
        if(s.turn<turn.kick&&!s.entry.tap)return;
        kickOnly=!!tap;
      }
      if(type==='push')return;
      startRound();
      const i=x>.5?1:0,a=s.arms[i],prevSerial=a.serial;
      if(!kickOnly){
        if(s.scull)pullBoth(id);
        else launch(i,.69,id);
      }
      pointers.set(id,{i,x,y,kickOnly,serial:a.serial,pending:!s.scull&&a.serial===prevSerial&&a.queued>0,at:s.time,px:x,path:0,still:type==='down'});
      return;
    }
    const h=pointers.get(id);if(!h)return;
    if(h.kickOnly){
      if(type==='cancel'||Math.hypot(x-h.x,y-h.y)<.055){
        if(type!=='move')pointers.delete(id);
        return;
      }
      h.kickOnly=false;h.at=s.time;
      if(s.scull)pullBoth(id);
      else{
        launch(h.i,.69,id);
        const a=s.arms[h.i];h.serial=a.serial;h.pending=!!a.queued;
      }
    }
    if(s.scull){
      if(!s.reef&&type!=='cancel'&&y-h.y>.07&&s.scull.at<h.at&&!h.pulled){
        h.pulled=true;pullBoth(id,true);
      }
      if(type==='up'||type==='cancel'){
        breast.release(s,id,type==='up');pointers.delete(id);
      }else if(s.reef&&type==='move'){
        // Below the surface each broad sweep starts one more gentle kick.
        if(Math.abs(x-h.x)>.09||Math.abs(y-h.y)>.09)h.still=false;
        if(h.diving&&Math.abs(x-h.x)>.31&&pullBoth(null))h.x=x;
      }
      return;
    }
    if(type==='cancel'){
      const a=s.arms[h.i];
      if(a.queuedBy===id)a.queued=a.queuedDrag=0;
      pointers.delete(id);return;
    }
    if(type==='move'||type==='up'){
      let dx=x-h.x,dy=y-h.y;
      h.path+=Math.abs(x-h.px);h.px=x;
      if(h.path>.075||Math.abs(dy)>.084)h.still=false;
      // A continuous left-right sweep works from one pointer, as do two alternating thumbs.
      // The faster the finger has travelled since the last crossing, the harder the pull.
      if(pointers.size===1&&(h.i===0?x>.57:x<.43)&&Math.abs(dx)>.195&&s.time-h.at>.165){
        const [lo,hi]=PACE.sweep,vigor=clamp((h.path/(s.time-h.at)-lo)/(hi-lo));
        h.i=1-h.i;h.x=x;h.y=y;h.at=s.time;h.path=0;
        const arm=s.arms[h.i],prevSerial=arm.serial;
        launch(h.i,.95+.3*vigor,id);
        h.serial=arm.serial;h.pending=arm.serial===prevSerial&&arm.queued>0;
        dx=dy=0;
      }
      const a=s.arms[h.i];
      if(h.pending&&a.active&&a.serial===h.serial+1){h.serial=a.serial;h.pending=false;}
      const strength=.69+.56*clamp((Math.max(0,dy)+.34*Math.abs(dx)+.4*Math.max(0,-dy))/.228);
      if(!h.pending&&a.active&&a.serial===h.serial&&a.phase<.48){
        a.power=Math.max(a.power,strength);
        a.steer=clamp(dx*a.side*4.6,-1,1);a.drag=Math.max(a.drag,clamp(dy/.223));
      }
      else if(h.pending&&a.queued){
        if(strength>a.queued){a.queuedBy=id;a.queuedAt=h.at;}
        a.queued=Math.max(a.queued,strength);
        a.queuedDrag=Math.max(a.queuedDrag,clamp(dy/.223));
      }
    }
    if(type==='up')pointers.delete(id);
  }
  // Each arm must still be in its own catch. No extra race hit, chain credit or breath.
  function pair(p){
    const [a,b]=s.arms;
    if(!a.active||!b.active||a.paired||b.paired||a.by===b.by||
      Math.abs(a.askedAt-b.askedAt)>PACE.duoGap||Math.max(a.phase,b.phase)>.46||
      Math.min(a.drag,b.drag)<.58||p.winded||p.stamina<PACE.duoCost)return;
    a.paired=b.paired=true;
    // Only the chain before the first arm launched counts, including staggered catches.
    const first=a.pullOrder<b.pullOrder?a:b;
    const linked=s.mode==='swim'&&first.leadIn>=3;
    p.stamina-=PACE.duoCost;
    p.duoAt=s.time;p.duoLimit=linked?3.2:2.94;
    p.duo=s.mode==='turn'?'蹬壁接双划':linked?'连划爆发':'双臂合划';
    track('duo',{wall:s.mode==='turn',linked});
  }
  function tick(dt){
    if(s.race?.done){
      // The stopwatch has stopped. Let droplets fall and the head clear the water during the finish cue.
      s.time+=dt;
      if(s.touch){
        s.y=approach(s.y,.134,6,dt);
        s.speed=approach(s.speed,0,13,dt);
        s.pitch=approach(s.pitch,-.236,8,dt);
      }
      for(const b of s.beads)b.a*=Math.exp(-3*dt);
      s.water.tick(s,dt);return;
    }
    if(s.race?.id==='daily'&&s.started>=0)dt=Math.min(dt,Math.max(0,race.DAY_SECONDS-(s.time-s.started)));
    const length=s.venue.length,wall=length/2,end=wall-.82;
    const oldDistance=s.distance,oldLengths=s.lengths;
    const escort=s.drill?.kind==='escort',drilling=s.drill?.kind==='dive';
    const lastWall=escort||s.race?.id==='sprint'&&(oldLengths+1)*length===s.race.meters;
    s.time+=dt;s.age+=dt;
    const t=s.time;
    if(drilling&&(s.drill.block||s.drill.air)){
      const hold=s.drill.hold;
      if(hold&&!hold.cued&&t-hold.at>=.75){hold.cued=true;emit('relay',.86,1.3);}
      training.onBlock(s,dt,emit,track);
      sound.depth?.(ease(clamp((.087-s.y)/.142)),0,0,0);
      return;
    }
    if(escort&&s.lengths){
      s.speed=0;training.escort(s,dt);
      if(s.drill.done==null)trackSample(0,dt,false,0,s.drill);
      s.yaw=approach(s.yaw,.55,3,dt);
      s.y=approach(s.y,.15,4,dt);
      s.water.tick(s,dt);return;
    }
    let drive=0,lean=0,bob=0;
    const p=s.pace;
    if(t-beatAt>PACE.hold)want=1;
    if(!s.scull&&t-beatAt>PACE.link)p.rhythm=Math.max(0,p.rhythm-2*dt);
    retime();
    p.tempo+=clamp(aim-p.tempo,-PACE.quicken*dt,PACE.settle*dt);
    breath+=dt;
    reef.dive(s,pointers,dt,emit);
    const inhale=pulse((breath-.12)/1.28)*breathSide*(1-s.depth);
    s.breathe=inhale;
    if(s.scull){
      if(s.scull.next&&turn.canPull(s))pullBoth(s.scull.next.id);
      drive=breast.step(s,emit,track);
    }
    else for(let i=0;i<2;i++){
      const a=s.arms[i];
      if(!a.active&&a.queued&&turn.canPull(s))launch(i,a.queued);
      if(!a.active)continue;
      const duration=(1.306-.125*a.power)*p.tempo;
      a.track=approach(a.track,a.steer,12,dt);a.draw=approach(a.draw,a.drag,13,dt);
      a.phase=Math.min(1,a.phase+dt/duration);
      const k=a.phase;
      // A drag gains power after pointerdown. Sample it near the end of the pull.
      if(s.race&&!a.counted&&k>=.47){
        a.counted=true;
        if(a.power>=.97)s.race.form.strong++;
      }
      drive+=a.boost*a.power*(drilling?training.grip(s,a):1)*pulse((k-.064)/.46)*4.67/duration;
      bob+=.009*pulse((k-.12)/.63)-.006*pulse((k-.7)/.31);
      // The reaching shoulder dips first; the loaded side then rises out.
      const cycle=.374*pulse((k-.145)/.731)-.125*pulse(k/.274)-.088*pulse((k-.797)/.203);
      lean+=a.side*cycle*(.83+.204*a.power);
      if(k===1){
        a.active=false;
        if(a.queued&&turn.canPull(s))launch(i,a.queued);
      }
    }
    if(!s.scull&&turn.canPull(s)){
      pair(p);
      // The impulse is short. A glide or precise alternating pulls recover the cost.
      drive+=pulse((t-p.duoAt)/.43)*3.6;
    }
    for(const b of s.beads){
      b.life+=dt;
      if(b.life>b.length){b.a=0;continue;}
      const u=b.life/b.length;
      b.y-=b.fall*dt*(.41+5.79*u+.17*sin(24*u+b.seed*8));
      b.x=b.initial+sin(21*u+b.seed*9)*.0044*u+s.roll*u*.28;
      b.a=.93*(1-ease(clamp((u-.41)/.59)));
    }
    if(s.mode==='swim'){
      const resist=(.365*s.speed+.34*s.speed*s.speed+.052)*(1-.54*s.depth);
      // The body goes no faster than the hands take it: the limit rises as the arms quicken in rhythm.
      const tempoLimit=PACE.cruise*Math.max(1,PACE.boost/(1-(1-p.tempo)*flow()));
      const limit=s.scull?2.77:Math.min(PACE.top,Math.max(t-p.duoAt<.62?p.duoLimit:0,tempoLimit));
      s.speed=Math.max(0,Math.min(s.speed+dt*(drive-resist),Math.max(limit,s.speed-dt*resist)));
      // Ease the lead swimmer into a glide when the kickboard falls behind.
      if(escort){
        const ahead=turn.gate(-.36,.83,s.distance-s.drill.partner);
        s.speed=Math.min(s.speed,2.24-1.29*ahead);
      }
      // Ease off before the wall so every turn starts within the cruise speed.
      if(!s.venue.loop)s.speed=Math.min(s.speed,Math.sqrt(PACE.cruise**2+2*PACE.brake*Math.max(0,length-.75-s.advance-s.speed*dt)));
      if(!s.venue.loop&&s.advance>length-1.16)s.speed=Math.max(s.speed,.54);
      if(s.venue.loop){
        // The camera stays tangent. Rotate the circular scenery around it.
        s.distance+=s.speed*dt;
        if(s.race?.meters)s.distance=Math.min(s.distance,s.race.meters);
        s.z=-s.distance;
        s.lengths=Math.floor(s.distance/length);s.advance=s.distance-s.lengths*length;
        if(s.lengths!==oldLengths)s.breaths=0;
      }else{
        if(s.station&&s.lengths>0&&t-previous>1.78&&s.advance<5)discover();
        s.advance=Math.min(length,s.advance+s.speed*dt);
        s.distance=length*s.lengths+s.advance;
        s.z=s.heading*end*(1.-s.advance/wall);
        if(lastWall){
          // Reach with the arm closest to extension. The final touch stops the clock without another flip.
          s.touch=turn.gate(length-1.37,length,s.advance);
          if(s.touch>0&&!s.touchSide){
            const ready=a=>Math.abs(a.phase-.48);
            s.touchSide=ready(s.arms[0])>ready(s.arms[1])?-1:1;
          }
          s.z-=s.heading*.177*s.touch;
          if(s.advance>=length){
            s.lengths++;
            s.water.impulse(s.x+s.heading*s.touchSide*.14,s.z-s.heading*.56,.21,.027,.48,0,s.heading);
            emit('plant',.67,1.2);
          }
        }else if(s.advance>=length-.75||drilling&&s.drill.manual&&s.advance>=length-1.46){
          turn.enter(s);
          if(drilling&&s.drill.manual){
            s.entry.manual=true;s.entry.accuracy=s.drill.accuracy;s.drill.manual=false;s.drill.flips++;
          }
          cancel();linked=false;strokeCounter=0;previous=-5;
        }
      }
      p.top=Math.max(p.top,s.speed);
    }
    if(s.mode==='turn')turn.stepTurn(s,dt,emit,drive);
    if(escort)training.escort(s,dt);
    race.tick(s,oldDistance,dt);
    if(!s.scull&&t-previous>1.6)s.chain=0;
    const moving=s.speed>.23||s.mode==='turn';
    if(s.started>=0)trackSample(s.distance-oldDistance,dt,moving,s.mode==='swim'?s.speed:null,s.drill);
    if(s.lengths!==oldLengths){
      // One length (a lap on the lake), timed in swim time from the previous one.
      if(!escort&&!s.venue.loop&&!s.race?.done)track('turn');
      track('length',{seconds:lastWall||lengthAt==null?0:s.time-lengthAt});lengthAt=s.time;
    }
    // Gear, stamina and the cues the interface shows.
    const stroking=s.mode==='swim'&&(s.arms[0].active||s.arms[1].active||t-previous<1.6);
    const gear=!stroking?0:s.scull?s.scull.step===3?2:s.scull.step?1:0:sprinting?3:p.tempo<PACE.boost?2:1;
    if(gear===3&&p.gear!==3){p.sprintAt=t;p.sprints++;}
    p.gear=gear;p.zone=ZONES[gear];
    // Stamina is breath: none comes back under water in a turn.
    if(s.mode!=='turn')p.stamina=Math.min(1,p.stamina+PACE.refill[gear]*dt);
    if(p.winded&&p.stamina>=PACE.second)p.winded=false;
    p.perfect=!s.scull&&gear>1&&p.rhythm>=1;
    if(p.perfect&&!praised){p.perfectAt=t;p.perfects++;}
    praised=p.perfect||(praised&&gear>1&&p.rhythm>PACE.lock);
    if(!s.scull)p.spm=approach(p.spm,stroking&&strokeGap<2.15&&t-previous<2.15?60/strokeGap:0,6,dt);
    // Quick strokes roll and bob the head less, so the view turns no faster than at a cruise.
    const steady=1-PACE.flat*clamp((1-p.tempo)/(1-PACE.floor));
    lean*=steady;bob*=steady;
    const move=clamp(s.speed*.59);
    cadence=approach(cadence,move,3.,dt);
    const bank=clamp(lean,-.379,.379);
    s.bank=approach(s.bank,s.mode==='turn'?0:bank,11.4,dt);
    // The neck stabilises the horizon independently of the chest.
    swivel=approach(swivel,.144*s.bank+.037*inhale,10.65,dt);
    s.roll=clamp(swivel+.0022*sin(t*1.05),-.0698,.0698);
    const calm=club.ledger.calm;
    if(calm)s.roll*=.32;
    const sidePan=(inhale*.189+s.bank*.086)*(calm?.45:1);
    const glance=escort?(calm?.2:.39)*(1+.56*turn.gate(9,24,s.distance)):0;
    s.yaw=approach(s.yaw,s.body+sidePan+glance-(s.lake?.256:s.reef?.151:0)+.0031*sin(t*.72),s.mode==='turn'?8:7,dt);
    // The eyes skim the surface. The cheek rolls clear every third pull.
    // Outside the reef only a tumble turn puts the camera fully under water.
    const movingHead=s.mode==='swim'&&linked&&t-previous<1.53;
    const cycle=s.scull?breast.breath(s,breastCycle):null;
    const fold=!s.venue.loop&&((s.mode==='swim'&&!s.scull&&!calm&&!lastWall&&s.advance>=length-1.16)||
      (s.mode==='turn'&&(!s.entry.open||s.turn>.56)&&s.turn<3.04));
    level=clamp(level+dt*(fold?2.14:-2.1));
    const breathLift=pulse((breath-.013)/1.12);
    const face=cycle?cycle.glide:movingHead?1-breathLift:0;
    s.dive=approach(s.dive,fold?1:face,fold?10:9,dt);
    const base=s.baths||s.station||s.lake||s.canyon?.091:s.reef?.052:s.rain?.015:-.055;
    s.pitch=approach(s.pitch,base*(1-s.dive)-.184*s.dive+.033*Math.abs(inhale)+.005*sin(t*1.33)+bob*.35-.202*level,9,dt);
    const idle=.186+.006*sin(t*1.46);
    const line=-.012+.008*sin(t*6.3)+.021*Math.abs(s.bank)+bob*.55;
    // The breaststroke head comes up as the arms sweep in and returns between the wrists.
    const target=cycle?idle+.035*cycle.lift-.255*cycle.glide:movingHead?line+.128*breathLift:idle;
    s.baseY+=clamp(approach(s.baseY,target,8.8,dt)-s.baseY,-1.18*dt,1.18*dt);
    s.y=s.baseY*(1-level)-.101*level-reef.displacement(s.depth);
    if(s.depth>0)s.pitch+=(s.dive*.141-.193)*s.depth*(1-Math.exp(-dt*9));
    s.x=approach(s.x,(.021*sin(t*.765)+.093*s.bank+.028*inhale)*s.heading,4.4,dt);
    if(escort){
      s.y+=.075*s.dive*(1-s.touch);
    }
    if(s.touch){
      s.pitch+=(-.187-s.pitch)*s.touch;
      s.y+=(.042-s.y)*s.touch;
      s.roll*=1-s.touch;
      s.yaw+=(s.body+.047*s.touchSide-s.yaw)*s.touch;
    }
    turn.head(s);
    if(!s.wet&&s.y<.012){
      s.wet=true;s.sunk=t;
      for(const b of s.beads)b.a=0,b.life=4;
      emit('exhale',.63+.19*cadence,1.05-.11*cadence);
    }
    if(s.wet&&s.y>.042){
      s.wet=false;s.emerged=t;
      // A breath breaks the sun path once on each seaward length.
      if(s.venue.id===BAY.id&&!s.race&&s.mode==='swim'&&s.heading>0&&s.advance>=8&&s.advance<=18&&s.glintLength!==s.lengths){
        s.glintLength=s.lengths;s.glintAt=t;discover();
      }
      if(s.lake&&++s.breaths===3)discover();
      beads(0,t-s.sunk>2.4?12:6,true);
      // A brief side breath is softer and quicker than the first intake after a turn.
      const load=clamp((t-s.sunk-.5)/2.75);
      const effort=clamp(.68*load+.32*cadence);
      const short=load<.22||(load<.85&&breathCount%2===0);
      breathCount++;track('breath');
      p.stamina=Math.min(1,p.stamina+PACE.breath);
      emit('surface',.61+.14*cadence);
      emit(short?'air':'air2',(.59+.44*effort)*(s.baths?.78+.15*load:1),1.065-.132*effort+.013*breathSide);
    }
    if(s.baths&&s.mode==='swim'&&s.chain>=2&&s.advance>=10&&s.advance<26)discover();
    reef.observe(s,oldLengths,emit,track,discover);
    const lightAge=t-s.glintAt;
    s.glint=s.wet?0:ease(clamp(lightAge/.34))*(1-ease(clamp((lightAge-.84)/1.78)))*ease(clamp(s.y/.09));
    // Float in the falling water. A stroke breaks the rings immediately.
    const atEaves=s.rain&&s.mode==='swim'&&s.advance>=5&&s.advance<=10&&s.y>.07;
    const resting=atEaves&&t-previous>.95&&pointers.size===0;
    s.stillness=approach(s.stillness,resting?1:0,resting?2.2:7,dt);
    floating=resting?floating+dt:0;
    if(floating){floatPayload.venue=s.venue.id;floatPayload.seconds=floating;club.track('float',floatPayload);}
    if(s.stillness>.64&&s.quietAt<0){
      discover();s.quietAt=t;
    }
    if(!atEaves)s.quietAt=-10;
    if(sound.depth){
      const call=t-s.whaleAt;
      const whale=s.reef&&s.whaleLap===s.lengths?ease(clamp(Math.min(call/.42,(6.9-call)/1.64))):0;
      sound.depth(ease(clamp((.087-s.y)/.142)),s.glint,s.stillness,whale);
    }
    s.water.tick(s,dt);
    for(const a of s.arms)if(a.hit){
      a.hit=false;
      if(s.wet)emit('subdip',.32+.14*a.power);
      emit('dip',.52+.24*a.power,.958+.074*a.power);
      if(!s.wet)beads(a.side,2,false);
    }
  }
  reset();
  return {startRound,input,tick,cancel,reset,resetStroke};
}
module.exports={createGame,createMotion,PACE};
