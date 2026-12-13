'use strict';
const {gate,kick,dock}=require('./turn.js');
const {curve}=require('./stroke.js');
const {PI,sin,cos,hypot,sqrt}=Math;
const thigh=.438,shin=.423;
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
function joints(s,side){
  const t=s.turn,dist=s.venue.length/2+s.z*s.heading;
  let [offset,y,a,b]=curve(fold,Math.min(dock,t));
  const dx=.1*side,scissor=sin(gate(.45,1.51,t)*PI)*side;
  const opening=gate(1.22,dock,t);
  const x=offset+dist;
  y+=.016*scissor+(s.y+.54)*.44*gate(dock,2.1,t);
  a+=.046*scissor;b+=.014*scissor;
  const hip=[dx,y,x],k=[dx*1.22,y+thigh*sin(a),x+thigh*cos(a)];
  const ankle=[dx*1.15,k[1]+shin*sin(a+b),k[2]+shin*cos(a+b)];
  const wall=.081+.069*gate(kick,kick+.263,t);
  ankle[1]+=(-.421+.045*side-ankle[1])*opening;
  ankle[2]+=(Math.max(wall,x-.849)-ankle[2])*opening;
  const d=ankle[2]-x,h=ankle[1]-y,l=Math.max(.055,hypot(d,h));
  const reach=(thigh*thigh-shin*shin+l*l)/(2*l),height=sqrt(Math.max(0,thigh*thigh-reach*reach));
  k[1]=y+(h*reach-d*height)/l;k[2]=x+(d*reach+h*height)/l;
  return {hip,knee:k,ankle};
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
    const o=add(g);o.frustumCulled=false;o.visible=false;return o;
  }
  const bone=new T.Vector3(0,0,1),v=new T.Vector3();
  const legs=[-1,1].map(side=>{
    const upper=tube([[-.16,.029],[0,.084],[.13,.091],[.34,.083],[.53,.077],[.72,.066],[.86,.055],[.928,.058],[.994,.061],[1.059,.055],[1.104,.04],[1.132,.021],[1.139,.001]],19);
    const shorts=tube([[-.24,.052],[-.07,.091],[.115,.095],[.335,.087],[.597,.078],[.689,.075],[.7,.074],[.71,.065]],11);
    const lower=tube([[-.11,.009],[-.072,.042],[0,.055],[.078,.058],[.211,.056],[.338,.055,.059],[.539,.048],[.745,.036],[.884,.029],[.991,.034],[1.061,.022],[1.076,.001]],19);
    const foot=tube([[-.29,.019],[-.218,.04],[.07,.041],[.36,.039],[.697,.052,.034],[.901,.05,.029],[.983,.03,.02],[1,.001]],19);
    return {side,upper,shorts,lower,foot};
  });
  function place(s,obj,a,b){
    obj.position.set(s.x+s.heading*a[0],a[1],(a[2]-s.venue.length/2)*s.heading);
    v.set((b[0]-a[0])*s.heading,b[1]-a[1],(b[2]-a[2])*s.heading);
    obj.scale.z=v.length();obj.quaternion.setFromUnitVectors(bone,v.normalize());
  }
  return s=>{
    for(const {side,upper,shorts,lower,foot} of legs){
      const show=s.turn>.013&&s.turn<2.19&&!s.entry?.open;
      upper.visible=shorts.visible=lower.visible=foot.visible=show;
      if(!show)continue;
      const {hip,knee,ankle}=joints(s,side);
      place(s,upper,hip,knee);place(s,shorts,hip,knee);place(s,lower,knee,ankle);
      const angle=.16+1.74*gate(.49,1.41,s.turn)+.48*gate(kick,2.1,s.turn);
      place(s,foot,ankle,[ankle[0]+.026*side,ankle[1]+.204*sin(angle),Math.max(.021,ankle[2]+.204*cos(angle))]);
    }
  };
}
module.exports={makeKick,joints};
