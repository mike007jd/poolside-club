'use strict';
const PI=Math.PI, sin=Math.sin,cos=Math.cos;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ease=t=>t*t*(3-2*t);
const approach=(v,d,k,t)=>v+(d-v)*(1-Math.exp(-k*t));
const pulse=u=>u>0&&u<1?sin(PI*u)**2:0;
// Leave room for the torso and heels between the eye and the end wall.
const {BAY,GARDEN,BATHS,STATION,LAKE,CANYON,VENUES}=require('./venues.js');
const {createClub}=require('./meta/index.js');
const {makeWater}=require('./ripples.js');
const turn=require('./turn.js');
function createGame(world,view,hud,sound,club=createClub()){
  const settings=club.settings;
  const s={club,music:settings.music,ambient:settings.ambient,water:makeWater(),clock:0,toast:'',toastEnd:0,page:0,selected:''},pointers=new Map();
  let pending=0,lastHand,previous,breath,strokeCounter,breathSide,swivel,cadence,dropIndex,seed,linked,level,breathCount,lengthAt,floating;
  // Report play events to the club for the venue on screen.
  const track=(type,data={})=>club.track(type,{venue:s.venue.id,...data});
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
    pending++;s.loading='';
    pointers.clear();
    for(const arm of s.arms)arm.queued=0;
  }
  function standby(){
    pending++;s.loading='';
    const active=club.active;
    const venue=VENUES.find(v=>v.id===(active||club.preview))||BAY;
    enter(venue);
    if(club.preview&&!active)club.admit(venue.id);
    if(!club.preview)s.menu=active?'resume':'lobby';
    sound.stop();
  }
  function enter(venue){
    const end=venue.length/2-.82;
    pointers.clear();seed=28242;
    Object.assign(s,{
      venue,rain:venue===GARDEN,baths:venue===BATHS,station:venue===STATION,lake:venue===LAKE,canyon:venue===CANYON,
      chain:0,breaths:0,flash:-12,sceneAt:-12,sceneLength:-1,
      menu:'',stillness:0,quietAt:-10,age:0,streakAt:-10,
      mode:'idle',time:0,x:0,baseY:.186,y:.186,z:venue.loop?0:end,yaw:0,body:0,roll:0,pitch:-.085,
      distance:0,lengths:0,speed:0,advance:0,turn:0,heading:1,
      started:-1,glintAt:-10,glintLength:-1,glint:0,
      bank:0,burst:0,somersault:0,twist:0,tuck:0,streamline:0,entry:null,
      arms:[-1,1].map(side=>({side,bones:new Float32Array(25),phase:1,active:false,power:0,queued:0,serial:0,variant:0,track:0,steer:0,draw:0,drag:0,probes:[]})),
      beads:Array.from({length:16},()=>({x:0,y:0,r:0,a:0,length:1,life:2,fall:0,seed:0})),
      dive:0,wet:false,sunk:-10,emerged:-10,breathe:0
    });
    lastHand=0;previous=-5;breath=4;strokeCounter=0;breathSide=1;
    cadence=0;swivel=0;dropIndex=0;
    linked=false;level=0;breathCount=0;lengthAt=null;floating=0;
    s.water.reset(s);
  }
  function startRound(){
    if(s.mode!=='idle'||s.menu||club.active!==s.venue.id)return;
    s.mode='swim';s.started=s.time;lengthAt=s.time;
    sound.layers(s.ambient,s.music,s.venue.id);
  }
  function launch(i,power){
    const a=s.arms[i];
    if(s.mode!=='swim'||(!s.lake&&s.advance>s.venue.length-1.04))return;
    const other=s.arms[1-i];
    if(!a.active&&other.active&&other.phase<.34){
      a.queued=Math.max(power,a.queued);return;
    }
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
      s.chain=alternating&&interval<1.6?s.chain+1:1;
      track('stroke',{hand:a.side<0?'left':'right',power,interval,alternating:!!alternating,chain:s.chain});
      if(s.chain%8===0){s.streakAt=s.time;if(s.canyon)discover();}
      strokeCounter++;lastHand=a.side;previous=s.time;
      if(strokeCounter%3===0&&breath>1.62&&(level>.72||level<.067)){
        breath=0;breathSide=a.side;
      }
    }
    a.variant=(a.variant+1+Math.floor(random()*2))%3;
    if(s.wet)emit(i?'muffleR':'muffleL',.62+.11*random());
    else emit((i===0?'left':'right')+a.variant,.83+.11*random());

  }
  function discover(){
    if(s.sceneLength===s.lengths)return;
    s.sceneLength=s.lengths;s.sceneAt=s.time;
    track('note');
    if(s.station||s.lake)emit('relay',.8);
  }
  function say(label,duration=2.1){s.toast=label;s.toastEnd=s.clock+duration;}
  function defer(venue,swim,resume){
    const token=++pending;
    s.loading='';
    const work=view&&view.prepare&&view.prepare(venue,swim);
    if(!work)return false;
    s.loading='准备中  ·  '+venue.name;
    work.then(()=>{
      if(pending!==token)return;
      s.loading='';
      resume();
    },()=>{
      if(pending!==token)return;
      s.loading='';say('载入失败，请重试');
    });
    return true;
  }
  function browse(step){
    const next=VENUES[(s.venue.index+step+VENUES.length)%VENUES.length];
    if(defer(next,false,()=>browse(step)))return;
    cancel();enter(next);s.menu='lobby';
    sound.layers(s.ambient,s.music,next.id);
  }
  function play(){
    const state=club.entry(s.venue.id);
    if(state==='elsewhere'||state==='busy'||state==='unknown')return;
    if(state==='locked'){trial();return;}
    if((state==='ok'||state==='active')&&defer(s.venue,true,play))return;
    if(state!=='active'&&!club.admit(s.venue.id)){s.menu='tickets';s.parent='lobby';s.toastEnd=0;return;}
    if(s.menu==='lobby'||s.menu==='resume')s.age=0;
    cancel();s.menu='';s.parent='';s.toastEnd=0;
    sound.layers(s.ambient,s.music,s.venue.id);
  }
  // A locked venue can be tried once after a rewarded ad.
  function trial(){
    const v=s.venue;
    if(club.offer('venue_trial',{venue:v.id})){say('泳社 '+v.unlockLevel+' 级开放  ·  '+v.name,2.6);return;}
    s.toastEnd=0;
    club.watch('venue_trial',{venue:v.id}).then(r=>{
      if(!r.ok){say('广告未完成或暂不可用，未发放奖励',3);return;}
      if(s.venue===v)play();
    });
  }
  function action(key){
    if(s.loading){
      if(key==='join'||key==='continue')return;
      pending++;s.loading='';
    }
    if(key==='ambient'||key==='music'){
      s[key]=!s[key];club.setSetting(key,s[key]);
      sound.layers(s.ambient,s.music,s.venue.id);return;
    }
    if(key==='calm'){club.setSetting('calm',!club.settings.calm);return;}
    if(key==='pause'){s.toastEnd=0;cancel();s.menu='pause';club.flush();return;}
    if(key==='join'||key==='continue'){play();return;}
    if(key==='leave'){
      const v=s.venue,score=Math.floor(s.distance);
      if(sound.depth)sound.depth(0);
      const result=club.leave();club.notices.length=0;cancel();enter(v);s.menu='lobby';
      const coins=result?result.coins:0;
      if(score||coins>0)say('本次游程  '+score+' m'+(coins>0?'    +'+coins+' 金币':''));
      if(result&&result.interstitial)club.watch('leave_break');
      return;
    }
    if(key==='back'){
      s.menu=s.parent||'lobby';s.parent='';s.toastEnd=0;return;
    }
    if(['tickets','shop','medals','settings'].includes(key)){
      s.parent=s.menu;s.menu=key;s.selected=club.shop().slots[0].equipped;s.page=0;s.toastEnd=0;return;
    }
    if(key==='more'){s.page=(s.page+1)%Math.ceil(club.achievements().length/3);return;}
    if(key==='claim'){
      const got=club.claimAchievements(),coins=got.reduce((n,c)=>n+c.reward.coins,0);
      if(got.length){say('领取 '+got.length+' 项成就    +'+coins+' 金币');emit('award',.64);}
      return;
    }
    if(typeof key==='string'&&key.startsWith('item:')){s.selected=key.slice(5);s.toastEnd=0;return;}
    if(key==='buy'){
      const item=club.shop().items.find(i=>i.id===s.selected);
      if(!item)return;
      if(!item.owned&&!club.buy(item.id)){say('再游 '+Math.ceil((item.price-club.coins)*5)+' m 可攒够金币');return;}
      club.equip(item.id);
      say('已佩戴  ·  '+item.name);emit('award',.64);return;
    }
    if(key==='dismiss'){club.dismiss();return;}
    if(key==='ad'||key==='bonus'){
      s.toastEnd=0;
      const settled=club.settlement,extra=key==='bonus'&&settled?settled.double:0,vip=club.vip;
      club.watch(key==='bonus'?'settle_double':'tickets').then(r=>{
        if(!r.ok){say('广告未完成或暂不可用，未发放奖励',3);return;}
        s.menu='lobby';s.parent='';
        say(extra?'额外获得  '+extra+'  金币':!vip&&club.vip?'VIP 达成  ·  永久免券':'获得 3 张游泳券',3);emit('award',.85);
      });
      return;
    }
    if(typeof key==='number'){s.toastEnd=0;
      if(s.menu==='lobby')browse(key-s.venue.index);
    }
  }
  function input(type,x,y,id){
    if(club.busy||s.portrait)return;
    if(type==='down'){
      if(pointers.has(id))return;
      const control=hud.control(x,y,s);
      if(control!==''&&control!=null){action(control);return;}
      if(s.menu){
        if(s.menu==='lobby')pointers.set(id,{x,lobby:true});
        return;
      }
      if(s.mode==='turn')return;
      startRound();
      const i=x>.5?1:0;
      launch(i,.69);
      pointers.set(id,{i,x,y,serial:s.arms[i].serial,at:s.time});
      return;
    }
    const h=pointers.get(id);if(!h)return;
    if(type==='cancel'){pointers.delete(id);return;}
    if(h.lobby){
      if(type==='up'){
        pointers.delete(id);
        if(s.menu==='lobby'&&Math.abs(x-h.x)>.08)browse(x<h.x?1:-1);
      }
      return;
    }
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
    if(s.portrait||club.busy)return;
    s.clock+=dt;
    if(s.menu){
      if(s.menu==='lobby')s.time+=dt;
      return;
    }
    if(s.clock>=s.toastEnd&&club.notices.length){
      say(club.describe(club.notices.shift()),1.67);emit('award',.54);
    }
    const length=s.venue.length,wall=length/2,end=wall-.82;
    const oldDistance=s.distance,oldLengths=s.lengths;
    s.time+=dt;s.age+=dt;
    const t=s.time;
    let drive=0,lean=0,bob=0;
    breath+=dt;
    const inhale=pulse((breath-.12)/1.28)*breathSide;
    s.breathe=inhale;
    for(let i=0;i<2;i++){
      const a=s.arms[i];
      if(!a.active&&a.queued&&(!s.arms[1-i].active||s.arms[1-i].phase>=.43))launch(i,a.queued);
      if(!a.active)continue;
      const duration=1.306-.125*a.power;
      a.track=approach(a.track,a.steer,12,dt);a.draw=approach(a.draw,a.drag,13,dt);
      a.phase=Math.min(1,a.phase+dt/duration);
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
      if(!s.lake&&s.advance>length-1.16)s.speed=Math.max(s.speed,.54);
      if(s.lake){
        // The camera stays tangent. Rotate the circular scenery around it.
        s.distance+=s.speed*dt;s.z=-s.distance;
        s.lengths=Math.floor(s.distance/length);s.advance=s.distance-s.lengths*length;
        if(s.lengths!==oldLengths){
          s.breaths=0;say('环湖一圈   ·   '+s.lengths*100+' m');
        }
      }else{
        if(s.station&&s.lengths>0&&t-previous>1.78&&s.advance<5)discover();
        s.advance=Math.min(length,s.advance+s.speed*dt);
        s.distance=length*s.lengths+s.advance;
        s.z=s.heading*end*(1.-s.advance/wall);
        if(s.advance>=length-.75){
          turn.enter(s);cancel();linked=false;strokeCounter=0;previous=-5;
        }
      }
    }
    if(s.mode==='turn')turn.stepTurn(s,dt,emit);
    if(t-previous>1.6)s.chain=0;
    const moving=s.speed>.23||s.mode==='turn';
    if(s.distance>oldDistance)track('distance',{meters:s.distance-oldDistance});
    track('time',{dt,moving});
    if(s.mode==='swim')track('speed',{mps:s.speed});
    if(s.lengths!==oldLengths){
      // One length (a lap on the lake), timed in swim time from the previous one.
      track('length',{seconds:lengthAt==null?0:s.time-lengthAt});lengthAt=s.time;
      if(!s.lake)track('turn');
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
    const sidePan=(inhale*.189+s.bank*.086)*(calm?.45:1);
    s.yaw=approach(s.yaw,s.body+sidePan-(s.lake?.256:0)+.0031*sin(t*.72),s.mode==='turn'?8:7,dt);
    // The eyes skim the surface. The cheek rolls clear every third pull.
    // Only a tumble turn puts the camera fully under the water.
    const movingHead=s.mode==='swim'&&linked&&t-previous<1.53;
    const fold=!s.lake&&((s.mode==='swim'&&s.advance>=length-1.16)||(s.mode==='turn'&&s.turn<3.04));
    level=clamp(level+dt*(fold?2.14:-2.1));
    const breathLift=pulse((breath-.013)/1.12);
    const face=movingHead?1-breathLift:0;
    s.dive=approach(s.dive,fold?1:face,fold?10:9,dt);
    const base=s.baths||s.station||s.lake||s.canyon?.091:s.rain?.015:-.055;
    s.pitch=approach(s.pitch,base*(1-s.dive)-.114*s.dive+.033*Math.abs(inhale)+.005*sin(t*1.33)+bob*.35-.202*level,9,dt);
    const idle=.186+.006*sin(t*1.46);
    const line=-.012+.008*sin(t*6.3)+.021*Math.abs(s.bank)+bob*.55;
    const target=movingHead?line+.128*breathLift:idle;
    s.baseY+=clamp(approach(s.baseY,target,8.8,dt)-s.baseY,-1.18*dt,1.18*dt);
    s.y=s.baseY*(1-level)-.101*level;
    s.x=approach(s.x,(.021*sin(t*.765)+.093*s.bank+.028*inhale)*s.heading,4.4,dt);
    turn.head(s);
    if(!s.wet&&s.y<.012){
      s.wet=true;s.sunk=t;
      for(const b of s.beads)b.a=0,b.life=4;
      emit('exhale',.63+.19*cadence,1.05-.11*cadence);
    }
    if(s.wet&&s.y>.042){
      s.wet=false;s.emerged=t;
      // A breath breaks the sun path once on each seaward length.
      if(s.venue===BAY&&s.mode==='swim'&&s.heading>0&&s.advance>=8&&s.advance<=18&&s.glintLength!==s.lengths){
        s.glintLength=s.lengths;s.glintAt=t;discover();
      }
      if(s.lake&&++s.breaths===3)discover();
      beads(0,t-s.sunk>2.4?12:6,true);
      // A brief side breath is softer and quicker than the first intake after a turn.
      const load=clamp((t-s.sunk-.5)/2.75);
      const effort=clamp(.68*load+.32*cadence);
      const short=load<.22||(load<.85&&breathCount%2===0);
      breathCount++;track('breath');
      emit('surface',.61+.14*cadence);
      emit(short?'air':'air2',(.59+.44*effort)*(s.baths?.78+.15*load:1),1.065-.132*effort+.013*breathSide);
    }
    if(s.baths&&s.mode==='swim'&&s.chain>=2&&s.advance>=10&&s.advance<26)discover();
    const lightAge=t-s.glintAt;
    s.glint=s.wet?0:ease(clamp(lightAge/.34))*(1-ease(clamp((lightAge-.84)/1.78)))*ease(clamp(s.y/.09));
    // Float in the falling water. A stroke breaks the rings immediately.
    const atEaves=s.rain&&s.mode==='swim'&&s.advance>=5&&s.advance<=10&&s.y>.07;
    const resting=atEaves&&t-previous>.95&&pointers.size===0;
    s.stillness=approach(s.stillness,resting?1:0,resting?2.2:7,dt);
    floating=resting?floating+dt:0;
    if(floating)track('float',{seconds:floating});
    if(s.stillness>.64&&s.quietAt<0){
      discover();s.quietAt=t;
    }
    if(!atEaves)s.quietAt=-10;
    if(sound.depth)sound.depth(ease(clamp((.087-s.y)/.142)),s.glint,s.stillness);
    s.water.tick(s,dt);
    for(const a of s.arms)if(a.hit){
      a.hit=false;
      if(s.wet)emit('subdip',.32+.14*a.power);
      emit('dip',.52+.24*a.power,.958+.074*a.power);
      if(!s.wet)beads(a.side,2,false);
    }
  }
  standby();
  return {s,standby,startRound,input,tick,cancel};
}
module.exports={createGame};
