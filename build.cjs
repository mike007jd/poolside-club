// 构建发行目录 out/dist/poolside-club/ 与 TapTap 上传用的 zip。需要 npm ci 与 cwebp。
//   node build.cjs             发行版：目录 + out/dist/poolside-club.zip
//   node build.cjs --playtest  试玩版：out/dist/poolside-club-playtest/（模拟广告宿主、独立存档，不打 zip）
//   node build.cjs --dev       开发版：目录名加 -dev，带逐帧步进句柄 game.debug（tools/debug-handle.cjs），
//                              供取景工具 tools/closeup.cjs 定格拍特写；不打 zip，不能当发行包。
//   node build.cjs --out <目录>  产物改写到 <目录>/ 下（默认 out/dist），不动别人正在用的 out/dist。
// 资源是独立文件，运行时按需 fetch（需经 HTTP 打开，file:// 不行）。?venue=<id> 直接进该馆预览。
'use strict';
const fs=require('fs');
const path=require('path');
const {createHash}=require('crypto');
const {execFileSync}=require('child_process');
process.chdir(__dirname);
const pack=require('./tools/pack.cjs');
const {bundle,uiImages,forbidden}=require('./tools/bundle.cjs');
const {HANDS}=require('./src/hands.js');
const {VENUES}=require('./src/venues.js');
const playtest=process.argv.includes('--playtest'),dev=process.argv.includes('--dev');
const NAME='poolside-club'+(playtest?'-playtest':'')+(dev?'-dev':'');
// 只有不带这两个参数的才是发行包：要过发行内容检查，并打 zip。
const release=!playtest&&!dev;
const outArg=process.argv.indexOf('--out');
if(outArg>=0&&!process.argv[outArg+1])throw Error('--out 后面要跟输出目录');
const DIST=outArg>=0?process.argv[outArg+1]:'out/dist',ROOT=path.join(DIST,NAME),ZIP=path.join(DIST,NAME+'.zip');
const ZIP_WARN=25*1024*1024;// TapTap 上同厂商约 30 MB 的 H5 包可正常上架，留出余量提前预警。
const min=fs.readFileSync('libs/three.js','utf8');

// TapTap 广告位只在构建时注入：环境变量优先，其次被 .gitignore 忽略的 .env.taptap（KEY=VALUE）。
// 取值只用 `taptap-cli game-service ad-config get` 返回的 selected_space_id；没有就留空，游戏内广告入口全部关闭。
function adUnits(){
  const file={};
  if(fs.existsSync('.env.taptap'))for(const line of fs.readFileSync('.env.taptap','utf8').split('\n')){
    const m=line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if(m)file[m[1]]=m[2].replace(/^(['"])(.*)\1$/,'$2');
  }
  const pick=k=>String(process.env[k]??file[k]??'').trim();
  return {rewarded:pick('TAPTAP_AD_REWARDED'),interstitial:pick('TAPTAP_AD_INTERSTITIAL')};
}

async function main(){
  try{fs.statSync('out');}catch(_){throw Error('out 指向 /Volumes/T5/out/poolside-club，外置盘未挂载');}
  fs.rmSync(ROOT,{recursive:true,force:true});
  fs.mkdirSync(path.join(ROOT,'assets'),{recursive:true});
  const manifest={},sizes={};
  const hashed=(data,name,ext)=>name+'.'+createHash('sha256').update(data).digest('hex').slice(0,8)+'.'+ext;
  function write(rel,data,kind){
    const file=path.join(ROOT,rel);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,data);
    sizes[kind]=(sizes[kind]||0)+data.length;
  }
  function emit(key,data,ext,kind,extra){
    const url=hashed(data,'assets/'+key,ext);
    write(url,data,kind);
    manifest[key]={url,size:data.length,...extra};
  }
  // 打包网格：字节写成 .bin，布局信息进清单，运行时 unpack() 还原。
  function mesh(key,packed,kind){
    const {bytes,...layout}=packed;
    emit(key,bytes,'bin',kind,{mesh:layout});
  }

  for(const name of fs.readdirSync('assets').sort()){
    const ext=path.extname(name),key=path.basename(name,ext);
    if(ext==='.glb')mesh(key,pack.scene(key),'场景模型');
    else if(ext==='.png')emit(key,pack.texture(key),'webp','贴图');
    else if(ext==='.webp')emit(key,fs.readFileSync('assets/'+name),'webp','贴图');
    else if(name==='ridges.bin')emit(key,fs.readFileSync('assets/'+name),'bin','地形');
    else if(ext==='.mp3')emit(key,fs.readFileSync('assets/'+name),'mp3','音频');
  }
  for(const key in pack.lod)emit('low_'+key,pack.texture(key,true),'webp','低清贴图');

  // 场馆缩略图（大厅选馆条、结算页的照片），清单里是 thumb_<馆 id>。取 design/venues/thumbs 的小图；
  // 赤岩温泉没有概念图，和界面预览页一样从实景截图里裁。
  for(const v of VENUES){
    const small=path.join('design','venues','thumbs',v.id+'.webp'),live=path.join('design','venues','live',v.id+'.jpg');
    const data=fs.existsSync(small)?fs.readFileSync(small):
      execFileSync('cwebp',['-quiet','-q','80','-crop','318','0','963','602','-resize','384','240',live,'-o','-'],{maxBuffer:1<<24});
    emit('thumb_'+v.id,data,'webp','界面图片');
  }

  // 手部网格：pack.hands() 每种手型生成一个文件，运行时 platform-web 的 load() 只取用到的那只，
  // 解包后交给 render.prepareSwimmer。
  for(const [type,hand] of Object.entries(HANDS))mesh(hand.asset,await pack.hands(type),'手部');
  // 腕饰模型：每件一个文件 gear_<id>（两种手型的贴合都在里面），戴上或试戴时才取。
  for(const id of Object.keys(require('./art/gear.json')))mesh('gear_'+id,await pack.gear(id),'腕饰');

  const ads=adUnits();
  const out=await bundle({config:{assets:manifest,ads},playtest,dev});
  const problems=release?forbidden(out.js):[];
  if(problems.length)throw Error('发行脚本含不该有的内容：\n'+problems.join('\n'));
  const threeFile=hashed(min,'three','js'),gameFile=hashed(out.js,'game','js'),cssFile=hashed(out.css,'ui/ui','css');
  write(threeFile,'/*!\n'+fs.readFileSync('libs/LICENSE','utf8')+'*/\n'+min,'脚本');
  write(gameFile,out.js,'脚本');
  write(cssFile,out.css,'样式');
  // 界面图片：CSS 的 url(img/…) 相对 ui/ui.*.css，JS 里 import 的图片也落在同一位置。
  for(const img of uiImages())write(img.path,fs.readFileSync(img.file),'界面图片');
  for(const f of out.files)if(!fs.existsSync(path.join(ROOT,f.path)))write(f.path,Buffer.from(f.contents),'界面图片');
  sizes['界面图片']=sizes['界面图片']||0;

  const title=playtest?'晴湾泳社 · 试玩':dev?'晴湾泳社 · 开发':'晴湾泳社';
  const html=`<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<link rel="icon" href="data:,"><title>${title}</title>
<link rel="stylesheet" href="${cssFile}">
<style>html,body,canvas{display:block;margin:0;width:100%;height:100%;overflow:hidden;background:#071c23;touch-action:none;overscroll-behavior:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}canvas{cursor:grab}canvas:active{cursor:grabbing}</style></head>
<body><canvas id="launch"></canvas>
<script>
(function(canvas){
  const ctx=canvas.getContext('2d'),w=canvas.width=innerWidth*2,h=canvas.height=innerHeight*2;
  canvas.message=function(label){
    const gradient=ctx.createLinearGradient(0,0,0,h);
    gradient.addColorStop(0,'#233a49');gradient.addColorStop(1,'#07292f');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff4db';
    ctx.font='600 57px "Songti SC","STSong",serif';ctx.fillText('${title.split('').join(' ')}',w/2,h/2-34);
    ctx.fillStyle='#dfd6c0';ctx.font='400 27px sans-serif';ctx.fillText(label,w/2,h/2+55);
  };
  canvas.message('正在准备泳池…');
})(document.getElementById('launch'));
</script>
<!-- Materials (CC0) https://polyhaven.com/a/marble_01 https://polyhaven.com/a/teak_veneer https://polyhaven.com/a/cliff_side https://polyhaven.com/a/rock_face_04 https://polyhaven.com/a/marble_cliff_04 -->
<!-- Audio created with Stable Audio 3 on ggpc. Powered by Stability AI. -->
<script src="${threeFile}"></script>
<script src="${gameFile}"></script>
</body></html>
`;
  write('index.html',html,'index.html');

  // 再查一遍写出的全部文本文件。
  if(release)for(const f of [gameFile,cssFile,'index.html']){
    const found=forbidden(fs.readFileSync(path.join(ROOT,f),'utf8'));
    if(found.length)throw Error(f+' 含不该有的内容：\n'+found.join('\n'));
  }

  const mb=n=>(n/1048576).toFixed(2)+' MB';
  let total=0;
  console.log(ROOT);
  const label=s=>s+' '.repeat(Math.max(1,12-[...s].reduce((w,c)=>w+(c.charCodeAt(0)>255?2:1),0)));
  for(const [kind,n] of Object.entries(sizes).sort((a,b)=>b[1]-a[1])){total+=n;console.log('  '+label(kind)+mb(n).padStart(9));}
  console.log('  '+label('合计')+mb(total).padStart(9),'（'+Object.keys(manifest).length+' 个运行时资源）');
  console.log('  TapTap 激励视频广告位',ads.rewarded?'已注入':'未配置（广告入口关闭）','；插屏',ads.interstitial?'已注入':'未配置');
  if(!release)return;

  fs.rmSync(ZIP,{force:true});
  execFileSync('zip',['-r','-X','-q','-9',path.basename(ZIP),NAME,'-x','*.DS_Store','*/._*'],{cwd:DIST});
  const zipSize=fs.statSync(ZIP).size;
  console.log(ZIP,mb(zipSize));
  if(zipSize>ZIP_WARN)console.warn('警告：zip 超过 '+mb(ZIP_WARN)+' 预警线，上传前确认 TapTap H5 包体限制');
}
main().catch(err=>{console.error(err);process.exitCode=1;});
