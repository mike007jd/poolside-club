'use strict';
const PI=Math.PI;
const {attribute}=require('./world.js');
// The band is appended to the left arm. Mirror the common geometry in bind
// space, including winding and the sign of the dorsal / volar skin chart.
function makeHand(T,side,source){
  const {attributes,limits,plainIndexCount,plainVertexCount}=source;
  const geom=new T.BufferGeometry();
  for(const [key,values,n] of attributes){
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
  const one=new T.Vector3(1,1,1),tmp=new T.Vector3();
  const frames=Array.from({length:5},()=>Array.from({length:4},()=>new T.Matrix4()));
  const forearm=Array.from({length:33},()=>new T.Matrix4());

  // The same palette drives all three passes. Skinning happens in the vertex
  // shaders, so neither positions nor normals have to be streamed per frame.
  const palette=forearm.concat(...frames);
  function move(x,y,z,flare,down,tilt,elX,elY,elZ,bones){
    body.set(x*side,y,-z);
    elbow.set(elX*side,elY,-elZ);
    axis.copy(elbow).sub(body).normalize();
    arm.setFromUnitVectors(back,axis);
    arm.multiply(Q.setFromAxisAngle(back,.66*tilt*side));
    wrist.setFromEuler(euler.set(-down,flare*side,tilt*side,'YXZ'));
    for(let i=0;i<=32;i++)forearm[i].compose(body,Q.copy(wrist).slerp(arm,i/32),one);
    for(let f=0;f<5;f++){
      const chain=frames[f];
      chain[0].copy(forearm[0]);
      for(let j=0;j<3;j++){
        const [X,Y,Z]=limits[f][j];
        V.set(X*side,Y,-Z);
        const flex=bones[5*f+j],spread=j===0?bones[5*f+3]:0;
        const twist=j===0?bones[5*f+4]:0;
        Q.setFromEuler(euler.set(-flex,spread,twist,'YXZ'));
        tmp.copy(V).applyQuaternion(Q).negate().add(V);
        chain[j+1].compose(tmp,Q,one).premultiply(chain[j]);
      }
    }
  }
  return {geom,move,palette};
}
function makeSwimmer(T,add,source){
  const limbs=[-1,1].map(side=>{
    const hand=makeHand(T,side,source);
    const mesh=add(hand.geom,hand.palette);mesh.frustumCulled=false;
    return {hand,mesh};
  });
  function update(s){
    for(let i=0;i<2;i++){
      const {hand,mesh}=limbs[i];
      const a=s.arms[i],p=a.pose;
      hand.move(p[0],p[1]-s.y,p[2],p[3],p[4],p[5],p[6],p[7]-s.y,p[8],a.bones);
      mesh.position.set(s.x,s.y,s.z);
      mesh.rotation.set(-PI*s.somersault,-s.body,s.twist,'YXZ');
    }
  }
  return {update};
}
module.exports={makeSwimmer};
