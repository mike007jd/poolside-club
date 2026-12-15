'use strict';
const {PI,sin,cos,hypot}=Math,TAU=2*PI;
const ring=(radius,a,y=0)=>[radius*cos(a),y,-radius*sin(a)];
const mix=(a,b,u)=>a+(b-a)*u;
const tone=(hex,scale=1)=>[16,8,0].map(s=>scale*(((hex>>s)&255)/255)**2.2);
const times=(color,m)=>color.map(v=>v*m);
const plus=([x,y,z],a,b,c)=>[x+a,y+b,z+c];
function sequence(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
function builder(T,light){
  const xyz=[],tints=[],uv=[],ids=[],index=[];
  // Optional fourth and fifth fields give per-vertex colour and atlas UV.
  function surface(id,color,cols,rows,at){
    const first=ids.length;
    const c=typeof color==='number'?tone(color):color;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const k=ids.length,u=i/cols,v=j/rows,p=at(u,v,i,j),col=p[3]||c;
      xyz.push(p[0],p[1],p[2]);tints.push(col[0],col[1],col[2]);
      if(p[4])uv.push(p[4][0],p[4][1]);else uv.push(u,v);
      ids.push(id);
      if(i&&j)index.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
    }
    light?.add(id,xyz,first,cols,rows);
  }
  function oval(id,color,p,rx,ry,rz,cols=10,rows=6){
    surface(id,color,cols,rows,(u,v)=>{
      const a=u*TAU,b=(v-.5)*PI;
      return plus(p,rx*cos(a)*cos(b),ry*sin(b),rz*sin(a)*cos(b));
    });
  }
  // An open tapered cylinder aligned with any pair of endpoints.
  function rod(id,color,a,b,r,q=r,sides=6){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=hypot(dx,dy,dz)||1;
    const x=dx/len,y=dy/len,z=dz/len,flat=hypot(x,z);
    const ux=flat>1e-7?-z/flat:1,uz=flat>1e-7?x/flat:0;
    surface(id,color,sides,1,(u,v)=>{
      const w=mix(r,q,v),c=w*cos(u*TAU),s=w*sin(u*TAU);
      return plus(v?b:a,c*ux+s*y*uz,s*(z*ux-x*uz),c*uz-s*y*ux);
    });
  }
  function box(id,color,p,w,h,d,angle=0){
    function local(x,y,z){
      return plus(p,w*x*cos(angle)+d*z*sin(angle),y*h,d*z*cos(angle)-w*x*sin(angle));
    }
    for(const side of [-.5,.5]){
      surface(id,color,1,1,(u,v)=>local(u-.5,v-.5,side));
      surface(id,color,1,1,(u,v)=>local(side,v-.5,u-.5));
      surface(id,color,1,1,(u,v)=>local(u-.5,side,v-.5));
    }
  }
  function finish(){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    geo.setIndex(index);geo.computeVertexNormals();
    // The static reefs share these buffers between the CPU and GPU copies.
    // UVs cover exactly one chart, parts are integer tags, normals are unit length.
    // Keep positions and the HDR tints at full precision.
    // Pack directly, without Array.from's intermediate iterator lists.
    // Preserve the old float32 rounding at UV quantisation boundaries.
    const src=geo.attributes.normal.array,normals=new Int16Array(src.length),chart=new Uint16Array(uv.length);
    for(let i=0;i<src.length;i++)normals[i]=Math.round(32767*src[i]);
    for(let i=0;i<uv.length;i++)chart[i]=Math.round(65535*Math.fround(uv[i]));
    geo.setAttribute('normal',new T.BufferAttribute(normals,3,true));
    geo.setAttribute('uv',new T.BufferAttribute(chart,2,true));
    geo.setAttribute('part',new T.BufferAttribute(new Uint8Array(ids),1));
    if(light?.used){
      const coords=new Uint16Array(ids.length*2);
      light.write(coords,65535);
      geo.setAttribute('bakeUV',new T.BufferAttribute(coords,2,true));
    }
    xyz.length=tints.length=uv.length=ids.length=index.length=0;
    return geo;
  }
  return {surface,oval,rod,box,finish};
}
module.exports={builder,ring,mix,tone,times,plus,sequence,TAU};
