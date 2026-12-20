'use strict';
// Optional Sunset Bay lessons use the normal swim ledger, never a ranked clock.
const {gate}=require('./turn.js');
const unit=x=>Math.max(0,Math.min(1,x));
function charge(s){return gate(0,.8,s.time-s.drill.hold.at);}
function input(s,type,x,y,id,start,emit){
  const d=s.drill;
  if(d.kind!=='dive')return false;
  if(d.air)return true;
  const down=type==='down'||type==='pull'||type==='push';
  if(d.block){
    if(!d.hold&&down){
      d.hold={id,at:s.time,y};
      if(s.age===0)onBlock(s,0,emit);
    }
    if(d.hold?.id!==id)return true;
    if(type==='cancel')d.hold=null;
    else if(type==='up'){
      const dt=s.time-d.hold.at;
      const tilt=Math.max(-.12,Math.min(.25,y-d.hold.y));
      d.quality=unit(1-Math.abs(dt-.87)*1.4-Math.abs(tilt-.06)*1.6);
      d.angle=.27+tilt;
      d.block=false;d.air=true;d.hold=null;
      d.height=s.y;d.z=s.z;d.pitch=s.pitch;d.extension=d.reach;d.start=s.time;
      start();emit('plant',.72);
    }
    return true;
  }
  if(s.mode!=='swim'||s.scull||s.venue.length-s.advance>2.7)return false;
  if(down)d.swipe={id,y,at:s.time};
  if(d.swipe?.id===id){
    if(type==='cancel'){d.swipe=null;return false;}
    if(type==='push'||y-d.swipe.y>.13&&s.time-d.swipe.at<.46){
      d.swipe=null;d.manual=true;
      d.accuracy=unit(1-Math.abs(s.venue.length-s.advance-1.32)/1.25);
    }
  }
  return false;
}
function onBlock(s,dt,emit,track){
  const d=s.drill,calm=s.club.ledger.calm;
  if(d.block){
    const c=d.hold?charge(s):0;
    s.y=1.68-.48*c+.008*Math.sin(2*s.time);
    s.pitch=calm?-.18:-.28-.15*c;
    s.z=s.venue.length/2+.13-.39*c;
    d.reach=.28+.58*c;
  }else{
    const t=s.time-d.start,h=d.height,v=.96+.42*d.quality;
    const hit=(v+Math.sqrt(v*v+19.62*h))/9.81;
    const water=Math.max(0,t-hit),speed=2.82+.48*d.quality,drag=.42;
    const old=s.distance;
    s.speed=speed/(1+speed*drag*water);
    s.distance=s.advance=speed*Math.min(t,hit)+Math.log(1+speed*drag*water)/drag;
    const wall=s.venue.length/2,end=wall-.82;
    s.z=d.z-s.advance-((d.z-end)-.82*s.advance/wall)*gate(hit,hit+1.14,t);
    const lift=gate(.32,1.14,water);
    s.y=t<hit?h+v*t-4.905*t*t:-Math.min(.84,.44+d.angle)*(1-Math.exp(-water*10))*(1-lift)+.186*lift;
    const rotate=gate(0,.21,t);
    s.pitch=d.pitch*(1-rotate)+rotate*(calm?.45:1)*(-.43+.34*gate(0,.26,t)-d.angle*gate(.28,hit,t)+(.19+d.angle)*gate(hit,hit+.43,t)-.15*lift);
    d.reach=(d.extension+(1-d.extension)*gate(0,.13,t))*(1-gate(.65,1.14,water));
    if(!s.wet&&water>0&&s.emerged<d.start){
      s.wet=true;s.sunk=s.time;emit('dip',.98);emit('surge',.78);
      for(const side of [-1,1])s.water.impulse(side*.18,s.z,.42,.04,.86,side*.42,-1);
    }
    if(water>.53&&s.wet&&s.y>.035){s.wet=false;s.emerged=s.time;emit('surface',.77);}
    track('sample',{meters:s.distance-old,dt,moving:true,mps:s.speed});
    s.pace.top=Math.max(s.pace.top,s.speed);
    if(water>=1.14){d.air=false;d.reach=0;s.baseY=s.y;}
  }
  s.streamline=d.reach;
  s.water.tick(s,dt);
}
// A firm, slightly inward catch retains more water than a fast lateral swipe.
function grip(s,a){
  const d=s.drill;
  const q=unit(a.draw*1.28)*(1-.48*Math.abs(a.track+.24));
  if(!a.counted&&a.phase>=.39){
    a.counted=true;d.pulls++;
    if(q>.7){d.grips++;d.lastGrip=s.time;}
  }
  return .86+.33*q;
}
// Keep the cap, bow wave and kicking wake on the same path, including on resume.
const pupilX=s=>1.15+.045*Math.sin(s.time*1.4);
const pupilZ=s=>10-s.drill.partner*.87;
function escort(s,dt){
  const d=s.drill;
  if(s.started<0&&s.distance<25)return;
  const gap=s.distance-d.partner;
  const speed=Math.min(1.54,1.12+.16*Math.sin(.91*s.time)+.18*gap)*gate(-3,-1.6,gap);
  const step=Math.max(0,Math.min(25-d.partner,speed*dt));
  d.partner+=step;
  if(Math.abs(gap)<.82)d.together+=step;
  const prev=d.beat;
  d.beat+=dt*(2.7+speed*6.2);
  if(Math.floor(prev/Math.PI)!==Math.floor(d.beat/Math.PI)){
    const side=Math.sin(d.beat)>0?1:-1;
    s.water.impulse(pupilX(s)+.1*side,pupilZ(s)+1.04,.135,.014,.45,.14*side,1);
  }
  if(s.distance>=25&&d.partner>=25)d.done??=s.time;
}
function hint(s){
  const d=s.drill;
  if(d.kind==='escort'){
    if(d.done!=null)return '小满到了！';
    if(s.distance-d.partner>.68||s.distance>=25)return '慢一点，等小满跟上';
    if(d.partner-s.distance>1.1)return '跟上小满的浮板';
    return s.mode==='idle'?'陪小满游到对岸 · 25 m':'并肩游 · 小满 '+Math.floor(d.partner)+' / 25 m';
  }
  if(d.block){
    if(!d.hold)return s.keyboard?'按住空格蓄力，听到信号松开':'按住蓄力，听到信号松开';
    const t=s.time-d.hold.at;
    return t<.75?'准备 '+Math.floor(charge(s)*100)+'%':t<1.14?'松开 · 出发！':'松开起跳';
  }
  if(d.air)return s.wet?'伸直双臂 · 滑行':s.emerged>=d.start?'划水破浪':d.quality>.72?'漂亮的起跳':'双手先入水';
  if(s.mode==='turn')return s.turn<1.1?(s.entry.manual?'收身翻转':'自动转身'):s.turn<1.76?'双圈合拢时蹬壁':'顺势下划，接上第一划';
  if(s.venue.length-s.advance<2.7)return s.keyboard?'按空格翻转':'向下快划翻转';
  if(s.time-d.lastGrip<.65)return '抱水扎实';
  return d.pulls<4?'交替向内下划，感受水的推力':'';
}
module.exports={input,onBlock,grip,escort,hint,pupilX,pupilZ};
