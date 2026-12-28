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
// Adjacent slot writes share a buffer upload. Bound the number of WebGL calls
// when expired droplets leave holes or the particle ring wraps around.
function markSlot(attr,slot){
  const size=attr.itemSize,off=slot*size;
  const ranges=attr.dirtyRanges||(attr.dirtyRanges=[]),last=ranges[ranges.length-1];
  if(last&&last[0]+last[1]===off){last[1]+=size;return;}
  if(ranges.length<4){ranges.push([off,size]);return;}
  let lo=off,hi=off+size;
  for(const [start,length] of ranges){lo=Math.min(lo,start);hi=Math.max(hi,start+length);}
  ranges.length=1;
  ranges[0][0]=lo;ranges[0][1]=hi-lo;
}
module.exports={billboards,glow,markSlot};
