#!/usr/bin/env node
// 扫描手的检查图：node tools/scan-view.cjs female [输出目录]
// 把 art/scan.cjs 量出的关节、分指和权重、甲面画成正交图（PPM，经 magick 转 PNG），
// 第三个参数给手型名（rest open splay curl fist，逗号分隔）则改出蒙皮检查图，
// 换新模型或调 art/hands/<手型>.json 时先看这两张图再进游戏。只依赖 ImageMagick 的 magick。
'use strict';
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
process.chdir(path.join(__dirname,'..'));
const S=require('../art/scan.cjs');
const type=process.argv[2]||'female',out=process.argv[3]||'out/scan-view';
fs.mkdirSync(out,{recursive:true});
// colour(i) 给每个顶点三个数，三角形内线性插值；有 post 时插值结果先过 post 再当颜色（逐像素判定，如甲面边界）。
function draw(name,m,colour,up,marks=[],box=[-70,-30,95,190],px=6,post=null){
  const W=Math.round((box[2]-box[0])*px),H=Math.round((box[3]-box[1])*px);
  const rgb=Buffer.alloc(W*H*3,24),depth=new Float32Array(W*H).fill(-1e9);
  const X=x=>((up>0?x:-x)-box[0])*px,Y=z=>(box[3]-z)*px;
  const {pos,idx}=m;
  for(let t=0;t<idx.length;t+=3){
    const v=[0,1,2].map(e=>idx[t+e]),p=v.map(i=>[X(pos[3*i]),Y(pos[3*i+2]),pos[3*i+1]*up]);
    const area=(p[1][0]-p[0][0])*(p[2][1]-p[0][1])-(p[2][0]-p[0][0])*(p[1][1]-p[0][1]);
    if(Math.abs(area)<1e-9)continue;
    const c=v.map(i=>colour(i));
    const x0=Math.max(0,Math.floor(Math.min(p[0][0],p[1][0],p[2][0]))),x1=Math.min(W-1,Math.ceil(Math.max(p[0][0],p[1][0],p[2][0])));
    const y0=Math.max(0,Math.floor(Math.min(p[0][1],p[1][1],p[2][1]))),y1=Math.min(H-1,Math.ceil(Math.max(p[0][1],p[1][1],p[2][1])));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const a=((p[1][0]-x)*(p[2][1]-y)-(p[2][0]-x)*(p[1][1]-y))/area,b=((p[2][0]-x)*(p[0][1]-y)-(p[0][0]-x)*(p[2][1]-y))/area,g=1-a-b;
      if(a<0||b<0||g<0)continue;
      const d=a*p[0][2]+b*p[1][2]+g*p[2][2];
      if(d<depth[y*W+x])continue;
      depth[y*W+x]=d;
      let value=[0,1,2].map(k=>a*c[0][k]+b*c[1][k]+g*c[2][k]);
      if(post)value=post(value);
      for(let k=0;k<3;k++)rgb[(y*W+x)*3+k]=Math.max(0,Math.min(255,255*value[k]));
    }
  }
  for(const [q,col,r=3] of marks){
    const cx=Math.round(X(q[0])),cy=Math.round(Y(q[2]));
    for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
      if(x*x+y*y>r*r||cx+x<0||cx+x>=W||cy+y<0||cy+y>=H)continue;
      for(let k=0;k<3;k++)rgb[((cy+y)*W+cx+x)*3+k]=col[k];
    }
  }
  const ppm=path.join(out,name+'.ppm');
  fs.writeFileSync(ppm,Buffer.concat([Buffer.from('P6\n'+W+' '+H+'\n255\n'),rgb]));
  execFileSync('magick',[ppm,path.join(out,name+'.png')]);fs.rmSync(ppm);
}
// 蒙皮检查：用游戏的骨架（src/swimmer.js）在 CPU 上把右手摆成几个极限手型，画手背、手心和拇指侧三面。
// 没有水和光照干扰，几秒出图，调权重先看这里，再进游戏用 tools/closeup.cjs 的 --moment fist 等复核。
const SHAPES={
  rest:{flex:[0,0,0],fan:0,thumb:[0,0,0,0,0]},
  open:{flex:[.05,.08,.05],fan:1,thumb:[.1,.1,.1,.4,.1]},
  splay:{flex:[-.1,0,0],fan:1.4,thumb:[0,0,0,.55,0]},
  curl:{flex:[.7,.95,.65],fan:.3,thumb:[.3,.35,.45,.1,.3]},
  fist:{flex:[1.45,1.7,1.25],fan:0,thumb:[.45,.6,.85,-.12,.5]},
  // 同一只拳，拇指换一组尽量往指背上扣的角度。
  wrap:{flex:[1.45,1.7,1.25],fan:0,thumb:[.6,.7,.9,.1,1.2]}
};
function posed(built,emitted,shape){
  const vm=require('vm'),T=vm.runInNewContext(fs.readFileSync('libs/three.js','utf8')+';PoolThree');
  const attributes=Object.entries(emitted.attributes).map(([key,values])=>[key,values,values.length/emitted.attributes.kind.length]);
  attributes.push(['index',emitted.index,1]);
  // 手型的动画修饰（style）不带：这里要看关节角度的原值。
  const source={attributes,limits:emitted.limits,thumb:emitted.thumb,plainIndexCount:emitted.plainIndexCount,plainVertexCount:emitted.plainVertexCount};
  const rigs=[];
  const swimmer=require('../src/swimmer.js').makeSwimmer(T,(geometry,palette)=>{rigs.push({geometry,palette});return new T.Mesh(geometry);},source);
  const fan=[.094,.016,-.067,-.167],arms=[-1,1].map(side=>{
    const bones=new Float32Array(25);
    for(let f=0;f<4;f++){
      for(let j=0;j<3;j++)bones[5*f+j]=shape.flex[j]*(1+.04*f);
      bones[5*f+3]=side*fan[f]*shape.fan;
    }
    for(let j=0;j<5;j++)bones[20+j]=shape.thumb[j]*(j>2?side:1);
    return {side,phase:.5,bones,pose:[0,0,.4,0,0,0,0,0,.1]};
  });
  swimmer.update({arms,x:0,y:0,z:0,streamline:0,somersault:0,body:0,twist:0});
  const {geometry,palette}=rigs[1],P=geometry.attributes.position.array,R=geometry.attributes.rig.array,n=P.length/3;
  const pos=new Float64Array(n*3);
  for(let i=0;i<n;i++){
    const a=palette[R[3*i]].elements,b=palette[R[3*i+1]].elements,w=R[3*i+2],m=new Float64Array(16);
    for(let k=0;k<16;k++)m[k]=a[k]+(b[k]-a[k])*w;
    const x=P[3*i],y=P[3*i+1],z=P[3*i+2];
    pos[3*i]=(m[0]*x+m[4]*y+m[8]*z+m[12])*1000;pos[3*i+1]=(m[1]*x+m[5]*y+m[9]*z+m[13])*1000;pos[3*i+2]=-(m[2]*x+m[6]*y+m[10]*z+m[14])*1000-400;
  }
  // 右手的三角形走向与静止坐标相反（swimmer.js 已翻回朝外）。
  const idx=Array.from(geometry.index.array);
  return {pos,idx};
}
function shaded(m,turn){
  const n=m.pos.length/3,pos=new Float64Array(m.pos.length),normal=new Float64Array(m.pos.length);
  const c=Math.cos(turn),s=Math.sin(turn);
  for(let i=0;i<n;i++){pos[3*i]=m.pos[3*i]*c-m.pos[3*i+1]*s;pos[3*i+1]=m.pos[3*i]*s+m.pos[3*i+1]*c;pos[3*i+2]=m.pos[3*i+2];}
  // 按位置焊接后算法线，接缝不留黑线。
  const ids=new Map(),of=new Uint32Array(n);
  for(let i=0;i<n;i++){const key=Math.round(m.pos[3*i]*50)+','+Math.round(m.pos[3*i+1]*50)+','+Math.round(m.pos[3*i+2]*50);if(!ids.has(key))ids.set(key,ids.size);of[i]=ids.get(key);}
  const acc=new Float64Array(ids.size*3);
  for(let t=0;t<m.idx.length;t+=3){
    const [a,b,d]=[m.idx[t]*3,m.idx[t+1]*3,m.idx[t+2]*3];
    const u=[pos[b]-pos[a],pos[b+1]-pos[a+1],pos[b+2]-pos[a+2]],v=[pos[d]-pos[a],pos[d+1]-pos[a+1],pos[d+2]-pos[a+2]];
    const x=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    for(const i of [m.idx[t],m.idx[t+1],m.idx[t+2]])for(let k=0;k<3;k++)acc[of[i]*3+k]+=x[k];
  }
  const light=[.35,.8,.45];
  const colour=i=>{
    const j=of[i]*3,l=Math.hypot(acc[j],acc[j+1],acc[j+2])||1;
    return k=>{const d=k*(acc[j]*light[0]+acc[j+1]*light[1]+acc[j+2]*light[2])/l,v=.2+.75*Math.max(0,d)+.12*Math.max(0,-d);return [v,v*.93,v*.88];};
  };
  return {pos,colour};
}
async function poses(type,names){
  const built=await S.build(type),emitted=S.emit(built);
  for(const name of names){
    const m=posed(built,emitted,SHAPES[name]),box=[-75,-45,75,190].map(v=>v*built.marks.length/181);
    for(const [view,turn,up] of [['back',0,1],['palm',0,-1],['thumb',-Math.PI/2,1],['little',Math.PI/2,1]]){
      const g=shaded(m,turn);
      // 静止坐标的叉积朝里：朝上看时取反。
      draw('pose-'+name+'-'+view,{pos:g.pos,idx:m.idx},i=>g.colour(i)(-up),up,[],box,5);
    }
    if(process.env.OBLIQUE){
      // 斜着看手心：绕手臂轴转 ±40°，拇指根与掌心之间有没有缝一眼可见。
      const views=[['a',-.7],['b',.7]].map(([tag,turn])=>{const g=shaded(m,turn);draw('oblique-'+name+'-'+tag,{pos:g.pos,idx:m.idx},i=>g.colour(i)(1),-1,[],[-70,10,80,140],9);return path.join(out,'oblique-'+name+'-'+tag+'.png');});
      execFileSync('magick',[...views,'+append',path.join(out,'oblique-'+name+'.png')]);
    }
    if(process.env.ZOOM){const g=shaded(m,0);draw('zoom-'+name+'-palm',{pos:g.pos,idx:m.idx},i=>g.colour(i)(1),-1,[],[-60,-10,75,150],11);draw('zoom-'+name+'-back',{pos:g.pos,idx:m.idx},i=>g.colour(i)(-1),1,[],[-75,-10,60,150],11);}
    execFileSync('magick',[...['back','palm','thumb','little'].map(v=>path.join(out,'pose-'+name+'-'+v+'.png')),'+append',path.join(out,'pose-'+name+'.png')]);
    for(const v of ['back','palm','thumb','little'])fs.rmSync(path.join(out,'pose-'+name+'-'+v+'.png'));
  }
}
module.exports={draw,shaded,posed,SHAPES};
if(require.main===module&&process.argv[4]){
  // node tools/scan-view.cjs female <输出目录> fist,splay,…  只出蒙皮检查图
  poses(type,process.argv[4].split(',')).then(()=>console.log('蒙皮检查图在',path.resolve(out)));
}else if(require.main===module){
  S.inspect(type).then(view=>{
    for(const [name,m,colour,up,marks,box,px,post] of view)draw(name,m,colour,up,marks,box,px,post);
    console.log('检查图在',path.resolve(out));
  });
}
