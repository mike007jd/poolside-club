'use strict';
const presets=require('../hands.js');
const {ITEMS}=require('../meta/shop.js');
const {VENUES}=require('../venues.js');
const {views}=require('../venue-maps.js');

const COMMON=['wave','marble_01'];
const TILES=['finish','teak_veneer'];
const REQUIRED={sunset:['sunset','bay','loggia','yachts'],rain:['rain','court','grove'],baths:['baths','vault'],
  aurora:['ridges','spruce','summits','gneiss','cabins'],canyon:['strata'],
  reef:['reef','seafan','islets','headstone','yachts','plaster','whale','tradecloud']};
const ROOMS=Object.fromEntries(VENUES.map(v=>[v.id,COMMON.concat(v.id==='reef'?[]:TILES,REQUIRED[v.id]||[],Object.values(views[v.id]||{}))]));
const SCENERY=new Set(Object.values(ROOMS).flat());
const MAPS=new Set([...SCENERY].filter(k=>k!=='ridges'&&!VENUES.some(v=>v.id===k)).concat('mineral','dermis','pores','koi'));
const LOW=['bay','loggia','wave','finish','dermis','pores','palazzo','light_sunset'];
const HANDS=Object.fromEntries(Object.entries(presets.HANDS).map(([type,h])=>[h.asset,type]));
const scenery=v=>ROOMS[v.id];

const {loadScript}=require('./scripts.js');

const {decode,install:installImage,evict}=require('../bitmap.js');

// 3D maps ship twice (tools/tex.json): <key> is ASTC in KTX2, half_<key> a
// half-size WebP for GPUs without ASTC. Query the actual rendering context:
// a second canvas can use a different GPU, especially after context loss.
const {context}=require('../context.js');
// The file that stands for a key now. Without ASTC the half-size WebP is about
// as small as a draft, so it is the only copy and is never refined.
function mapFile(key,{full,twin,astc}){
  if(twin&&!astc)return {id:'half_'+key,packed:false};
  const id=!full&&LOW.includes(key)?'low_'+key:key;
  return {id,packed:twin&&id===key};
}

function createPool({screen,club,preview,assets,world,fetchWorld=()=>loadScript(world,'PoolWorld'),install}){
  const query=new URLSearchParams(preview?location.search:'');
  const webp=new URLSearchParams(globalThis.location?.search).get('tex')==='webp';
  const canAstc=()=>!webp&&!!context(screen)?.getExtension('WEBGL_compressed_texture_astc');
  const fallback=key=>assets.blob('half_'+key);
  const lookOf=id=>id==='none'?{}:ITEMS[id]?.look;
  const forced={hand:presets.hand(query.get('hand')),nail:presets.nail(query.get('nail')),
    band:lookOf(query.get('band')),watch:lookOf(query.get('watch'))};
  let candidate='female';
  const hand=()=>forced.hand||club.hand||(preview?'male':candidate);
  function wear(fitting){
    const look=ITEMS[fitting?.id]?.look;
    const band=fitting?.slot==='band'?look:forced.band||{model:club.ledger.band};
    const watch=fitting?.slot==='watch'?look?.model||'':forced.watch?forced.watch.model||'':club.ledger.watch;
    const nail=fitting?.slot==='nail'?look?.nail||'none':forced.nail||club.ledger.nail;
    return {band:band.model||'',watch,nail};
  }
  const gearKeys=w=>[w.band,w.watch].filter(Boolean).map(id=>'gear_'+id);
  const skin=fit=>[presets.HANDS[hand()].asset,'dermis','pores',...gearKeys(wear(fit))];
  const textures={},worlds={},tasks=new Map(),loaded=new Set(),drafts=new Set(),pending=new Map();
  const received=new Set();
  let fullSize=!!preview;
  let render,engine,pendingSize,closed=false,picked,nail,band,watch,painted=false,room;
  const warn=e=>{if(!closed)console.warn(e);};
  let target,checkScenery=false,companion=0,nextFit,checkGear=false;

  function start(){
    if(engine)return engine;
    engine=fetchWorld().then(async runtime=>{
      // Let an input queued during parsing run before initializing the renderer.
      if(!preview){
        if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
        else await new Promise(done=>setTimeout(done,0));
      }
      if(closed)throw Error('泳池已关闭');
      install(runtime);
      const {T,makeRenderer}=runtime;
      for(const key of MAPS)textures[key]=new T.Texture();
      const bay=!preview&&!club.active?{night:club.ledger.night}:null;
      render=makeRenderer(T,screen,textures,v=>worlds[v.id],bay,fallback);
      return runtime;
    }).catch(e=>{engine=null;throw e;});
    return engine;
  }
  // If the engine script fails first, reuse the in-flight bytes on retry. Release them as soon as decoding starts.
  function source(key,id,packed){
    if(!pending.has(id)){
      const data=packed||key==='ridges'?assets.bytes(id):MAPS.has(key)?assets.blob(id):assets.mesh(id);
      pending.set(id,data.then(value=>{received.add(key);return value;},e=>{pending.delete(id);throw e;}));
    }
    return pending.get(id);
  }
  async function load(key){
    if(key==='reef'){
      await start();
      if(!closed){await render.prepareReef();loaded.add(key);checkScenery=true;}
      return;
    }
    const twin=MAPS.has(key)&&assets.has('half_'+key);
    const {id,packed}=mapFile(key,{full:fullSize,twin,astc:twin&&canAstc()});
    const file=source(key,id,packed);
    // Keep downloads parallel with engine startup. Only a failed KTX2 file
    // should trigger WebP, not a failed engine script or a closed pool.
    let [data,{unpack,makeWorld,makeWorldAsync,nextSlice,readKtx2}]=await Promise.all([
      packed?file.catch(e=>{warn(e);return null;}):file,start()]);
    pending.delete(id);
    if(closed)return;
    if(MAPS.has(key)){
      const texture=textures[key];
      let image;
      if(packed){
        if(data&&canAstc()){
          try{image=await decode(data,texture,readKtx2);}catch(e){warn(e);}
        }
        if(closed)return;
        if(!image)data=await fallback(key);
      }
      if(!image)image=await decode(data,texture);
      if(closed){image.close?.();return;}
      installImage(texture,data,image);
      if(id.startsWith('low_'))drafts.add(key);else drafts.delete(key);
      if(painted&&(key==='dermis'||key==='pores'||key==='mineral'||key==='koi'||(room&&scenery(room).includes(key)))){
        render.queueTexture?.(texture);
      }
    }else if(key==='ridges')worlds.aurora=data;
    else{
      const unpacked=await unpack(data);
      if(closed)return;
      if(key.startsWith('gear_')){
        render.prepareGear(key.slice(5),unpacked);
        checkGear=true;
      }else if(HANDS[key]){
        if(!preview&&nextSlice)await nextSlice();
        if(closed)return;
        render.prepareSwimmer(unpacked,HANDS[key]);
        if(HANDS[key]===hand())render.setHand(hand());
      }else{
        const venue=VENUES.find(v=>v.id===key);
        worlds[key]=makeWorldAsync?await makeWorldAsync(unpacked,venue,()=>closed):makeWorld(unpacked,venue);
        if(closed||!worlds[key])return;
      }
    }
    loaded.add(key);
    if(SCENERY.has(key))checkScenery=true;
    render.invalidate();
  }
  function request(key){
    if(!tasks.has(key))tasks.set(key,load(key).finally(()=>{
      tasks.delete(key);received.delete(key);
    }));
    return tasks.get(key);
  }
  function prepareKeys(keys){
    const missing=keys.filter(key=>!loaded.has(key)||(fullSize&&drafts.has(key)));
    if(!missing.length)return null;
    return Promise.all(missing.map(request));
  }
  // Count actual files, including shared ones already in memory. Keep a
  // fixed list while the controller goes from scenery to swimmer preparation.
  function progress(v,swim){
    const roomKeys=scenery(v),keys=swim?[...roomKeys,...skin()]:roomKeys;
    const total=1+keys.length;
    return ()=>{
      let done=render?1:0;
      for(const key of keys)if(received.has(key)||loaded.has(key))done++;
      const phase=done===total?'正在布置场景':roomKeys.every(k=>loaded.has(k))?'正在准备泳者':'正在载入场馆';
      return {progress:done/total,phase,count:done+' / '+total};
    };
  }
  function dress(fitting){
    if(!render)return;
    const h=hand(),w=wear(fitting),n=w.nail;
    if(n!==nail)render.setNail(nail=n);
    render.setWear(w);
    const changed=w.watch!==watch||w.band!==band;
    if(changed)checkGear=true;
    if(painted&&(changed||h!==picked)){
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
  const venueMaps=v=>scenery(v).filter(k=>MAPS.has(k));
  const isNight=v=>v.id==='sunset'?!!club.ledger.night:v.id==='reef'?!!club.ledger.tide:false;
  function stage(v){
    if(closed||preview||!render?.stageVenue)return;
    if(!painted&&pendingSize){render.resize(...pendingSize);pendingSize=null;}
    return render.stageVenue(v,venueMaps(v),isNight(v));
  }
  function prepare(v,swim,entering=false){
    if(nextFit)checkGear=true;
    nextFit=swim?.slot?swim:null;
    if(nextFit)return prepareKeys(skin(nextFit));
    if(!swim&&target!==v){
      target=v;
      render?.cancelStage?.(v);
      render?.prepareVenue(v);
    }
    if(swim)dress();
    const work=prepareKeys(swim?skin():scenery(v));
    // Give the room model a head start. Overlap the chosen swimmer with the
    // engine and shader work. The second step still owns retry and admission.
    if(work&&entering){
      const keys=skin();
      Promise.resolve(pending.get(v.id)).then(()=>{
        if(!closed&&target===v)return prepareKeys(keys);
      }).catch(warn);
    }
    if(!swim){
      if(work)return work.then(()=>{if(!closed&&target===v)return stage(v);});
      if(room!==v&&!preview&&render?.stageVenue)return stage(v);
    }
    return work;
  }
  function cancelPrepare(current){
    // Let shared requests finish. The next draw checks their owners again,
    // including a new request for the same room or wrist before that draw.
    if(target&&target!==current){
      target=current;
      render?.cancelStage?.(current);
      render?.prepareVenue(current);
      checkScenery=true;
    }
    if(nextFit){nextFit=null;checkGear=true;}
  }
  // Keep the displayed venue alive through loading, retries and cross-venue
  // entry. A late, cancelled request may finish during the next transition.
  function releaseScenery(){
    checkScenery=false;
    for(const key of SCENERY){
      if(!loaded.has(key)||scenery(room).includes(key)||
        (target&&scenery(target).includes(key))||tasks.has(key))continue;
      if(key==='reef')render.releaseReef();
      else if(textures[key]){
        const tex=textures[key];
        tex.dispose();evict(tex);
      }else delete worlds[key==='ridges'?'aurora':key];
      loaded.delete(key);drafts.delete(key);
    }
  }
  // A preview can finish loading while the previous wrist is still
  // on screen. Keep both until the switch, plus the owner's actual gear.
  function releaseGear(){
    checkGear=false;
    const keep=gearKeys(wear()).concat(gearKeys({band,watch}));
    if(nextFit)keep.push(...gearKeys(wear(nextFit)));
    for(const key of loaded){
      if(!key.startsWith('gear_')||keep.includes(key)||tasks.has(key))continue;
      render.releaseGear(key.slice(5));
      loaded.delete(key);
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
    await render?.warmSwimmer?.();
    if(closed)return;
    fullSize=true;
    const mineral=prepareKeys(['mineral']);
    await Promise.all([...LOW.map(k=>refine(k).catch(warn)),...(mineral?[mineral.catch(warn)]:[])]);
    if(!closed)performance.mark('pool:detail');
  }
  function draw(s){
    if(!render||closed)return false;
    if(room!==s.venue){
      if(!scenery(s.venue).every(key=>loaded.has(key)))return false;
      if(!preview&&render.isReady&&!render.isReady(s.venue)){
        if(target===s.venue)stage(s.venue)?.catch(warn);
        return false;
      }
      room=s.venue;checkScenery=true;
    }
    dress(s.fitting);
    if(nextFit&&s.fitting?.id===nextFit.id)nextFit=null;
    // Voyage companions are selected on admission. Fetch the flank once
    // they are known, without putting an optional skin on the entry path.
    const fish=s.stage==='gallery'?0:club.ledger.fish;
    if(fish!==companion){
      companion=fish;
      if(fish&&fish!==2&&!loaded.has('koi'))request('koi').catch(warn);
    }
    // Resizing clears the WebGL buffer. Keep the last frame until we can replace it.
    if(pendingSize){render.resize(...pendingSize);pendingSize=null;}
    // The next room is complete. Retire the old bindings before the
    // first draw allocates the new room's GPU textures and buffers.
    if(checkScenery)releaseScenery();
    if(checkGear)releaseGear();
    if(render.draw(s)===false)return false;
    painted=true;
    return true;
  }
  function resize(...dims){pendingSize=dims;}
  function destroy(){closed=true;pending.clear();render?.destroy();}
  return {prepare,cancelPrepare,progress,resize,preselect,draw,warm,destroy,invalidate:()=>render?.invalidate(),capture:(s,mark)=>render.capture(s,mark),
    get renderer(){return render;},
    async poster(report){return (await start()).poster(window,report);},
    async open(v){
      target=v;
      await prepareKeys(preview?[...scenery(v),...skin(),'mineral','koi']:scenery(v));
      if(!closed&&!preview&&target===v)await stage(v);
    }};
}
module.exports={createPool,mapFile};
