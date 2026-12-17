'use strict';
const fs=require('fs'),zlib=require('zlib');
const {execFileSync}=require('child_process');
const {createHash}=require('crypto');

// Reversible 32-bit prediction. Isolate byte planes so repeated edge loops,
// coplanar normals, UV islands and triangle strides compress independently.
function mesh(data,start,layout,extra={}){
  let offset=start;
  const buf=Buffer.allocUnsafe(data.length);
  data.copy(buf,0,0,start);
  for(const [key,n,count,bits] of layout){
    for(let j=0;j<n;j++){
      let prev=0,p=offset+4*j*count;
      for(let i=0;i<count;i++,p++){
        const word=data.readUInt32LE(offset+4*(i*n+j)),delta=word-prev;
        // Grid attributes are signed integers. Zigzag keeps both signs of small steps cheap.
        const d=bits?(delta<<1)^(delta>>31):delta;
        buf[p]=d;buf[p+count]=d>>>8;buf[p+count*2]=d>>>16;buf[p+count*3]=d>>>24;
        prev=word;
      }
    }
    offset+=count*n*4;
  }
  if(offset!==data.length)throw Error('Unexpected mesh layout');
  const body=zlib.deflateSync(buf,{level:9});
  return {layout,start,size:data.length,...extra,bytes:body};
}
function scene(key){
  const data=fs.readFileSync('assets/'+key+'.glb'),len=data.readUInt32LE(12);
  const doc=JSON.parse(data.toString('utf8',20,20+len));
  const layout=doc.accessors.map(a=>['',{SCALAR:1,VEC2:2,VEC3:3}[a.type],a.count]);
  return mesh(data,len+28,layout);
}
// 手模：art/hands/<手型>.glb（Tripo 生成的写实手加前臂）经 art/scan.cjs 转成游戏的属性表，底色贴图压成 webp 放在文件头部。
// 底色 1024：游泳时手离镜头 0.25–0.42 米、试戴特写 0.42 米，手机高清档（约 1412×653）上约 1 个贴图像素对 1 个屏幕像素。
const ALBEDO=type=>['-sharp_yuv','-m','6','-q',String(QUALITY['hand-'+type]||83),'-resize','1024','1024'];
let cacheDir='out/texture-cache';
function setCacheDir(dir){cacheDir=dir;}
function webp(source,options,name){
  const isBuf=Buffer.isBuffer(source),raw=isBuf?source:fs.readFileSync(source);
  const hash=createHash('sha256').update(raw).update(options.join(' ')).digest('hex').slice(0,16);
  const file=cacheDir+'/'+name+'-'+hash+'.webp';
  fs.mkdirSync(cacheDir,{recursive:true});
  if(!fs.existsSync(file)){
    const input=isBuf?file+'.'+process.pid+'.src':source,tmp=file+'.'+process.pid;
    if(isBuf)fs.writeFileSync(input,raw);
    try{
      execFileSync('cwebp',['-quiet','-mt',...options,input,'-o',tmp]);
      fs.renameSync(tmp,file);
    }catch(err){
      fs.rmSync(tmp,{force:true});
      if(err.code==='ENOENT')throw Error('需要安装 libwebp 的 cwebp 工具');
      throw err;
    }finally{if(isBuf)fs.rmSync(input,{force:true});}
  }
  return file;
}
// Only the opening lobby requests these. High resolution venue photos and
// full textures remain separate for the gallery, race and reward screens.
function lobbyTile(source){
  return fs.readFileSync(webp(source,['-resize','144','90','-m','6','-q','74','-sharp_yuv'],'lobby'));
}
// 顶点坐标最大单轴误差约 0.48 微米，手部贴图的采样偏移不超过 1/64 像素。
// 关节、蒙皮权重、材质编号和索引保持原值。
const handGrid={position:20,normal:12,anatomy:16,bakeUV:14,atlas:16};
// raw：不转码（npm test 用，保持纯 Node）——原图原样带上，均色与配平留默认值；网格与正式构建逐字节相同。
async function hands(type,raw=false){
  const scan=require('../art/scan.cjs'),built=await scan.build(type),hand=scan.emit(built);
  const image=raw?built.image:fs.readFileSync(webp(built.image,ALBEDO(type),'hand-'+type));
  const tone=[.5,.5,.5],mean=[0,0,0];
  let tint=[1,1,1];
  if(!raw){
  // 袖筒的均色：截口一圈顶点在贴图上的平均颜色（sRGB，0..1）。
  const small=webp(built.image,['-q','90','-resize','256','256'],'hand-'+type+'-tone');
  let ppm;
  try{ppm=execFileSync('dwebp',['-quiet','-ppm',small,'-o','-'],{maxBuffer:1<<24});}
  catch(err){if(err.code==='ENOENT')throw Error('需要安装 libwebp 的 dwebp 工具');throw err;}
  const header=ppm.toString('latin1',0,20).match(/^P6\s+(\d+)\s+(\d+)\s+255\s/);
  const [W,H]=[+header[1],+header[2]],at=header[0].length;
  tone.fill(0);
  const texel=(i,c)=>ppm[at+3*(Math.min(H-1,Math.floor(built.m.uv[2*i+1]*H))*W+Math.min(W-1,Math.floor(built.m.uv[2*i]*W)))+c]/255;
  for(const i of built.cuff)for(let c=0;c<3;c++)tone[c]+=texel(i,c)/built.cuff.length;
  // 整只手的平均底色（线性）。手型标记里给了 flesh（线性反照率）就把贴图整体配到那个肤色，和腿、和另一只手型对得上。
  const linear=v=>v*v*(.4+.6*v);
  for(let i=0;i<built.bare;i++)for(let c=0;c<3;c++)mean[c]+=linear(texel(i,c))/built.bare;
  if(built.marks.flesh)tint=built.marks.flesh.map((v,c)=>Math.round(v/mean[c]*1000)/1000);
  }
  if(hand.attributes.position.length/3>65535)throw Error('Hand exceeds 16-bit index range');
  const rows=[],parts=[Buffer.concat([image,Buffer.alloc(-image.length&3)])];
  for(const [name,array] of Object.entries(hand.attributes)){
    const count=hand.attributes.position.length/3;
    rows.push([name,array.length/count,count,handGrid[name]||0]);
    parts.push(handGrid[name]?grid(array,handGrid[name]):Buffer.from(array.buffer));
  }
  rows.push(['index',1,hand.index.length]);parts.push(Buffer.from(hand.index.buffer));
  console.log('Hand ('+type+') triangles',hand.index.length/3,'vertices',hand.attributes.position.length/3,'texture',image.length);
  const extra={limits:hand.limits,thumb:hand.thumb,
    albedo:{type:raw?built.mime:'image/webp',size:image.length},tone:tone.map(v=>Math.round(v*1000)/1000),tint};
  console.log('  mean albedo',mean.map(v=>v.toFixed(3)).join(' '),'tint',tint.join(' '));
  if(built.marks.style)extra.style=built.marks.style;
  return mesh(Buffer.concat(parts),parts[0].length,rows,extra);
}
// 腕饰：art/gear/<id>.glb 经 art/gear.cjs 按两种手型各贴合一遍，两套位置和法线、共用的贴图坐标和索引；
// 底色贴图（RGB 底色、A 材质类别）本来就是 webp，原样放在文件头部，所以 npm test 与正式构建逐字节相同。
// 数值先落到 2 的幂次网格上（位置 2^-17 米≈8 微米、法线 2^-10、贴图坐标 2^-14），按整数差值存储，解包时恢复原精度。
const grid=(a,bits)=>Buffer.from(Int32Array.from(a,v=>Math.round(v*2**bits)).buffer);
async function gear(id,built){
  const b=built||await require('../art/gear.cjs').build(id),n=b.g.pos.length/3;
  const rows=[],parts=[Buffer.concat([b.image,Buffer.alloc(-b.image.length&3)])];
  for(const [type,f] of Object.entries(b.fitted)){
    rows.push(['position_'+type,3,n,17],['normal_'+type,3,n,10]);
    parts.push(grid(f.pos,17),grid(f.normal,10));
  }
  rows.push(['atlas',2,n,14],['index',1,b.g.idx.length]);
  parts.push(grid(b.g.uv,14),Buffer.from(b.g.idx.buffer));
  return mesh(Buffer.concat(parts),parts[0].length,rows,{slot:b.slot,alloy:b.alloy,albedo:{type:'image/webp',size:b.image.length}});
}
const lod={wave:[224,224],bay:[1600,400],finish:[128,128],loggia:[512,512],dermis:[192,384],pores:[128,128],palazzo:[448,448],light_sunset:[1024,1024]};
// These temporary maps share the first swim download with the stroke sounds.
const lodQuality={loggia:84,dermis:82,palazzo:80,light_sunset:65,bay:84};
// 发行尺寸按物体在手机画面里离镜头最近时有多大来定：高清档 3D 画面约 1412×653、竖向视角 67°，
// 目标是最近时约 1 个贴图像素对 1 个屏幕像素，顶层 mip 从来用不到的就缩小。不在表里的按原尺寸下发。
// 天空、远山、窗外景这类全景和墙面图集本来就被拉伸，保持原样；烘焙光照降到 1024 仍留 1.5 像素图块间隙（烘焙时 2048 上留 3 像素）。
const SHIP={
  // dermis：腿用这张皮肤图，特写用扫描手自己的图。
  wave:[512,512],dermis:[512,1024],bay:[2048,512],grove:[2048,512],
  loggia:[1024,1024],court:[1024,1024],vault:[1024,1024],pores:[256,256],
  spruce:[256,256],sprig:[192,288],fern:[256,85],canopy:[256,256],acer:[256,256],koi:[256,128],
  cabins:[384,288],strata:[512,512],plaster:[512,512],seafan:[512,461],gneiss:[512,512],
  mineral:[512,512],headstone:[512,512],whale:[512,277],pinna:[1024,342]
};
// 逐张搜出的最低质量（tools/squeeze.cjs 生成，和无损缩放后的图比结构相似度不低于阈值）。
// 在表里的 webp 母版也在构建时重新编码；不在表里的原样下发。
const QUALITY=require('./texture-quality.json');
// Do not subsample RGB channels which encode different physical quantities.
const NEAR={pores:45,wave:60,finish:60};
// RGB under transparent texels feeds the mip chain of these straight-alpha cutouts.
const EXACT=new Set(['islets','yachts']);
const baseQuality=key=>key==='bay'||key==='grove'?86:['dermis','loggia','court','vault'].includes(key)?82:84;
function encoder(key,quality){
  if(key in NEAR)return ['-near_lossless',String(quality),'-m','6'];
  const options=['-sharp_yuv','-m','6','-q',String(quality)];
  if(EXACT.has(key))options.push('-exact');
  return options;
}
const sourceFile=key=>{const src='assets/'+key;return fs.existsSync(src+'.png')?src+'.png':src+'.webp';};
// Ship options for one texture at a given quality (squeeze.cjs searches over this).
function shipOptions(key,quality=QUALITY[key]??(key in NEAR?NEAR[key]:baseQuality(key))){
  return encoder(key,quality).concat(SHIP[key]?['-resize',...SHIP[key].map(String)]:[]);
}
// Re-encode a .webp master at build time only when it has a ship size or a searched quality.
const ships=key=>key in SHIP||key in QUALITY;
function texture(key,small=false){
  // Keep the one-texel gutters around the lightmap charts even for the first frame.
  const options=small?encoder(key,key in NEAR?NEAR[key]:lodQuality[key]||baseQuality(key)).concat('-resize',...lod[key].map(String)):shipOptions(key);
  return fs.readFileSync(webp(sourceFile(key),options,key));
}
module.exports={scene,hands,gear,texture,lod,lobbyTile,setCacheDir,shipOptions,baseQuality,sourceFile,ships,SHIP,QUALITY,NEAR};
