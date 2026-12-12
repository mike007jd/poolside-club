'use strict';
const PI=Math.PI, sin=Math.sin,cos=Math.cos;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ease=t=>t*t*(3-2*t);
const approach=(v,d,k,t)=>v+(d-v)*(1-Math.exp(-k*t));
const pulse=u=>u>0&&u<1?sin(PI*u)**2:0;
// Leave room for the torso and heels between the eye and the end wall.
const {WALL}=require('./world.js');
const end=WALL-.82;
const {makeWater}=require('./ripples.js');
const turn=require('./turn.js');
function createGame(world,view,hud,sound){
  const s={music:true,ambient:true,water:makeWater()},pointers=new Map();
  let lastHand,previous,breath,strokeCounter,breathSide,swivel,cadence,dropIndex,seed,linked,level,breathCount;
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
  function emit(key,gain=1){if(s.ambient)sound.play(key,gain);}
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
  function standby(){
    pointers.clear();seed=28242;
    Object.assign(s,{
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
    s.water.reset(s);if(sound.depth)sound.depth(0);
    sound.stop();
  }
  function startRound(){
    if(s.mode!=='idle')return;
    s.mode='swim';s.started=s.time;
    sound.layers(s.ambient,s.music);
  }
  function launch(i,power){
    const a=s.arms[i];
    if(s.mode!=='swim'||s.advance>23.96)return;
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
  function input(type,x,y,id){
    if(type==='down'){
      if(pointers.has(id))return;
      const control=hud.control(x,y);
      if(control){
        s[control]=!s[control];
        sound.layers(s.ambient,s.music);
        return;
      }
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
    if(s.mode==='swim'){
      const resist=.365*s.speed+.34*s.speed*s.speed+.052;
      s.speed=clamp(s.speed+dt*(drive-resist),0,2.24);
      if(s.advance>23.84)s.speed=Math.max(s.speed,.54);
      s.advance+=s.speed*dt;
      s.distance=25*s.lengths+s.advance;
      s.z=s.heading*end*(1.-s.advance/WALL);
      if(s.advance>=24.25){
        turn.enter(s);cancel();linked=false;strokeCounter=0;previous=-5;
      }
    }
    if(s.mode==='turn')turn.stepTurn(s,dt,emit);
    const move=clamp(s.speed*.59);
    cadence=approach(cadence,move,3.,dt);
    const bank=clamp(lean,-.379,.379);
    s.bank=approach(s.bank,s.mode==='turn'?0:bank,11.4,dt);
    // The neck stabilises the horizon independently of the chest.
    swivel=approach(swivel,.144*s.bank+.037*inhale,10.65,dt);
    s.roll=clamp(swivel+.0022*sin(t*1.05),-.0698,.0698);
    const sidePan=inhale*.108+s.bank*.079;
    s.yaw=approach(s.yaw,s.body+sidePan+.0031*sin(t*.72),s.mode==='turn'?8:7,dt);
    // A single exploratory tap stays in the sunshine. Link the strokes to
    // submerge, lift on the breathing side and settle on the surface at rest.
    const swim=s.mode==='swim'&&linked&&t-previous<1.46&&s.advance<23.86;
    const down=(s.mode==='swim'&&s.advance>=23.84)||(s.mode==='turn'&&s.turn<3.04)||swim&&(breath>.927||(level>.08&&t-s.sunk<.363));
    level=clamp(level+dt*(down?1.97:-2.04));
    s.dive=ease(level);
    s.pitch=approach(s.pitch,-.137-.193*s.dive+.054*Math.abs(inhale)+.0065*sin(t*1.33)+.32*bob-.019*cadence,8,dt);
    s.y=.213+.0088*sin(1.46*t)+.0021*cos(2.51*t)+.038*Math.abs(inhale)+bob-.018*cadence-.329*s.dive;
    s.x=approach(s.x,(.021*sin(t*.765)+.093*s.bank+.028*inhale)*s.heading,4.4,dt);
    turn.head(s);
    if(!s.wet&&s.y<-.016){
      s.wet=true;s.sunk=t;
      for(const b of s.beads)b.a=0,b.life=4;
      emit('exhale',.81);
    }
    if(s.wet&&s.y>.015){
      s.wet=false;s.emerged=t;
      // A breath breaks the sun path once on each seaward length.
      if(s.mode==='swim'&&s.heading>0&&s.advance>=8&&s.advance<=18&&s.glintLength!==s.lengths){
        s.glintLength=s.lengths;s.glintAt=t;
      }
      beads(0,13,true);
      emit('surface',.71);breathCount++;
      emit(breathCount%2?'air':'air2',.93);
    }
    const lightAge=t-s.glintAt;
    s.glint=s.wet?0:ease(clamp(lightAge/.34))*(1-ease(clamp((lightAge-.84)/1.78)))*ease(clamp(s.y/.09));
    if(sound.depth)sound.depth(ease(clamp((.077-s.y)/.151)),s.glint);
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
