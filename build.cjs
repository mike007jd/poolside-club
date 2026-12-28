// 构建发行目录 out/dist/poolside-club/ 与 TapTap 上传用的 zip。需要 pnpm install --frozen-lockfile 与 cwebp。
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
const {bundle,script,threeScript,worldScript,panelScript,uiImages,forbidden,packShaders}=require('./tools/bundle.cjs');
const {HANDS}=require('./src/hands.js');
const {VENUES}=require('./src/venues.js');
const playtest=process.argv.includes('--playtest'),dev=process.argv.includes('--dev');
const NAME='poolside-club'+(playtest?'-playtest':'')+(dev?'-dev':'');
// 只有不带这两个参数的才是发行包：要过发行内容检查，并打 zip。
const release=!playtest&&!dev;
const outArg=process.argv.indexOf('--out');
if(outArg>=0&&!process.argv[outArg+1])throw Error('--out 后面要跟输出目录');
const DIST=outArg>=0?process.argv[outArg+1]:'out/dist',ROOT=path.join(DIST,NAME),ZIP=path.join(DIST,NAME+'.zip');
const ZIP_WARN=25000000,ZIP_TARGET=30000000; // 项目按十进制 MB 控制发行包体。

const {tapConfig}=require('./tools/taptap.cjs');
const {page}=require('./tools/page.cjs');
const gameVersion=require('./package.json').version||'1.0.0';

async function main(){
  let outMounted=false;
  try{fs.statSync('out');outMounted=true;}catch(_){}
  if(!outMounted){
    if(outArg<0)throw Error('默认输出目录 out/ 不可用，请检查软链和磁盘挂载');
    pack.setCacheDir(path.join(DIST,'.texture-cache'));
  }
  const tap=release?tapConfig():{};
  if(release){
    const boards=require('./src/race.js').BOARDS;
    const missing=boards.filter(b=>!tap.leaderboards[b.id]);
    if(missing.length)throw Error('TapTap 公开榜配置不匹配 '+missing.map(b=>b.title).join('、'));
    if(new Set(Object.values(tap.leaderboards)).size!==boards.length)throw Error('TapTap 公开榜 ID 重复');
  }
  fs.rmSync(ROOT,{recursive:true,force:true});
  fs.mkdirSync(path.join(ROOT,'assets'),{recursive:true});
  const manifest={},sizes={};
  const hashed=(data,name,ext)=>name+'.'+createHash('sha256').update(data).digest('hex').slice(0,8)+'.'+ext;
  function write(rel,data,kind){
    const file=path.join(ROOT,rel);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,data);
    sizes[kind]=(sizes[kind]||0)+Buffer.byteLength(data);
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
    else if((ext==='.png'||ext==='.webp')&&fs.existsSync('assets/astc/'+key+'.ktx2')){
      // 3D 贴图：ASTC（KTX2）给支持的显卡，半尺寸 WebP 兜底，都由 tools/tex.json 离线生成。
      emit(key,fs.readFileSync('assets/astc/'+key+'.ktx2'),'ktx2','贴图');
      emit('half_'+key,fs.readFileSync('assets/astc/'+key+'.webp'),'webp','兜底贴图');
    }
    else if(ext==='.png')emit(key,pack.texture(key),'webp','贴图');
    else if(ext==='.webp')emit(key,pack.ships(key)?pack.texture(key):fs.readFileSync('assets/'+name),'webp','贴图');
    else if(name==='ridges.bin')emit(key,fs.readFileSync('assets/'+name),'bin','地形');
    else if(ext==='.mp3')emit(key,fs.readFileSync('assets/'+name),'mp3','音频');
  }
  for(const key in pack.lod)emit('low_'+key,pack.texture(key,true),'webp','低清贴图');

  // 选馆小图均取自对应的实机场景。
  for(const v of VENUES){
    const data=fs.readFileSync(path.join('assets','thumbs',v.id+'.webp'));
    emit('thumb_'+v.id,data,'webp','界面图片');
    emit('tile_'+v.id,pack.lobbyTile(data),'webp','界面图片');
  }

  // 手部网格：pack.hands() 每种手型生成一个文件，运行时 platform-web 的 load() 只取用到的那只，
  // 解包后交给 render.prepareSwimmer。
  for(const [type,hand] of Object.entries(HANDS))mesh(hand.asset,await pack.hands(type),'手部');
  // 腕饰模型：每件一个文件 gear_<id>（两种手型的贴合都在里面），戴上或试戴时才取。
  for(const id of Object.keys(require('./art/gear.json')))mesh('gear_'+id,await pack.gear(id),'腕饰');

  const [engine,library]=await Promise.all([worldScript(),panelScript()]);
  const panels=hashed(library.js,'panels','js');
  write(panels,library.js,'脚本');
  const source=threeScript()+';\n'+engine.js;
  if(release&&forbidden(source).length)throw Error(forbidden(source).join('\n'));
  const worldBody='/*!\n'+fs.readFileSync('libs/LICENSE','utf8')+'*/\n'+packShaders(source);
  const world=hashed(worldBody,'world','js');
  write(world,worldBody,'脚本');
  let directUrl;
  if(release){
    const fields=JSON.stringify(require('./tools/tap-events.cjs').directFields);
    const direct=await script("const {directSender}=require('./platform/tapdb-direct.js');module.exports=opts=>directSender({...opts,fields:"+fields+"});",{globalName:'PoolTapDB'});
    directUrl=hashed(direct.js,'tapdb','js');
    write(directUrl,direct.js,'脚本');
  }
  const out=await bundle({assets:manifest,config:{world,panels,directUrl,report:release,version:gameVersion,...tap},playtest,dev});
  const problems=release?forbidden(out.js):[];
  if(problems.length)throw Error('发行脚本含不该有的内容：\n'+problems.join('\n'));
  // 界面图片：CSS 的 url(img/…) 相对 ui/ui.*.css，JS 里 import 的图片也落在同一位置。
  for(const img of uiImages())write(img.path,fs.readFileSync(img.file),'界面图片');
  for(const f of out.files)if(!fs.existsSync(path.join(ROOT,f.path)))write(f.path,Buffer.from(f.contents),'界面图片');
  sizes['界面图片']=sizes['界面图片']||0;

  const title=playtest?'晴湾泳社 · 试玩':dev?'晴湾泳社 · 开发':'晴湾泳社';
  const club=dev?null:hashed(out.js,'club','js');
  if(club)write(club,out.js,'脚本');
  const html=page({title,playtest,version:gameVersion,assets:manifest,club,world,...out});
  write('index.html',html,'index.html');

  // 再查一遍写出的全部文本文件。
  if(release)for(const f of [club,world,panels,directUrl,'index.html']){
    const found=forbidden(fs.readFileSync(path.join(ROOT,f),'utf8'));
    if(found.length)throw Error(f+' 含不该有的内容：\n'+found.join('\n'));
  }

  const mb=n=>(n/1000000).toFixed(2)+' MB';
  let total=0;
  console.log(ROOT);
  const label=s=>s+' '.repeat(Math.max(1,12-[...s].reduce((w,c)=>w+(c.charCodeAt(0)>255?2:1),0)));
  for(const [kind,n] of Object.entries(sizes).sort((a,b)=>b[1]-a[1])){total+=n;console.log('  '+label(kind)+mb(n).padStart(9));}
  console.log('  '+label('合计')+mb(total).padStart(9),'（'+Object.keys(manifest).length+' 个运行时资源）');
  if(!release)return;
  console.log('  TapTap H5 横屏激励视频已接入，投放由宿主和后台控制');
  console.log('  TapTap 公开榜单 '+Object.keys(tap.leaderboards).length+'/'+require('./src/race.js').BOARDS.length+'，分享模板'+(tap.shareTemplate?'已通过':'未启用'));

  const {checkZip}=await import('./tools/h5-preflight.mjs');
  await require('./tests/archive-safety.cjs')();
  await require('./tests/analytics.cjs')();
  const staging=fs.mkdtempSync(path.join(DIST,'.package-'));
  try{
    const stagedZip=path.resolve(staging,path.basename(ZIP));
    execFileSync('zip',['-r','-X','-q','-9','-n','.webp:.mp3:.bin',stagedZip,NAME,'-x','*.DS_Store','*/._*'],{cwd:DIST});
    const zipSize=fs.statSync(stagedZip).size;
    if(zipSize>ZIP_TARGET)throw Error('zip 超过项目的 '+mb(ZIP_TARGET)+' 包体目标');
    if(zipSize>ZIP_WARN)console.warn('zip 超过 '+mb(ZIP_WARN)+' 预警线，剩余空间 '+mb(ZIP_TARGET-zipSize));
    checkZip(stagedZip);
    fs.renameSync(stagedZip,ZIP);
    console.log(ZIP,mb(zipSize),zipSize+' 字节');
  }finally{
    fs.rmSync(staging,{recursive:true,force:true});
  }
}
main().catch(err=>{console.error(err);process.exitCode=1;});
