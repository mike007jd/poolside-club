'use strict';
// 腕饰模型戴到扫描手的手腕上：node art/gear.cjs [<id> ...] 打印每件在两种手型上的贴合情况。
// 输入 art/gear/<id>.glb（art/gear.py 减面后的几何，环的轴是 glTF z、装饰面朝 +x，单位任意）、
// art/gear/<id>.webp（RGB 底色，A 是材质类别：255 - 80×类别号）和 art/gear.json 里这件的 fit / alloy。
// 更新资产：在 gear-tripo/raw 旁的工作目录跑 art/gear.py prep（见该文件开头），再
//   cwebp -exact -sharp_yuv -q 84 -alpha_q 100 -alpha_filter best out/<id>.png -o art/gear/<id>.webp，out/<id>.glb 拷进 art/gear/。
//
// 贴合按手型在构建时算好，两种手型的顶点位置和法线都随网格下发（运行时只用选中的那只）：
// - 环沿手腕截面「包」上去：以装饰面正中为起点，环内圈的弧长对到手腕截面外扩 gap 毫米那一圈的弧长，
//   截面在每个顶点自己的 z 上取，所以带子跟着前臂的粗细走，不会一边贴一边悬空。整体缩放让内圈周长等于那一圈的周长。
// - keep 度以内（表壳、主石）是刚体：贴着手背最高处放平，不随截面弯；keep 到 keep+blend 之间渐变到包裹。
// - 戴在左腕的先在模型自己的坐标里镜像，按右腕的截面贴好再镜像回去：两次镜像抵消，模型本身不翻面。
// 坐标：手的静止坐标（毫米，右手，x 横向拇指在负侧，y 朝手背，z 指向指尖，腕横纹 z=0）在游戏里是 (x,y,-z)。
// 腕带区（腕后 11～80 毫米）的皮肤和腕饰都绑在同一根刚性前臂骨上，避开腕、肘的弯折区，
// 所以只要静止姿态不穿模，任何划水姿态都不穿模；edge 是远端边缘的静止 z，必须在弯折区之外。
const fs=require('fs'),path=require('path');
const CONF=require('./gear.json');
const TAU=2*Math.PI;
const sat=x=>Math.min(1,Math.max(0,x)),smooth=x=>sat(x)**2*(3-2*sat(x));
const DIR=path.join(__dirname,'gear');

function readGlb(file){
  const d=fs.readFileSync(file),size=d.readUInt32LE(12),doc=JSON.parse(d.toString('utf8',20,20+size)),bin=d.subarray(28+size);
  if(doc.meshes.length!==1||doc.meshes[0].primitives.length!==1)throw Error(file+' 要是单个网格');
  if(doc.nodes.some(n=>n.matrix||n.rotation||n.scale||n.translation))throw Error(file+' 的节点带了变换');
  const read=i=>{
    const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3}[a.type];
    const C={5126:Float32Array,5125:Uint32Array,5123:Uint16Array}[a.componentType];
    const from=bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0);
    return new C(bin.buffer.slice(from,from+a.count*n*C.BYTES_PER_ELEMENT));
  };
  const p=doc.meshes[0].primitives[0];
  return {pos:read(p.attributes.POSITION),normal:read(p.attributes.NORMAL),uv:read(p.attributes.TEXCOORD_0),idx:Uint32Array.from(read(p.indices))};
}

// 周期函数的分箱表：bins 个格子，空格按两侧插值，查询时线性插值。
function table(bins,values){
  const v=Float64Array.from(values);
  const known=[];for(let b=0;b<bins;b++)if(Number.isFinite(v[b]))known.push(b);
  if(!known.length)throw Error('空的截面');
  for(let b=0;b<bins;b++){
    if(Number.isFinite(v[b]))continue;
    let lo=b,hi=b;
    while(!Number.isFinite(values[(lo+bins)%bins]))lo--;
    while(!Number.isFinite(values[hi%bins]))hi++;
    const a=values[(lo+bins)%bins],c=values[hi%bins];
    v[b]=a+(c-a)*(b-lo)/(hi-lo);
  }
  const at=angle=>{
    const f=((angle/TAU)%1+1)%1*bins-.5,i=Math.floor(f),k=f-i;
    return v[(i+bins)%bins]*(1-k)+v[(i+1)%bins]*k;
  };
  return {v,at};
}
// 低阶傅里叶平滑，取 h 阶以内。
function fourier(v,h){
  const n=v.length,c=[];
  for(let j=0;j<=h;j++){
    let re=0,im=0;
    for(let b=0;b<n;b++){const th=(b+.5)/n*TAU;re+=v[b]*Math.cos(j*th);im+=v[b]*Math.sin(j*th);}
    c.push([re/n*(j?2:1),im/n*(j?2:1)]);
  }
  return th=>{let r=0;for(let j=0;j<=h;j++)r+=c[j][0]*Math.cos(j*th)+c[j][1]*Math.sin(j*th);return r;};
}

// 手腕截面：右臂游戏坐标的横截面 (X,Y)，角度 β 从手背（+Y）量起、往 +X（小指侧）为正。
// 以低阶傅里叶轮廓为底，只在腱骨隆起附近抬高，不让最突出的骨点把整圈都撑离手腕。
// raw 为真时给原始截面（相邻格取大），量穿模用。
const sections=new WeakMap();
function wrist(hand,raw=false){
  const scan=require('./scan.cjs'),BINS=90;
  if(!sections.has(hand))sections.set(hand,new Map());
  const cache=sections.get(hand);
  return z=>{
    const key=Math.round(z*2);
    if(cache.has(key))return cache.get(key)[+raw];
    const pts=scan.section(hand.m.pos,hand.m.skinIndex,key/2),bins=new Array(BINS).fill(NaN);
    for(const [x,y] of pts){
      const b=Math.floor(((Math.atan2(x,y)/TAU)%1+1)%1*BINS),r=Math.hypot(x,y);
      if(!(bins[b]>=r))bins[b]=r;
    }
    const t=table(BINS,bins),f=fourier(t.v,3);
    const peak=b=>Math.max(t.v[b],t.v[(b+1)%BINS],t.v[(b+BINS-1)%BINS]);
    const base=Array.from({length:BINS},(_,b)=>f((b+.5)/BINS*TAU));
    const edge=base.map((_,i)=>peak(i));
    const envelope=base.map((r,i)=>{
      let lift=0;
      for(let j=-7;j<=7;j++){
        const b=(i+j+BINS)%BINS;
        lift=Math.max(lift,edge[b]-base[b]-.025*j*j);
      }
      return r+lift;
    });
    const shape=envelope.map((v,i)=>Math.max(edge[i],(envelope[(i+BINS-1)%BINS]+v*2+envelope[(i+1)%BINS])/4));
    const out=[table(BINS,shape).at,table(BINS,edge).at];
    cache.set(key,out);
    return out[+raw];
  };
}
// 一圈曲线 r(β) 外扩 gap 后的点、外法线、切线和从 β=0 量起的弧长（正负两侧各自累计）。
const STEPS=720;
// 0..2π 上按 STEPS 等分的累计弧长表，lenAt 插值；arc 是从 0 往正或负方向走到 a 的弧长，half 是一侧走到 π 的长度。
function arcs(len){
  const total=len[STEPS];
  const lenAt=a=>{const f=a/TAU*STEPS,i=Math.max(0,Math.min(STEPS-1,Math.floor(f))),k=f-i;return len[i]+(len[i+1]-len[i])*k;};
  return {total,arc:a=>a>=0?lenAt(Math.min(a,TAU)):total-lenAt(Math.max(0,TAU+a)),half:side=>side>0?lenAt(Math.PI):total-lenAt(Math.PI)};
}
function contour(radius,gap){
  const pts=[],len=new Float64Array(STEPS+1);
  for(let i=0;i<=STEPS;i++){
    const b=i/STEPS*TAU,r=radius(b)+gap;
    pts.push([r*Math.sin(b),r*Math.cos(b)]);
    if(i)len[i]=len[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
  }
  const {total,arc,half}=arcs(len);
  const point=b=>{
    const f=((b/TAU)%1+1)%1*STEPS,i=Math.min(STEPS-1,Math.floor(f)),k=f-i;
    const p=[pts[i][0]+(pts[i+1][0]-pts[i][0])*k,pts[i][1]+(pts[i+1][1]-pts[i][1])*k];
    const t=[pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1]],l=Math.hypot(t[0],t[1])||1;
    return {p,t:[t[0]/l,t[1]/l],n:[-t[1]/l,t[0]/l]};
  };
  // 从 β=0 起沿 side 方向走 s 毫米到达的角度（二分查找）。
  const angle=(s,side)=>{
    s=Math.max(0,Math.min(half(side),s));
    let lo=0,hi=Math.PI;
    for(let j=0;j<40;j++){const m=(lo+hi)/2;if(arc(side*m)<s)lo=m;else hi=m;}
    return side*(lo+hi)/2;
  };
  return {point,angle,total,half};
}

// 模型的内圈：120 个方向上离轴线最近的点，角度 α 从装饰面（+x）量起、往 +y 为正。
function inner(g){
  const BINS=120,raw=new Array(BINS).fill(NaN);
  for(let i=0;i<g.pos.length;i+=3){
    const a=Math.atan2(g.pos[i+1],g.pos[i]),b=Math.floor(((a/TAU)%1+1)%1*BINS),r=Math.hypot(g.pos[i],g.pos[i+1]);
    if(!(raw[b]<=r))raw[b]=r;
  }
  // 稀疏的格子里可能只落了外圈的点：先在相邻 ±2 格里取最小（不让外表面被当成内圈拉进去，表面起伏不平），再三格平均。
  const filled=table(BINS,raw).v,low=Array.from(filled,(_,b)=>Math.min(...[-2,-1,0,1,2].map(d=>filled[(b+d+BINS)%BINS])));
  const t=table(BINS,low.map((_,b)=>(low[(b+BINS-1)%BINS]+low[b]+low[(b+1)%BINS])/3)),f=fourier(t.v,6);
  // 弧长取平滑后的内圈（链节的凹凸不算长度）；从 α=0 往两侧各自累计。
  const len=new Float64Array(STEPS+1);
  let prev=[f(0),0];
  for(let i=1;i<=STEPS;i++){
    const a=i/STEPS*TAU,r=f(a),p=[r*Math.cos(a),r*Math.sin(a)];
    len[i]=len[i-1]+Math.hypot(p[0]-prev[0],p[1]-prev[1]);prev=p;
  }
  return {at:t.at,...arcs(len)};
}

// 一件腕饰戴到一只手上。返回右臂或左臂（按 slot）绑定空间里的位置（米）和法线，以及贴合的量度（毫米）。
function fit(id,g,hand){
  const c=CONF[id],o={gap:1,keep:0,blend:0,scale:1,turn:false,...c.fit},left=c.slot==='band';
  const n=g.pos.length/3;
  // 模型坐标：左腕先镜像 y；turn 绕 x 转半圈（表盘 12 点朝小指、表冠朝肘）。
  const P=new Float64Array(n*3),N=new Float64Array(n*3);
  const fy=(left?-1:1)*(o.turn?-1:1),fz=o.turn?-1:1;
  for(let i=0;i<n;i++){
    P[3*i]=g.pos[3*i];P[3*i+1]=g.pos[3*i+1]*fy;P[3*i+2]=g.pos[3*i+2]*fz;
    N[3*i]=g.normal[3*i];N[3*i+1]=g.normal[3*i+1]*fy;N[3*i+2]=g.normal[3*i+2]*fz;
  }
  const ring=inner({pos:P});
  let z0=1e9,z1=-1e9;for(let i=2;i<P.length;i+=3){z0=Math.min(z0,P[i]);z1=Math.max(z1,P[i]);}
  const section=wrist(hand);
  // 模型 z 对到静止 z：远端边缘在 edge。缩放先按中段截面的周长定，宽度随之而来。
  const {hinge,span}=require('./scan.cjs').RIG;
  if(o.edge>hinge-span)throw Error(id+' 腕饰前缘进入腕部弯折区');
  const zMid0=o.edge-20,mid=contour(section(zMid0),o.gap);
  const k=o.scale*mid.total/ring.total,width=k*(z1-z0),zOf=gz=>o.edge+k*(gz-z1);
  const keep=o.keep*Math.PI/180,blend=o.blend*Math.PI/180;
  const rows=new Map(),rowAt=z=>{const key=Math.round(z*2)/2;if(!rows.has(key))rows.set(key,contour(section(key),o.gap));return rows.get(key);};
  const centre=rowAt(zOf((z0+z1)/2));
  // 每侧的拉伸：刚体段的弧长不变，其余按两边周长之比摊开。
  const sK=side=>k*ring.arc(side*keep);
  const stretch=side=>(centre.half(side)-sK(side))/(k*ring.half(side)-sK(side));
  // 刚体段：内圈 α=0 那一点贴到手背最高处，模型的径向对到截面法线。离皮肤至少 gap：刚体段的内侧点逐个查。
  // 表壳跨过手背两侧的骨点，沿两侧支点的连线放平，避免单取中央一个采样点的斜率把整块表翘起来。
  const top=centre.point(0),r0=ring.at(0);
  const a=centre.point(-keep).p,b=centre.point(keep).p;
  const length=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
  const e_t=[(b[0]-a[0])/length,(b[1]-a[1])/length],e_n=[-e_t[1],e_t[0]];
  const rigid=(x,y)=>[top.p[0]+k*((x-r0)*e_n[0]+y*e_t[0]),top.p[1]+k*((x-r0)*e_n[1]+y*e_t[1])];
  // 新制表款的完整表带在前，连表盘底下那一段也随手腕包裹。只校正表壳本身。
  const wrap=o.wrapVertices||0;
  let lift=0;
  if(keep>0)for(let i=wrap;i<n;i++){
    const a=Math.atan2(P[3*i+1],P[3*i]);
    if(Math.abs(a)>keep+blend*.5)continue;
    const [X,Y]=rigid(P[3*i],P[3*i+1]),z=zOf(P[3*i+2]),b=Math.atan2(X,Y),need=section(z)(b)+o.gap*.8;
    // 沿 e_n 抬多少才让这一点离开皮肤：近似用径向差。
    const radius=Math.hypot(X,Y);
    lift=Math.max(lift,(need-radius)/Math.max(.5,(X*e_n[0]+Y*e_n[1])/radius));
  }
  const pos=new Float32Array(n*3),normal=new Float32Array(n*3);
  const sides={1:stretch(1),[-1]:stretch(-1)};
  for(let i=0;i<n;i++){
    const x=P[3*i],y=P[3*i+1],gz=P[3*i+2],a=Math.atan2(y,x),side=a<0?-1:1,z=zOf(gz);
    const w=i>=wrap&&keep>0?1-smooth((Math.abs(a)-keep)/Math.max(blend,1e-6)):0;
    let X=0,Y=0,nx=0,ny=0;
    const [gx,gy]=[N[3*i],N[3*i+1]];
    if(w<1){
      const row=rowAt(z),s=k*ring.arc(a),kept=sK(side);
      const along=s<=kept?s:kept+(s-kept)*sides[side];
      const b=centre.angle(along,side),pt=row.point(b),depth=k*Math.max(0,Math.hypot(x,y)-ring.at(a));
      X=pt.p[0]+pt.n[0]*depth;Y=pt.p[1]+pt.n[1]*depth;
      // 法线：模型里的径向 / 切向分量换到截面的法线 / 切线上。
      const nr=gx*Math.cos(a)+gy*Math.sin(a),nt=-gx*Math.sin(a)+gy*Math.cos(a);
      nx=nr*pt.n[0]+nt*pt.t[0];ny=nr*pt.n[1]+nt*pt.t[1];
      X*=1-w;Y*=1-w;nx*=1-w;ny*=1-w;
    }
    if(w>0){
      const [RX,RY]=rigid(x,y);
      X+=w*(RX+e_n[0]*lift);Y+=w*(RY+e_n[1]*lift);
      nx+=w*(gx*e_n[0]+gy*e_t[0]);ny+=w*(gx*e_n[1]+gy*e_t[1]);
    }
    const Z=-z,nz=-N[3*i+2],l=Math.hypot(nx,ny,nz)||1,m=left?-1:1;
    pos[3*i]=m*X*.001;pos[3*i+1]=Y*.001;pos[3*i+2]=Z*.001;
    normal[3*i]=m*nx/l;normal[3*i+1]=ny/l;normal[3*i+2]=nz/l;
  }
  return {pos,normal,report:measure(pos,left,wrist(hand,true),{k,width,edge:o.edge,stretch:[sides[1],sides[-1]],lift})};
}
// 量度：每个顶点离皮肤多远（按它所在 z 的原始截面）。clear 最小值（负数即穿模），
// float 是手背和两侧（|β|<110°）每个方向上最贴近皮肤的那个顶点离皮肤的距离，取最大的那个方向：悬空的程度。
function measure(pos,left,section,info){
  const BINS=36,near=new Array(BINS).fill(Infinity);
  let clear=Infinity;
  for(let i=0;i<pos.length;i+=3){
    const X=(left?-1:1)*pos[i]*1000,Y=pos[i+1]*1000,z=-pos[i+2]*1000,b=Math.atan2(X,Y);
    const d=Math.hypot(X,Y)-section(z)(b);
    clear=Math.min(clear,d);
    const bin=Math.floor(((b/TAU)%1+1)%1*BINS);
    near[bin]=Math.min(near[bin],d);
  }
  let float=0;
  for(let bin=0;bin<BINS;bin++){const b=(bin+.5)/BINS*TAU,deg=Math.abs(((b+Math.PI)%TAU)-Math.PI)*180/Math.PI;if(deg<110&&Number.isFinite(near[bin]))float=Math.max(float,near[bin]);}
  const r=v=>Math.round(v*100)/100;
  return {scale:r(info.k),width:r(info.width),edge:info.edge,clear:r(clear),float:r(float),stretch:info.stretch.map(r),lift:r(info.lift)};
}

// 构建时用：直接复用 art/scan.cjs 的进程内缓存。
function handOf(type){return require('./scan.cjs').build(type);}
// 打包用的全部内容：几何、两种手型的贴合、底色贴图字节、材质参数。
async function build(id){
  const c=CONF[id];
  if(!c)throw Error('art/gear.json 里没有 '+id);
  const g=readGlb(path.join(DIR,id+'.glb')),image=fs.readFileSync(path.join(DIR,id+'.webp'));
  const fitted={};
  for(const type of Object.keys(require('../src/hands.js').HANDS))fitted[type]=fit(id,g,await handOf(type));
  // 材质：每个类别两个 vec4：底色乘数 rgb 和金属度；粗糙度、自发光、清漆、空。最多四类。
  const alloy=new Float32Array(32);
  c.alloy.forEach((m,i)=>alloy.set([...m.tint,m.metal,m.rough,m.glow,m.coat,0],8*i));
  return {id,slot:c.slot,g,image,fitted,alloy:Array.from(alloy,v=>Math.round(v*1000)/1000)};
}
module.exports={CONF,readGlb,fit,build,wrist,handOf};

if(require.main===module)(async()=>{
  for(const id of process.argv.length>2?process.argv.slice(2):Object.keys(CONF)){
    const b=await build(id);
    for(const [type,f] of Object.entries(b.fitted))console.log(id.padEnd(16),type.padEnd(7),JSON.stringify(f.report));
  }
})();
