'use strict';
const PI=Math.PI;
const {attribute}=require('./world.js');
const {LOWER,FOREARM,WRIST}=require('./arm.js');
// The band is appended to the left arm. Mirror the common geometry in bind
// space, including winding and the sign of the dorsal / volar skin chart.
function makeHand(T,side,source,shared){
  const {attributes,limits,plainIndexCount,plainVertexCount,style}=source;
  // The hand brings its thumb's own frame (rest space, right hand): the two
  // distal thumb joints hinge about the thumb's axes instead of the palm's.
  const [tx,ty,tz,tw]=source.thumb;
  const geom=shared||new T.BufferGeometry();
  if(!shared)for(const [key,values,n] of attributes){
    if(key==='index'){
      const indices=side<0?values:values.slice(0,plainIndexCount);
      if(side>0)for(let i=0;i<indices.length;i+=3){
        const v=indices[i];indices[i]=indices[i+1];indices[i+1]=v;
      }
      geom.setIndex(attribute(T,Uint16Array.from(indices),1));
    }else{
      const attr=attribute(T,side<0?values:values.slice(0,n*plainVertexCount),n);
      if(side>0&&(key==='position'||key==='normal'||key==='bakeUV'))
        for(let i=0;i<attr.array.length;i+=n)attr.array[i]*=-1;
      geom.setAttribute(key,attr);
    }
  }
  const wrist=new T.Quaternion(),arm=new T.Quaternion(),V=new T.Vector3(),Q=new T.Quaternion(),body=new T.Vector3(),elbow=new T.Vector3();
  const back=new T.Vector3(0,0,1),axis=new T.Vector3(),euler=new T.Euler();
  const upper=new T.Quaternion(),shoulder=new T.Vector3();
  const one=new T.Vector3(1,1,1),tmp=new T.Vector3();
  const thumb=new T.Quaternion(-tx,-side*ty,side*tz,tw),unthumb=thumb.clone().invert();
  const frames=Array.from({length:5},()=>Array.from({length:4},()=>new T.Matrix4()));
  const forearm=Array.from({length:33},()=>new T.Matrix4());

  // The same palette drives all three passes. Skinning happens in the vertex
  // shaders, so neither positions nor normals have to be streamed per frame.
  const palette=forearm.concat(...frames);
  // The cross-sections are at equal angular intervals. Generate their
  // SLERP weights from a single angle using the sine addition identity.
  const weights=new Float64Array(WRIST+1);
  function arc(a,b,n){
    const dot=a.dot(b);
    if(Math.abs(dot)>=.9995)return 0; // Match Three's small-angle interpolation.
    const angle=Math.acos(Math.abs(dot)),step=angle/n,c=2*Math.cos(step);
    weights[1]=Math.sin(step)/Math.sin(angle);
    for(let i=2;i<n;i++)weights[i]=c*weights[i-1]-weights[i-2];
    weights[n]=1;
    return dot<0?-1:1;
  }
  function section(a,b,i,n,sign){
    if(!sign)return Q.copy(a).slerp(b,i/n);
    const s=weights[n-i],t=sign*weights[i];
    return Q.set(a.x*s+b.x*t,a.y*s+b.y*t,a.z*s+b.z*t,a.w*s+b.w*t);
  }
  // A hand type may trim the shared finger animation to its own proportions:
  // at rest the hand opens and offers its nails, and the last joints curl less.
  function move(p,eye,bones,rest,streamline){
    const [x,,z,flare,,tilt]=p;
    let y=p[1]-eye,down=p[4];
    if(style){
      down-=style.present*rest;
      // Separate the wrists slightly during the crossing, then settle.
      y+=side*style.stack*4*streamline*(1-streamline);
    }
    body.set(x*side,y,-z);
    elbow.set(p[6]*side,p[7]-eye,-p[8]);
    axis.copy(elbow).sub(body).normalize();
    // Pitch the palm through the catch without reversing its lateral angle
    // at vertical. The fitting-room camera uses a separate, yaw-first pose.
    wrist.setFromEuler(euler.set(-down,flare*side,tilt*side,p.length>9?'XYZ':'YXZ'));
    // Carry pronation up the forearm. Use the back of the hand as the
    // reference so the frame cannot flip as the wrist passes the hip.
    arm.setFromUnitVectors(V.copy(back).applyQuaternion(wrist),axis).multiply(wrist);
    arm.multiply(Q.setFromAxisAngle(back,-.34*tilt*side));
    const roll=arc(wrist,arm,WRIST);
    for(let j=0;j<WRIST;j++)forearm[j].compose(body,section(wrist,arm,j,WRIST,roll),one);
    forearm[FOREARM].compose(body,arm,one);
    // Fitting and hand close-ups have a wrist and a direction only.
    if(p.length>9){
      shoulder.set(p[9]*side,p[10]-eye,-p[11]);
      upper.setFromUnitVectors(axis,shoulder.sub(elbow).normalize()).multiply(arm);
    }else upper.copy(arm);
    // Rotate each section about the elbow. A spherical bend retains the
    // thickness of the joint when the hand folds beneath the shoulder.
    elbow.copy(body).addScaledVector(axis,LOWER);
    const bend=arc(arm,upper,FOREARM-WRIST);
    for(let j=WRIST;j<FOREARM;j++){
      section(arm,upper,j+1-WRIST,FOREARM-WRIST,bend);
      tmp.copy(back).applyQuaternion(Q).multiplyScalar(-LOWER).add(elbow);
      forearm[j].compose(tmp,Q,one);
    }
    for(let f=0;f<5;f++){
      const chain=frames[f];
      chain[0].copy(forearm[0]);
      for(let j=0;j<3;j++){
        const [X,Y,Z]=limits[f][j];
        V.set(X*side,Y,-Z);
        let flex=bones[5*f+j],spread=j===0?bones[5*f+3]:0;
        if(style&&f<4){
          flex=flex*style.curl[j]*(1-rest*style.open[j])-(j?0:rest*style.lift[f]);
          spread*=1-rest*style.gather;
        }
        // The upper hand lays its thumb alongside the index while stacking.
        if(style&&f===4&&side>0){
          const reach=streamline*(2-streamline);
          flex*=1-style.thumbReach*reach;
          if(!j)spread+=style.thumbOpen*reach;
        }
        const twist=j===0?bones[5*f+4]:0;
        Q.setFromEuler(euler.set(-flex,spread,twist,'YXZ'));
        if(f===4&&j)Q.premultiply(thumb).multiply(unthumb);
        tmp.copy(V).applyQuaternion(Q).negate().add(V);
        chain[j+1].compose(tmp,Q,one).premultiply(chain[j]);
      }
    }
  }
  return {geom,move,palette};
}
function makeSwimmer(T,add,source,mirrorOnGPU=false){
  // The game can mirror a shared scan in the vertex shader. The offline
  // pose inspector consumes actual left/right vertex arrays on the CPU.
  let geometry;
  const limbs=[-1,1].map(side=>{
    const hand=makeHand(T,side,source,geometry);
    if(mirrorOnGPU)geometry=hand.geom;
    const mesh=add(hand.geom,hand.palette,side);mesh.frustumCulled=false;
    return {hand,mesh};
  });
  function update(s){
    for(let i=0;i<2;i++){
      const {hand,mesh}=limbs[i];
      const a=s.arms[i],p=a.pose;
      mesh.visible=!s.fitting||p.length>0;
      if(!mesh.visible)continue;
      const rest=s.turn?0:Math.max(0,1-6.2*Math.min(a.phase,1-a.phase))*(1-s.touch)*Math.max(0,1-s.speed);
      hand.move(p,s.y,a.bones,rest,s.streamline);
      mesh.position.set(s.x,s.y,s.z);
      mesh.rotation.set(-PI*s.somersault,-s.body,s.twist,'YXZ');
    }
  }
  return {update};
}
module.exports={makeSwimmer};
