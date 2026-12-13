// 把界面层和预览页拷到 out/ui-preview/，由已经开着的本地服务（http://localhost:4173/ui-preview/）直接提供。
//   node tools/ui-preview.cjs          拷一次
//   node tools/ui-preview.cjs --watch  监听 src/ui 与预览页，改了就重拷
'use strict';
const fs=require('fs'),path=require('path');
const {execFileSync}=require('child_process');
const root=path.join(__dirname,'..'),dest=path.join(root,'out','ui-preview');
const at=(...p)=>path.join(root,...p);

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
  fs.copyFileSync(at('tools','ui-preview.html'),path.join(dest,'index.html'));
  fs.copyFileSync(at('tools','ui-preview.js'),path.join(dest,'preview.js'));
}
function images(){
  const venues=path.join(dest,'venues');
  fs.mkdirSync(path.join(venues,'thumbs'),{recursive:true});
  // 概念图（横版）、缩略图、3D 实景截图
  for(const f of fs.readdirSync(at('design','venues')))
    if(/\.webp$/.test(f)&&!/portrait/.test(f))fs.copyFileSync(at('design','venues',f),path.join(venues,f));
  copyDir(at('design','venues','thumbs'),path.join(venues,'thumbs'),f=>/\.webp$/.test(f));
  const live=at('design','venues','live');
  if(fs.existsSync(live))copyDir(live,path.join(venues,'live'),f=>/\.jpe?g$/.test(f));
  // 赤岩温泉没有概念图：缩略图从实景截图里裁
  const canyon=path.join(live,'canyon.jpg'),thumb=path.join(venues,'thumbs','canyon.webp');
  if(fs.existsSync(canyon)&&!fs.existsSync(thumb)){
    try{execFileSync('cwebp',['-quiet','-q','80','-crop','318','0','963','602','-resize','384','240',canyon,'-o',thumb]);}
    catch(e){console.warn('cwebp 不可用，赤岩温泉缩略图留空');}
  }
}

fs.mkdirSync(dest,{recursive:true});
images();sync();
console.log('界面预览已更新 → http://localhost:4173/ui-preview/');
if(process.argv.includes('--watch')){
  let timer;
  const again=()=>{clearTimeout(timer);timer=setTimeout(()=>{try{sync();console.log(new Date().toLocaleTimeString(),'已同步');}catch(e){console.error(e.message);}},80);};
  fs.watch(at('src','ui'),{recursive:true},again);
  fs.watch(at('tools'),(_,f)=>{if(/^ui-preview\.(html|js)$/.test(f||''))again();});
}
