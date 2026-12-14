// 把界面层和预览页拷到一个由本地服务（http://localhost:4173/）托管的目录。
//   node tools/ui-preview.cjs                 拷一次到 out/ui-preview/（需要 out 软链在）
//   node tools/ui-preview.cjs --out <目录>     拷到指定目录（也可用环境变量 UI_PREVIEW_OUT）
//   node tools/ui-preview.cjs --watch         监听 src/ui 与预览页，改了就重拷
// 只会清掉目标目录里的 ui/，同目录下别的东西（截图、对照基线）不动。
'use strict';
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const at=(...p)=>path.join(root,...p);
const oi=process.argv.indexOf('--out');
const outArg=oi>=0?process.argv[oi+1]:process.env.UI_PREVIEW_OUT;
if(!outArg&&!fs.existsSync(at('out'))){console.error('没有 out 目录：用 --out <目录> 指定输出位置');process.exit(1);}
const dest=outArg?path.resolve(outArg):at('out','ui-preview');

function copyDir(from,to,filter=()=>true){
  fs.mkdirSync(to,{recursive:true});
  for(const e of fs.readdirSync(from,{withFileTypes:true})){
    if(e.name.startsWith('.'))continue;
    const a=path.join(from,e.name),b=path.join(to,e.name);
    if(e.isDirectory())copyDir(a,b,filter);
    else if(filter(e.name))fs.copyFileSync(a,b);
  }
}
function sync(){
  fs.rmSync(path.join(dest,'ui'),{recursive:true,force:true});
  copyDir(at('src','ui'),path.join(dest,'ui'));
  // Compile the preview examples against the game's CommonJS view models.
  require('esbuild').buildSync({entryPoints:[at('src','ui','fixtures.js')],bundle:true,format:'esm',charset:'utf8',
    outfile:path.join(dest,'ui','fixtures.js')});
  fs.copyFileSync(at('tools','ui-preview.html'),path.join(dest,'index.html'));
  fs.copyFileSync(at('tools','ui-preview.js'),path.join(dest,'preview.js'));
  const audit=at('tools','ui-preview-audit.js');
  if(fs.existsSync(audit))fs.copyFileSync(audit,path.join(dest,'audit.js'));
}
function images(){
  const venues=path.join(dest,'venues');
  fs.mkdirSync(path.join(venues,'thumbs'),{recursive:true});
  // 概念图（横版）、缩略图、3D 实景截图
  for(const f of fs.readdirSync(at('design','venues')))
    if(/\.webp$/.test(f)&&!/portrait/.test(f))fs.copyFileSync(at('design','venues',f),path.join(venues,f));
  copyDir(at('design','venues','thumbs'),path.join(venues,'thumbs'),f=>/\.webp$/.test(f));
  for(const f of fs.readdirSync(at('assets')))if(/^card_.*\.webp$/.test(f))fs.copyFileSync(at('assets',f),path.join(venues,f));
  const live=at('design','venues','live');
  if(fs.existsSync(live))copyDir(live,path.join(venues,'live'),f=>/\.jpe?g$/.test(f));
}

fs.mkdirSync(dest,{recursive:true});
images();sync();
const outRoot=fs.existsSync(at('out'))?fs.realpathSync(at('out')):'';
const served=outRoot?path.relative(outRoot,fs.realpathSync(dest)):'..';
console.log('界面预览已更新 → '+(served.startsWith('..')?dest:'http://localhost:4173/'+served+'/'));
if(process.argv.includes('--watch')){
  let timer;
  const again=()=>{clearTimeout(timer);timer=setTimeout(()=>{try{sync();console.log(new Date().toLocaleTimeString(),'已同步');}catch(e){console.error(e.message);}},80);};
  fs.watch(at('src'),{recursive:true},again);
  fs.watch(at('tools'),(_,f)=>{if(/^ui-preview(-audit)?\.(html|js)$/.test(f||''))again();});
}
