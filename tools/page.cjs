'use strict';
const {deflateRawSync}=require('node:zlib');
const esbuild=require('esbuild');
const {storageKey,VERSION}=require('../src/meta/profile.js');
const {VENUES}=require('../src/venues.js');
const {AVATARS,BY_HAND}=require('../src/avatars.js');

// A WebView's local file server need not provide HTTP compression. Keep the UI in
// the first navigation. Unpack the stylesheet and asset index as data.
function stylesheet(css,assets={}){
  const paths=css.replace(/url\((["']?)img\//g,'url($1ui/img/');
  const bytes=Buffer.from(JSON.stringify([paths,assets]));
  const data=deflateRawSync(bytes,{level:9}).toString('base64');
  const {outputFiles}=esbuild.buildSync({write:false,bundle:true,minify:true,format:'iife',globalName:'PoolAssets',target:'es2020',
    stdin:{resolveDir:__dirname,contents:`
      const inflate=require('../libs/tiny-inflate.js');
      const style=document.createElement('style');
      const data=Uint8Array.from(atob('${data}'),c=>c.charCodeAt(0));
      const [css,assets]=JSON.parse(new TextDecoder().decode(inflate(data,new Uint8Array(${bytes.length}))));
      style.textContent=css;
      document.head.appendChild(style);
      module.exports=assets;
    `}});
  return require('./bundle.cjs').inflateLicense+'\n'+outputFiles[0].text;
}

// Start the first screen's photographs while the page itself is arriving. No remote URLs
// from a save are trusted here. Full-size images stay on the screens that need them.
function opening(key,version,avatars,defaults,places){
  let saved;
  if(!new URLSearchParams(location.search).has('venue'))try{saved=JSON.parse(localStorage.getItem(key));}catch(_){}
  const images=['ui/img/bay.webp'];
  if(saved?.v===version&&(saved.hand==='male'||saved.hand==='female')){
    if(!saved.active){
      const avatar=avatars.includes(saved.avatar)?saved.avatar:defaults[saved.hand];
      images.push('ui/img/avatar/'+avatar+'.webp','ui/img/lobby-coin.webp','ui/img/lobby-ticket.webp',...places);
    }
  }else images.push('ui/img/pick-male.webp','ui/img/pick-female.webp','ui/img/title.webp');
  // A missing optional portrait should not disable the app or its controls.
  window.poolArtReady=Promise.all(images.map(src=>new Promise(done=>{
    const image=new Image();
    image.onload=image.onerror=()=>done();
    image.src=src;
  })));
  window.launchError=text=>{
    if(document.getElementById('launch-error'))return;
    const retry=document.createElement('button');
    retry.id='launch-error';retry.textContent=text;
    retry.onclick=()=>location.reload();
    document.body.appendChild(retry);
  };
}
function page({title,playtest,assets,css,js}){
  const setup=[storageKey(playtest),VERSION,AVATARS.map(a=>a.id),BY_HAND,VENUES.map(v=>assets['thumb_'+v.id].url)];
  // One navigation request carries the functioning menus. Nothing in this page depends on Three.
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<link rel="icon" href="data:,"><title>${title}</title>
<script>(${opening})(...${JSON.stringify(setup)});</script>
<style>
html,body,canvas,#launch{display:block;margin:0;width:100%;height:100%;overflow:hidden;touch-action:none;overscroll-behavior:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
body{background:#071c23}
canvas{position:absolute;inset:0;cursor:grab}
canvas:active{cursor:grabbing}
#launch{position:absolute;inset:0;background:#123744 url(ui/img/bay.webp) center/cover no-repeat}
#launch-error{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:16px 24px;z-index:200;border:0;border-radius:6px;color:white;background:#05131bf0;font:600 18px sans-serif}
</style></head>
<body><div id="launch"></div>
<!-- Materials (CC0) https://polyhaven.com/a/marble_01 https://polyhaven.com/a/teak_veneer https://polyhaven.com/a/cliff_side https://polyhaven.com/a/rock_face_04 https://polyhaven.com/a/marble_cliff_04 -->
<!-- Audio created with Stable Audio 3 on ggpc. Powered by Stability AI. -->
<script>${stylesheet(css,assets)}</script>
<script>${js.replace(/<\/script/gi,'<\\/script')}</script>
</body></html>
`;
}
module.exports={page,stylesheet};
