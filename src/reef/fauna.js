'use strict';
const {photograph}=require('./portrait.js');
const forms=require('./animals.js');
const skin=require('./skin.js');
const {R}=require('./terrain.js');
const {frustum}=require('../visibility.js');
const {FAUNA,jump,breaker}=require('../reef-route.js');
const {sequence}=require('./geometry.js');
const {sin,cos,atan2,PI}=Math;
const DOLPHIN_AT=FAUNA.find(f=>f.id==='dolphin').at;
// Blend factors in the bundled Three renderer (its minimal API omits the names).
const CUSTOM=5,ONE=201,ZERO=200;
function fauna(T,mat,shaders,compile){
  const solid=mat(skin.vertex,shaders.root+skin.fragment);
  // A flock shares its geometry and one draw. gl_InstanceID addresses
  // the visible poses; no per-frame vertex uploads or texture lookups.
  const batches=[];
  let flockSolid,flockGlow;
  function flockMaterial(transparent){
    if(transparent){
      if(!flockGlow){
        flockGlow=mat('#define FLOCK\n'+skin.vertex,shaders.root+skin.fragment);
        // RGB is additive. Replace the encoded distance in alpha so the
        // refraction pass can see a bell even against open water or sky.
        Object.assign(flockGlow,{blending:CUSTOM,blendSrc:ONE,blendDst:ONE,
          blendSrcAlpha:ONE,blendDstAlpha:ZERO,transparent:true,depthWrite:false});
        flockGlow.uniforms={...flockGlow.uniforms,transforms:{value:new Float32Array(16)}};
      }
      return flockGlow;
    }
    if(!flockSolid){
      flockSolid=mat('#define FLOCK\n'+skin.vertex,shaders.root+skin.fragment);
      flockSolid.uniforms={...flockSolid.uniforms,transforms:{value:new Float32Array(16)}};
    }
    return flockSolid;
  }
  function batch(poses,transparent=false){
    const geometry=poses[0].geometry;
    const material=flockMaterial(transparent);
    const transforms=new Float32Array(poses.length*16);
    const mesh=new T.Mesh(geometry,material);
    mesh.onBeforeRender=(renderer,scene,camera,geo,m)=>{
      m.uniforms.transforms.value=transforms;
      m.uniformsNeedUpdate=true;
    };
    geometry.isInstancedBufferGeometry=true;geometry.instanceCount=0;
    mesh.frustumCulled=false;
    // Instance positions are the local origins. Include the offset of
    // the bounding sphere (particularly the trailing jellyfish arms).
    const {radius,center}=geometry.boundingSphere;
    batches.push({poses,geometry,mesh,transforms,radius:radius+center.length()+.17});
    layer.add(mesh);
    return mesh;
  }
  const layer=new T.Scene();
  const random=sequence(2854);
  // Precompile animal shaders (including jellyfish and night plankton) during island build.
  compile(solid);compile(flockMaterial(false));compile(flockMaterial(true));
  const models={turtle:forms.turtle(T),dolphin:forms.cetacean(T,false),ray:forms.manta(T),
    jelly:forms.jellyfish(T),whale:forms.cetacean(T,true),school:forms.yellowtail(T)};
  const geos=new Set(Object.values(models));
  // Account for shader-driven fin and tentacle movement when testing against the camera.
  for(const geo of geos){
    geo.computeBoundingSphere();geo.boundingSphere.radius*=1.4;
  }
  const groups=FAUNA.map(f=>{
    const count=({dolphin:2,jelly:11,school:32})[f.id]||1;
    const poses=Array.from({length:count},(_,i)=>{
      const m=new T.Mesh(models[f.id],solid);
      const size=f.id==='whale'?4.42:f.id==='dolphin'?(i?.78:1.06):
        f.id==='jelly'?.47+random()*.81:f.id==='school'?.81+random()*.61:1;
      m.scale.set(size,size,size);
      m.userData.phase=random()*6.28;
      m.userData.rise=random();
      if(count===1)layer.add(m);
      return m;
    });
    return {f,poses,meshes:count>1?[batch(poses,f.id==='jelly')]:poses};
  });

  const gull=forms.gull(T);
  geos.add(gull);
  const birds=Array.from({length:9},(_,i)=>{
    const m=new T.Mesh(gull,solid);
    const a=[1.19,3.16,5.86][Math.floor(i/3)],r=[23.1,33.2,21.6][Math.floor(i/3)];
    m.userData={cx:r*cos(a),cz:-r*sin(a),height:3.26+random()*2.38,
      phase:random()*6.28,radius:4.2+random()*5.22,rate:.56+random()*.27};
    return m;
  });
  gull.computeBoundingSphere();gull.boundingSphere.radius*=1.4;
  batch(birds);
  const leap={},wake={};
  const sparks=require('./tide.js').plankton(T,mat);
  sparks.mesh.visible=false;
  layer.add(sparks.mesh);geos.add(sparks.mesh.geometry);
  compile(sparks.mesh.material);
  function update(s,uniforms){
    if(uniforms.night.value){
      sparks.mesh.visible=true;sparks.update(s);
    }else sparks.mesh.visible=false;
    const t=s.time,theta=s.advance/R;
    for(const bird of birds){
      const {cx,cz,height,phase,radius,rate}=bird.userData;
      const a=phase+t*rate,x=cx+radius*cos(a),z=cz-radius*sin(a);
      bird.position.set(x*cos(theta)-z*sin(theta)-R,height+.51*sin(a*.86),s.z+x*sin(theta)+z*cos(theta));
      bird.rotation.set(.17+.16*cos(a),a+PI/2-theta,.057*cos(a*.86),'YZX');
    }
    const d=DOLPHIN_AT-s.advance;
    const wakes=uniforms.breakers.value;
    for(let j=0;j<4;j++){
      const b=breaker(s,d,j,R,wake);
      wakes[j].set(b.x,b.z,s.dolphinLap!==s.lengths||b.age<0||Math.abs(d)>18?8:b.age%4.4,b.strength);
    }
    const shade=uniforms.reefShade.value;
    shade.w=0;
    for(const {f,poses:meshes} of groups){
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
          jump(s,i,leap);
          dr=leap.offset;along=leap.along;y=leap.y;
          yaw=leap.yaw;pitch=leap.pitch;bank=.093*sin(t*3);
        }else if(f.id==='ray'){
          const a=(t-1.7)*.32;
          dr=2.15*sin(a);along=1.56*cos(a);
          yaw=atan2(-1.56*sin(a),2.15*cos(a));
          y=-1.42+.33*cos(.72*t)-1.52*Math.exp(-.44*((gap+along)**2));
          bank=.24*cos(a);pitch=.068*sin(t);
        }else if(f.id==='whale'){
          const u=s.whaleLap===s.lengths?t-s.whaleAt:Math.min(0,(24-gap)*.5);
          const a=.129*(u-6.7),clearance=Math.exp(-.074*gap*gap);
          dr=5.91-2.71*sin(a)+2.07*clearance;
          along=2.23-1.37*cos(a);
          yaw=atan2(1.37*sin(a),-2.71*cos(a));
          y=-2.38+.33*sin(u*.63)-1.6*clearance;
          pitch=.071*cos(.63*t);bank=.112*sin(t*.43);
        }else if(f.id==='jelly'){
          dr=sin(phase)*(1.7+rise*1.62)+.21*sin(.79*t+phase);
          y=-.914-rise*1.24+.206*sin(phase+t*1.12);
          along=(i-5)*.624;
          dr+=Math.sign(dr)*1.18*Math.exp(-.19*((gap+along)**2));
          if(dr>2.36)dr=2.36+.63*Math.tanh((dr-2.36)*1.38);
          bank=.21*sin(.83*t+phase);
        }else{
          const a=t*.57+.086*i,step=.21*cos(t*2.13+phase);
          dr=2.53*sin(a)+.38*cos(phase)+step;
          along=2.47*cos(a)+.71*sin(phase);
          y=-1.65+1.16*(rise-.5)+.56*sin(2*a+phase*.28);
          // The school parts around the swimmer. Keep a gap even if a
          // fish reaches the centre of the path just as the camera passes.
          const gapToHead=gap+along;
          const away=Math.exp(-.65*(gapToHead*gapToHead+dr*dr));
          y+=away*((rise>.48?-.52:-2.41)-y);
          yaw=atan2(-2.47*sin(a),2.53*cos(a));
          bank=.14*sin(a+phase);pitch=.33*cos(2*a+phase*.28);
        }
        const a=(gap+along)/R;
        m.position.set((R+dr)*cos(a)-R,y,s.z-(R+dr)*sin(a));
        m.rotation.set(bank,a+yaw,pitch,'YZX');
        if(Math.abs(gap)<12&&meshes.length===1){
          shade.set(m.position.x,y,m.position.z,f.id==='whale'?3.7:f.id==='ray'?1.4:.74);
        }
      }
    }
  }
  const view=frustum();
  function place(camera,mirror){
    view.prepare(camera,mirror);
    for(const {poses,geometry,mesh,transforms,radius} of batches){
      let count=0;
      for(const pose of poses){
        if(!pose.visible)continue;
        if(view.outside(pose.position,radius*pose.scale.x))continue;
        pose.updateMatrix();
        pose.matrix.toArray(transforms,count++*16);
      }
      mesh.visible=count>0;
      geometry.instanceCount=count;
    }
  }
  return {layer,update,place,portrait:(s,draw,mark)=>photograph(groups,s,draw,mark),dispose(){for(const g of geos)g.dispose();}};
}
module.exports={fauna};
