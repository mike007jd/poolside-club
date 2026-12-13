'use strict';
// Positions along a 150 metre ring. The animals use the same centres and discovery ranges as the swimmer.
const FAUNA=[
  {id:'turtle',name:'绿海龟',at:6,near:8},
  {id:'dolphin',name:'宽吻海豚',at:29,near:12,surface:true},
  {id:'ray',name:'蝠鲼',at:55,near:11},
  {id:'jelly',name:'海月水母',at:78,near:9},
  {id:'whale',name:'座头鲸',at:111,near:18},
  {id:'school',name:'黄尾鱼群',at:136,near:10}
];
const DEPTH=1.42;
const reefState=()=>({depth:0,holding:false,seen:[],sighting:null,whaleLap:-1,whaleAt:0,turtleAt:-1,dolphinLap:-1,dolphinAt:0,breakers:[],breachAt:-1,dove:false});
function dive(s,pointers,dt,emit){
  if(!s.reef||s.race)return;
  let hold=false;
  // Once submerged, a single finger can sweep to swim. Lift it to surface.
  for(const p of pointers.values()){
    if(p.still&&s.time-p.at>=(s.scull?.96:.32))p.diving=true;
    if(p.diving)hold=true;
  }
  if(hold&&!s.holding&&s.depth<.05)emit('submerge',.73);
  s.holding=hold;
  s.depth=Math.min(1,Math.max(0,s.depth+dt*(hold?.99:-1.19)));
}
function displacement(depth){
  return DEPTH*depth*depth*(3-2*depth);
}
// Renderers can supply their own working pose. Separate queries keep separate results.
function jump(s,i,out={}){
  // Approach from below the surface so the first leap never resets a dolphin in mid-air.
  const drift=s.dolphinLap!==s.lengths&&s.advance<15?-.45*Math.min(1,15-s.advance):null;
  const t=(drift??s.time-s.dolphinAt)-i*.69;
  const q=((t+9.73)%4.4)-2.2,a=q*Math.PI/2.2;
  const parabola=1.64-4.905*q*q,recovery=Math.exp(Math.min(0,(parabola+.62)/1.52));
  const sin=Math.sin(a),cos=Math.cos(a);
  out.q=q;out.y=parabola>-.62?parabola:-.62-1.52*(1-recovery);
  out.offset=3.3*sin;out.along=1.48*cos-1.59*i;
  out.yaw=Math.atan2(-1.48*sin,3.3*cos);
  out.pitch=Math.atan2(-9.81*q*recovery,Math.hypot(3.3*cos,1.48*sin)*Math.PI/2.2);
  return out;
}
// Four waves break behind the two dolphins; the surface splashes and the shader rings share this layout.
const waveAge=(s,j)=>s.time-s.dolphinAt-1.27-(j>>1)*.69-.578*(j%2?1:-1);
function breaker(s,gap,j,radius,out={}){
  const side=j%2?1:-1,i=j>>1;
  const a=(gap+.998-1.59*i)/radius,r=radius+2.42*side;
  out.x=r*Math.cos(a)-radius;out.z=s.z-r*Math.sin(a);
  out.age=waveAge(s,j);out.strength=side===1?1:.68;
  return out;
}
function observe(s,oldLap,emit,track,discover){
  if(!s.reef||s.race||s.mode!=='swim')return;
  if(s.lengths!==oldLap){s.seen=[];s.turtleAt=-1;s.sighting=null;}
  if(s.turtleAt<0&&s.depth>.05)s.turtleAt=s.time;
  if(s.depth>.65&&s.sceneLength!==s.lengths){
    s.dove=true;discover();
    if(s.lengths===0&&s.advance<40)emit('humpback',.55);
  }
  for(const f of FAUNA){
    const gap=f.at-s.advance;
    if(f.id==='whale'&&gap<24&&gap>0&&s.whaleLap!==s.lengths){
      s.whaleLap=s.lengths;s.whaleAt=s.time;emit('humpback',s.depth>.4?1:.73,.88);
    }
    if(f.id==='dolphin'&&gap<=14&&gap>0){
      if(s.dolphinLap!==s.lengths){s.dolphinLap=s.lengths;s.dolphinAt=s.time;s.breakers=[];s.breachAt=-1;}
      for(let j=0;j<4;j++){
        const count=Math.floor(waveAge(s,j)/4.4);
        if(count<0||s.breakers[j]===count)continue;
        s.breakers[j]=count;
        const b=breaker(s,gap,j,s.venue.length/(Math.PI*2));
        s.water.breakSurface?.(s.time,b.x,b.z,b.strength);
      }
      const cycle=Math.floor((s.time-s.dolphinAt+2.84)/4.4);
      if(cycle>0&&cycle!==s.breachAt){s.breachAt=cycle;emit('breach',.57);}
    }
    if(gap>f.near||gap<.2||s.seen.includes(f.id))continue;
    if(f.surface?s.depth>.25||jump(s,0).y<-.19&&jump(s,1).y<-.19:s.depth<.67)continue;
    s.seen.push(f.id);
    const added=track('sighting',{seen:s.seen});
    s.sighting={at:s.time,id:f.id,name:f.name,added};
    emit('shellbell',f.id==='whale'?.31:.67,1+.06*s.seen.length);
  }
}
function hint(s){
  if(s.mode==='idle')return s.scull?'点一下游蛙泳 · 长按一秒下潜':'左右轻点划水 · 长按下潜，松开上浮';
  if(s.holding&&s.depth>.94&&s.speed<.46&&s.distance<14)return '按住左右滑动 · 水下也能前进';
  let next;
  for(const f of FAUNA)if(f.at-s.advance>.3&&!s.seen.includes(f.id)){next=f;break;}
  if(!next||s.sighting&&s.time-s.sighting.at<2.25||s.advance<3&&s.dove)return '';
  const close=next.at-s.advance<next.near+5;
  if(!close)return '';
  if(next.surface&&s.holding)return '松开上浮 · 海豚在前面';
  if(!next.surface&&!s.holding&&s.depth<.1)return '长按下潜 · '+next.name+'在前面';
  return '';
}
module.exports={jump,breaker,FAUNA,DEPTH,reefState,dive,observe,displacement,hint};
