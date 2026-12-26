'use strict';
const {sheetData,packedJSON,inflateLicense}=require('./bundle.cjs');
const esbuild=require('esbuild');
const {storageKey,VERSION}=require('../src/meta/profile.js');
const {VENUES}=require('../src/venues.js');
const {AVATARS,BY_HAND}=require('../src/avatars.js');
const {VIP_ADS,LAST_FREE_DAY}=require('../src/meta/ads.js');

// A WebView's local file server need not provide HTTP compression. Keep the UI in
// the first navigation. Unpack the stylesheet and asset index as data.
function stylesheet(css,assets={}){
  const {outputFiles}=esbuild.buildSync({write:false,bundle:true,minify:true,format:'iife',globalName:'PoolPage',target:'es2019',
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
// from a save are trusted here. Keep <head> free of synchronous native bridge IPC so the
// first frame never waits on storage or file-system round trips; mirror recovery runs after paint.
function opening(key,fileName,version,venues,club,vipAds,lastFreeDay){
  // The game uses Three.Core without its WebGL renderer. No global strong-reference shim.
  if(typeof globalThis==='undefined')window.globalThis=window;
  if(typeof queueMicrotask!=='function')window.queueMicrotask=fn=>Promise.resolve().then(fn);
  if(!Object.fromEntries)Object.fromEntries=entries=>{
    const out={};
    for(const [key,value] of entries)
      Object.defineProperty(out,key,{configurable:true,writable:true,enumerable:true,value});
    return out;
  };
  if(!Array.prototype.flat)Object.defineProperty(Array.prototype,'flat',{
    writable:true,configurable:true,value(depth=1){
      const out=[];
      this.forEach(value=>{
        if(depth>0&&Array.isArray(value))value.flat(depth-1).forEach(item=>out.push(item));
        else out.push(value);
      });
      return out;
    }
  });
  if(!Array.prototype.flatMap)Object.defineProperty(Array.prototype,'flatMap',{
    writable:true,configurable:true,value(fn,scope){
      return this.map(fn,scope).flat();
    }
  });
  if(!Promise.prototype.finally)Object.defineProperty(Promise.prototype,'finally',{
    writable:true,configurable:true,value(done){
      return this.then(v=>Promise.resolve(done()).then(()=>v),e=>Promise.resolve(done()).then(()=>{throw e;}));
    }
  });
  let saved;
  const venue=new URLSearchParams(location.search).get('venue');
  const preview=venues.includes(venue);
  if(!preview){
    try{saved=JSON.parse(localStorage.getItem(key));}catch(_){}
    if(saved?.v!==version)saved=null;
  }
  window.poolSaveConfig={key,fileName,version};
  window.poolFirstVisit=!preview&&!saved;
  // Match createClub(): interrupted ranked races (visit.event) settle on boot rather than resuming.
  const resumable=!!(saved?.active&&!saved.visit?.event);
  const dayOf=ms=>Math.floor((ms+28800000)/86400000);
  // Match freeEntry() in src/meta/ads.js: older saves carry no decision until the club loads.
  const free=saved?.ads?.freeEntry??(saved?.ads?.rewarded>=vipAds&&!((saved.house?.firstDay||dayOf(saved.openedAt))>lastFreeDay));
  const entry=resumable?'resume':saved?.voyages?.sunset?.held?'voyage':saved?.passes?.sunset?'pass':free?'free':(Number(saved?.day)||0)<dayOf(Date.now())||Number(saved?.tickets)>=1?'ticket':'topup';
  window.poolSavedHint=!preview&&saved&&(saved.hand==='male'||saved.hand==='female')?{active:resumable,hand:saved.hand,entry}:null;
  if(club&&!window.poolFirstVisit){
    const link=document.createElement('link');
    link.rel='preload';link.as='script';link.href=club;
    document.head.appendChild(link);
  }
  const images=[];
  if(window.poolSavedHint)images.push('ui/img/title.webp');
  else if(!preview)images.push('ui/img/swimmer-male.webp','ui/img/swimmer-female.webp','ui/img/title.webp');
  // Keep strong references until settled so Android WebView GC cannot drop callbacks.
  // Used to defer background script preloading until cover artwork finishes decoding.
  const artRefs=new Set();
  window.poolArtReady=Promise.all(images.map(src=>new Promise(done=>{
    let settled=false;
    const image=new Image();
    artRefs.add(image);
    const finish=()=>{if(!settled){settled=true;clearTimeout(timer);artRefs.delete(image);image.onload=image.onerror=null;done();}};
    const timer=setTimeout(finish,1000);
    image.onload=image.onerror=finish;
    image.src=src;
    if(image.complete)finish();
  })));
  window.launchError=(text,retryInPlace)=>{
    if(document.getElementById('launch-error'))return;
    const retry=document.createElement('button');
    retry.id='launch-error';retry.textContent=text;
    retry.onclick=()=>{
      if(!retryInPlace)return location.reload();
      retry.remove();
      retryInPlace();
    };
    document.body.appendChild(retry);
  };
}
function page({title,playtest,version='',assets,css,opening:menu,js,club,world,defaults}){
  const fileName=(playtest?'poolside_playtest_v':'poolside_club_v')+VERSION+'.json';
  const setup=[storageKey(playtest),fileName,VERSION,VENUES.map(v=>v.id),club,VIP_ADS,LAST_FREE_DAY];
  const bay={venue:VENUES[0].name,photo:assets.card_sunset_0?.url};
  const start=club?'PoolShell.opening(PoolPage.decode('+packedJSON({club,world,defaults,bay,playtest,version})+'));':js;
  const bootstrap=esbuild.transformSync('('+opening+')(...'+JSON.stringify(setup)+');',{target:'es2019',minify:true,charset:'utf8'}).code;
  // One navigation request carries the functioning menus. Nothing in this page depends on Three.
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<link rel="icon" href="data:,"><title>${title}</title>
<script>${bootstrap}</script>
<style>
html,body,canvas,#launch{display:block;margin:0;width:100%;height:100%;overflow:hidden;touch-action:none;overscroll-behavior:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
body{background:#071c23}
canvas{position:absolute;top:0;left:0;cursor:grab}
canvas:active{cursor:grabbing}
#launch{position:absolute;top:0;left:0;background:linear-gradient(116deg,#071c29,#104955);background-size:cover;background-position:center}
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
