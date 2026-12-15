'use strict';
// 扫描手模（Tripo 等外部生成的写实手加前臂）接进游戏骨架：node art/scan.cjs male|female 打印量到的标记。
// 输入 art/hands/<手型>.glb（单网格、单张底色贴图；右手，手臂竖直、手掌摊平、五指略张、拇指外展）
// 和可选的 art/hands/<手型>.json（覆盖自动量出的标记，见 marks()）。
// 输出给 tools/pack.cjs：左臂的全部顶点属性（腕带接在尾部）、关节位置和底色贴图的原始字节。
// 坐标一律换成「静止坐标」：毫米，右手掌心朝下，x 横向（拇指在负侧），y 朝手背，z 指向指尖，腕横纹 z=0。
const fs=require('fs'),path=require('path');
const {LOWER,FOREARM,WRIST}=require('../src/arm.js');
const sat=x=>Math.min(1,Math.max(0,x)),smooth=x=>sat(x)**2*(3-2*sat(x));
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>mul(a,1/len(a));

function readGlb(file){
  const d=fs.readFileSync(file),size=d.readUInt32LE(12),doc=JSON.parse(d.toString('utf8',20,20+size)),bin=d.subarray(28+size);
  if(doc.meshes.length!==1||doc.meshes[0].primitives.length!==1)throw Error(file+' 要是单个网格、单个材质');
  if(doc.nodes.some(n=>n.matrix||n.rotation||n.scale||n.translation))throw Error(file+' 的节点带了变换，先在导出时应用掉');
  const read=i=>{
    const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3}[a.type];
    const C={5126:Float32Array,5125:Uint32Array,5123:Uint16Array}[a.componentType];
    const from=bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0);
    return new C(bin.buffer.slice(from,from+a.count*n*C.BYTES_PER_ELEMENT));
  };
  const p=doc.meshes[0].primitives[0],tex=doc.materials[p.material].pbrMetallicRoughness.baseColorTexture;
  const img=doc.images[doc.textures[tex.index].source],iv=doc.bufferViews[img.bufferView];
  return {pos:read(p.attributes.POSITION),uv:read(p.attributes.TEXCOORD_0),idx:Uint32Array.from(read(p.indices)),
    image:Buffer.from(bin.subarray(iv.byteOffset||0,(iv.byteOffset||0)+iv.byteLength)),mime:img.mimeType};
}

// 贴图接缝把同一个位置拆成了几个顶点。按位置焊接后的编号用来走邻接、算法线和权重，保证接缝两边一致。
function weld(pos){
  const ids=new Map(),of=new Uint32Array(pos.length/3),first=[];
  for(let i=0;i<of.length;i++){
    const key=Math.round(pos[3*i]*2e5)+','+Math.round(pos[3*i+1]*2e5)+','+Math.round(pos[3*i+2]*2e5);
    let id=ids.get(key);
    if(id===undefined){id=first.length;ids.set(key,id);first.push(i);}
    of[i]=id;
  }
  return {of,first};
}
// 生成器留下的小破洞：手背、掌心、甲沟里几毫米的缝，常带一片折进洞里的三角形（一条边悬空、另一条边被三个面共用）。
// 先摘掉这种折片，再把不超过 hole 个顶点的边界圈按原面的走向扇形补上。前臂截口那一圈大得多，留给袖筒。
function repair(pos,idx,hole=16){
  const w=weld(pos),key=(a,b)=>a<b?a+':'+b:b+':'+a;
  let tris=[];for(let t=0;t<idx.length;t+=3)tris.push([idx[t],idx[t+1],idx[t+2]]);
  const edges=()=>{
    const count=new Map();
    for(const t of tris)for(let e=0;e<3;e++){const k=key(w.of[t[e]],w.of[t[(e+1)%3]]);count.set(k,(count.get(k)||0)+1);}
    return count;
  };
  for(;;){
    const count=edges(),fold=t=>{const c=[0,1,2].map(e=>count.get(key(w.of[t[e]],w.of[t[(e+1)%3]])));return c.includes(1)&&c.some(x=>x>2);};
    const kept=tris.filter(t=>!fold(t));
    if(kept.length===tris.length)break;
    tris=kept;
  }
  // 补面沿边界边的反向走：原面是 a→b，补的面就是 b→a。
  const count=edges(),next=new Map(),many=new Set();
  for(const t of tris)for(let e=0;e<3;e++){
    const a=w.of[t[e]],b=w.of[t[(e+1)%3]];
    if(count.get(key(a,b))!==1)continue;
    if(next.has(b))many.add(b);
    next.set(b,a);
  }
  const done=new Set();
  for(const start of next.keys()){
    if(done.has(start))continue;
    const loop=[start];
    for(let v=next.get(start);v!==start&&v!==undefined&&loop.length<=hole;v=next.get(v))loop.push(v);
    for(const v of loop)done.add(v);
    if(loop.length<3||loop.length>hole||next.get(loop[loop.length-1])!==start||loop.some(v=>many.has(v)))continue;
    for(let i=1;i+1<loop.length;i++)tris.push([w.first[loop[0]],w.first[loop[i]],w.first[loop[i+1]]]);
  }
  return Uint32Array.from(tris.flat());
}
function graph(pos,idx,w){
  const near=w.first.map(()=>new Map());
  for(let t=0;t<idx.length;t+=3)for(let e=0;e<3;e++){
    const a=w.of[idx[t+e]],b=w.of[idx[t+(e+1)%3]];
    if(a===b||near[a].has(b))continue;
    const i=w.first[a]*3,j=w.first[b]*3,d=Math.hypot(pos[i]-pos[j],pos[i+1]-pos[j+1],pos[i+2]-pos[j+2]);
    near[a].set(b,d);near[b].set(a,d);
  }
  return near;
}
// 沿网格表面的最短距离（焊接顶点编号）。
function geodesic(near,sources){
  const dist=new Float64Array(near.length).fill(Infinity),prev=new Int32Array(near.length).fill(-1),heap=[];
  const push=(d,v)=>{heap.push([d,v]);let i=heap.length-1;while(i){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p;}};
  const pop=()=>{
    const top=heap[0],last=heap.pop();
    if(heap.length){heap[0]=last;let i=0;for(;;){let m=i;const l=2*i+1,r=l+1;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m;}}
    return top;
  };
  for(const s of sources){dist[s]=0;push(0,s);}
  while(heap.length){
    const [d,v]=pop();
    if(d>dist[v])continue;
    for(const [u,l] of near[v])if(d+l<dist[u]){dist[u]=d+l;prev[u]=v;push(d+l,u);}
  }
  return {dist,prev};
}

// 网格被平面 z=h 切出的点（各三角形边与平面的交点）和它们的包围盒 [x0,x1,y0,y1]。
function section(pos,idx,h){
  const pts=[];
  for(let t=0;t<idx.length;t+=3)for(let e=0;e<3;e++){
    const a=idx[t+e]*3,b=idx[t+(e+1)%3]*3,za=pos[a+2]-h,zb=pos[b+2]-h;
    if((za<0)===(zb<0))continue;
    const k=za/(za-zb);
    pts.push([pos[a]+(pos[b]-pos[a])*k,pos[a+1]+(pos[b+1]-pos[a+1])*k]);
  }
  return pts;
}
function bounds(pts){
  const b=[1e9,-1e9,1e9,-1e9];
  for(const [x,y] of pts){b[0]=Math.min(b[0],x);b[1]=Math.max(b[1],x);b[2]=Math.min(b[2],y);b[3]=Math.max(b[3],y);}
  return b;
}

// 把原始坐标换成静止坐标。右手的前提下，三根轴只由网格自己的形状决定：
// 最长的是手臂，最薄的是掌厚；手指在分叉多的一端，拇指在手掌一侧伸得最远。
function canonical(raw,marks){
  const {pos}=raw,n=pos.length/3,lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
  for(let i=0;i<pos.length;i++){const c=i%3;lo[c]=Math.min(lo[c],pos[i]);hi[c]=Math.max(hi[c],pos[i]);}
  const ext=[0,1,2].map(c=>hi[c]-lo[c]),order=[0,1,2].sort((a,b)=>ext[a]-ext[b]);
  const [thick,wide,long]=order,L=ext[long];
  // 手的一端横向更宽（张开的五指），拇指尖是这一端横向最远的点。
  const span=[[1e9,-1e9],[1e9,-1e9]],mid=(lo[wide]+hi[wide])/2;
  for(let i=0;i<n;i++){
    const t=(pos[3*i+long]-lo[long])/L,e=t>.6?1:t<.4?0:-1;
    if(e<0)continue;
    span[e][0]=Math.min(span[e][0],pos[3*i+wide]);span[e][1]=Math.max(span[e][1],pos[3*i+wide]);
  }
  const sz=span[1][1]-span[1][0]>span[0][1]-span[0][0]?1:-1,hand=span[sz>0?1:0];
  const arm=span[sz>0?0:1],axis=(arm[0]+arm[1])/2;
  const sx=hand[1]-axis>axis-hand[0]?-1:1;
  // 静止坐标 (x,y,z) 在游戏里落在 (x,y,-z)，须是原始坐标的一个纯旋转，镜像会把右手变成左手。
  const perm=[wide,thick,long],parity=(perm[0]+1)%3===perm[1]?1:-1;
  const sy=-sx*sz*parity*(marks.flip?-1:1);
  const out=new Float64Array(pos.length);
  for(let i=0;i<n;i++){
    out[3*i]=sx*(pos[3*i+wide]-mid);out[3*i+1]=sy*(pos[3*i+thick]-(lo[thick]+hi[thick])/2);
    out[3*i+2]=sz*(pos[3*i+long]-(sz>0?lo[long]:hi[long]));
  }
  // 腕横纹：从前臂最窄处往手掌走，宽度开始放开的位置。手长（腕横纹到中指尖）对到 marks.length。
  const bins=240,cut=b=>bounds(section(out,raw.idx,(b+.5)/bins*L));
  const w=Array.from({length:bins},(_,b)=>b<bins*.82?cut(b):null);
  let neck=0,best=1e9;
  for(let b=Math.floor(bins*.25);b<bins*.78;b++){const width=w[b][1]-w[b][0];if(width<best){best=width;neck=b;}}
  while(neck<bins*.78&&w[neck+1][1]-w[neck+1][0]<best*1.035)neck++;
  const crease=(neck+.5)/bins*L+(marks.crease||0)/marks.length*L,scale=marks.length/(L-crease);
  const centre=b=>[(w[b][0]+w[b][1])/2,(w[b][2]+w[b][3])/2];
  const far=Math.floor(bins*.06),c0=centre(neck),c1=centre(far),run=(neck-far)/bins*L;
  // 前臂轴线摆到 z 轴上：手腕和前臂骨都绕这根轴转，腕带也绕它缩放。
  const tilt=[(c0[0]-c1[0])/run,(c0[1]-c1[1])/run];
  for(let i=0;i<n;i++){
    const z=out[3*i+2]-crease;
    out[3*i]=(out[3*i]-c0[0]-tilt[0]*z)*scale;out[3*i+1]=(out[3*i+1]-c0[1]-tilt[1]*z)*scale;out[3*i+2]=z*scale;
  }
  return {pos:out,scale,axes:{wide,thick,long,sx,sy,sz}};
}

// 量标记：五个指尖、相邻两指之间的指蹼、每根手指的轴线和三个关节。全部在静止坐标（毫米）里。
// 关节按指长的解剖比例放，art/hands/<手型>.json 里可以逐项覆盖：
//   {"length":181,"crease":0,"flip":false,
//    "joints":[[掌指,近指间,远指间]…食中环小，从指尖往回、占「指尖到指蹼」长度的比例],
//    "thumb":[指间,掌指,腕掌],"nail":{…见 nails()}}
const RATIO={joints:[1.2,.64,.27],thumb:[.44,.98,1.74]};
function landmarks(pos,idx,w,near,marks){
  const P=v=>{const i=w.first[v]*3;return [pos[i],pos[i+1],pos[i+2]];};
  const count=w.first.length;
  // 指尖：离前臂的表面距离的局部极大。
  const arm=[];for(let v=0;v<count;v++)if(P(v)[2]<-40)arm.push(v);
  const from=geodesic(near,arm).dist,peaks=[];
  for(let v=0;v<count;v++){
    let top=from[v]>60;
    for(const u of near[v].keys())if(from[u]>from[v])top=false;
    if(top)peaks.push(v);
  }
  peaks.sort((a,b)=>from[b]-from[a]);
  // 手指侧面有两路波前相遇的假极大：真指尖在 12 毫米内没有更远的点。
  const tips=peaks.filter(v=>{
    const p=P(v);
    for(let u=0;u<count;u++)if(from[u]>from[v]&&len(sub(P(u),p))<12)return false;
    return true;
  });
  if(tips.length<5)throw Error('没找到五个指尖，只有 '+tips.length);
  tips.length=5;
  tips.sort((a,b)=>P(a)[0]-P(b)[0]);// 拇、食、中、环、小
  const fields=tips.map(t=>geodesic(near,[t]));
  // 指蹼：两个指尖之间的表面最短路上，离两指尖连线最远的那一点。
  function web(a,b){
    const A=P(tips[a]),B=P(tips[b]),dir=unit(sub(B,A));
    let v=tips[b],best=-1,at=v;
    while(v>=0){
      const q=sub(P(v),A),off=len(sub(q,mul(dir,dot(q,dir))));
      if(off>best){best=off;at=v;}
      v=fields[a].prev[v];
    }
    return at;
  }
  const webs=[0,1,2,3].map(i=>web(i,i+1));
  const digits=[];
  for(const f of [1,2,3,4,0]){
    const sides=[webs[f-1],webs[f]].filter(v=>v!==undefined&&!(f===1&&v===webs[0]));
    const d=fields[f].dist,reach=Math.min(...sides.map(v=>d[v]));
    // 自由段（指尖到指蹼的八成）的主轴。
    const own=[];for(let v=0;v<count;v++)if(d[v]<reach*.8)own.push(P(v));
    const c=mul(own.reduce(add,[0,0,0]),1/own.length);
    let dir=unit(sub(P(tips[f]),c));
    for(let pass=0;pass<12;pass++){
      let next=[0,0,0];
      for(const p of own){const q=sub(p,c);next=add(next,mul(q,dot(q,dir)));}
      dir=unit(next);
    }
    let far=-1e9;
    for(const p of own)far=Math.max(far,dot(sub(p,c),dir));
    const tip=add(c,mul(dir,far));
    const free=Math.max(...sides.map(v=>dot(sub(tip,P(v)),dir)));
    digits.push({tip,dir,free,webs:sides.map(P)});
  }
  const ratio={joints:marks.joints||[0,1,2,3].map(()=>RATIO.joints),thumb:marks.thumb||RATIO.thumb};
  digits.forEach((g,f)=>{
    const r=f<4?ratio.joints[f]:ratio.thumb.slice().reverse();
    g.joints=r.map(k=>sub(g.tip,mul(g.dir,k*g.free)));
  });
  // 掌指关节和拇指腕掌关节埋在手掌里：高度取该处掌厚的中点。腕掌关节在腕横纹前、桡侧，不在指骨的延长线上。
  const mid=(x,z,r)=>{
    let lo=1e9,hi=-1e9;
    for(let v=0;v<count;v++){const p=P(v);if(Math.hypot(p[0]-x,p[2]-z)<r){lo=Math.min(lo,p[1]);hi=Math.max(hi,p[1]);}}
    return (lo+hi)/2;
  };
  for(const g of digits.slice(0,4))g.joints[0][1]=mid(g.joints[0][0],g.joints[0][2],5);
  const base=marks.saddle||[-.72,.1],edge=bounds(section(pos,idx,base[1]*marks.length));
  const saddle=[-base[0]*edge[0],0,base[1]*marks.length];
  saddle[1]=mid(saddle[0],saddle[2],6);
  if(!marks.thumb)digits[4].joints[0]=saddle;
  return {digits,tips:tips.map(P)};
}

// 把向量 a 转到 b 的最短旋转（单位向量），返回作用在点上的函数。
function turn(a,b){
  const axis=cross(a,b),sn=len(axis),cs=dot(a,b);
  if(sn<1e-9)return p=>p;
  const k=unit(axis);
  return p=>add(add(mul(p,cs),mul(cross(k,p),sn)),mul(k,dot(k,p)*(1-cs)));
}
// 游戏骨架的静止姿态（现行动画按它调的）：四指几乎并拢、各自的偏角，拇指与手臂轴线成约 25°、略低于掌面。
// 拇指不能再收：模型的拇指是张开的，收过 25° 虎口的皮就在食指根下面挤出一道缝。手型标记的 rest 可改这个方向。
// 角度是手指轴线在掌面内偏离手臂轴线的度数，拇指是腕掌关节到指尖的方向。
const REST={yaw:[-3.6,-.8,2,5.9],thumb:[-40,-5,85]};
// 腕部弯折区和各关节的蒙皮过渡半径（毫米）。腕横纹两侧各 11 mm 弯折，表壳前缘留在刚性前臂上。
// web：离食指轴线多远（往拇指一侧，毫米）食指的权重收完、拇指的权重才开始。crease：掌指关节掌侧过渡带前移量。
const RIG={hinge:11,span:22,reach:[14,6.8],saddle:18,thumbCore:11,thumbEdge:25,web:[9,14,16,27],crease:9};

// 每个顶点归哪根手指、落在哪两节之间、过渡到远端那节的权重。两根骨一个混合值，是着色器 joint() 的全部自由度。
function bind(pos,w,near,L,marks){
  const n=pos.length/3,count=w.first.length;
  const P=i=>[pos[3*i],pos[3*i+1],pos[3*i+2]];
  const thumb=L.digits[4],chain=[thumb.joints[0],thumb.joints[1],thumb.joints[2],thumb.tip];
  // 四指的自由段：离指尖的表面距离小于到指蹼的距离，这些顶点不会被拇指或邻指认领。
  const free=L.digits.map(g=>{
    const tipVertex=nearest(pos,w,g.tip),d=geodesic(near,[tipVertex]).dist;
    const reach=Math.min(...g.webs.map(q=>d[nearest(pos,w,q)]));
    return {d,reach};
  });
  const out={digit:new Uint8Array(n),bone:new Uint8Array(n),blend:new Float32Array(n)};
  const segment=(p,a,b)=>{const ab=sub(b,a),t=sat(dot(sub(p,a),ab)/dot(ab,ab));return len(sub(p,add(a,mul(ab,t))));};
  for(let i=0;i<n;i++){
    const p=P(i),v=w.of[i];
    // 四指：掌面内离哪根轴线近就归谁；自由段直接按表面距离认。
    let f=0,best=1e9;
    for(let k=0;k<4;k++){
      const g=L.digits[k],q=sub(p,g.tip),off=sub(q,mul(g.dir,dot(q,g.dir))),d=Math.hypot(off[0],off[2]);
      if(d<best){best=d;f=k;}
    }
    let inFinger=-1;
    for(let k=0;k<4;k++)if(free[k].d[v]<free[k].reach*.97)inFinger=k;
    if(inFinger>=0)f=inFinger;
    const g=L.digits[f];
    let bone=0,blend=0;
    for(let j=0;j<3;j++){
      // 掌指关节的掌侧：折痕在指根（靠近指蹼），不在关节正下方，过渡带往指尖方向挪。
      const palmar=j?0:RIG.crease*smooth((g.joints[0][1]-p[1])/6);
      const q=smooth(.5+(dot(sub(p,g.joints[j]),g.dir)-palmar)/(2*RIG.reach[j?1:0]));
      if(q>0){bone=j;blend=q;}
    }
    // 食指朝拇指一侧：指根之外的皮不跟食指，留给虎口。虎口的皮每个顶点只能跟一根骨过渡，
    // 所以食指的地盘和拇指的地盘之间隔一条只跟手掌的带子，两边的权重不重叠。
    const index=L.digits[0],q0=sub(p,index.tip),off=sub(q0,mul(index.dir,dot(q0,index.dir)));
    const toThumb=-(off[0]*index.dir[2]-off[2]*index.dir[0])/Math.hypot(index.dir[0],index.dir[2]);
    if(f===0&&inFinger<0&&!bone)blend*=1-smooth((toThumb-RIG.web[0])/(RIG.web[1]-RIG.web[0]));
    // 拇指：离指骨折线近的整块跟着走，往掌心和虎口方向渐隐成手掌。
    const d=Math.min(segment(p,chain[0],chain[1]),segment(p,chain[1],chain[2]),segment(p,chain[2],chain[3]));
    const loose=free[4].d[v]<free[4].reach*.9;
    let claim=loose?1:1-smooth((d-RIG.thumbCore)/(RIG.thumbEdge-RIG.thumbCore));
    if(inFinger>=0)claim=0;
    else if(!loose)claim*=smooth((toThumb-RIG.web[2])/(RIG.web[3]-RIG.web[2]));
    let tb=0,tw=0;
    for(let j=0;j<3;j++){
      const q=smooth(.5+dot(sub(p,chain[j]),unit(sub(chain[j+1],chain[j])))/(2*(j?RIG.reach[1]:RIG.saddle)));
      if(q>0){tb=j;tw=q;}
    }
    const thumbPull=claim*(tb?1:tw),fingerPull=bone?1:blend;
    if(loose||(thumbPull>fingerPull&&thumbPull>0)){
      // 只部分认领的（虎口薄皮、大鱼际边缘）一律在手掌和拇指掌骨之间过渡，不跟指节：
      // 相邻顶点绑到不同指节，拇指一屈就裂。
      out.digit[i]=4;
      if(claim>=1){out.bone[i]=tb;out.blend[i]=tw;}
      else{out.bone[i]=0;out.blend[i]=tb?claim:tw*claim;}
    }else{out.digit[i]=f;out.bone[i]=bone;out.blend[i]=blend;}
  }
  // 指根（掌指、腕掌关节）的权重沿表面抹开：解析的过渡带在分指线和虎口处有硬边，一弯就是折痕。
  // 已经过了关节的顶点钉在 1。抹开后的这张权重既是运行时的混合值，也是 repose() 摆姿用的。
  out.root=[];
  for(let f=0;f<5;f++){
    let k=new Float64Array(count);
    const pinned=new Uint8Array(count);
    for(let i=0;i<n;i++)if(out.digit[i]===f){
      k[w.of[i]]=out.bone[i]?1:out.blend[i];
      if(out.bone[i])pinned[w.of[i]]=1;
    }
    for(let pass=0;pass<(f<4?16:30);pass++){
      const next=new Float64Array(count);
      for(let v=0;v<count;v++){
        if(pinned[v]){next[v]=1;continue;}
        let sum=0,weight=0;
        for(const [u,l] of near[v]){sum+=k[u]/l;weight+=1/l;}
        next[v]=.5*k[v]+.5*sum/weight;
      }
      k=next;
    }
    out.root.push(k);
  }
  for(let i=0;i<n;i++){
    const v=w.of[i],f=out.digit[i],own=out.root[f][v],thumb=out.root[4][v];
    if(f<4&&!out.bone[i]&&thumb>own+.02){out.digit[i]=4;out.blend[i]=thumb;}
    else if(!out.bone[i])out.blend[i]=own;
  }
  return out;
}
function nearest(pos,w,q){
  let best=1e9,at=0;
  for(let v=0;v<w.first.length;v++){
    const i=w.first[v]*3,d=(pos[i]-q[0])**2+(pos[i+1]-q[1])**2+(pos[i+2]-q[2])**2;
    if(d<best){best=d;at=v;}
  }
  return at;
}
// 用绑好的权重把手指从扫描姿态转到游戏的静止姿态，关节跟着转。之后的网格就是蒙皮的参考姿态。
function repose(pos,skin,L,w,near,marks){
  const n=pos.length/3,moves=[];
  L.digits.forEach((g,f)=>{
    const pivot=g.joints[0];
    let target;
    if(f<4){
      const a=REST.yaw[f]*Math.PI/180,flat=Math.hypot(g.dir[0],g.dir[2]);
      target=unit([Math.sin(a)*flat,g.dir[1],Math.cos(a)*flat]);
      moves.push({pivot,rot:turn(g.dir,target)});
    }else{
      target=unit(marks.rest||REST.thumb);
      moves.push({pivot,rot:turn(unit(sub(g.tip,pivot)),target)});
    }
  });
  for(let f=0;f<5;f++){
    const k=skin.root[f];
    const {pivot,rot}=moves[f];
    for(let i=0;i<n;i++){
      const a=k[w.of[i]];
      if(a<1e-4)continue;
      const p=[pos[3*i],pos[3*i+1],pos[3*i+2]],q=add(rot(sub(p,pivot)),pivot);
      for(let c=0;c<3;c++)pos[3*i+c]=p[c]+(q[c]-p[c])*a;
    }
  }
  // 拇指收拢后虎口的皮挤在一起：在半跟半不跟的那一带把网格松一松。
  const k=skin.root[4],mask=new Float64Array(k.length);
  for(let v=0;v<k.length;v++)mask[v]=Math.min(1,6*k[v]*(1-k[v]))*.6;
  relax(pos,w,near,mask,12);
  L.digits.forEach((g,f)=>{
    const {pivot,rot}=moves[f],go=p=>add(rot(sub(p,pivot)),pivot);
    g.joints=g.joints.map(go);g.tip=go(g.tip);g.dir=rot(g.dir);g.webs=g.webs.map(go);
  });
}
// 把手背掌骨一段的起伏抹平一些：生成的模型腱和骨刻得深，湿高光一打显得干瘦。
// [遍数, 强度]；只动朝上的面，从腕到指根渐入渐出，手指不动。
function soften(pos,idx,w,near,[passes,strength]){
  const normal=normals(pos,idx,w),mask=new Float64Array(w.first.length);
  for(let v=0;v<mask.length;v++){
    const i=w.first[v]*3,z=pos[i+2];
    mask[v]=strength*smooth((-normal[i+1]-.15)/.4)*smooth((z+10)/25)*(1-smooth((z-72)/18));
  }
  relax(pos,w,near,mask,passes);
}
// 拉普拉斯松弛：每个焊接顶点按 mask 的比例移向邻点的平均位置。
function relax(pos,w,near,mask,passes){
  for(let pass=0;pass<passes;pass++){
    const moved=new Float64Array(mask.length*3);
    for(let v=0;v<mask.length;v++){
      const i=w.first[v]*3;
      let weight=0;const c=[0,0,0];
      for(const u of near[v].keys()){const j=w.first[u]*3;for(let k=0;k<3;k++)c[k]+=pos[j+k];weight++;}
      for(let k=0;k<3;k++)moved[3*v+k]=pos[i+k]+(c[k]/weight-pos[i+k])*mask[v];
    }
    for(let i=0;i<pos.length/3;i++)for(let k=0;k<3;k++)pos[3*i+k]=moved[3*w.of[i]+k];
  }
}
// 按焊接后的位置算面积加权法线，接缝两侧同法线。
// 右臂静止姿态上的接触遮蔽，每个顶点 0..40 级。
function ambient(m,normal,indexCount,vertexCount){
  const count=m.pos.length/3,P=new Float32Array(count*3),N=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    P[3*i]=m.pos[3*i]*.001;P[3*i+1]=m.pos[3*i+1]*.001;P[3*i+2]=-m.pos[3*i+2]*.001;
    N[3*i]=normal[3*i];N[3*i+1]=normal[3*i+1];N[3*i+2]=-normal[3*i+2];
  }
  const text=require('./contact.cjs').occlude(P,N,m.idx,indexCount/3,vertexCount);
  return Array.from(text,c=>c.charCodeAt(0)-48);
}
function normals(pos,idx,w){
  const acc=new Float64Array(w.first.length*3),out=new Float32Array(pos.length);
  for(let t=0;t<idx.length;t+=3){
    const [a,b,c]=[idx[t]*3,idx[t+1]*3,idx[t+2]*3];
    const u=[pos[b]-pos[a],pos[b+1]-pos[a+1],pos[b+2]-pos[a+2]],v=[pos[c]-pos[a],pos[c+1]-pos[a+1],pos[c+2]-pos[a+2]],x=cross(u,v);
    for(const i of [idx[t],idx[t+1],idx[t+2]])for(let k=0;k<3;k++)acc[w.of[i]*3+k]+=x[k];
  }
  for(let i=0;i<pos.length/3;i++){
    const j=w.of[i]*3,l=Math.hypot(acc[j],acc[j+1],acc[j+2])||1;
    for(let k=0;k<3;k++)out[3*i+k]=acc[j+k]/l;
  }
  return out;
}

// 甲面坐标：across 横向 -1..1，t 从甲根 0 到游离缘 1。平面坐标随末节蒙皮，甲油的边界在片元里按它裁，
// 不依赖网格拓扑。root / end 是甲根、甲尖离指尖的距离（占末节长度），width 是甲宽占指宽的比例，
// shift 把甲面横向挪一点（占指宽）。art/hands/<手型>.json 的 nail 里可整体或逐指（食中环小拇）覆盖。
const NAIL={root:.62,end:.04,width:.74,shift:0,roll:0};
// 拇指自己的朝向：z 沿末节，y 朝甲面，x 是指间关节的屈曲轴。末节截面宽大于厚，
// 取垂直于轴线的主成分定宽度方向；甲面在桡背侧。四指的甲面朝手背，不用算。
function thumbFrame(pos,skin,L){
  const g=L.digits[4],a=unit(sub(g.tip,g.joints[2])),pts=[];
  for(let i=0;i<pos.length/3;i++){
    if(skin.digit[i]!==4||skin.bone[i]!==2||skin.blend[i]<.99)continue;
    const q=sub([pos[3*i],pos[3*i+1],pos[3*i+2]],g.joints[2]),t=dot(q,a);
    if(t<.25*len(sub(g.tip,g.joints[2])))continue;
    pts.push(sub(q,mul(a,t)));
  }
  const u=unit(cross([0,1,0],a)),v=cross(a,u);
  let cu=0,cv=0,suu=0,svv=0,suv=0;
  for(const p of pts){cu+=dot(p,u)/pts.length;cv+=dot(p,v)/pts.length;}
  for(const p of pts){const x=dot(p,u)-cu,y=dot(p,v)-cv;suu+=x*x;svv+=y*y;suv+=x*y;}
  const angle=.5*Math.atan2(2*suv,suu-svv);
  let wide=add(mul(u,Math.cos(angle)),mul(v,Math.sin(angle))),up=cross(a,wide);
  if(dot(up,[-.7,.7,0])<0){up=mul(up,-1);wide=mul(wide,-1);}
  return {x:cross(up,a),y:up,z:a};
}
// 旋转矩阵（三列为 x y z 轴）转四元数 [x,y,z,w]。
function quaternion(X,Y,Z){
  const m=[[X[0],Y[0],Z[0]],[X[1],Y[1],Z[1]],[X[2],Y[2],Z[2]]],t=m[0][0]+m[1][1]+m[2][2];
  let q;
  if(t>0){const s=2*Math.sqrt(t+1);q=[(m[2][1]-m[1][2])/s,(m[0][2]-m[2][0])/s,(m[1][0]-m[0][1])/s,s/4];}
  else{
    const i=m[0][0]>m[1][1]?(m[0][0]>m[2][2]?0:2):(m[1][1]>m[2][2]?1:2),j=(i+1)%3,k=(i+2)%3;
    const s=2*Math.sqrt(1+m[i][i]-m[j][j]-m[k][k]);
    q=[0,0,0,(m[k][j]-m[j][k])/s];q[i]=s/4;q[j]=(m[j][i]+m[i][j])/s;q[k]=(m[k][i]+m[i][k])/s;
  }
  return q;
}
// normal：静止坐标下朝外的顶点法线。背向甲面的那半圈把横向坐标推到甲板之外，甲油不会绕到指腹。
function nails(pos,skin,L,marks,normal,frame){
  const n=pos.length/3,out=new Float32Array(n*2),given=marks.nail||{};
  for(let i=0;i<n;i++)out[2*i+1]=-1;
  L.digits.forEach((g,f)=>{
    const opt=k=>{const v=given[k];return Array.isArray(v)?v[f]:v===undefined?NAIL[k]:v;};
    const a=f<4?g.dir:frame.z,last=len(sub(g.tip,g.joints[2]));
    const roll=opt('roll')*Math.PI/180;
    let side=f<4?unit(cross([0,1,0],a)):frame.x,up=cross(a,side);
    side=add(mul(side,Math.cos(roll)),mul(up,Math.sin(roll)));
    up=cross(a,side);
    let lo=1e9,hi=-1e9;
    const own=[];
    for(let i=0;i<n;i++){
      if(skin.digit[i]!==f||skin.bone[i]<1)continue;
      const q=sub([pos[3*i],pos[3*i+1],pos[3*i+2]],g.tip),along=dot(q,a),across=dot(q,side);
      own.push([i,along,across]);
      if(along>-.6*last&&along<-.25*last){lo=Math.min(lo,across);hi=Math.max(hi,across);}
    }
    const half=(hi-lo)/2,centre=(hi+lo)/2+opt('shift')*half,root=opt('root')*last,end=opt('end')*last;
    for(const [i,along,across] of own){
      const facing=normal[3*i]*up[0]+normal[3*i+1]*up[1]+normal[3*i+2]*up[2];
      const away=3*sat((.3-facing)/.3);
      out[2*i]=(across-centre)/(half*opt('width'))*(1+away);
      out[2*i+1]=(along+root)/(root-end)-away;
    }
    g.nail={half:half*opt('width'),length:root-end};
  });
  return out;
}

// 两个扫描截口距腕不同（女约 235、男约 211 毫米），肘尖对准同一关节。
// 每行是相对肘心的距离、横径和厚度系数。肘弯处加密截面，上臂渐宽。
const ELBOW=LOWER*1000;
const SLEEVE=[
  [-43,1,1],[-26,.98,.95],[-16,.955,.90],[-6,.973,.91],[0,1,.954],
  [8,.994,.962],[17,.959,.956],[31,.955,.977],[49,.979,1.026],
  [72,1.019,1.13],[110,1.077,1.22],[154,1.119,1.27],[213,1.1,1.21],
  [266,1.20,1.28],[305,1.24,1.27],[344,.45,.48]
];
function sleeve(m,w){
  const count=new Map();
  for(let t=0;t<m.idx.length;t+=3)for(let e=0;e<3;e++){
    const a=w.of[m.idx[t+e]],b=w.of[m.idx[t+(e+1)%3]],key=a<b?a+':'+b:b+':'+a;
    count.set(key,(count.get(key)||0)+1);
  }
  // 边界边按所在三角形的走向串成一圈。
  // 只认最靠后的那一圈：甲沟里偶尔有生成器留下的零碎破边，不是截口。
  let end=1e9;
  for(let i=2;i<m.pos.length;i+=3)end=Math.min(end,m.pos[i]);
  const next=new Map();
  for(let t=0;t<m.idx.length;t+=3)for(let e=0;e<3;e++){
    const i=m.idx[t+e],j=m.idx[t+(e+1)%3],a=w.of[i],b=w.of[j];
    if(count.get(a<b?a+':'+b:b+':'+a)===1&&m.pos[3*i+2]<end+8&&m.pos[3*j+2]<end+8)next.set(a,[b,i,j]);
  }
  const loop=[];
  let v=next.keys().next().value;
  for(let guard=0;guard<=next.size;guard++){
    const step=next.get(v);
    if(!step)throw Error('前臂截口不是一圈闭合的边');
    loop.push(step[1]);v=step[0];
    if(v===w.of[loop[0]])break;
  }
  if(loop.length!==next.size)throw Error('前臂截口不止一圈');
  const c=[0,0,0];
  for(const i of loop)for(let k=0;k<3;k++)c[k]+=m.pos[3*i+k]/loop.length;
  let ring=loop;
  for(const [d,sx,sy] of SLEEVE){
    if(ELBOW+d<-c[2]+3)continue;
    const made=[];
    for(const i of loop){
      made.push(m.pos.length/3);
      m.pos.push(c[0]+(m.pos[3*i]-c[0])*sx,c[1]+(m.pos[3*i+1]-c[1])*sy,-ELBOW-d);
      m.uv.push(m.uv[2*i],m.uv[2*i+1]);m.tone.push(0);
    }
    for(let j=0;j<loop.length;j++){
      const a=ring[j],b=ring[(j+1)%loop.length],a2=made[j],b2=made[(j+1)%loop.length];
      m.idx.push(b,a,a2,b,a2,b2);
    }
    ring=made;
  }
  return loop;
}

// 腕带（只在左臂，接在网格尾部）：带身、手背一侧的扣、压边。造型和离皮肤的间隙见 art/handtypes.cjs，套到这只手腕的实际截面上。
function band(m,curve,wear){
  const SEG=32,fit=new Map();
  // 手腕在 z 处的轮廓：32 个方向上离轴线的距离，取低阶傅里叶拟合，带子才是顺滑的一圈而不是跟着腱和骨起伏。
  function outline(z){
    const key=Math.round(z*4);
    if(fit.has(key))return fit.get(key);
    const pts=section(m.pos,m.skinIndex,z),bins=new Float64Array(72);
    for(const [x,y] of pts){const b=Math.floor((Math.atan2(y,x)/(2*Math.PI)+1)*72)%72;bins[b]=Math.max(bins[b],Math.hypot(x,y));}
    for(let b=0;b<72;b++)if(!bins[b])bins[b]=Math.max(bins[(b+71)%72],bins[(b+1)%72]);
    const c=[];
    for(let h=0;h<=3;h++){
      let re=0,im=0;
      for(let b=0;b<72;b++){const th=(b+.5)/72*2*Math.PI;re+=bins[b]*Math.cos(h*th);im+=bins[b]*Math.sin(h*th);}
      c.push([re/72*(h?2:1),im/72*(h?2:1)]);
    }
    const f=th=>{
      let r=0;for(let h=0;h<=3;h++)r+=c[h][0]*Math.cos(h*th)+c[h][1]*Math.sin(h*th);
      const b=Math.floor((th/(2*Math.PI)+1)*72)%72;
      return Math.max(r,bins[b],bins[(b+1)%72],bins[(b+71)%72]);
    };
    fit.set(key,f);return f;
  }
  function loft(rows,slices,segs,kind,top){
    const start=m.pos.length/3;
    for(let i=0;i<=slices;i++){
      const z=rows[0][0]+(rows[rows.length-1][0]-rows[0][0])*i/slices;
      const [cx,cy,rx,ry]=curve(rows,z),skin=curve(wear.arm,z),r=outline(z);
      for(let j=0;j<segs;j++){
        const th=j*2*Math.PI/segs,cos=Math.cos(th),sin=Math.sin(th);
        let x,y;
        if(top){x=cx+rx*cos;y=cy-skin[3]+r(Math.PI/2)+ry*sin;}
        else{
          const gap=(rx-skin[2])*cos*cos+(ry-skin[3])*sin*sin,R=r(th)+gap;
          x=R*cos;y=R*sin;
        }
        m.pos.push(x,y,z);m.uv.push(0,0);m.tone.push(1);m.kind.push(kind);
        const k=start+i*segs+j,l=start+i*segs+(j+1)%segs;
        if(i>0)m.idx.push(k-segs,k,l-segs,k,l,l-segs);
      }
    }
  }
  const {strap,clasp,trim}=wear.band;
  loft(strap,12,SEG,17);loft(clasp,8,8,25,true);loft(trim,4,SEG,18);
}

// 整条管线。返回静止坐标下的右臂（位置毫米、法线、各属性）加尾部的腕带，关节，以及底色贴图原始字节。
// 进程内按手型缓存：pack.hands() 与 art/gear.cjs 的 handOf() 共用同一份结果，避免重复减面和 96 射线 AO 烘焙。
const builtHands=new Map();
function build(type){
  if(!builtHands.has(type)){
    const task=buildHand(type).catch(err=>{builtHands.delete(type);throw err;});
    builtHands.set(type,task);
  }
  return builtHands.get(type);
}
async function buildHand(type){
  const dir=path.join(__dirname,'hands'),file=path.join(dir,type+'.json');
  const marks={length:181,...(fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{})};
  const raw=readGlb(path.join(dir,type+'.glb'));
  // 补洞会改动简化结果和量到的关节（拇指朝向差 1°–2°），只给手型标记里点名 repair 的手做；女手按未补洞的网格校准过。
  if(marks.repair)raw.idx=repair(raw.pos,raw.idx);
  const {curve}=require('../src/stroke.js'),wear=require('./handtypes.cjs');
  const frame=canonical(raw,marks);
  // 前臂收细：腕横纹处不动，往肘部渐收到 1-slim。
  if(marks.slim)for(let i=0;i<frame.pos.length;i+=3){
    const k=1-marks.slim*smooth(-frame.pos[i+2]/160);
    frame.pos[i]*=k;frame.pos[i+1]*=k;
  }
  // 减到目标三角数。贴图接缝由简化器按同位顶点识别，只沿接缝收边。
  const {MeshoptSimplifier:opt}=await import('meshoptimizer/simplifier');
  await opt.ready;
  const target=marks.triangles||22400;
  let idx=raw.idx;
  if(idx.length/3>target)
    [idx]=opt.simplifyWithAttributes(idx,Float32Array.from(frame.pos),3,raw.uv,2,[.5,.5],null,target*3,.02,['LockBorder']);
  const map=new Int32Array(raw.pos.length/3).fill(-1),m={pos:[],uv:[],tone:[],kind:[],idx:[]};
  for(const i of idx){
    if(map[i]<0){map[i]=m.pos.length/3;m.pos.push(frame.pos[3*i],frame.pos[3*i+1],frame.pos[3*i+2]);m.uv.push(raw.uv[2*i],raw.uv[2*i+1]);m.tone.push(1);}
    m.idx.push(map[i]);
  }
  let w=weld(m.pos);
  const near=graph(m.pos,m.idx,w);
  const L=landmarks(m.pos,m.idx,w,near,marks);
  const scan={digits:L.digits.map(g=>({tip:g.tip.slice(),dir:g.dir.slice(),joints:g.joints.map(j=>j.slice())}))};
  const skin=bind(m.pos,w,near,L,marks);
  if(marks.soften)soften(m.pos,m.idx,w,near,marks.soften);
  const posed=Float64Array.from(m.pos);
  repose(m.pos,skin,L,w,near,marks);
  // 摆姿把虎口一圈的三角形拉伸或压缩了多少（面积比的 5%、95% 分位和极值），贴图跟着变形。
  const area=(p,t)=>{const [a,b,c]=[0,1,2].map(e=>[0,1,2].map(k=>p[3*m.idx[t+e]+k]));return len(cross(sub(b,a),sub(c,a)));};
  const ratios=[];
  for(let t=0;t<m.idx.length;t+=3){
    const k=[0,1,2].map(e=>skin.root[4][w.of[m.idx[t+e]]]);
    if(Math.max(...k)>.02&&Math.min(...k)<.98&&area(posed,t)>.01)ratios.push(area(m.pos,t)/area(posed,t));
  }
  ratios.sort((a,b)=>a-b);
  const stretch=[0,.05,.95,1].map(q=>Math.round(ratios[Math.min(ratios.length-1,Math.floor(q*ratios.length))]*100)/100);
  const tf=thumbFrame(m.pos,skin,L);
  const early=normals(m.pos,m.idx,w);
  for(let i=0;i<early.length;i++)early[i]=-early[i];
  const chart=nails(m.pos,skin,L,marks,early,tf);
  // 下发给骨架的拇指朝向：掌指、指间两个关节按拇指自己的轴屈曲，轴线取掌指关节到指尖。
  const tz=unit(sub(L.digits[4].tip,L.digits[4].joints[1])),tx=unit(cross(tf.y,tz));
  const thumb=quaternion(tx,cross(tz,tx),tz).map(v=>Math.round(v*1e5)/1e5);
  const bare=m.pos.length/3;
  const cuff=sleeve(m,w);
  // 扫描截口前沿近似直锥。保留表带区，在前臂近端补出桡侧肌腹，
  // 再收向肘窝。此时已完成手指定位，不影响扫描标记和贴图接缝。
  for(let i=0;i<m.pos.length;i+=3){
    const d=-m.pos[i+2];
    if(d<=80||d>=ELBOW)continue;
    const belly=smooth((d-80)/95)*smooth((ELBOW-d)/75);
    const radial=smooth((20-m.pos[i])/56);
    m.pos[i]*=1+belly*(.055+.066*radial);
    m.pos[i+1]*=1+belly*(.09+.034*radial);
  }
  // 截口附近的贴图带着生成时的白边：提前 45 毫米渐变到均色，均色取再往前一段的皮肤。
  const end=m.pos[3*cuff[0]+2],sample=[];
  for(let i=0;i<bare;i++){
    const z=m.pos[3*i+2];
    if(z<end+46)m.tone[i]=smooth((z-end-6)/40);
    else if(z<end+95)sample.push(i);
  }
  // 四指指蹼最深处贴图上有一道生成时烘进去的红褶，褶底三毫米内换成均色。
  for(const q of [...L.digits[1].webs,L.digits[2].webs[1]])for(let i=0;i<bare;i++){
    const d=len(sub([m.pos[3*i],m.pos[3*i+1],m.pos[3*i+2]],q));
    if(d<6)m.tone[i]=Math.min(m.tone[i],smooth((d-2)/4));
  }
  m.skinIndex=m.idx.slice();
  const plainIndexCount=m.idx.length,plainVertexCount=m.pos.length/3;
  for(let i=0;i<plainVertexCount;i++)m.kind.push(15);
  band(m,curve,wear);
  const count=m.pos.length/3;
  w=weld(m.pos);
  const normal=normals(m.pos,m.idx,w);
  // 原始三角形在游戏坐标 (x,y,-z) 里朝外，静止坐标把 z 反了过来，叉积要取反。
  for(let i=0;i<normal.length;i++)normal[i]=-normal[i];
  let top=0;for(let i=0;i<plainVertexCount;i++)if(m.pos[3*i+1]>m.pos[3*top+1])top=i;
  if(normal[3*top+1]<=0)throw Error('法线朝里：检查 '+type+'.glb 的面朝向');
  // 接触遮蔽：art/contact.cjs 的射线烘焙，在右臂静止姿态上做。
  const shade=String.fromCharCode(...ambient(m,normal,plainIndexCount,plainVertexCount).map(v=>v+48));
  return {type,marks,m,skin,chart,normal,L,scan,bare,stretch,thumb,thumbFrame:tf,cuff:sample,plainIndexCount,plainVertexCount,count,shade,
    image:raw.image,mime:raw.mime,frame};
}

// 打成游戏吃的左臂属性表（src/swimmer.js 按 side 镜像出右臂）：
//   position 米，(x,y,-z)，静止平面坐标和高度由顶点着色器从这里还原；kind 15 皮肤、17/18/25 腕带；
//   bakeUV 手背度（带左右手符号）、接触遮蔽；anatomy 甲面横向、甲面纵向、贴图权重（袖筒渐变到均色）；
//   rig 两根骨和混合值；atlas 底色贴图坐标。
function emit(b){
  const {m,skin,chart,normal,count,plainVertexCount,bare,L}=b,side=-1;
  const position=new Float32Array(count*3),norm=new Float32Array(count*3),kind=new Float32Array(count);
  const bakeUV=new Float32Array(count*2),anatomy=new Float32Array(count*3),rig=new Float32Array(count*3),atlas=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    const x=m.pos[3*i],y=m.pos[3*i+1],z=m.pos[3*i+2];
    position.set([x*side*.001,y*.001,-z*.001],3*i);norm.set([normal[3*i]*side,normal[3*i+1],-normal[3*i+2]],3*i);
    kind[i]=m.kind[i];atlas.set([m.uv[2*i],m.uv[2*i+1]],2*i);
    const plain=i<plainVertexCount;
    bakeUV.set([side*(.1+smooth(.5+.749*normal[3*i+1])),plain?(b.shade.charCodeAt(i)-48)/64:0],2*i);
    anatomy.set(i<bare?[chart[2*i],chart[2*i+1],m.tone[i]]:[0,-1,m.tone[i]],3*i);
    // 一根刚性前臂骨，两端分别向掌根、上臂过渡。腕带和腕饰始终同骨。
    const wrist=sat((RIG.hinge-z)/RIG.span);
    if(!wrist){
      const base=33+4*skin.digit[i]+skin.bone[i];
      rig.set([base,base+1,skin.blend[i]],3*i);
    }else if(wrist<1){
      const at=wrist*WRIST,j=Math.floor(at);
      rig.set([j,j+1===WRIST?FOREARM:j+1,at-j],3*i);
    }else{
      const at=smooth((72-ELBOW-z)/144)*(FOREARM-WRIST),j=Math.floor(at);
      rig.set([j?WRIST+j-1:FOREARM,WRIST+j,at-j],3*i);
    }
  }
  const index=Uint32Array.from(m.idx);
  for(let i=0;i<index.length;i+=3){const a=index[i];index[i]=index[i+1];index[i+1]=a;}
  const limits=L.digits.map(g=>g.joints.map(j=>j.map(v=>v*.001)));
  return {attributes:{position,normal:norm,kind,anatomy,bakeUV,rig,atlas},index,limits,thumb:b.thumb,
    plainIndexCount:b.plainIndexCount,plainVertexCount:b.plainVertexCount};
}
module.exports={inspect,build,emit,band,nails,sleeve,NAIL,bind,repose,normals,nearest,REST,RIG,landmarks,section,bounds,readGlb,weld,repair,graph,geodesic,canonical,vec:{sub,add,mul,dot,cross,len,unit,sat,smooth}};

// 检查图的内容，给 tools/scan-view.cjs：分指与权重、甲面、关节，各画手背和手心。
async function inspect(type){
  const b=await build(type),{m,skin,chart,normal,L,bare}=b;
  const hue=[[1,.35,.3],[.95,.8,.2],[.3,.85,.4],[.25,.6,1],[.8,.4,.95]];
  const light=i=>.35+.65*Math.abs(normal[3*i+1]);
  const owner=i=>{
    if(i>=bare)return [.5,.5,.5].map(c=>c*light(i));
    const k=skin.bone[i]?1:skin.blend[i],c=hue[skin.digit[i]],step=1-.22*skin.bone[i];
    return c.map(x=>(.82+(x*step-.82)*k)*light(i));
  };
  // 甲面坐标逐像素裁，与着色器里的边界同一条式子（src/materials.js 的 border）。
  const plate=i=>[i<bare?chart[2*i]:0,i<bare?chart[2*i+1]:-1,light(i)*(normal[3*i+1]>.1?1:-1)];
  const paint=([x,t,l])=>{
    const border=Math.min(1-Math.abs(x),(t-.2*x*x)*2.5,(1-.24*x*x-t)*2.5),on=l>0&&border>.04?.55:0,shade=Math.abs(l);
    return [.8+.2*on,.8-.8*on,.8-.7*on].map(c=>c*shade);
  };
  const marks=[];
  for(const g of L.digits){marks.push([g.tip,[255,0,0]]);for(const j of g.joints)marks.push([j,[0,90,255]]);}
  // 取景框按女手（手长 181）定，别的手长等比放大。
  const mesh={pos:m.pos,idx:m.idx},k=b.marks.length/181,box=a=>a.map(v=>v*k);
  return [['rig-back',mesh,owner,1,marks,box([-75,-60,60,190])],['rig-palm',mesh,owner,-1,marks,box([-60,-60,75,190])],
    ['nail-back',mesh,plate,1,[],box([-62,95,48,185]),16,paint]];
}
if(require.main===module)build(process.argv[2]||'female').then(b=>{
  const r=a=>a.map(x=>+x.toFixed(1));
  console.log('虎口三角形摆姿前后面积比（最小、5%、95%、最大）',b.stretch.join(' '));
  console.log('缩放',b.frame.scale.toFixed(1),'毫米/单位；三角形',b.m.idx.length/3,'（裸手',b.plainIndexCount/3,'），顶点',b.count);
  b.L.digits.forEach((g,f)=>console.log('食中环小拇'[f],'指尖',r(g.tip),'关节',g.joints.map(r).join(' | '),'甲',r([g.nail.half*2,g.nail.length])));
});
