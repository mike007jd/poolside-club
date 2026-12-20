'use strict';
const {sheetData,packedJSON,inflateLicense}=require('./bundle.cjs');
const esbuild=require('esbuild');
const {storageKey,VERSION}=require('../src/meta/profile.js');
const {VENUES}=require('../src/venues.js');
const {AVATARS,BY_HAND}=require('../src/avatars.js');

// A WebView's local file server need not provide HTTP compression. Keep the UI in
// the first navigation. Unpack the stylesheet and asset index as data.
function stylesheet(css,assets={}){
  const {outputFiles}=esbuild.buildSync({write:false,bundle:true,minify:true,format:'iife',globalName:'PoolPage',target:'es2020',
    stdin:{resolveDir:__dirname,contents:`
      const inflate=require('../libs/tiny-inflate.js');
      function decode([encoded,size]){
        const raw=atob(encoded),data=new Uint8Array(raw.length);
        for(let i=0;i<data.length;i++)data[i]=raw.charCodeAt(i);
        return JSON.parse(new TextDecoder().decode(inflate(data,new Uint8Array(size))));
      }
      const installed=new Set();
      function install(packet){
        if(installed.has(packet[0]))return;
        installed.add(packet[0]);
        const [css,assets]=decode(packet);
        const style=document.createElement('style');
        style.textContent=css;
        document.head.appendChild(style);
        return assets;
      }
      module.exports={install,decode,assets:install(${sheetData(css,assets)})};
      // Resolve system fonts while the game script downloads. Skip if the UI is already here.
      globalThis.requestIdleCallback?.(()=>{
        if(document.readyState!=='loading'||document.getElementById('ui'))return;
        const context=document.createElement('canvas').getContext('2d');
        if(!context)return;
        const fonts=getComputedStyle(document.documentElement);
        for(const key of ['--font','--num']){
          context.font='700 15px '+fonts.getPropertyValue(key);
          context.measureText('晴湾泳社 50m');
        }
      });
    `}});
  return inflateLicense+'\n'+outputFiles[0].text;
}

// Start the first screen's photographs while the page itself is arriving. No remote URLs
// from a save are trusted here. Full-size images stay on the screens that need them.
function opening(key,fileName,version,avatars,defaults,places,venues,club){
  let saved;
  const venue=new URLSearchParams(location.search).get('venue');
  const preview=venues.includes(venue);
  const parse=r=>{try{const o=typeof r==='string'?JSON.parse(r):r;return o&&typeof o==='object'&&!Array.isArray(o)?o:null;}catch(_){return null;}};
  if(!preview){
    try{saved=parse(localStorage.getItem(key));}catch(_){}
    if(!saved||saved.v!==version){
      let alt=null,fs;
      try{alt=parse(window.tap?.getStorageSync?.(key));}catch(_){}
      const base=window.tap?.env?.USER_DATA_PATH;
      if(base)try{fs=window.tap.getFileSystemManager?.();}catch(_){}
      if((!alt||alt.v!==version)&&fs?.readFileSync){
        try{alt=parse(fs.readFileSync(base+'/'+fileName,'utf8'));}catch(_){}
      }
      if(alt&&alt.v===version){
        saved=alt;
        try{localStorage.setItem(key,JSON.stringify(alt));}catch(_){}
      }else if(base&&fs?.readFile&&!fs.writeFileSync){
        const t0=Date.now(),fp=base+'/'+fileName;
        window.poolMirrorRead={t0,promise:new Promise(r=>{
          try{fs.readFile({filePath:fp,encoding:'utf8',
            success:x=>r(x&&typeof x.data==='string'?{ok:true,data:x.data}:{ok:false,error:{}}),
            fail:e=>r({ok:false,error:e})});}
          catch(e){r({ok:false,error:e});}
        })};
      }
    }
  }
  window.poolFirstVisit=!preview&&!saved;
  if(club&&!window.poolFirstVisit){
    const link=document.createElement('link');
    link.rel='preload';link.as='script';link.href=club;
    document.head.appendChild(link);
  }
  const images=[];
  if(saved?.v===version&&(saved.hand==='male'||saved.hand==='female')){
    if(!saved.active){
      const avatar=avatars.includes(saved.avatar)?saved.avatar:defaults[saved.hand];
      images.push('ui/img/avatar/'+avatar+'.webp','ui/img/lobby-coin.webp','ui/img/lobby-ticket.webp',...places);
    }
  }else if(!preview)images.push('ui/img/swimmer-male.webp','ui/img/swimmer-female.webp','ui/img/title.webp');
  // A missing or stalled optional portrait should not disable the app, reportScene or analytics.
  window.poolArtReady=Promise.all(images.map(src=>new Promise(done=>{
    let settled=false;
    const finish=()=>{if(!settled){settled=true;clearTimeout(timer);done();}};
    const timer=setTimeout(finish,4000);
    const image=new Image();
    image.onload=image.onerror=finish;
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
function page({title,playtest,version='',assets,css,opening:menu,js,club,world,defaults}){
  const fileName=(playtest?'poolside_playtest_v':'poolside_club_v')+VERSION+'.json';
  const setup=[storageKey(playtest),fileName,VERSION,AVATARS.map(a=>a.id),BY_HAND,VENUES.map(v=>assets['tile_'+v.id].url),VENUES.map(v=>v.id),club];
  const bay={venue:VENUES[0].name,photo:assets.card_sunset_0?.url};
  const start=club?'PoolShell.opening(PoolPage.decode('+packedJSON({club,world,defaults,bay,playtest,version})+'));':js;
  const bootstrap=esbuild.transformSync('('+opening+')(...'+JSON.stringify(setup)+');',{target:'es2020',minify:true,charset:'utf8'}).code;
  // One navigation request carries the functioning menus. Nothing in this page depends on Three.
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<link rel="icon" href="data:,"><title>${title}</title>
<script>${bootstrap}</script>
<style>
html,body,canvas,#launch{display:block;margin:0;width:100%;height:100%;overflow:hidden;touch-action:none;overscroll-behavior:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
body{background:#071c23}
canvas{position:absolute;inset:0;cursor:grab}
canvas:active{cursor:grabbing}
#launch{position:absolute;inset:0;background:linear-gradient(116deg,#071c29,#104955);background-size:cover;background-position:center}
#launch-error{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:16px 24px;z-index:200;border:0;border-radius:6px;color:white;background:#05131bf0;font:600 18px sans-serif}
</style></head>
<body><div id="launch"></div>
<!-- Materials (CC0) https://polyhaven.com/a/marble_01 https://polyhaven.com/a/teak_veneer https://polyhaven.com/a/cliff_side https://polyhaven.com/a/rock_face_04 https://polyhaven.com/a/marble_cliff_04 -->
<!-- Audio created with Stable Audio 3 on ggpc. Powered by Stability AI. -->
<script>${stylesheet(css)}
${menu.replace(/<\/script/gi,'<\\/script')}</script>
<script>${start.replace(/<\/script/gi,'<\\/script')}</script>
</body></html>
`;
}
module.exports={page,stylesheet};
