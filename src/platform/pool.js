'use strict';
const presets=require('../hands.js');
const {ITEMS}=require('../meta/shop.js');
const {VENUES}=require('../venues.js');

const COMMON=['wave','finish','marble_01','teak_veneer','bay'];
const REQUIRED={sunset:['sunset','loggia'],rain:['rain','court','grove'],baths:['baths','vault'],
  aurora:['ridges','spruce','summits','gneiss'],canyon:['strata'],reef:['reef']};
const MAPS=new Set([...COMMON,'mineral','spruce','summits','strata','gneiss','loggia','court','grove','vault','dermis','pores']);
const LOW=['bay','loggia','wave','finish','dermis','pores'];
const HANDS=Object.fromEntries(Object.entries(presets.HANDS).map(([type,h])=>[h.asset,type]));
const ROOMS=Object.fromEntries(VENUES.map(v=>[v.id,COMMON.concat(REQUIRED[v.id]||[])]));
const scenery=v=>ROOMS[v.id];
const warn=e=>console.warn(e);

// Classic scripts work under the host's local H5 URL scheme, without eval or a second module loader.
function loadEngine(url){
  if(window.PoolWorld)return Promise.resolve(window.PoolWorld);
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const done=()=>{
      clearTimeout(timeout);script.onload=script.onerror=null;script.remove();
      if(window.PoolWorld)resolve(window.PoolWorld);
      else reject(Error('泳池渲染器载入失败'));
    };
    const timeout=setTimeout(done,20000);
    script.onload=script.onerror=done;script.src=url;
    document.head.appendChild(script);
  });
}

async function decode(blob,texture){
  if(typeof createImageBitmap==='function'){
    try{
      const bitmap=await createImageBitmap(blob,{imageOrientation:texture.flipY?'flipY':'none',
        premultiplyAlpha:'none',colorSpaceConversion:'none'});
      texture.flipY=false;
      return bitmap;
    }catch(_){/* Some WebViews cannot decode WebP as a bitmap. */}
  }
  const image=new Image(),url=URL.createObjectURL(blob);
  try{image.src=url;await image.decode();return image;}
  finally{URL.revokeObjectURL(url);}
}

function createPool({screen,club,preview,assets,world}){
  const query=new URLSearchParams(preview?location.search:'');
  const lookOf=id=>id==='none'?{}:ITEMS[id]?.look;
  const forced={hand:presets.hand(query.get('hand')),nail:presets.nail(query.get('nail')),
    band:lookOf(query.get('band')),watch:lookOf(query.get('watch'))};
  let candidate='female';
  const hand=()=>forced.hand||club.hand||(preview?'male':candidate);
  function wear(fitting){
    const look=ITEMS[fitting?.id]?.look;
    const band=fitting?.slot==='band'?look:forced.band||{gear:club.ledger.gear,model:club.ledger.band};
    const watch=fitting?.slot==='watch'?look?.model||'':forced.watch?forced.watch.model||'':club.ledger.watch;
    const nail=fitting?.slot==='nail'?look?.nail||'none':forced.nail||club.ledger.nail;
    return {gear:band.gear||0,band:band.model||'',watch,nail};
  }
  const gearKeys=w=>[w.band,w.watch].filter(Boolean).map(id=>'gear_'+id);
  const skin=fit=>[presets.HANDS[hand()].asset,'dermis','pores',...gearKeys(wear(fit))];
  const textures={},worlds={},tasks=new Map(),loaded=new Set(),enhanced=new Set();
  let render,engine,size,closed=false,picked,nail,band,watch,painted=false,room;

  function start(){
    if(engine)return engine;
    engine=loadEngine(world).then(runtime=>{
      if(closed)throw Error('泳池已关闭');
      const {T,makeRenderer}=runtime;
      for(const key of MAPS)textures[key]=new T.Texture();
      let renderer;
      try{renderer=new T.WebGLRenderer({canvas:screen,antialias:false,alpha:false,powerPreference:'high-performance'});}
      catch(e){e.needsWebGL=true;throw e;}
      render=makeRenderer(T,renderer,textures,v=>worlds[v.id]);
      if(size)render.resize(...size);
      return runtime;
    }).catch(e=>{engine=null;throw e;});
    return engine;
  }
  // Fetch while Three.js is still in flight. The ready set only includes resources decoded into the renderer.
  async function load(key,upgrade=false){
    if(key==='reef'){
      await start();
      if(!closed){await render.prepareReef();loaded.add(key);}
      return;
    }
    const id=!preview&&!upgrade&&LOW.includes(key)?'low_'+key:key;
    const source=MAPS.has(key)?assets.blob(id):key==='ridges'?assets.bytes(id):assets.mesh(id);
    const [data,{unpack,makeWorld}]=await Promise.all([source,start()]);
    if(closed)return;
    if(MAPS.has(key)){
      const texture=textures[key],image=await decode(data,texture);
      if(closed){image.close?.();return;}
      if(texture.image){texture.dispose();texture.image.close?.();}
      texture.image=image;texture.needsUpdate=true;
    }else if(key==='ridges')worlds.aurora=data;
    else{
      const unpacked=await unpack(data);
      if(closed)return;
      if(key.startsWith('gear_'))render.prepareGear(key.slice(5),unpacked);
      else if(HANDS[key]){
        render.prepareSwimmer(unpacked,HANDS[key]);
        if(HANDS[key]===hand())render.setHand(hand());
      }else worlds[key]=makeWorld(unpacked,VENUES.find(v=>v.id===key));
    }
    loaded.add(key);
    render.invalidate();
  }
  function request(key){
    if(!tasks.has(key))tasks.set(key,load(key).finally(()=>tasks.delete(key)));
    return tasks.get(key);
  }
  function prepareKeys(keys){
    const missing=keys.filter(key=>!loaded.has(key));
    if(!missing.length)return null;
    return Promise.all(missing.map(request));
  }
  function dress(fitting){
    if(!render)return;
    const h=hand(),w=wear(fitting),n=w.nail;
    if(n!==nail)render.setNail(nail=n);
    render.setWear(w);
    if(painted&&(w.watch!==watch||w.band!==band||h!==picked)){
      const work=prepareKeys([presets.HANDS[h].asset,...gearKeys(w)]);
      work?.catch(warn);
    }
    if(h!==picked&&loaded.has(presets.HANDS[h].asset))render.setHand(h);
    picked=h;band=w.band;watch=w.watch;
  }
  function preselect(id){
    if(!presets.HANDS[id]||club.hand)return;
    candidate=id;
    if(painted)dress();
  }
  function prepare(v,swim){
    if(swim?.slot)return prepareKeys(skin(swim));
    if(swim)dress();
    return prepareKeys(swim?skin():scenery(v));
  }
  function refine(keys){
    return Promise.all(keys.filter(k=>loaded.has(k)&&!enhanced.has(k)).map(k=>{
      enhanced.add(k);
      return load(k,true).catch(e=>{enhanced.delete(k);warn(e);});
    }));
  }
  async function warm(){
    await prepareKeys(skin());
    if(closed)return;
    performance.mark('pool:swimmer');
    await Promise.all([refine(LOW),prepareKeys(['mineral'])]);
    if(!closed)performance.mark('pool:detail');
  }
  function draw(s){
    if(!render||closed)return false;
    if(room!==s.venue){
      if(!scenery(s.venue).every(key=>loaded.has(key)))return false;
      room=s.venue;
    }
    dress(s.fitting);
    render.draw(s);painted=true;
    return true;
  }
  function resize(...dims){size=dims;render?.resize(...dims);}
  function destroy(){closed=true;render?.destroy();}
  return {prepare,resize,preselect,draw,warm,destroy,invalidate:()=>render?.invalidate(),capture:s=>render.capture(s),
    get renderer(){return render;},
    async poster(report){return (await start()).poster(window,report);},
    async open(v){
      await prepareKeys(preview?[...scenery(v),...skin(),'mineral']:scenery(v));
    }};
}
module.exports={createPool};
