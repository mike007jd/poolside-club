#!/usr/bin/env node
// 逐张找贴图肉眼看不出差别的最低 WebP 质量，写进 tools/texture-quality.json，构建时 pack.cjs 照表编码。
// 参照图是同一尺寸的无损缩放结果，用 8×8 窗口的结构相似度（SSIM）衡量失真：
//   颜色图比亮度和两路色度（带透明的先预乘透明度，透明处的颜色不算），
//   数据图只比着色器读的通道（R8 只比 R，RG8 比 R、G，法线/遮蔽图逐通道比）。
// 规则：失真（1−SSIM，平均值和最差 1% 窗口都算）不超过现在发行质量的 1.5 倍，取满足的最低质量。
// SSIM 看不出平滑渐变上的色块和条纹，所以质量最低到 70；手、皮肤和墙面烘焙光照最显眼，最低到 75。
// 细节密的图（岩石、树皮）本身失真大但更难看出来，平滑的图（墙面、光照）几乎不让降，和人眼的遮蔽效应一致。
// 原尺寸下发的 webp 母版已经有损，只在和母版几乎一样（平均 SSIM ≥0.985）且小一成以上时才重编码。
// 质量只降不升。用法：node tools/squeeze.cjs [--report] [--sweep] [key ...]（需要 cwebp/dwebp）
const fs=require('fs'),os=require('os'),path=require('path');
const {execFile}=require('child_process');
const pack=require('./pack.cjs');

const ROOT=path.join(__dirname,'..');
process.chdir(ROOT);
const TABLE=path.join(__dirname,'texture-quality.json');
const args=process.argv.slice(2),report=args.includes('--report'),sweep=args.includes('--sweep');
const only=args.filter(a=>!a.startsWith('--'));
const work=fs.mkdtempSync(path.join(os.tmpdir(),'squeeze-'));

// Channels the shaders read. R8: one channel uploaded; RG8: two; RGB data: luminance×AO and normal XY.
const R8=new Set(['summits','seafan','whale','light_sunset','light_baths','light_station','light_aurora','light_canyon','light_reef']);
const RG8=new Set(['spruce','finish','light_rain']);
const DATA=new Set(['strata','gneiss','mineral','headstone','wave','pores']);
// Lightmap charts keep 1-texel gutters at native size; the skies keep their deliberately high quality.
const SKIP=new Set(['bay','grove','light_sunset','light_baths','light_station','light_aurora','light_canyon','light_reef','light_rain']);
// Distortion allowed relative to today's encode (1−SSIM ratio), plus a little slack near SSIM 1.
const RATIO={luma:1.5,data:1.5,chroma:1.5},SLACK={mean:.003,low:.01};
const floorQ=key=>/^hand-|^dermis$|^loggia$|^court$|^vault$/.test(key)?75:70;
// Re-encoding an already lossy master that ships at its own size: absolute floor against its decode.
const FLOOR={luma:{mean:.985,low:.93},chroma:{mean:.975,low:.9},data:{mean:.985,low:.93}};
// cwebp's near_lossless only changes every 20 levels (one more bit of quantisation each step).
const nearLevels=base=>[80,60,40,20,0].filter(l=>Math.floor(l/20)<Math.floor(base/20));

function run(cmd,argv){
  return new Promise((resolve,reject)=>execFile(cmd,argv,{maxBuffer:1<<28},(err,stdout)=>err?reject(err):resolve(stdout)));
}
let active=0;const queue=[];
function limit(fn){
  return new Promise((resolve,reject)=>{
    const go=()=>{active++;fn().then(resolve,reject).finally(()=>{active--;if(queue.length)queue.shift()();});};
    active<os.cpus().length?go():queue.push(go);
  });
}
async function decode(file){
  const pam=file+'.pam';
  await limit(()=>run('dwebp',['-quiet','-pam',file,'-o',pam]));
  const buf=fs.readFileSync(pam);fs.rmSync(pam);
  const end=buf.indexOf('ENDHDR\n')+7,head=buf.subarray(0,end).toString();
  const w=+/WIDTH (\d+)/.exec(head)[1],h=+/HEIGHT (\d+)/.exec(head)[1],d=+/DEPTH (\d+)/.exec(head)[1];
  return {w,h,d,px:buf.subarray(end)};
}
let serial=0;
async function encode(source,options){
  const out=path.join(work,(serial++)+'.webp');
  await limit(()=>run('cwebp',['-quiet',...options,source,'-o',out]));
  return out;
}
// Planes compared for one texture: [name, kind, Float32Array].
function planes(key,img){
  const {w,h,d,px}=img,n=w*h,get=c=>{const p=new Float32Array(n);for(let i=0;i<n;i++)p[i]=px[i*d+c];return p;};
  if(R8.has(key))return [['R','data',get(0)]];
  if(RG8.has(key))return [['R','data',get(0)],['G','data',get(1)]];
  if(DATA.has(key))return [['R','data',get(0)],['G','data',get(1)],['B','data',get(2)]];
  const Y=new Float32Array(n),Cb=new Float32Array(n),Cr=new Float32Array(n);
  for(let i=0;i<n;i++){
    const a=d===4?px[i*4+3]/255:1,r=px[i*d]*a,g=px[i*d+1]*a,b=px[i*d+2]*a;
    Y[i]=.299*r+.587*g+.114*b;Cb[i]=128-.168736*r-.331264*g+.5*b;Cr[i]=128+.5*r-.418688*g-.081312*b;
  }
  const out=[['Y','luma',Y],['Cb','chroma',Cb],['Cr','chroma',Cr]];
  if(d===4)out.push(['A','luma',get(3)]);
  return out;
}
// Mean SSIM over 8×8 windows (stride 4) and the SSIM of the worst 1% of windows.
function ssim(a,b,w,h){
  const C1=(.01*255)**2,C2=(.03*255)**2,S=8,step=4,list=[];
  for(let y=0;y+S<=h;y+=step)for(let x=0;x+S<=w;x+=step){
    let sa=0,sb=0,saa=0,sbb=0,sab=0;
    for(let j=0;j<S;j++){let i=(y+j)*w+x;for(let k=0;k<S;k++,i++){const p=a[i],q=b[i];sa+=p;sb+=q;saa+=p*p;sbb+=q*q;sab+=p*q;}}
    const N=S*S,ma=sa/N,mb=sb/N,va=saa/N-ma*ma,vb=sbb/N-mb*mb,cv=sab/N-ma*mb;
    list.push((2*ma*mb+C1)*(2*cv+C2)/((ma*ma+mb*mb+C1)*(va+vb+C2)));
  }
  if(!list.length)return {mean:1,low:1};
  const mean=list.reduce((s,v)=>s+v,0)/list.length;
  list.sort((p,q)=>p-q);
  return {mean,low:list[Math.floor(list.length*.01)]};
}
function score(key,ref,img){
  const A=planes(key,ref),B=planes(key,img),out={};
  for(let i=0;i<A.length;i++)out[A[i][0]]={kind:A[i][1],...ssim(A[i][2],B[i][2],ref.w,ref.h)};
  return out;
}
const close=(s,ref)=>Object.entries(s).every(([c,{kind,mean,low}])=>
  1-mean<=RATIO[kind]*(1-ref[c].mean)+SLACK.mean&&1-low<=RATIO[kind]*(1-ref[c].low)+SLACK.low);
const faithful=s=>Object.values(s).every(({kind,mean,low})=>mean>=FLOOR[kind].mean&&low>=FLOOR[kind].low);
const fmt=s=>Object.entries(s).map(([c,{mean,low}])=>c+' '+mean.toFixed(4)+'/'+low.toFixed(3)).join(' ');

async function measure(key,source,options,ref){
  const file=await encode(source,options),img=await decode(file);
  return {bytes:fs.statSync(file).size,score:score(key,ref,img)};
}
// options(q) builds the ship options at quality q; base is the current default.
async function search(key,source,options,size,base,near){
  // Reference: the same resize, lossless, with the colour under transparent texels kept.
  const refFile=await encode(source,['-lossless','-exact','-m','1'].concat(size?['-resize',...size.map(String)]:[]));
  const ref=await decode(refFile);
  const current=await measure(key,source,options(base),ref);
  if(report)console.log(key.padEnd(14),'q'+base,String(current.bytes).padStart(7),fmt(current.score));
  let best={q:base,...current};
  const passes=m=>close(m,current.score);
  if(near){
    for(const q of nearLevels(base)){
      const m=await measure(key,source,options(q),ref);
      if(report)console.log(' '.repeat(14),'nl'+q,String(m.bytes).padStart(7),fmt(m.score));
      if(passes(m.score)&&m.bytes<best.bytes)best={q,...m};else break;
    }
    return best;
  }
  // --sweep: print the curve every 6 quality steps instead of searching.
  if(sweep){
    for(let q=base-6;q>=36;q-=6){
      const m=await measure(key,source,options(q),ref);
      console.log(key.padEnd(14),'q'+q,String(m.bytes).padStart(7),(100*m.bytes/current.bytes).toFixed(0)+'%',fmt(m.score));
    }
    return best;
  }
  let lo=floorQ(key),hi=base-1;
  while(lo<=hi){
    const q=(lo+hi)>>1,m=await measure(key,source,options(q),ref);
    if(report)console.log(' '.repeat(14),'q'+q,String(m.bytes).padStart(7),fmt(m.score));
    if(passes(m.score)){if(m.bytes<=best.bytes)best={q,...m};hi=q-1;}else lo=q+1;
  }
  return best;
}
// A .webp master that ships at its own size is already lossy: compare against its decode,
// and only re-encode when that saves at least a tenth.
async function master(key,source,options,base){
  const ref=await decode(source),original=fs.statSync(source).size;
  let best=null,lo=floorQ(key),hi=base;
  while(lo<=hi){
    const q=(lo+hi)>>1,m=await measure(key,source,options(q),ref);
    if(report)console.log(key.padEnd(14),'q'+q,String(m.bytes).padStart(7),'/'+original,fmt(m.score));
    if(faithful(m.score)){if(!best||m.bytes<=best.bytes)best={q,...m};hi=q-1;}else lo=q+1;
  }
  return best&&best.bytes<=original*.9?best:null;
}

async function main(){
  const keys=fs.readdirSync('assets').filter(f=>/\.(png|webp)$/.test(f)).map(f=>f.replace(/\.\w+$/,''))
    .filter(k=>!SKIP.has(k)&&(!only.length||only.includes(k)));
  const old=fs.existsSync(TABLE)?JSON.parse(fs.readFileSync(TABLE,'utf8')):{};
  const table=only.length?{...old}:{};
  const jobs=keys.map(async key=>{
    const source=pack.sourceFile(key),near=key in pack.NEAR,size=pack.SHIP[key]||null;
    // The quality main shipped with before any searched value.
    const prior=near?pack.NEAR[key]:pack.baseQuality(key),options=q=>pack.shipOptions(key,q);
    const resized=source.endsWith('.png')||!!size;
    const best=resized?await search(key,source,options,size,prior,near):await master(key,source,options,prior);
    delete table[key];
    if(best&&(best.q!==prior||!resized))table[key]=best.q;
    console.log(key.padEnd(14),resized?'':'(webp 母版)',best?'q'+prior+'→'+best.q+' '+best.bytes+'B':'保持原样');
  });
  await Promise.all(jobs);
  for(const type of ['male','female']){
    if(only.length&&!only.includes('hand-'+type))continue;
    const built=await require('../art/scan.cjs').build(type),src=path.join(work,'hand-'+type+'.jpg');
    fs.writeFileSync(src,built.image);
    const options=q=>['-sharp_yuv','-m','6','-q',String(q),'-resize','1024','1024'];
    const key='hand-'+type,best=await search(key,src,options,[1024,1024],83,false);
    delete table[key];
    if(best.q!==83)table[key]=best.q;
    console.log(key.padEnd(14),'q83→'+best.q+' '+best.bytes+'B');
  }
  const sorted=Object.fromEntries(Object.keys(table).sort().map(k=>[k,table[k]]));
  if(!report)fs.writeFileSync(TABLE,JSON.stringify(sorted,null,1)+'\n');
  fs.rmSync(work,{recursive:true,force:true});
}
main().catch(err=>{console.error(err);fs.rmSync(work,{recursive:true,force:true});process.exit(1);});
