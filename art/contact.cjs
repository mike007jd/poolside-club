'use strict';
// 静止姿态的接触遮蔽烘焙：node art/contact.cjs female
// 每个裸手顶点朝法线半球按余弦分布投射短射线，记录被邻指、甲沟、掌褶挡住的比例，
// 写成每顶点一个字符（'0' 起 40 级）。左右手和减面后的网格都按顶点顺序共用这一份。
// 男手沿用原始烘焙 src/visibility.js，这里只用它做对照：node art/contact.cjs male --compare
const fs=require('fs'),path=require('path'),vm=require('vm');
const {makeHand,TYPES}=require('./hand.cjs');
// 这组参数在男手上复现原始烘焙：裸手顶点相关系数 0.989，平均差不到四分之一级。
const RAYS=96,REACH=.034,LIFT=.0002,NEAR=.0015,GAIN=1.07,LEVELS=40;

function bake(spec){
  const T=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../libs/three.js'),'utf8')+';PoolThree');
  const {geom,plainIndexCount,plainVertexCount}=makeHand(T,1,{...spec,visibility:null});
  const P=geom.attributes.position.array,N=geom.attributes.normal.array,I=geom.index.array;
  const count=plainIndexCount/3;
  // Median-split bounding volume hierarchy over the rest triangles.
  const order=new Uint32Array(count),mid=new Float32Array(count*3),box=new Float32Array(count*6);
  for(let t=0;t<count;t++){
    order[t]=t;
    for(let c=0;c<3;c++){
      const a=P[I[3*t]*3+c],b=P[I[3*t+1]*3+c],d=P[I[3*t+2]*3+c];
      mid[3*t+c]=(a+b+d)/3;box[6*t+c]=Math.min(a,b,d);box[6*t+3+c]=Math.max(a,b,d);
    }
  }
  const nodes=[];
  function build(lo,hi){
    const b=[1e9,1e9,1e9,-1e9,-1e9,-1e9];
    for(let i=lo;i<hi;i++)for(let c=0;c<3;c++){
      b[c]=Math.min(b[c],box[6*order[i]+c]);b[c+3]=Math.max(b[c+3],box[6*order[i]+3+c]);
    }
    const id=nodes.length,node={b,lo,hi,left:-1,right:-1};nodes.push(node);
    if(hi-lo>6){
      const axis=b[3]-b[0]>b[4]-b[1]?(b[3]-b[0]>b[5]-b[2]?0:2):(b[4]-b[1]>b[5]-b[2]?1:2);
      const part=Array.from(order.subarray(lo,hi)).sort((u,v)=>mid[3*u+axis]-mid[3*v+axis]);
      order.set(part,lo);
      const half=(lo+hi)>>1;
      node.left=build(lo,half);node.right=build(half,hi);
    }
    return id;
  }
  build(0,count);
  const stack=new Int32Array(128);
  function blocked(ox,oy,oz,dx,dy,dz,far){
    const ix=1/dx,iy=1/dy,iz=1/dz;
    let top=0;stack[top++]=0;
    while(top){
      const node=nodes[stack[--top]],b=node.b;
      let t0=0,t1=far,a=(b[0]-ox)*ix,c=(b[3]-ox)*ix;
      if(a>c){const s=a;a=c;c=s;}
      if(a>t0)t0=a;if(c<t1)t1=c;
      a=(b[1]-oy)*iy;c=(b[4]-oy)*iy;if(a>c){const s=a;a=c;c=s;}
      if(a>t0)t0=a;if(c<t1)t1=c;
      a=(b[2]-oz)*iz;c=(b[5]-oz)*iz;if(a>c){const s=a;a=c;c=s;}
      if(a>t0)t0=a;if(c<t1)t1=c;
      if(t0>t1)continue;
      if(node.left>=0){stack[top++]=node.left;stack[top++]=node.right;continue;}
      for(let i=node.lo;i<node.hi;i++){
        const t=order[i]*3,A=I[t]*3,B=I[t+1]*3,C=I[t+2]*3;
        const e1x=P[B]-P[A],e1y=P[B+1]-P[A+1],e1z=P[B+2]-P[A+2];
        const e2x=P[C]-P[A],e2y=P[C+1]-P[A+1],e2z=P[C+2]-P[A+2];
        const px=dy*e2z-dz*e2y,py=dz*e2x-dx*e2z,pz=dx*e2y-dy*e2x;
        const det=e1x*px+e1y*py+e1z*pz;
        if(det>-1e-14&&det<1e-14)continue;
        const inv=1/det,sx=ox-P[A],sy=oy-P[A+1],sz=oz-P[A+2];
        const u=(sx*px+sy*py+sz*pz)*inv;if(u<0||u>1)continue;
        const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x;
        const v=(dx*qx+dy*qy+dz*qz)*inv;if(v<0||u+v>1)continue;
        const hit=(e2x*qx+e2y*qy+e2z*qz)*inv;
        // Skip the facets around the origin so open skin stays clean.
        if(hit>NEAR&&hit<far)return true;
      }
    }
    return false;
  }
  // One stratified cosine lobe, turned about the normal by a per-vertex angle.
  const lobe=[];
  for(let i=0;i<RAYS;i++){
    const r=Math.sqrt((i+.5)/RAYS),a=i*2.399963229728653;
    lobe.push(r*Math.cos(a),r*Math.sin(a),Math.sqrt(1-r*r));
  }
  let text='';
  for(let j=0;j<plainVertexCount;j++){
    const nx=N[3*j],ny=N[3*j+1],nz=N[3*j+2];
    const ox=P[3*j]+nx*LIFT,oy=P[3*j+1]+ny*LIFT,oz=P[3*j+2]+nz*LIFT;
    // Any tangent frame will do; the lobe is rotationally stratified.
    let tx=Math.abs(nx)<.8?1:0,ty=Math.abs(nx)<.8?0:1,tz=0;
    const d=tx*nx+ty*ny+tz*nz;tx-=d*nx;ty-=d*ny;tz-=d*nz;
    const l=Math.hypot(tx,ty,tz);tx/=l;ty/=l;tz/=l;
    const bx=ny*tz-nz*ty,by=nz*tx-nx*tz,bz=nx*ty-ny*tx;
    const turn=j*1.61803398875,ct=Math.cos(turn),st=Math.sin(turn);
    let hits=0;
    for(let i=0;i<RAYS;i++){
      const u=lobe[3*i]*ct-lobe[3*i+1]*st,v=lobe[3*i]*st+lobe[3*i+1]*ct,w=lobe[3*i+2];
      let dx=tx*u+bx*v+nx*w,dy=ty*u+by*v+ny*w,dz=tz*u+bz*v+nz*w;
      if(dx===0)dx=1e-12;if(dy===0)dy=1e-12;if(dz===0)dz=1e-12;
      if(blocked(ox,oy,oz,dx,dy,dz,REACH))hits++;
    }
    text+=String.fromCharCode(48+Math.min(LEVELS,Math.round(GAIN*LEVELS*hits/RAYS)));
  }
  return text;
}
module.exports={bake};
if(require.main===module){
  const id=process.argv[2]||'female',spec=TYPES[id];
  if(!spec)throw Error('未知手型 '+id);
  const started=Date.now(),text=bake(spec);
  console.log(id,text.length,'顶点，用时',((Date.now()-started)/1000).toFixed(1),'秒');
  if(process.argv.includes('--compare')){
    const old=spec.visibility;
    let sa=0,sb=0,saa=0,sbb=0,sab=0,err=0;
    for(let i=0;i<text.length;i++){
      const a=text.charCodeAt(i)-48,b=old.charCodeAt(i)-48;
      sa+=a;sb+=b;saa+=a*a;sbb+=b*b;sab+=a*b;err+=Math.abs(a-b);
    }
    const n=text.length,r=(n*sab-sa*sb)/Math.sqrt((n*saa-sa*sa)*(n*sbb-sb*sb));
    console.log('与原始烘焙相关系数',r.toFixed(4),'平均绝对差',(err/n/64).toFixed(4),'均值',(sa/n/64).toFixed(4),(sb/n/64).toFixed(4));
  }else{
    const file=path.join(__dirname,'../src/visibility-'+id+'.js');
    fs.writeFileSync(file,'// Generated by art/contact.cjs, one sample per vertex.\nmodule.exports=\''+text+'\';\n');
    console.log('已写入',file);
  }
}
