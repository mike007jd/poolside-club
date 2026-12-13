'use strict';
// One indexed draw. The vertex program uses the corner (xy) and sprite ordinal (z).
function billboards(T,count){
  const pos=new Float32Array(count*12),idx=[];
  for(let i=0;i<count;i++){
    const j=i*4;
    pos.set([-1,-1,i,1,-1,i,-1,1,i,1,1,i],i*12);
    idx.push(j,j+1,j+2,j+2,j+1,j+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setIndex(idx);
  return geo;
}
function glow(T,geometry,material){
  // Our trimmed Three.js build omits the AdditiveBlending constant.
  Object.assign(material,{blending:2,premultipliedAlpha:true,transparent:true,depthWrite:false});
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  return mesh;
}
module.exports={billboards,glow};
