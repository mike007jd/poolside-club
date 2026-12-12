// Run node build.cjs from the extracted project. Everything is bundled offline.
'use strict';
const fs=require('fs');
const path=require('path');
const {VENUES}=require('./src/club.js');
const target=process.argv.slice(2).find(arg=>!arg.startsWith('--'));
const previewOnly=VENUES.find(v=>process.argv.includes('--'+v.id+'-preview'));
const dest=target&&path.resolve(target);
const playtest=process.argv.includes('--playtest');
if(playtest&&previewOnly)throw Error('Select either a venue or a ticket playtest');
process.chdir(__dirname);
const min=fs.readFileSync('libs/three.js','utf8');
const include={};
function pack(filename,key,type){
  include[key]='data:'+type+';base64,'+fs.readFileSync('assets/'+filename).toString('base64');
}
for(const f of fs.readdirSync('assets').sort()){
  if(f.endsWith('.glb'))pack(f,f.slice(0,-4),'model/gltf-binary');
  if(f.endsWith('.png'))pack(f,f.slice(0,-4),'image/png');
  if(f.endsWith('.mp3'))pack(f,f.slice(0,-4),'audio/mpeg');
}
function build(file,venue){
const preview=venue?venue.id:false;
const title=preview?venue.name:playtest?'晴湾泳社 · 试玩':'晴湾泳社';
const html=`<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<link rel="icon" href="data:,"><title>${title}${preview?' · 独立预览 · 晴湾泳社':''}</title>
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
<!-- Materials (CC0) https://polyhaven.com/a/marble_01 and https://polyhaven.com/a/teak_veneer -->
<!-- Audio created with Stable Audio 3 on ggpc. Powered by Stability AI. -->
<script>
/*
${fs.readFileSync("libs/LICENSE","utf8")}*/
${min.replace(/<\\\/script/gi,'<\\\\/script')}
</script>
<script>
(function () {
'use strict';
const modules=Object.create(null);
function define(name,fn){const m={exports:{}};fn(m);modules[name]=m.exports;}
function require(name){return name==='libs/three.js'?PoolThree:modules[name];}
${['club','world','turn','digits','stroke','ripples','materials','rain','baths','expeditions','atmosphere','shaders','visibility','kick','swimmer','render','hud','game-core','platform-web'].map(f=>"define('./"+f+".js',function(module){\n"+fs.readFileSync('src/'+f+'.js','utf8')+"\n});").join('\n')}
const assets=${JSON.stringify(include)};
${playtest?'('+require('./playtest.cjs').toString()+')();':''}
require('./platform-web.js').mount(assets,${JSON.stringify(preview)},${playtest}).catch(function(error){
  console.error(error);
  document.getElementById('launch').message('场馆载入失败，轻点重试');
  window.addEventListener('pointerdown',function(){location.reload();},{once:true});
});
}());
</script></body></html>`;
fs.mkdirSync(path.dirname(file),{recursive:true});
fs.writeFileSync(file,html);
console.log(file,Buffer.byteLength(html),'bytes');
}
build(dest||'out/'+(previewOnly?previewOnly.name:playtest?'晴湾泳社试玩':'晴湾泳社')+'.html',previewOnly);
if(!dest&&!previewOnly&&!playtest)for(const venue of VENUES)build('out/'+venue.name+'.html',venue);
