'use strict';
const {gate,kick,dock}=require('./turn.js');
const {curve}=require('./stroke.js');
const {PI,sin,cos,hypot,sqrt}=Math;
// Distance from the end wall, height, and knee flexion in the sagittal plane.
// On the roll the lower legs follow the hips. On contact the soles stay fixed
// while hip motion opens the knee.
const fold=[
 [0,.681,-.081,.019,.147],
 [.445,.632,-.063,-.35,.806],
 [.706,.544,-.028,-1.158,2.018],
 [.854,.409,-.033,-1.424,2.317],
 [.93,.293,-.041,-1.4,2.437],
 [1.04,.123,-.039,-1.161,2.468],
 [1.173,-.111,-.027,-.597,2.47],
 [1.285,-.361,-.124,.073,2.318],
 [1.398,-.547,-.312,.894,2.193],
 [dock,-.664,-.492,1.932,2.115]
];
const foldWork=new Array(4);
function joints(s,side,out){
  const t=s.turn,dist=s.venue.length/2+s.z*s.heading;
  const [offset,y0,a0,b0]=curve(fold,Math.min(dock,t),foldWork);
  const dx=.1*side,scissor=sin(gate(.45,1.51,t)*PI)*side;
  const opening=gate(1.22,dock,t);
  const x=offset+dist;
  const y=y0+.016*scissor+(s.y+.54)*.44*gate(dock,2.1,t);
  const a=a0+.046*scissor,b=b0+.014*scissor;
  const hip=out?out.hip:[0,0,0],k=out?out.knee:[0,0,0],ankle=out?out.ankle:[0,0,0];
  // The eye still sways over planted feet. Project both lengths into
  // the sagittal plane after the knee takes up half that lateral travel.
  const lock=((s.entry.plantX??s.x)-s.x)*s.heading*gate(2.17,2,t);
  const thigh=sqrt(.438**2-(dx*.22+.5*lock)**2),shin=sqrt(.423**2-(dx*.07-.5*lock)**2);
  hip[0]=dx;hip[1]=y;hip[2]=x;
  k[0]=dx*1.22+.5*lock;k[1]=y+thigh*sin(a);k[2]=x+thigh*cos(a);
  ankle[0]=dx*1.15+lock;ankle[1]=k[1]+shin*sin(a+b);ankle[2]=k[2]+shin*cos(a+b);
  const wall=.081+.069*gate(kick,kick+.263,t);
  ankle[1]+=(-.421+.045*side-ankle[1])*opening;
  // Leave the toes behind as the hips accelerate, then take up the last
  // few degrees of extension without snapping through a straight knee.
  const rise=ankle[1]-y,limit=sqrt(Math.max(0,(thigh+shin-.004)**2-rise*rise));
  const excess=Math.max(0,x-wall-limit+.06);
  const follow=excess<.12?excess*excess/.24:excess-.06;
  ankle[2]+=(wall+follow-ankle[2])*opening;
  const d=ankle[2]-x,h=ankle[1]-y,l=Math.max(.055,hypot(d,h));
  const reach=(thigh*thigh-shin*shin+l*l)/(2*l),height=sqrt(Math.max(0,thigh*thigh-reach*reach));
  k[1]=y+(h*reach-d*height)/l;k[2]=x+(d*reach+h*height)/l;
  return out||{hip,knee:k,ankle};
}
function makeKick(T,add){
  const rings=36;
  function tube(profile,kind){
    const xyz=[],uv=[],ids=[],index=[];
    const lo=profile[0][0],hi=profile[profile.length-1][0],steps=38;
    const values=profile.map(([p,r,h])=>[p,r,h||r]);
    profile=Array.from({length:steps+1},(_,i)=>{
      const t=lo+(hi-lo)*(.5-.5*cos(PI*i/steps));return [t,...curve(values,t)];
    });
    for(let j=0;j<profile.length;j++){
      const [z,r,w]=profile[j];
      for(let i=0;i<rings;i++){
        const a=i*2*PI/rings;
        const patella=kind===19?Math.exp(-((z-.981)**2)/.008):0;
        const rr=r*(1+.056*patella*cos(a*3.));
        xyz.push(rr*cos(a),w*sin(a),z);uv.push(.059*a,z*.43);ids.push(kind);
        if(j){
          const u=j*rings+i,v=j*rings+(i+1)%rings;
          index.push(u-rings,v-rings,u,v-rings,v,u);
        }
      }
    }
    const g=new T.BufferGeometry();
    for(const [name,data,n] of [['position',xyz,3],['uv',uv,2],['kind',ids,1],['bakeUV',new Float32Array(uv.length),2]])g.setAttribute(name,new T.Float32BufferAttribute(data,n));
    g.setIndex(index);g.computeVertexNormals();
    return g;
  }
  const bone=new T.Vector3(0,0,1),v=new T.Vector3();
  const geos={
    upper:tube([[-.16,.029],[0,.084],[.13,.091],[.34,.083],[.53,.077],[.72,.066],[.86,.055],[.928,.058],[.994,.061],[1.059,.055],[1.104,.04],[1.132,.021],[1.139,.001]],19),
    shorts:tube([[-.24,.052],[-.07,.091],[.115,.095],[.335,.087],[.597,.078],[.689,.075],[.7,.074],[.71,.065]],11),
    lower:tube([[-.11,.009],[-.072,.042],[0,.055],[.078,.058],[.211,.056],[.338,.055,.059],[.539,.048],[.745,.036],[.884,.029],[.991,.034],[1.061,.022],[1.076,.001]],19),
    foot:tube([[-.29,.019],[-.218,.04],[.07,.041],[.36,.039],[.697,.052,.034],[.901,.05,.029],[.983,.03,.02],[1,.001]],19)
  };
  const part=g=>{const o=add(g);o.frustumCulled=false;o.visible=false;return o;};
  const legs=[-1,1].map(side=>({side,upper:part(geos.upper),shorts:part(geos.shorts),lower:part(geos.lower),foot:part(geos.foot)}));
  const poseOut={hip:[0,0,0],knee:[0,0,0],ankle:[0,0,0]},tip=[0,0,0];
  function place(s,obj,a,b){
    obj.position.set(s.x+s.heading*a[0],a[1],(a[2]-s.venue.length/2)*s.heading);
    v.set((b[0]-a[0])*s.heading,b[1]-a[1],(b[2]-a[2])*s.heading);
    obj.scale.z=v.length();obj.quaternion.setFromUnitVectors(bone,v.normalize());
  }
  return s=>{
    const show=s.turn>.013&&s.turn<2.19&&!s.entry?.open;
    for(const {side,upper,shorts,lower,foot} of legs){
      upper.visible=shorts.visible=lower.visible=foot.visible=show;
      if(!show)continue;
      const {hip,knee,ankle}=joints(s,side,poseOut);
      place(s,upper,hip,knee);place(s,shorts,hip,knee);place(s,lower,knee,ankle);
      // The ball of the foot is at 90% of its length, about 29 mm thick.
      // Keep its pad on the wall through heel lift, then point the toes.
      const flex=gate(kick,kick+.263,s.turn);
      const angle=.16+1.699*gate(.49,1.41,s.turn)+(.372+.072*flex)*flex+.23*gate(2.05,2.19,s.turn);
      tip[0]=ankle[0]+.026*side;tip[1]=ankle[1]+.204*sin(angle);tip[2]=ankle[2]+.204*cos(angle);
      place(s,foot,ankle,tip);
    }
  };
}
module.exports={makeKick,joints};
