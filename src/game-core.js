'use strict';
const PI=Math.PI, sin=Math.sin,cos=Math.cos;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ease=t=>t*t*(3-2*t);
const approach=(v,d,k,t)=>v+(d-v)*(1-Math.exp(-k*t));
const pulse=u=>u>0&&u<1?sin(PI*u)**2:0;
// Leave room for the torso and heels between the eye and the end wall.
const {BAY,GARDEN,BATHS,VENUES,OPEN,SECOND,createClub}=require('./club.js');
const {makeWater}=require('./ripples.js');
const turn=require('./turn.js');
function createGame(world,view,hud,sound,club=createClub()){
  const s={club,music:true,ambient:true,water:makeWater()},pointers=new Map();
  let lastHand,previous,breath,strokeCounter,breathSide,swivel,cadence,dropIndex,seed,linked,level,breathCount;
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
  function cancel(){
    pointers.clear();
    for(const arm of s.arms)arm.queued=0;
  }
  let passage=null;
  function standby(){
    passage=null;club.refresh();
    const venue=VENUES.find(v=>v.id===club.preview)||BAY;
    club.visit(venue);enter(venue);
    sound.stop();
  }
  function enter(venue){
    const end=venue.length/2-.82;
    pointers.clear();seed=28242;
    Object.assign(s,{
      venue,rain:venue===GARDEN,baths:venue===BATHS,shoal:null,fishAt:-20,fishNotice:-20,fishHand:0,fishLength:-1,menu:false,landed:false,offer:false,passNotice:0,travel:0,stillness:0,quietAt:-10,
      mode:'idle',time:0,x:0,y:.214,z:end,yaw:0,body:0,roll:0,pitch:-.137,
      distance:0,lengths:0,speed:0,advance:0,turn:0,heading:1,
      started:-1,glintAt:-10,glintLength:-1,glint:0,
      bank:0,burst:0,somersault:0,twist:0,tuck:0,streamline:0,entry:null,
      arms:[-1,1].map(side=>({side,bones:new Float32Array(25),phase:1,active:false,power:0,queued:0,serial:0,variant:0,track:0,steer:0,draw:0,drag:0,probes:[]})),
      beads:Array.from({length:16},()=>({x:0,y:0,r:0,a:0,length:1,life:2,fall:0,seed:0})),
      dive:0,wet:false,sunk:-10,emerged:-10,breathe:0
    });
    lastHand=0;previous=-5;breath=4;strokeCounter=0;breathSide=1;
    cadence=0;swivel=0;dropIndex=0;
    linked=false;level=0;breathCount=0;
    s.water.reset(s);
  }
  function startRound(){
    if(s.mode!=='idle')return;
    s.mode='swim';s.started=s.time;
    sound.layers(s.ambient,s.music,s.venue.id);
  }
  function launch(i,power){
    const a=s.arms[i];
    if(s.mode!=='swim'||s.advance>s.venue.length-1.04)return;
    if(a.active){
      if(a.phase>=.51)a.queued=Math.max(power,a.queued);
      return;
    }
    const interval=s.time-previous;
    const alternating=lastHand&&lastHand!==a.side&&interval>.18&&interval<2.15;
    a.boost=alternating?1.17:1.;
    a.phase=0;a.active=true;a.entered=false;a.hit=false;a.draw=a.drag=a.track=a.steer=0;a.power=power;a.queued=0;a.serial++;
    if(interval>.195){
      if(interval>1.59){strokeCounter=0;linked=false;}
      else linked=true;
      strokeCounter++;lastHand=a.side;previous=s.time;
      if(strokeCounter%3===0&&breath>1.62&&(level>.72||level<.067)){
        breath=0;breathSide=a.side;
      }
    }
    a.variant=(a.variant+1+Math.floor(random()*2))%3;
    if(s.wet)emit(i?'muffleR':'muffleL',.86+.11*random());
    else emit((i===0?'left':'right')+a.variant,.83+.11*random());

  }
  function depart(next){
    if(next===s.venue||!club.admitted(next))return;
    cancel();s.menu=false;s.offer=false;
    club.visit(next);
    passage={from:s.venue,to:next,t:0,changed:false};
    club.flush();
    // Start both beds in the gesture so mobile playback can crossfade.
    sound.layers(s.ambient,s.music,s.venue.id,next.id);
  }
  function input(type,x,y,id){
    if(passage)return;
    if(type==='down'){
      if(pointers.has(id))return;
      const control=hud.control(x,y,s);
      if(control==='ambient'||control==='music'){
        s[control]=!s[control];
        sound.layers(s.ambient,s.music,s.venue.id);
        return;
      }
      if(s.mode==='turn')return;
      if(VENUES.includes(control)){depart(control);return;}
      if(control==='calm'){
        club.ledger.calm=!club.ledger.calm;club.flush();return;
      }
      if(control==='menu'||control==='close'){
        if(!s.landed)s.menu=!s.menu;
        cancel();club.flush();return;
      }
      if(s.menu)return;
      startRound();
      const i=x>.5?1:0;
      launch(i,.69);
      pointers.set(id,{i,x,y,serial:s.arms[i].serial,at:s.time});
      return;
    }
    const h=pointers.get(id);if(!h)return;
    if(type==='cancel'){pointers.delete(id);return;}
    if(type==='move'||type==='up'){
      let dx=x-h.x,dy=y-h.y;
      // A continuous left-right sweep works from one pointer, as do two alternating thumbs.
      if((h.i===0?x>.57:x<.43)&&Math.abs(dx)>.195&&s.time-h.at>.165){
        h.i=1-h.i;h.x=x;h.y=y;h.at=s.time;
        launch(h.i,.95);h.serial=s.arms[h.i].serial;
        dx=dy=0;
      }
      const a=s.arms[h.i];
      const strength=.69+.56*clamp((Math.max(0,dy)+.34*Math.abs(dx)+.4*Math.max(0,-dy))/.228);
      if(a.active&&a.serial===h.serial&&a.phase<.48){
        a.power=Math.max(a.power,strength);
        a.steer=clamp(dx*a.side*4.6,-1,1);a.drag=Math.max(a.drag,clamp(dy/.223));
      }
      else if(a.queued)a.queued=Math.max(a.queued,strength);
    }
    if(type==='up')pointers.delete(id);
  }
  function tick(dt){
    if(passage){
      passage.t+=dt;
      const u=clamp(passage.t/1.48);
      if(u>=.5&&!passage.changed){passage.changed=true;enter(passage.to);}
      s.travel=ease(1.-Math.abs(2*u-1));
      s.time+=dt;
      if(sound.depth)sound.depth(s.travel,0,0,passage.from.id,passage.to.id,ease(u));
      if(u===1){
        passage=null;s.travel=0;
        sound.layers(s.ambient,s.music,s.venue.id);
      }
      return;
    }
    if(s.menu)return;
    const length=s.venue.length,wall=length/2,end=wall-.82;
    const oldDistance=s.distance,total=club.ledger.total,hadPass=club.pass;
    s.time+=dt;
    const t=s.time;
    let drive=0,lean=0,bob=0;
    breath+=dt;
    const inhale=pulse((breath-.12)/1.28)*breathSide;
    s.breathe=inhale;
    for(let i=0;i<2;i++){
      const a=s.arms[i];
      if(!a.active)continue;
      const phase=a.phase;
      const duration=1.306-.125*a.power;
      a.track=approach(a.track,a.steer,12,dt);a.draw=approach(a.draw,a.drag,13,dt);
      a.phase=Math.min(1,phase+dt/duration);
      const k=a.phase;
      drive+=a.boost*a.power*pulse((k-.064)/.46)*4.67/duration;
      bob+=.009*pulse((k-.12)/.63)-.006*pulse((k-.7)/.31);
      // The reaching shoulder dips first; the loaded side then rises out.
      const cycle=.374*pulse((k-.145)/.731)-.125*pulse(k/.274)-.088*pulse((k-.797)/.203);
      lean+=a.side*cycle*(.83+.204*a.power);
      if(k===1){
        a.active=false;
        if(a.queued&&s.mode==='swim')launch(i,a.queued);
      }
    }
    for(const b of s.beads){
      b.life+=dt;
      if(b.life>b.length){b.a=0;continue;}
      const u=b.life/b.length;
      b.y-=b.fall*dt*(.41+5.79*u+.17*sin(24*u+b.seed*8));
      b.x=b.initial+sin(21*u+b.seed*9)*.0044*u+s.roll*u*.28;
      b.a=.93*(1-ease(clamp((u-.41)/.59)));
    }
    const lastTrialLength=s.venue!==BAY&&!club.unlimited&&club.remaining(s.venue)<=length-s.advance+1e-5;
    if(s.mode==='swim'){
      const resist=.365*s.speed+.34*s.speed*s.speed+.052;
      s.speed=clamp(s.speed+dt*(drive-resist),0,2.24);
      if(s.advance>length-1.16)s.speed=Math.max(s.speed,.54);
      s.advance=Math.min(length,s.advance+s.speed*dt);
      s.distance=length*s.lengths+s.advance;
      s.z=s.heading*end*(1.-s.advance/wall);
      if(!lastTrialLength&&s.advance>=length-.75){
        turn.enter(s);cancel();linked=false;strokeCounter=0;previous=-5;
      }
    }
    if(s.mode==='turn')turn.stepTurn(s,dt,emit);
    club.record(s.distance-oldDistance);
    if(!club.preview&&[OPEN,SECOND].some(m=>total<m-1e-6&&club.ledger.total>=m-1e-6)){
      s.offer=true;s.offerUntil=s.distance+10;
    }
    if(s.offer&&s.distance>=s.offerUntil)s.offer=false;
    // Keep the confirmation until the swimmer is back above water.
    if(!hadPass&&club.pass&&!club.preview)s.passNotice=3.1;
    if(s.passNotice>0&&s.y>.045&&s.mode!=='turn')s.passNotice=Math.max(0,s.passNotice-dt);
    if(lastTrialLength&&s.advance>=length&&!club.unlimited){
      s.landed=true;s.menu=true;s.speed=0;cancel();club.flush();
    }
    const move=clamp(s.speed*.59);
    cadence=approach(cadence,move,3.,dt);
    const bank=clamp(lean,-.379,.379);
    s.bank=approach(s.bank,s.mode==='turn'?0:bank,11.4,dt);
    // The neck stabilises the horizon independently of the chest.
    swivel=approach(swivel,.144*s.bank+.037*inhale,10.65,dt);
    s.roll=clamp(swivel+.0022*sin(t*1.05),-.0698,.0698);
    const calm=club.ledger.calm;
    if(calm)s.roll*=.32;
    const sidePan=(inhale*.108+s.bank*.079)*(calm?.45:1);
    s.yaw=approach(s.yaw,s.body+sidePan+.0031*sin(t*.72),s.mode==='turn'?8:7,dt);
    // A single exploratory tap stays in the sunshine. Link the strokes to
    // submerge, lift on the breathing side and settle on the surface at rest.
    const swim=s.mode==='swim'&&linked&&t-previous<1.46&&s.advance<length-1.14;
    const approachingTurn=s.mode==='swim'&&s.advance>=length-1.16&&!lastTrialLength;
    const down=approachingTurn||(s.mode==='turn'&&s.turn<3.04)||
      (swim&&(breath>.927||(level>.08&&t-s.sunk<.363)));
    level=clamp(level+dt*(down?1.97:-2.04));
    s.dive=ease(level);
    s.pitch=approach(s.pitch,-.137-.193*s.dive+.054*Math.abs(inhale)
      +(s.baths?.207*(1-s.dive)-.067*s.dive:0)+.0065*sin(t*1.33)+.32*bob-.019*cadence,8,dt);
    s.y=.213+.0088*sin(1.46*t)+.0021*cos(2.51*t)+.038*Math.abs(inhale)+bob-.018*cadence-.329*s.dive;
    s.x=approach(s.x,(.021*sin(t*.765)+.093*s.bank+.028*inhale)*s.heading,4.4,dt);
    turn.head(s);
    if(!s.wet&&s.y<-.016){
      s.wet=true;s.sunk=t;
      for(const b of s.beads)b.a=0,b.life=4;
      emit('exhale',.63+.19*cadence,1.05-.11*cadence);
    }
    if(s.wet&&s.y>.015){
      s.wet=false;s.emerged=t;
      // A breath breaks the sun path once on each seaward length.
      if(s.venue===BAY&&s.mode==='swim'&&s.heading>0&&s.advance>=8&&s.advance<=18&&s.glintLength!==s.lengths){
        s.glintLength=s.lengths;s.glintAt=t;club.collect('light');
      }
      beads(0,13,true);
      // A brief side breath is softer and quicker than the first intake after a turn.
      const load=clamp((t-s.sunk-.5)/2.75);
      const effort=clamp(.68*load+.32*cadence);
      const short=load<.22||(load<.85&&breathCount%2===0);
      breathCount++;
      emit('surface',.61+.14*cadence);
      emit(short?'air':'air2',(.59+.44*effort)*(s.baths?.78+.15*load:1),1.065-.132*effort+.013*breathSide);
    }
    // Count actual submerged pulls, not pointer taps. A breathing pause between
    // the left and right catch is fine. Each length can wake the mosaic once.
    if(s.baths&&s.mode==='swim'&&s.fishLength!==s.lengths&&s.advance>=9&&s.advance<=26){
      for(const a of s.arms){
        if(!s.wet||!a.active||a.phase<.16||a.phase>.55||a.catchSerial===a.serial)continue;
        a.catchSerial=a.serial;
        if(s.fishHand===-a.side&&t-s.catchAt<2.35){
          s.fishLength=s.lengths;s.fishAt=t;s.fishHand=0;
          s.shoal={z:s.z,heading:s.heading};
          club.collect('fish');emit('scales',.86);
          break;
        }
        s.fishHand=a.side;s.catchAt=t;
      }
    }
    if(s.shoal&&s.y>.083&&t-s.fishAt>1.2&&s.fishNotice<s.fishAt)s.fishNotice=t;
    if(s.shoal&&t-s.fishAt>7.6)s.shoal=null;
    const lightAge=t-s.glintAt;
    s.glint=s.wet?0:ease(clamp(lightAge/.34))*(1-ease(clamp((lightAge-.84)/1.78)))*ease(clamp(s.y/.09));
    // Float in the falling water. A stroke breaks the rings immediately.
    const atEaves=s.rain&&s.mode==='swim'&&s.advance>=5&&s.advance<=10&&s.y>.07;
    const resting=atEaves&&t-previous>.95&&pointers.size===0;
    s.stillness=approach(s.stillness,resting?1:0,resting?2.2:7,dt);
    if(s.stillness>.64&&s.quietAt<0){
      club.collect('rain');s.quietAt=t;
    }
    if(!atEaves)s.quietAt=-10;
    if(sound.depth)sound.depth(ease(clamp((.077-s.y)/.151)),s.glint,s.stillness,s.venue.id);
    s.water.tick(s,dt);
    for(const a of s.arms)if(a.hit){
      a.hit=false;
      if(s.wet)emit('subdip',.58+.14*a.power);
      else{emit('dip',.66+.18*a.power);beads(a.side,2,false);}
    }
  }
  standby();
  return {s,standby,startRound,input,tick,cancel};
}
module.exports={createGame};
