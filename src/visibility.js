'use strict';
// A sphere can be outside several planes. A cluster is hidden only if
// *all* its spheres miss the same plane. The swimmer's weighted vertices
// lie inside their convex hull, including while the fingers curl.
function frustum(){
  let m,sx,sy,kx,ky,water;
  function prepare(camera,mirror){
    m=camera.matrixWorldInverse.elements;
    sx=1/camera.projectionMatrix.elements[0];
    sy=1/camera.projectionMatrix.elements[5];
    kx=Math.sqrt(1+sx*sx);
    ky=Math.sqrt(1+sy*sy);
    water=!mirror?0:camera.position.y<0?1:-1;
  }
  function outside({x,y,z},r){
    const d=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
    const a=m[0]*x+m[4]*y+m[8]*z+m[12],b=m[1]*x+m[5]*y+m[9]*z+m[13];
    const u=d*sx+r*kx,v=d*sy+r*ky;
    return (d< -r?1:0)|(a>u?2:0)|(a< -u?4:0)|(b>v?8:0)|(b< -v?16:0)|(water*y< -r-.024?32:0);
  }
  return {prepare,outside};
}

// The dense scan accounts for most of the arm. Keep a single draw per
// limb and omit its palm and digits when only the upper arm is visible.
// Never trim the shadow pass. A hidden finger can still shade the wrist.
function palmRange(T,g,palette,plain,flip=1){
  const {position,rig}=g.attributes,indices=g.index.array;
  const tail=new Uint16Array(plain),bounds=palette.map(()=>({
    lo:new T.Vector3(Infinity,Infinity,Infinity),hi:new T.Vector3(-Infinity,-Infinity,-Infinity)
  }));
  const point=new T.Vector3();
  let split=0,extra=0;
  for(let i=0;i<plain;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(Math.max(position.getZ(a),position.getZ(b),position.getZ(c))>.019){
      tail[extra++]=a;tail[extra++]=b;tail[extra++]=c;
    }else{
      indices[split++]=a;indices[split++]=b;indices[split++]=c;
    }
  }
  indices.set(tail.subarray(0,extra),split);
  for(let i=0;i<split;i++){
    const k=indices[i];
    point.fromBufferAttribute(position,k);
    point.x*=flip;
    for(let j=0;j<2;j++){
      const b=bounds[j?rig.getY(k):rig.getX(k)];
      b.lo.min(point);b.hi.max(point);
      if(!rig.getZ(k))break;
    }
  }
  const spheres=[];
  for(let i=0;i<bounds.length;i++){
    const {lo,hi}=bounds[i];
    if(hi.x>=lo.x)spheres.push({bone:palette[i],radius:.001+lo.distanceTo(hi)*.5,center:lo.lerp(hi,.5),position:new T.Vector3(),frame:-1});
  }
  return (world,view,frame)=>{
    let mask=63;
    for(let i=0;i<spheres.length;i++){
      const s=spheres[i];
      if(frame===undefined||s.frame!==frame){
        s.position.copy(s.center).applyMatrix4(s.bone).applyMatrix4(world);
        s.frame=frame;
      }
      mask&=view.outside(s.position,s.radius);
      if(!mask)return 0;
    }
    return split;
  };
}
module.exports={frustum,palmRange};
