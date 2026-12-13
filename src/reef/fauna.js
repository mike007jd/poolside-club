'use strict';
const forms=require('./animals.js');
const skin=require('./skin.js');
const {R}=require('./terrain.js');
const {FAUNA,jump}=require('../reef-route.js');
const {sequence}=require('./geometry.js');
const {sin,cos,atan2,PI}=Math;
function fauna(T,mat,shaders){
  const solid=mat(skin.vertex,shaders.root+skin.fragment);
  const glow=mat(skin.vertex,shaders.root+skin.fragment);
  Object.assign(glow,{blending:2,premultipliedAlpha:true,transparent:true,depthWrite:false});
  const layer=new T.Scene(),geos=new Set();
  const random=sequence(2854);
  const models={turtle:forms.turtle(T),dolphin:forms.cetacean(T,false),ray:forms.manta(T),
    jelly:forms.jellyfish(T),whale:forms.cetacean(T,true),school:forms.yellowtail(T)};
  const groups=FAUNA.map(f=>{
    const count=({dolphin:2,jelly:11,school:32})[f.id]||1;
    const meshes=Array.from({length:count},(_,i)=>{
      const m=new T.Mesh(models[f.id],f.id==='jelly'?glow:solid);
      const size=f.id==='whale'?4.42:f.id==='dolphin'?(i?.78:1.06):
        f.id==='jelly'?.47+random()*.81:f.id==='school'?.81+random()*.61:1;
      m.scale.set(size,size,size);
      m.userData.phase=random()*6.28;
      m.userData.rise=random();
      m.frustumCulled=false;
      layer.add(m);geos.add(m.geometry);return m;
    });
    return {f,meshes};
  });

  function update(s,uniforms){
    const t=s.time;
    const d=FAUNA.find(f=>f.id==='dolphin').at-s.advance;
    const wakes=uniforms.breakers.value;
    for(let j=0;j<4;j++){
      const side=j%2?1:-1,i=j>>1;
      const a=(d+.998-1.59*i)/R,r=R+2.42*side;
      const dt=t-s.dolphinAt-1.27-i*.69-.578*side;
      const age=dt<0||Math.abs(d)>18?8:dt%4.4;
      wakes[j].set(r*cos(a)-R,s.z-r*sin(a),age,side===1?1:.68);
    }
    for(const {f,meshes} of groups){
      let gap=f.at-s.advance;
      if(gap<-75)gap+=150;
      if(gap>75)gap-=150;
      const near=Math.abs(gap)<(f.id==='whale'?32:22);
      for(let i=0;i<meshes.length;i++){
        const m=meshes[i];m.visible=near;
        if(!near)continue;
        const {phase,rise}=m.userData;
        let dr=0,along=0,y=0,yaw=0,pitch=0,bank=0;
        if(f.id==='turtle'){
          const a=(t-Math.max(0,s.turtleAt)-3.52)*.447;
          dr=.21+1.54*sin(a);along=.79*cos(a);
          yaw=atan2(-.79*sin(a),1.54*cos(a));
          y=-1.58+.167*sin(1.22*t)-1.06*Math.exp(-((gap+along)**2)*.31);
          pitch=.148*cos(1.22*t);bank=.115*sin(a);
        }else if(f.id==='dolphin'){
          const leap=jump(s,i);
          dr=leap.offset;along=leap.along;y=leap.y;
          yaw=leap.yaw;pitch=leap.pitch;bank=.093*sin(t*3);
        }else if(f.id==='ray'){
          const a=(t-1.7)*.32;
          dr=2.15*sin(a);along=1.56*cos(a);
          yaw=atan2(-1.56*sin(a),2.15*cos(a));
          y=-1.42+.33*cos(.72*t)-1.52*Math.exp(-.44*((gap+along)**2));
          bank=.24*cos(a);pitch=.068*sin(t);
        }else if(f.id==='whale'){
          const u=t-s.whaleAt,a=.129*(u-6.7),clearance=Math.exp(-.074*gap*gap);
          dr=5.91-2.71*sin(a)+2.07*clearance;
          along=2.23-1.37*cos(a);
          yaw=atan2(1.37*sin(a),-2.71*cos(a));
          y=-2.38+.33*sin(u*.63)-1.6*clearance;
          pitch=.071*cos(.63*t);bank=.112*sin(t*.43);
        }else if(f.id==='jelly'){
          dr=sin(phase)*(1.7+rise*1.62)+.21*sin(.79*t+phase);
          y=-1.19-rise*.71+.186*sin(phase+t*1.12);
          along=(i-5)*.54;
          dr+=Math.sign(dr)*1.29*Math.exp(-.19*((gap+along)**2));bank=.21*sin(.83*t+phase);
        }else{
          const a=t*.57+.086*i,step=.21*cos(t*2.13+phase);
          dr=2.53*sin(a)+.38*cos(phase)+step;
          along=2.47*cos(a)+.71*sin(phase);
          y=-1.65+1.16*(rise-.5)+.56*sin(2*a+phase*.28);
          yaw=atan2(-2.47*sin(a),2.53*cos(a));
          bank=.14*sin(a+phase);pitch=.33*cos(2*a+phase*.28);
        }
        const a=(gap+along)/R;
        m.position.set((R+dr)*cos(a)-R,y,s.z-(R+dr)*sin(a));
        m.rotation.set(bank,a+yaw,pitch,'YZX');
      }
    }
  }
  return {layer,update,dispose(){for(const g of geos)g.dispose();}};
}
module.exports={fauna};
