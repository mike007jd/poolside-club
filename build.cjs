// npm ci and cwebp are needed only at build time. The game runs offline.
'use strict';
const fs=require('fs');
const path=require('path');
const {VENUES}=require('./src/venues.js');
const target=process.argv.slice(2).find(arg=>!arg.startsWith('--'));
const previewOnly=VENUES.find(v=>process.argv.includes('--'+v.id+'-preview'));
const dest=target&&path.resolve(target);
const playtest=process.argv.includes('--playtest');
if(playtest&&previewOnly)throw Error('Select either a venue or a ticket playtest');
process.chdir(__dirname);
const min=fs.readFileSync('libs/three.js','utf8');
const pack=require('./tools/pack.cjs');
async function main(){
  const include={};
  for(const name of fs.readdirSync('assets').sort()){
    const key=path.basename(name,path.extname(name));
    if(name.endsWith('.glb'))include[key]=pack.scene(key);
    if(name.endsWith('.png'))include[key]='data:image/webp;base64,'+pack.texture(key).toString('base64');
    if(name.endsWith('.webp'))include[key]='data:image/webp;base64,'+fs.readFileSync('assets/'+name).toString('base64');
    if(name==='ridges.bin')include[key]=fs.readFileSync('assets/'+name).toString('base64');
    if(name.endsWith('.mp3'))include[key]='data:audio/mpeg;base64,'+fs.readFileSync('assets/'+name).toString('base64');
  }
  include.hands=await pack.hands(min);
  for(const key in pack.lod)include['low_'+key]='data:image/webp;base64,'+pack.texture(key,true).toString('base64');
  const groups=[
    ['sunset','low_bay','low_loggia','low_wave','low_finish','marble_01','teak_veneer'],
    ['hands','dermis','pores'],
    ['left0','left1','left2','right0','right1','right2','air','air2','surface','exhale',
      'dip','subdip','deep','muffleL','muffleR','award','sea'],
    ['wave','bay','loggia','finish','mineral'],
    ['rain','court','grove','baths','vault','strata','summits','ridges','spruce','gneiss']
  ];
  function chunks(){
    const priority=groups.flat();
    const keys=priority.concat(Object.keys(include).filter(k=>!priority.includes(k)));
    return keys.map(key=>'<script>poolAsset('+JSON.stringify(key)+','+JSON.stringify(include[key])+');</script>').join('\n');
  }
  const payload=chunks();

  build(dest||'out/'+(previewOnly?previewOnly.name:playtest?'晴湾泳社试玩':'晴湾泳社')+'.html',previewOnly);
  if(!dest&&!previewOnly&&!playtest)for(const venue of VENUES)build('out/'+venue.name+'.html',venue);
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
<!-- Materials (CC0) https://polyhaven.com/a/marble_01 https://polyhaven.com/a/teak_veneer https://polyhaven.com/a/cliff_side https://polyhaven.com/a/rock_face_04 https://polyhaven.com/a/marble_cliff_04 -->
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
define('../libs/tiny-inflate.js',function(module){
${fs.readFileSync('libs/tiny-inflate.js','utf8')}
});
${['venues','meta/profile','meta/calendar','meta/stats','meta/level','meta/shop','meta/signin','meta/ads','meta/achievements','meta/tasks','meta/index','unpack','world','turn','digits','stroke','ripples','materials','rain','baths','expeditions','atmosphere','shaders','kick','swimmer','render','hud','game-core','platform-web'].map(f=>"define('"+(f==='meta/index'?'./meta/index.js':'./'+f.replace('meta/','')+'.js')+"',function(module){\n"+fs.readFileSync('src/'+f+'.js','utf8')+"\n});"+(f==='venues'?"modules['../venues.js']=modules['./venues.js'];":'')).join('\n')}
// Inline scripts are consumed as they arrive, including over file://.
const assets=Object.create(null),waiting=Object.create(null);
assets.get=key=>assets[key]!==undefined?Promise.resolve(assets[key]):
  new Promise(resolve=>(waiting[key]||(waiting[key]=[])).push(resolve));
window.poolAsset=(key,value)=>{
  if(document.currentScript)document.currentScript.remove();
  assets[key]=value;
  for(const deliver of waiting[key]||[])deliver(value);
  delete waiting[key];
};
${playtest?'('+require('./playtest.cjs').toString()+')();':''}
require('./platform-web.js').mount(assets,${JSON.stringify(preview)},${playtest}).catch(function(error){
  console.error(error);
  document.getElementById('launch').message('场馆载入失败，轻点重试');
  window.addEventListener('pointerdown',function(){location.reload();},{once:true});
});
}());
</script>
${payload}
<script>delete window.poolAsset;</script></body></html>`;
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,html);
    const size=Buffer.byteLength(html);
    if(size>=20000000)throw Error('HTML exceeds 20 MB: '+size);
    console.log(file,size,'bytes');
  }
}
main().catch(err=>{console.error(err);process.exitCode=1;});
