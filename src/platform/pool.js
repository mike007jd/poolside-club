'use strict';
const presets=require('../hands.js');
const {ITEMS}=require('../meta/shop.js');
const {VENUES}=require('../venues.js');

const COMMON=['wave','finish','marble_01','teak_veneer','bay'];
const REQUIRED={sunset:['sunset','loggia','yachts'],rain:['rain','court','grove'],baths:['baths','vault'],
  aurora:['ridges','spruce','summits','gneiss','cabins'],canyon:['strata'],reef:['reef','seafan','canopy','islets','gneiss','yachts','plaster','whale']};
const LOCAL_MAPS=[...new Set(Object.values(REQUIRED).flat().filter(k=>k!=='ridges'&&!VENUES.some(v=>v.id===k)))];
const MAPS=new Set([...COMMON,...LOCAL_MAPS,'mineral','dermis','pores','koi']);
const LOW=['bay','loggia','wave','finish','dermis','pores'];
const HANDS=Object.fromEntries(Object.entries(presets.HANDS).map(([type,h])=>[h.asset,type]));
const ROOMS=Object.fromEntries(VENUES.map(v=>[v.id,COMMON.concat(REQUIRED[v.id]||[])]));
const scenery=v=>ROOMS[v.id];
const warn=e=>console.warn(e);

const {loadScript}=require('./scripts.js');

async function decode(blob,texture){
  const source=blob&&typeof blob.slice==='function'&&!blob.type?blob.slice(0,blob.size,'image/webp'):blob;
  if(typeof createImageBitmap==='function'){
    try{
      const bitmap=await createImageBitmap(source,{imageOrientation:texture.flipY?'flipY':'none',
        premultiplyAlpha:'none',colorSpaceConversion:'none'});
      texture.flipY=false;
      return bitmap;
    }catch(_){/* Some WebViews cannot decode WebP as a bitmap. */}
  }
  const image=new Image(),url=URL.createObjectURL(source);
  try{image.src=url;await image.decode();return image;}
  finally{URL.revokeObjectURL(url);}
}

function createPool({screen,club,preview,assets,world,install}){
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
  const textures={},worlds={},tasks=new Map(),loaded=new Set(),drafts=new Set(),pending=new Map();
  let fullSize=!!preview;
  let render,engine,pendingSize,closed=false,picked,nail,band,watch,painted=false,room;
  let target,checkScenery=false,companion=0;

  function start(){
    if(engine)return engine;
    engine=loadScript(world,'PoolWorld').then(async runtime=>{
      // Let an input queued during parsing run before creating the WebGL context.
      if(!preview){
        if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
        else await new Promise(done=>setTimeout(done,0));
      }
      if(closed)throw Error('泳池已关闭');
      install(runtime);
      const {T,makeRenderer}=runtime;
      for(const key of MAPS)textures[key]=new T.Texture();
      let renderer;
      try{renderer=new T.WebGLRenderer({canvas:screen,antialias:false,alpha:false,powerPreference:'high-performance'});}
      catch(e){e.needsWebGL=true;throw e;}
      const bay=!preview&&!club.active?{night:club.ledger.night}:null;
      render=makeRenderer(T,renderer,textures,v=>worlds[v.id],bay);
      return runtime;
    }).catch(e=>{engine=null;throw e;});
    return engine;
  }
  // If the engine script fails first, reuse the in-flight bytes on retry. Release them as soon as decoding starts.
  function source(key,id){
    if(!pending.has(id)){
      const data=MAPS.has(key)?assets.blob(id):key==='ridges'?assets.bytes(id):assets.mesh(id);
      pending.set(id,data.catch(e=>{pending.delete(id);throw e;}));
    }
    return pending.get(id);
  }
  async function load(key){
    if(key==='reef'){
      await start();
      if(!closed){await render.prepareReef();loaded.add(key);}
      return;
    }
    const id=!fullSize&&LOW.includes(key)?'low_'+key:key;
    const [data,{unpack,makeWorld}]=await Promise.all([source(key,id),start()]);
    pending.delete(id);
    if(closed)return;
    if(MAPS.has(key)){
      const texture=textures[key],image=await decode(data,texture);
      if(closed){image.close?.();return;}
      if(texture.image){texture.dispose();texture.image.close?.();}
      texture.image=image;texture.needsUpdate=true;
      checkScenery=true;
      if(id===key)drafts.delete(key);else drafts.add(key);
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
    const missing=keys.filter(key=>!loaded.has(key)||(fullSize&&drafts.has(key)));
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
    if(!swim)target=v;
    if(swim)dress();
    return prepareKeys(swim?skin():scenery(v));
  }
  // Keep the displayed venue alive through loading, retries and cross-venue
  // entry. A late, cancelled request may finish during the next transition.
  function releaseScenery(){
    checkScenery=false;
    for(const key of LOCAL_MAPS){
      if(!loaded.has(key)||scenery(room).includes(key)||
        (target&&scenery(target).includes(key))||tasks.has(key))continue;
      const tex=textures[key];
      tex.dispose();tex.image?.close?.();tex.image=null;
      loaded.delete(key);drafts.delete(key);
    }
  }
  async function refine(key){
    // A newly selected venue may still be loading its small texture.
    await tasks.get(key);
    if(!closed&&drafts.has(key))await request(key);
  }
  async function warm(){
    await prepareKeys(skin());
    if(closed)return;
    if(!fullSize)performance.mark('pool:swimmer');
    fullSize=true;
    const mineral=prepareKeys(['mineral']);
    await Promise.all([...LOW.map(k=>refine(k).catch(warn)),...(mineral?[mineral.catch(warn)]:[])]);
    if(!closed)performance.mark('pool:detail');
  }
  function draw(s){
    if(!render||closed)return false;
    if(room!==s.venue){
      if(!scenery(s.venue).every(key=>loaded.has(key)))return false;
      room=s.venue;checkScenery=true;
    }
    dress(s.fitting);
    // Voyage companions are selected on admission. Fetch the flank once
    // they are known, without putting an optional skin on the entry path.
    const fish=s.stage==='gallery'?0:club.ledger.fish;
    if(fish!==companion){
      companion=fish;
      if(fish&&fish!==2&&!loaded.has('koi'))request('koi').catch(warn);
    }
    // Resizing clears the WebGL buffer. Keep the last frame until we can replace it.
    if(pendingSize){render.resize(...pendingSize);pendingSize=null;}
    render.draw(s);painted=true;
    if(checkScenery)releaseScenery();
    return true;
  }
  function resize(...dims){pendingSize=dims;}
  function destroy(){closed=true;pending.clear();render?.destroy();}
  return {prepare,resize,preselect,draw,warm,destroy,invalidate:()=>render?.invalidate(),capture:(s,mark)=>render.capture(s,mark),
    get renderer(){return render;},
    async poster(report){return (await start()).poster(window,report);},
    async open(v){
      await prepareKeys(preview?[...scenery(v),...skin(),'mineral','koi']:scenery(v));
    }};
}
module.exports={createPool};
