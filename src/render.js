'use strict';
const {bufferSize}=require('./resolution.js');
const {createDevice}=require('./device.js');
const {decode,install,dropImage,evict,restoreImage}=require('./bitmap.js');
const {readKtx2}=require('./ktx2.js');
const {chooseTier}=require('./platform/quality.js');
const {billboards}=require('./billboards.js');
const S=require('./shaders.js');
const {COUNT}=require('./ripples.js');
const {FOREARM}=require('./arm.js');
const {frustum,palmRange}=require('./visibility.js');
const {R,landscape,landscapeAsync}=require('./expeditions.js');
const {cameraPitch,cameraYaw,wash}=require('./turn.js');
const {SUN,roomBatch,roomBatchAsync,orderByDepth,orderByDepthAsync,nextSlice,attribute}=require('./world.js');
const {BAY}=require('./venues.js');
const {views,layers}=require('./venue-maps.js');
const presets=require('./hands.js');
const {createReef}=require('./reef/index.js');
const {fittingView}=require('./fitting.js');
// The gallery camera follows the swimmer along the two loop courses (no fixed z).
const GALLERY_CAMERA={
  sunset:{x:BAY.origin-2.18,y:1.16,z:11.5,pitch:-.059,yaw:.074,span:22.7},
  rain:{x:-.85,y:.76,z:6.45,pitch:.030,yaw:.064,span:24},
  baths:{x:-3.54,y:1.06,z:16.1,pitch:.165,yaw:.114,span:18.2},
  station:{x:-.82,y:.93,z:23.4,pitch:.147,yaw:.025,span:20.9},
  aurora:{x:.15,y:1.19,pitch:.087,yaw:-.432,span:20.7},
  canyon:{x:-1.32,y:.87,z:18.84,pitch:.117,yaw:.036,span:20.1},
  reef:{x:2.53,y:2.07,pitch:.096,yaw:-.66,span:17.5}
};

function makeRenderer(T,canvas,textures,loadWorld,bay,fallback){
  let renderer;
  try{renderer=createDevice(T,canvas);}
  catch(e){e.needsWebGL=true;throw e;}
  const vec=(...p)=>new T.Vector3(...p);
  const BAY_DAY=vec(...SUN).normalize(),BAY_NIGHT=vec(.328,.162,-.934).normalize();
  const pack=(width,height=width,depthBuffer=true)=>new T.WebGLRenderTarget(width,height,{depthBuffer,stencilBuffer:false});
  const scene=new T.Scene(),spray=new T.Scene(),arms=new T.Scene(),camera=new T.PerspectiveCamera(74,1,.035,174);
  const solar=pack(2048),contact=pack(640);
  // The static solar map samples Z directly. The moving hand contact
  // map keeps its two-channel encoding for bilinear filtering.
  solar.texture.format=T.DepthFormat;contact.texture.format=T.RGFormat;
  for(const t of [textures.summits,textures.seafan,textures.whale])t.format=T.RedFormat;
  textures.spruce.format=textures.finish.format=T.RGFormat;
  solar.texture.minFilter=solar.texture.magFilter=T.NearestFilter;
  const baseMap=pack(1),mirrorMap=pack(1),mainMap=pack(1,1,false),soft=pack(1,1,false),glow=pack(1,1,false);
  const haloA=pack(1,1,false),halation=pack(1,1,false);
  mainMap.texture.name='mainMap';soft.texture.name='underlay';
  glow.texture.name='glow';haloA.texture.name='source';
  for(const sky of [textures.bay,textures.grove]){sky.flipY=false;sky.wrapS=T.RepeatWrapping;}
  for(const group of Object.values(views))for(const [layer,id] of Object.entries(group)){
    const tex=textures[id];
    tex.flipY=false;
    if(layer==='indirectMap'){
      // Chart gutters are for bilinear filtering at level zero only.
      tex.format=id==='light_rain'?T.RGFormat:T.RedFormat;
      tex.generateMipmaps=false;tex.minFilter=T.LinearFilter;
      continue;
    }
    // Weight the colour of leaves by coverage through the mip chain.
    if(layer==='plantMap'||layer==='pinnaMap'||layer==='fernMap')tex.premultiplyAlpha=true;
    if(layer!=='outlook')tex.anisotropy=4;
  }
  textures.tradecloud.flipY=textures.tradecloud.generateMipmaps=false;
  textures.tradecloud.minFilter=T.LinearFilter;
  for(const bake of [textures.loggia,textures.court,textures.vault]){
    bake.flipY=bake.generateMipmaps=false;bake.minFilter=T.LinearFilter;
  }
  const waveMap=textures.wave;waveMap.flipY=false;
  waveMap.wrapS=waveMap.wrapT=T.RepeatWrapping;
  const {dermis,pores,marble_01:stoneMap,teak_veneer:teakMap,finish:finishMap}=textures;
  dermis.flipY=false;dermis.anisotropy=4;
  for(const tex of [pores,stoneMap,teakMap,finishMap,textures.mineral,textures.gneiss,textures.strata,textures.headstone]){
    tex.flipY=false;tex.anisotropy=4;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
  }
  for(const tex of [textures.spruce,textures.summits,textures.seafan,textures.islets,textures.cabins,textures.yachts,textures.plaster,textures.whale,textures.koi])tex.flipY=false;
  textures.plaster.wrapS=T.RepeatWrapping;
  textures.summits.wrapS=T.RepeatWrapping;
  const waterMap=new T.DataTexture(new Uint8Array(4),1,1,T.RGBAFormat);
  waterMap.magFilter=waterMap.minFilter=T.LinearFilter;waterMap.generateMipmaps=false;
  // Blank sampler for hands with no albedo map.
  const blank=new T.DataTexture(new Uint8Array(4),1,1,T.RGBAFormat);
  blank.needsUpdate=true;
  const data={
    sun:vec(...SUN).normalize(),eye:vec(),look:vec(),upV:vec(),rightV:vec(),lens:new T.Vector2(),now:0,
    horizon:textures.bay,dermis,pores,stoneMap,teakMap,finishMap,handDepth:contact.texture,handCenter:vec(),
    mineral:stoneMap,rockMap:stoneMap,summits:textures.summits,firMap:textures.spruce,fanMap:textures.seafan,islets:textures.islets,
    yachts:textures.yachts,cabins:textures.cabins,plaster:textures.plaster,whaleSkin:textures.whale,koiSkin:textures.koi,
    mirror:0,solar:solar.texture,baseMap:baseMap.texture,mirrorMap:mirrorMap.texture,mainMap:mainMap.texture,
    underlay:soft.texture,glow:glow.texture,waveMap,bounce:textures.loggia,halation:halation.texture,px:new T.Vector2(),
    beacon:vec(),sweep:vec(),reefShade:new T.Vector4(),breakers:Array.from({length:4},()=>new T.Vector4()),
    droplets:new Float32Array(64),dropZones:new Float32Array(32),speed:0,
    waterMap,fieldInfo:vec(),pupilBeat:0,fish:0,fishBeat:0,night:0,wash:0,glint:0,garden:0,baths:0,station:0,lake:0,canyon:0,reef:0,reefRadius:0,orbit:0,eventGlow:0,eventAge:0,lights:0,stillness:0,veil:0,
    qualityTier:0,solarSize:2048,contactInv:1/640,hasHandShadow:1,
    bones:null,flipX:1,wristContact:new T.Vector2(),stepUV:new T.Vector2(),source:mainMap.texture,
    complexion:new T.Vector4(),lacquer:new T.Vector4(),sheen:new T.Vector4(),albedo:blank,tone:vec(),tint:vec(1,1,1),
    alloy:Array.from({length:8},()=>new T.Vector4())
  };
  const unis={};
  for(const key of Object.keys(data))unis[key]={value:data[key]};
  for(const key of layers)unis[key]={value:blank};
  const mats=new Set();
  let disposed=false;
  const nav=typeof navigator!=='undefined'?navigator:{};
  const mobileDevice=!!(nav.userAgentData?.mobile||/Android|iPhone|iPad|iPod/.test(nav.userAgent||'')||
    (nav.maxTouchPoints>1&&/^(MacIntel|iPhone|iPad|iPod)$/.test(nav.platform||'')));
  const hwTier=chooseTier({renderer:renderer.renderer,deviceMemory:nav.deviceMemory,hardwareConcurrency:nav.hardwareConcurrency});
  let qualityMode='auto',lastLimit=1920*1080,tier=0,solarSize=2048,contactSize=640;
  function computeTier(mode,limit){
    if(mode==='eco')return 2;
    if(mode==='high')return 0;
    if(limit<=1024*576)return 2;
    if(mobileDevice||limit<=1440*810||hwTier>=2)return 1;
    return 0;
  }
  function applyTier(next){
    const nextSolar=next===0?2048:1024;
    const nextContact=next===0?640:next===1?384:256;
    if(next===tier&&solarSize===nextSolar&&contactSize===nextContact)return;
    tier=next;
    unis.qualityTier.value=tier;
    renderer.setSkipLevels(tier>=2?1:0);
    if(solarSize!==nextSolar){
      solarSize=nextSolar;
      unis.solarSize.value=solarSize;
      solar.setSize(solarSize,solarSize);
      if(venue&&venue.id!=='baths'&&venue.id!=='aurora'&&venue.id!=='station'){
        if(venue.id==='reef')reef?.bake(renderer,solar,camera);
        else bakeShadow();
      }
    }
    if(contactSize!==nextContact){
      contactSize=nextContact;
      unis.contactInv.value=1/contactSize;
      contact.setSize(contactSize,contactSize);
    }
    if(W&&H){
      const ms=tier===0?.55:.5;
      const mw=Math.ceil(ms*W),mh=Math.ceil(ms*H);
      if(mirrorMap.width!==mw||mirrorMap.height!==mh)mirrorMap.setSize(mw,mh);
      if(tier>=2){haloA.dispose();halation.dispose();}
      else{
        const hw=Math.ceil(W/10),hh=Math.ceil(H/10);
        if(haloA.width!==hw||haloA.height!==hh){haloA.setSize(hw,hh);halation.setSize(hw,hh);}
      }
    }
  }
  function mat(v,f,depth=true){
    let m=new T.RawShaderMaterial({glslVersion:'300 es',vertexShader:'#define attribute in\n#define varying out\n'+v,fragmentShader:'#define varying in\n#define texture2D texture\n#define gl_FragColor outputPixel\nout highp vec4 outputPixel;\n'+f,uniforms:unis,side:T.DoubleSide,depthTest:depth,depthWrite:depth,blending:T.NoBlending});
    mats.add(m);return m;
  }
  const shadow=mat(S.shadowVert,S.architectureDepth),occluder=mat(S.contactVert,S.shadowFrag);
  occluder.side=T.FrontSide;
  // Draw at far depth after opaque surfaces. Only gaps in the hull, roof
  // and landscape need the ocean, cloud and aurora fragment programs.
  function background(v){
    const m=mat(S.skyVert,S.skyFrag(v));m.depthWrite=false;return m;
  }
  // Compile the destination while its assets load, but never keep a
  // full program set for every venue the player has visited.
  let active,upcoming;
  function effects(v){
    const water=mat(S.triVert,S.waterFrag(v),false);
    if(v.id==='reef')return {id:v.id,water,list:[water]};
    const sky=background(v),surface=mat(S.roomVert(false,v),S.roomFrag(false,v));
    return {id:v.id,water,sky,surface,list:[water,sky,surface]};
  }
  function releaseMaterials(list){
    if(list)for(const m of list){m.dispose();mats.delete(m);}
  }
  function prepareVenue(v){
    if(upcoming?.id===v.id)return;
    releaseMaterials(upcoming?.list);upcoming=null;
    if(active?.id===v.id)return;
    upcoming=effects(v);
    for(const m of upcoming.list)renderer.compile(m);
  }
  const [radiance,blur,post]=[S.softFrag(true),S.softFrag(false),S.postFrag].map(f=>mat(S.triVert,f,false));
  const emptyGeom=new T.BufferGeometry();
  const add=(geo,material)=>{const obj=new T.Mesh(geo,material);scene.add(obj);return obj;};
  let venue=null,architecture=[],trimRoom=null,reef,solarNight=-1;
  let staged=null,reefStaged=false,stageToken=0,stageTask=null;
  const uploadQueue=[];
  let uploadRaf=0;
  function clearUploads(){
    uploadQueue.length=0;
    if(uploadRaf){
      if(typeof cancelAnimationFrame==='function')cancelAnimationFrame(uploadRaf);
      clearTimeout(uploadRaf);
      uploadRaf=0;
    }
  }
  function pumpUploads(){
    uploadRaf=0;
    if(disposed||!uploadQueue.length)return;
    const start=performance.now();
    let count=0;
    while(uploadQueue.length){
      const item=uploadQueue.shift();
      if(item.ok&&!item.ok())continue;
      if(item.kind==='tex'){if(renderer.uploadTexture(item.value))count++;}
      else if(item.kind==='geo'){if(renderer.uploadGeometry(item.value))count++;}
      if(count>=2||performance.now()-start>3.5)break;
    }
    if(uploadQueue.length)scheduleUpload();
  }
  function scheduleUpload(){
    if(disposed||uploadRaf||!uploadQueue.length)return;
    if(typeof requestAnimationFrame==='function'&&!(typeof document!=='undefined'&&document.hidden)){
      uploadRaf=requestAnimationFrame(pumpUploads);
    }else uploadRaf=setTimeout(pumpUploads,0);
  }
  function queueUpload(kind,value,ok){
    if(disposed||!value)return;
    uploadQueue.push({kind,value,ok});
    scheduleUpload();
  }
  function queueTexture(tex){
    if(tex&&renderer.needsUpload(tex))queueUpload('tex',tex);
  }
  function disposeStaged(){
    if(staged){staged.geometry?.dispose();staged=null;}
  }
  function cancelStage(keep){
    if(keep&&staged?.id===keep.id&&(!stageTask||stageTask.id===keep.id))return;
    stageToken++;
    stageTask=null;
    if(!keep||staged?.id!==keep.id)disposeStaged();
    if(!keep||keep.id!=='reef')reefStaged=false;
    if(venue&&keep?.id===venue.id&&(venue.id==='baths'||venue.id==='aurora'||venue.id==='station'))solar.dispose();
  }
  function isReady(v){
    if(!v)return false;
    if(venue?.id===v.id)return true;
    if(v.id==='reef')return !!reef&&reefStaged;
    return staged?.id===v.id;
  }
  async function uploadVenueTextures(keys,cancelled){
    let slice=performance.now(),count=0;
    for(const key of keys){
      const tex=textures[key];
      if(!tex||!renderer.needsUpload(tex))continue;
      const big=tex.image.width*tex.image.height>=512*512;
      renderer.uploadTexture(tex);
      count++;
      if(big||count>=2||performance.now()-slice>3.5){
        await nextSlice();
        if(cancelled())return;
        slice=performance.now();count=0;
      }
    }
  }
  async function stageVenue(v,texKeys=[],night=false){
    if(disposed)return;
    if(venue?.id===v.id){
      await uploadVenueTextures(texKeys,()=>disposed);
      return;
    }
    if(isReady(v)&&!stageTask){
      await uploadVenueTextures(texKeys,()=>disposed);
      return;
    }
    if(stageTask?.id===v.id)return stageTask.promise;
    const token=++stageToken;
    if(staged?.id!==v.id)disposeStaged();
    if(v.id!=='reef')reefStaged=false;
    const cancelled=()=>disposed||token!==stageToken;
    const work=(async()=>{
      prepareVenue(v);
      if(v.id==='rain'){ensureRain();await nextSlice();if(cancelled())return;}
      else if(v.id===BAY.id){
        if(night)ensureLanterns();else ensureRegatta();
        await nextSlice();if(cancelled())return;
      }
      let geometry=null,trim=null;
      if(v.id!=='reef'){
        if(v.index>=3){
          geometry=await landscapeAsync(T,v,loadWorld(v),cancelled);
          if(!geometry||cancelled()){geometry?.dispose();return;}
          if(!v.loop){
            trim=await orderByDepthAsync(T,geometry,null,null,cancelled);
            if(!trim||cancelled()){geometry.dispose();return;}
          }
        }else{
          const worldData=loadWorld(v);
          if(!worldData||cancelled())return;
          const batch=await roomBatchAsync(T,worldData,cancelled);
          if(!batch||cancelled()){batch?.geometry?.dispose();return;}
          geometry=batch.geometry;trim=batch.trim;
        }
        await nextSlice();
        if(cancelled()){geometry.dispose();return;}
        renderer.uploadGeometry(geometry);
        await nextSlice();
        if(cancelled()){geometry.dispose();return;}
      }else if(reef){
        let slice=performance.now();
        for(const mesh of reef.layer.children){
          renderer.uploadGeometry(mesh.geometry);
          if(performance.now()-slice>4){
            await nextSlice();
            if(cancelled())return;
            slice=performance.now();
          }
        }
        await nextSlice();
        if(cancelled())return;
      }
      await uploadVenueTextures(texKeys,cancelled);
      if(cancelled()){geometry?.dispose();return;}
      // Pre-allocate screen targets (when already sized before first paint) and solar FBO across frames.
      if(W&&H){
        let built=0;
        const targets=tier<2?[baseMap,mirrorMap,mainMap,soft,glow,haloA,halation]:[baseMap,mirrorMap,mainMap,soft,glow];
        for(const rt of targets){
          if(renderer.prepareTarget(rt)&&++built>=2){
            built=0;
            await nextSlice();
            if(cancelled()){geometry?.dispose();return;}
          }
        }
        if(built){await nextSlice();if(cancelled()){geometry?.dispose();return;}}
      }
      const sunlit=v.id!=='baths'&&v.id!=='aurora'&&v.id!=='station';
      if(sunlit&&renderer.prepareTarget(solar)){
        await nextSlice();
        if(cancelled()){geometry?.dispose();return;}
      }
      if(v.id==='reef')reefStaged=true;
      else staged={id:v.id,geometry,trim};
    })();
    const entry={id:v.id,promise:work};
    stageTask=entry;
    try{await work;}
    finally{if(stageTask===entry)stageTask=null;}
  }
  const reefMaterials=[];
  async function prepareReef(){
    if(reef||disposed)return;
    // The pool coalesces concurrent loads. Keep the island's materials
    // together, including the animal shaders created on first sighting.
    function reefMaterial(...args){
      const m=mat(...args);
      reefMaterials.push(m);
      return m;
    }
    try{reef=await createReef(T,reefMaterial,S,()=>disposed,renderer.compile);}
    catch(e){releaseReef();throw e;}
  }
  function releaseReef(){
    reefStaged=false;
    reef?.dispose();
    reef=null;
    releaseMaterials(reefMaterials);
    reefMaterials.length=0;
  }
  function useVenue(s){
    if(venue===s.venue)return;
    for(const mesh of architecture){scene.remove(mesh);mesh.geometry.dispose();}
    venue=s.venue;trimRoom=null;solarNight=-1;
    if(rain&&venue.id!=='rain')dropRain();
    if(venue.id!==BAY.id){
      regatta=dropLayer(regatta);
      lanterns=dropLayer(lanterns);
      pupil=dropLayer(pupil);pupilUsed=false;
    }
    for(const key of layers)unis[key].value=textures[views[venue.id]?.[key]]||blank;
    if(active?.id!==venue.id){
      releaseMaterials(active?.list);
      if(upcoming?.id===venue.id){active=upcoming;upcoming=null;}
      else active=effects(venue);
    }
    for(const id of ['station','lake','canyon','reef'])unis[id].value=s[id]?1:0;
    unis.rockMap.value=s.canyon?textures.strata:s.lake?textures.gneiss:s.reef?textures.headstone:stoneMap;
    const sunlit=!s.baths&&!s.lake&&!s.station;
    unis.solar.value=sunlit?solar.texture:blank;
    if(!sunlit)solar.dispose();
    if(s.reef){disposeStaged();reef.bake(renderer,solar,camera);architecture=[];}
    else if(staged?.id===venue.id){
      architecture=[add(staged.geometry,active.surface)];
      trimRoom=staged.trim;
      staged=null;
    }else if(venue.index>=3){
      disposeStaged();
      const g=landscape(T,venue,loadWorld(venue));
      if(!s.lake)trimRoom=orderByDepth(T,g);
      architecture=[add(g,active.surface)];
    }
    else{
      disposeStaged();
      const batch=roomBatch(T,loadWorld(venue));
      architecture=[add(batch.geometry,active.surface)];
      trimRoom=batch.trim;
    }
    for(const mesh of architecture)mesh.frustumCulled=false;
    unis.garden.value=s.rain?1:0;
    unis.baths.value=s.baths?1:0;
    unis.bounce.value=s.baths?textures.vault:s.rain?textures.court:venue.id===BAY.id?textures.loggia:stoneMap;
    unis.horizon.value=s.reef?textures.tradecloud:s.rain?textures.grove:textures.bay;
    const night=(s.reef?s.club.ledger.tide:venue.id===BAY.id&&s.club.ledger.night)?1:0;
    unis.night.value=night;
    if(venue.id===BAY.id)data.sun.copy(night?BAY_NIGHT:BAY_DAY);
    else data.sun.set(...(s.station?[.24,.81,-.52]:s.lake?[.48,.67,-.53]:s.canyon?[.098,.255,-.96]:s.baths?[1,.218,-.143]:s.rain?[-.29,.54,-.82]:SUN)).normalize();
    if(sunlit&&!s.reef){bakeShadow();solarNight=night;}
  }
  function bakeShadow(){
    for(const m of architecture)m.geometry.setDrawRange(0,m.geometry.userData.bakeCount||Infinity);
    scene.overrideMaterial=shadow;
    renderer.setRenderTarget(solar);renderer.clear();renderer.render(scene,camera,true);
    scene.overrideMaterial=null;renderer.setRenderTarget(null);
  }

  // Each hand type is fetched when it is first chosen. Every pair of arms that has arrived stays
  // in the scene and only the chosen pair is drawn. The skin tone and the lacquer are uniforms,
  // so they switch at run time.
  const swimmers={},armView=frustum();
  let handId='male',skinMat=null;
  const wear={band:'',watch:''};
  function prepareSwimmer(source,id='male'){
    if(swimmers[id])return;
    // Every hand (art/scan.cjs) carries its own colour texture and a nail chart: only its material
    // compiles those inputs. The scene (including legs) keeps the original ones.
    if(!skinMat){
      skinMat=mat('#define HAND\n'+S.roomVert(true),S.roomFrag(true));
      skinMat.side=T.FrontSide;
    }
    const skin=skinMat;
    // Precompile first-swim materials so the first stroke never stalls on shader linking.
    for(const m of [skin,occluder,sprayMat,glintsMat,swimmersMat,kickMat,post,radiance,blur,shadow])renderer.compile(m);
    const paint=colourMap(source.albedo,source.tone),tone=vec(...source.tone),tint=vec(...source.tint);
    const meshes=[],worn=[],clips=[];
    const rig=require('./swimmer.js').makeSwimmer(T,(g,palette,side)=>{
      const arm=new T.Mesh(g,skin),clip=palmRange(T,g,palette,g.index.count,-side);
      clips.push({arm,clip});
      arm.onBeforeRender=(renderer,scene,camera,geometry,material)=>{
        const start=material===occluder?0:clip(arm.matrixWorld,armView,renderer.frame);
        const end=geometry.index.count;
        geometry.setDrawRange(start,end-start);
        unis.flipX.value=-side;
        if(piece.visible)data.wristContact.copy(piece.geometry.userData.contact);
        else data.wristContact.set(0,-100);
        unis.bones.value=palette;unis.albedo.value=paint.map;unis.tone.value=tone;unis.tint.value=tint;
        material.uniformsNeedUpdate=true;
      };
      // A wrist model rides the same forearm bone as the skin under it (art/gear.cjs) and is drawn with the
      // arm's material: same light, water and contact shadow. Band on the left arm, watch on the right.
      const piece=new T.Mesh(emptyGeom,skin);
      piece.frustumCulled=false;piece.visible=false;
      piece.onBeforeRender=(renderer,scene,camera,geometry,material)=>{
        const g=gears[piece.userData.id];
        unis.flipX.value=1;
        unis.bones.value=palette;unis.albedo.value=g.paint.map;unis.alloy.value=g.alloy;
        material.uniformsNeedUpdate=true;
      };
      arm.add(piece);worn.push(piece);
      arm.visible=id===handId;
      arms.add(arm);meshes.push(arm);return arm;
    },source,true);
    swimmers[id]={rig,meshes,worn,clips,paint};
    if(id===handId){
      for(const arm of meshes)queueUpload('geo',arm.geometry);
      for(const key in swimmers)if(key!==handId)evictHand(swimmers[key]);
    }else if(swimmers[handId]){
      evictHand(swimmers[id]);
    }
    queueTexture(dermis);queueTexture(pores);
    dressWrists();
  }
  // Wrist models (art/gear.cjs): one geometry per hand type, fitted at build time; shared texture and material.
  const gears={};
  function prepareGear(id,source){
    if(gears[id])return;
    const n=source.attributes.find(a=>a[0]==='atlas')[1].length/2,shapes={};
    const take=key=>source.attributes.find(a=>a[0]===key)[1];
    const kind=new Float32Array(n).fill(26),rig=new Float32Array(3*n);
    for(let i=0;i<n;i++){rig[3*i]=FOREARM;rig[3*i+1]=FOREARM;}
    for(const type of Object.keys(presets.HANDS)){
      const g=new T.BufferGeometry(),position=take('position_'+type),normal=take('normal_'+type);
      // Inner faces turn to the forearm's axis (bind-space z): they sit in the arm's shadow.
      const bake=new Float32Array(2*n);
      let lo=Infinity,hi=-Infinity;
      for(let i=0;i<n;i++){
        const x=position[3*i],y=position[3*i+1],r=Math.hypot(x,y)||1;
        // Measure strap width at the sides, excluding the dial or central bead.
        if(Math.abs(x)>.8*r){const z=position[3*i+2]*1000;lo=Math.min(lo,z);hi=Math.max(hi,z);}
        bake[2*i+1]=Math.max(0,-(normal[3*i]*x+normal[3*i+1]*y)/r);
      }
      g.userData.contact=new T.Vector2((lo+hi)*.5,(hi-lo)*.43);
      g.setAttribute('position',attribute(T,position,3));g.setAttribute('normal',attribute(T,normal,3));
      g.setAttribute('atlas',attribute(T,take('atlas'),2));g.setAttribute('bakeUV',attribute(T,bake,2));
      g.setAttribute('kind',attribute(T,kind,1));g.setAttribute('rig',attribute(T,rig,3));
      g.setIndex(attribute(T,Uint16Array.from(take('index')),1));
      shapes[type]=g;
    }
    const alloy=Array.from({length:8},(_,i)=>new T.Vector4(...source.alloy.slice(4*i,4*i+4)));
    gears[id]={shapes,alloy,paint:colourMap(source.albedo,[.5,.5,.5])};
    dressWrists();
  }
  function releaseGear(id){
    const {shapes,paint}=gears[id];
    for(const g of Object.values(shapes))g.dispose();
    paint.target.dispose();evict(paint.target);
    paint.flat.dispose();
    paint.map=null;
    delete gears[id];
  }
  // A model that has not arrived yet is simply not drawn; the platform fetches it before the swimmer enters.
  function setWear(next){
    if(next.band===wear.band&&next.watch===wear.watch)return;
    Object.assign(wear,next);dressWrists();invalidate();
  }
  function dressWrists(){
    for(const type in swimmers){
      const {worn}=swimmers[type];
      ['band','watch'].forEach((slot,i)=>{
        const g=gears[wear[slot]],piece=worn[i];
        piece.visible=!!g;
        piece.geometry=g?g.shapes[type]:emptyGeom;
        piece.userData.id=wear[slot];
      });
    }
  }
  // The texture travels inside the hand's mesh file as a compressed image. It decodes in the background;
  // until then the arm is drawn in the flat tone of the forearm.
  function colourMap(image,tone){
    const flat=new T.DataTexture(Uint8Array.from([...tone.map(v=>Math.round(v*255)),255]),1,1,T.RGBAFormat);
    flat.needsUpdate=true;
    const blob=new Blob([image.bytes],{type:image.type});
    const map=new T.Texture();
    map.flipY=false;map.anisotropy=4;
    const paint={map:flat,target:map,flat,evicted:false};
    decode(blob,map).then(picture=>{
      if(disposed||!paint.map){picture.close?.();return;}
      if(paint.evicted){picture.close?.();map.asset=blob;return;}
      install(map,blob,picture);
      paint.map=map;invalidate();
      queueUpload('tex',map,()=>!disposed&&!paint.evicted&&paint.map===map);
    },e=>console.warn(e));
    return paint;
  }
  function evictHand(sw){
    if(sw.paint.evicted)return;
    sw.paint.evicted=true;
    sw.paint.target.dispose();
    dropImage(sw.paint.target);
    sw.paint.map=sw.paint.flat;
    for(const arm of sw.meshes)arm.geometry.dispose();
  }
  function reviveHand(sw){
    if(!sw.paint.evicted)return;
    sw.paint.evicted=false;
    const map=sw.paint.target;
    if(map.asset){
      restoreImage(map).then(()=>{
        if(disposed||sw.paint.evicted||!map.image)return;
        sw.paint.map=map;invalidate();
        queueUpload('tex',map,()=>!disposed&&!sw.paint.evicted&&sw.paint.map===map);
      },e=>console.warn(e));
    }
  }
  // An unknown or empty id leaves the nails bare.
  function setNail(id){
    const coat=presets.NAILS[presets.nail(id)||'none'];
    data.lacquer.set(...coat.color,coat.cover);data.sheen.set(coat.gloss,coat.pearl,0,0);
    invalidate();
  }
  // An unknown or empty id keeps the current hand.
  function setHand(id){
    handId=presets.hand(id)||handId;
    const ready=!!swimmers[handId];
    for(const key in swimmers){
      const sw=swimmers[key],chosen=key===handId;
      for(const arm of sw.meshes)arm.visible=chosen;
      if(chosen)reviveHand(sw);
      else if(ready)evictHand(sw);
    }
    data.complexion.set(...presets.HANDS[handId].complexion,0,0);
    invalidate();
  }
  function anyPalmVisible(state){
    const sw=swimmers[handId];
    if(!sw)return false;
    const frame=GALLERY_CAMERA[venue.id];
    const sway=state.stage==='gallery'?.011*Math.sin(.32*state.time):0;
    const pitch=at(cameraPitch(state),frame.pitch)+(state.photo?.pitch||0);
    const yaw=at(cameraYaw(state),frame.yaw+sway)+(state.photo?.yaw||0);
    camera.position.set(at(state.x,frame.x),at(state.y,frame.y),at(state.z,frame.z??state.z));
    camera.rotation.set(pitch,-yaw,state.roll+state.twist,'YXZ');
    camera.updateMatrixWorld();
    armView.prepare(camera,false);
    for(const {arm,clip} of sw.clips){
      if(!arm.visible)continue;
      arm.updateWorldMatrix(false,false);
      if(clip(arm.matrixWorld,armView,renderer.frame)===0)return true;
    }
    return false;
  }
  function handShadow(s){
    data.handCenter.set(s.x,s.y,s.z);
    const sw=swimmers[handId],hideGear=tier>=2&&sw;
    let saved;
    if(hideGear){
      saved=sw.worn.map(p=>p.visible);
      for(const p of sw.worn)p.visible=false;
    }
    arms.overrideMaterial=occluder;
    renderer.setRenderTarget(contact);renderer.clear();renderer.render(arms,camera);
    renderer.discardDepth();
    arms.overrideMaterial=null;
    if(hideGear)for(let i=0;i<sw.worn.length;i++)sw.worn[i].visible=saved[i];
  }
  const kickMat=mat(S.roomVert(false),S.roomFrag(false));
  kickMat.side=T.FrontSide;
  let legs=null;
  function ensureLegs(){
    if(!legs)legs=require('./kick.js').makeKick(T,g=>add(g,kickMat));
    return legs;
  }
  // Billboards have a spherical normal and a world-space trajectory.
  let sprayMat;
  function waterEntry(){
    // Each particle owns one origin and velocity, shared by all four corners.
    const g=billboards(T,1);
    g.isInstancedBufferGeometry=true;g.instanceCount=0;
    const born=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4);
    const vel=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4);
    const bornArr=born.array,velArr=vel.array;
    for(let i=0;i<COUNT;i++)bornArr[i*4+3]=-32;
    g.setAttribute('origin',born);g.setAttribute('velocity',vel);
    sprayMat=mat(S.sprayVert,S.sprayFrag,false);
    const obj=new T.Mesh(g,sprayMat);obj.frustumCulled=false;
    spray.add(obj);
    let pool,epoch,cursor=0,last=-Infinity,maxSlot=0,ring=0;
    function addDirty(attr,lo,hi){
      const ranges=attr.dirtyRanges||(attr.dirtyRanges=[]);
      const item=attr.itemSize,off=lo*item,len=(hi-lo+1)*item;
      if(ranges.length>=4){
        let a=off,b=off+len;
        for(let i=0;i<ranges.length;i++){a=Math.min(a,ranges[i][0]);b=Math.max(b,ranges[i][0]+ranges[i][1]);}
        ranges.length=0;ranges.push([a,b-a]);
      }else ranges.push([off,len]);
    }
    return field=>{
      const now=unis.now.value;
      if(pool!==field||epoch!==field.epoch){
        pool=field;epoch=field.epoch;cursor=0;last=-Infinity;ring=0;
        if(maxSlot>0){
          for(let i=0;i<maxSlot;i++)bornArr[i*4+3]=-32;
          maxSlot=0;
        }
        born.dirtyRanges=vel.dirtyRanges=null;
      }
      const end=field.births;
      if(cursor!==end){
        let scan=0,spanLo=-1,spanHi=-1;
        const flush=()=>{if(spanLo>=0){addDirty(born,spanLo,spanHi);addDirty(vel,spanLo,spanHi);spanLo=spanHi=-1;}};
        for(let i=Math.max(cursor,end-COUNT);i<end;i++){
          const a=field.particles[i%COUNT];
          while(scan<COUNT&&now-bornArr[scan*4+3]<=1.22)scan++;
          const slot=scan<COUNT?scan++:ring++%COUNT;
          const k=slot*4;
          bornArr[k]=a.x;bornArr[k+1]=a.y;bornArr[k+2]=a.z;bornArr[k+3]=a.birth;
          velArr[k]=a.vx;velArr[k+1]=a.vy;velArr[k+2]=a.vz;velArr[k+3]=a.radius;
          if(slot>=maxSlot)maxSlot=slot+1;
          last=Math.max(last,a.birth);
          if(spanLo>=0&&slot===spanHi+1)spanHi=slot;
          else{flush();spanLo=spanHi=slot;}
        }
        flush();
        vel.needsUpdate=born.needsUpdate=true;cursor=end;
      }
      while(maxSlot>0&&now-bornArr[(maxSlot-1)*4+3]>1.22)maxSlot--;
      g.instanceCount=maxSlot;
      return obj.visible=maxSlot>0&&now-last<1.28;
    };
  }
  const droplets=waterEntry();
  // Project each bead's complete footprint, including the curved trail,
  // onto 16 columns and 16 rows. A pixel only tests their intersection.
  function lensDrops(beads){
    const {droplets,dropZones}=data;
    dropZones.fill(0);
    for(let i=0;i<beads.length;i++){
      const d=beads[i];
      if(d.a<.001)continue;
      const k=i*4,bit=1<<i,r=Math.max(.0001,d.r),rx=1.28*r*data.lens.y/data.lens.x;
      droplets[k]=d.x;droplets[k+1]=d.y;droplets[k+2]=d.r;droplets[k+3]=d.a;
      const left=Math.max(0,Math.floor((d.x-rx)*16)),right=Math.min(15,Math.floor((d.x+rx)*16));
      const bottom=Math.max(0,Math.floor((d.y-1.56*r)*16)),top=Math.min(15,Math.floor((d.y+8.85*r)*16));
      for(let x=left;x<=right;x++)dropZones[x]|=bit;
      for(let y=bottom;y<=top;y++)dropZones[y+16]|=bit;
    }
  }
  let glintsMat,swimmersMat,pupil,pupilUsed=false;
  function dropLayer(obj){
    if(!obj)return null;
    for(const m of obj.layer.children){m.material?.dispose();mats.delete(m.material);}
    obj.dispose();
    return null;
  }
  function preparePupil(){
    if(!pupil){
      pupil=require('./pupil.js').pupil(T,mat);
      for(const mesh of pupil.layer.children)renderer.compile(mesh.material);
    }
    return pupil;
  }
  const glints=require('./gleam.js').makeGleam(T,(...a)=>glintsMat=mat(...a));
  let lanterns=null,regatta=null;
  function ensureLanterns(){
    if(!lanterns){
      lanterns=require('./night.js').lanterns(T,mat);
      for(const mesh of lanterns.layer.children)renderer.compile(mesh.material);
    }
    return lanterns;
  }
  function ensureRegatta(){
    if(!regatta){
      regatta=require('./regatta.js').regatta(T,mat,S.root);
      for(const mesh of regatta.layer.children)renderer.compile(mesh.material);
    }
    return regatta;
  }
  const swimmersBelow=require('./companions.js').companions(T,(...a)=>swimmersMat=mat(...a));
  // Start linking the opening bay and core swim programs while images and meshes decode.
  if(bay){
    prepareVenue(BAY);
    for(const m of [post,radiance,blur,shadow,occluder,sprayMat,glintsMat,swimmersMat,kickMat])renderer.compile(m);
  }
  let glinting=false,following=false;
  // One screen-aligned stroke per falling drop. The shader uses the same
  // world-space cell and phase as its impact ring on the surface.
  function shower(){
    const geometry=new T.BufferGeometry(),points=[],indices=[];
    for(let layer=0;layer<2;layer++)for(let z=-17;z<=17;z++)for(let x=-7;x<=7;x++){
      const i=points.length/3;
      for(let j=0;j<4;j++)points.push(x,z,layer*4+j);
      indices.push(i,i+1,i+2,i+2,i+1,i+3);
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setIndex(indices);
    const drops=mat(S.rainVert,S.rainFrag,false);
    drops.transparent=true;drops.blending=1; // THREE.NormalBlending
    const mesh=new T.Mesh(geometry,drops);mesh.frustumCulled=false;
    spray.add(mesh);return mesh;
  }
  let rain=null;
  function ensureRain(){
    if(!rain){
      rain=shower();
      renderer.compile(rain.material);
    }
    return rain;
  }
  function dropRain(){
    if(!rain)return;
    spray.remove(rain);rain.geometry.dispose();
    rain.material.dispose();mats.delete(rain.material);
    rain=null;
  }
  async function warmSwimmer(){
    if(disposed)return;
    for(const m of [occluder,sprayMat,glintsMat,swimmersMat,kickMat,post,radiance,blur,shadow])renderer.compile(m);
    if(skinMat)renderer.compile(skinMat);
    queueTexture(dermis);queueTexture(pores);
    if(!legs){
      await nextSlice();
      if(disposed)return;
      ensureLegs();
    }
    if(renderer.prepareTarget(contact))await nextSlice();
  }
  let W=0,H=0,baseFov=84,arrival=1;
  function focalLength(burst,zoom=1){
    const gallery=2*Math.atan(18/GALLERY_CAMERA[venue?.id||BAY.id].span/camera.aspect)*180/Math.PI;
    const fov=baseFov+4.32*burst+(gallery-baseFov)*arrival;
    const next=zoom===1?fov:360/Math.PI*Math.atan(Math.tan(fov*Math.PI/360)/zoom);
    if(data.lens.y>0&&camera.fov===next&&data.lens.x===camera.aspect*data.lens.y)return;
    camera.fov=next;
    camera.updateProjectionMatrix();
    const th=Math.tan(camera.fov*Math.PI/360);
    data.lens.set(th*camera.aspect,th);
  }
  function resize(w,h,pixelRatio,limit,scale){
    [W,H]=bufferSize(w,h,pixelRatio,limit,scale);
    lastLimit=limit;
    applyTier(computeTier(qualityMode,lastLimit));
    renderer.setSize(W,H,false);
    camera.aspect=w/h;
    baseFov=84-17*Math.min(1,Math.max(0,(w/h-.6)/1.15));
    focalLength(0);
    const ms=tier===0?.55:.5;
    baseMap.setSize(W,H); mirrorMap.setSize(Math.ceil(ms*W),Math.ceil(ms*H));mainMap.setSize(W,H);
    soft.setSize(Math.ceil(W/4),Math.ceil(H/4));glow.setSize(soft.width,soft.height);
    if(tier<2){haloA.setSize(Math.ceil(W/10),Math.ceil(H/10));halation.setSize(haloA.width,haloA.height);}
    else{haloA.dispose();halation.dispose();}
    data.px.set(1/W,1/H);
    invalidate();
  }
  function quad(pass,target){
    renderer.setRenderTarget(target);renderer.fullscreen(pass);
  }
  const at=(a,b)=>a+(b-a)*arrival;
  function needMirror(state){
    const frame=GALLERY_CAMERA[venue.id];
    const eyeY=at(state.y,frame.y);
    if(eyeY>=-.06)return true;
    const pitch=at(cameraPitch(state),frame.pitch)+(state.photo?.pitch||0);
    const roll=state.roll+state.twist;
    const maxRayY=Math.sin(pitch)+Math.abs(Math.cos(pitch))*(Math.abs(Math.sin(roll))*data.lens.x+Math.abs(Math.cos(roll))*data.lens.y);
    return maxRayY>=-.02;
  }
  function view(state,refl){
    const h=refl?-1:1;
    unis.mirror.value=refl?1:0;
    const frame=GALLERY_CAMERA[venue.id];
    const sway=state.stage==='gallery'?.011*Math.sin(.32*state.time):0;
    const pitch=(at(cameraPitch(state),frame.pitch)+(state.photo?.pitch||0))*h;
    const yaw=at(cameraYaw(state),frame.yaw+sway)+(state.photo?.yaw||0);
    camera.position.set(at(state.x,frame.x),h*at(state.y,frame.y),at(state.z,frame.z??state.z));
    camera.rotation.set(pitch,-yaw,(state.roll+state.twist)*h,'YXZ'); camera.updateMatrixWorld();
    data.eye.copy(camera.position);
    data.look.setFromMatrixColumn(camera.matrixWorld,2).negate();
    data.rightV.setFromMatrixColumn(camera.matrixWorld,0);
    data.upV.setFromMatrixColumn(camera.matrixWorld,1);
    renderer.setView(data,unis,camera);
    if(trimRoom)trimRoom(camera,refl);
    renderer.setRenderTarget(refl?mirrorMap:baseMap);renderer.clear();
    if(state.reef){reef.place(state,refl,camera);renderer.render(reef.layer,camera);}
    else renderer.render(scene,camera);
    if(arms.visible){armView.prepare(camera,refl);renderer.render(arms,camera);}
    renderer.fullscreen(state.reef?reef.sky:active.sky);
    if(state.reef)renderer.render(reef.animals,camera);
    if(state.drill?.kind==='escort')renderer.render(pupil.layer,camera);
    if(following&&(!refl||camera.position.y>=0))renderer.render(swimmersBelow.layer,camera);
    if(venue.id===BAY.id)renderer.render((unis.night.value?ensureLanterns():ensureRegatta()).layer,camera);
    if(glinting)renderer.render(glints.layer,camera);
    renderer.discardDepth();
  }
  let lastFrame=null,backdrop=-1,revision=-1;
  function invalidate(){backdrop=-1;lastFrame=null;}
  function pictures(all=false){
    return [...Object.values(textures),
      ...Object.values(swimmers).filter(s=>all||!s.paint.evicted).map(s=>s.paint.target),
      ...Object.values(gears).map(g=>g.paint.target)];
  }
  async function restore(){
    renderer.reset();
    // A restored context may no longer expose ASTC. Replace even queued
    // (not yet uploaded) compressed maps, but never the swimmer or gear.
    const keys=new Map(Object.entries(textures).map(([key,t])=>[t,key]));
    await Promise.all(pictures().map(t=>restoreImage(t,readKtx2,
      !renderer.astc&&keys.has(t)?()=>fallback(keys.get(t)):null)));
    // Render targets have lost their contents, including the static venue shadow.
    revision=-1;venue=null;solarNight=-1;invalidate();
  }
  function draw(s){
    if(!W||!H||(s.reef&&!reef))return;
    const mode=s.club?.ledger?.quality||'auto';
    if(mode!==qualityMode){qualityMode=mode;applyTier(computeTier(qualityMode,lastLimit));}
    if(s.fitting)s=fittingView(s);
    data.complexion.z=s.stage==='fitting'?1:0;
    const gallery=s.stage==='gallery';
    // A paused pool does not change: one frame is enough.
    if(lastFrame===s.time&&venue===s.venue&&s.stage==='paused')return;
    const redraw=!gallery||venue!==s.venue||backdrop<0||s.time<backdrop||s.time-backdrop>=.049;
    renderer.beginFrame();
    lastFrame=s.time;
    const time=s.time;unis.now.value=time;
    unis.mineral.value=textures.mineral.asset?textures.mineral:stoneMap;
    useVenue(s);
    unis.night.value=(s.reef?s.club.ledger.tide:venue.id===BAY.id&&s.club.ledger.night)?1:0;
    if(venue.id===BAY.id){
      data.sun.copy(unis.night.value?BAY_NIGHT:BAY_DAY);
      if(unis.night.value&&regatta)regatta=dropLayer(regatta);
      else if(!unis.night.value&&lanterns)lanterns=dropLayer(lanterns);
      if(solarNight!==unis.night.value){bakeShadow();solarNight=unis.night.value;}
    }
    unis.eventAge.value=s.time-s.sceneAt;
    unis.eventGlow.value=Math.max(0,Math.min(1,(s.time-s.sceneAt)*2,(s.sceneAt+5-s.time)*.55));
    unis.orbit.value=s.lake?s.advance/R:0;unis.lights.value=Math.min(3,s.breaths);
    if(s.reef)reef.update(s,unis);
    if(s.lake){
      architecture[0].position.set(-R,0,s.z);
      architecture[0].rotation.y=-s.advance/R;
    }
    unis.stillness.value=s.stillness;
    unis.veil.value=wash(s);
    if(rain)rain.visible=s.rain&&s.y>.018;
    else if(s.rain&&s.y>.018)ensureRain().visible=true;
    // Settle from the gallery camera into the actual swimmer's eyes. Input
    // can interrupt the approach and propels the body on the same frame.
    const u=gallery?0:Math.max(0,Math.min(1,(s.age-.32)/1.91));
    arrival=1-u*u*(3-2*u);
    if(s.mode!=='idle')arrival*=Math.max(0,1-(s.time-s.started)/.61)**2;
    if(s.photo)arrival=0;
    focalLength(s.club.ledger.calm?s.burst*.28:s.burst,s.photo?.zoom);
    const field=s.water;
    if(waterMap.image.data!==field.pixels)waterMap.image={width:field.N,height:field.N,data:field.pixels};
    if(revision!==field.revision){
      revision=field.revision;
      data.fieldInfo.set(field.texture(),field.S/field.N,.5/field.N);
      waterMap.needsUpdate=true;
    }
    lensDrops(s.beads);
    unis.glint.value=s.glint;
    unis.wash.value=Math.min(5,s.time-s.emerged);
    unis.speed.value=s.speed;
    const hasSpray=droplets(field);
    glinting=glints.update(s);
    // Queue linking behind the first finish, before the player can accept the invitation.
    if(!pupil&&s.race?.done&&s.venue===BAY&&s.club.dayIndex===0)preparePupil();
    if(s.drill?.kind==='escort'){pupilUsed=true;preparePupil().update(s,unis);}
    else if(pupil&&pupilUsed){pupil=dropLayer(pupil);pupilUsed=false;}
    following=!s.drill&&(s.club.ledger.fish===2||!!textures.koi.asset)&&swimmersBelow.update(s,unis);
    if(legs||s.turn>.013&&s.turn<2.19&&!s.entry?.open)ensureLegs()(s);
    // The chosen hand is fetched on demand; until its mesh arrives there is nothing to pose.
    arms.visible=arrival<.72&&s.photo?.hands!==false&&!!swimmers[handId];
    if(arms.visible){
      swimmers[handId].rig.update(s);
      const cast=anyPalmVisible(s);
      unis.hasHandShadow.value=cast?1:0;
      if(cast)handShadow(s);
    }else unis.hasHandShadow.value=0;
    // In the gallery the camera pans at most 0.2 degrees per second.
    // Reuse both aligned views between slow pans; water, rain and post stay live.
    if(redraw){
      if(needMirror(s))view(s,true);
      view(s,false);
      backdrop=gallery?s.time:-1;
    }else renderer.setView(data,unis,camera);
    quad(active.water,mainMap);
    if(hasSpray||rain?.visible){
      // On eco skip the full-res blitFramebuffer TBDR round-trip and refract baseMap directly.
      if(hasSpray){
        if(tier>=2)unis.underlay.value=baseMap.texture;
        else{unis.underlay.value=soft.texture;renderer.copy(mainMap,soft);}
      }
      renderer.setRenderTarget(mainMap);renderer.render(spray,camera);
    }
    unis.source.value=mainMap.texture;
    data.stepUV.set(4/W,0);quad(radiance,soft);
    unis.source.value=soft.texture;
    data.stepUV.set(0,4/H);quad(blur,glow);
    if(tier<2){
      unis.halation.value=halation.texture;
      unis.source.value=glow.texture;
      data.stepUV.set(16/W,0);quad(blur,haloA);
      unis.source.value=haloA.texture;
      data.stepUV.set(0,16/H);quad(blur,halation);
    }else unis.halation.value=glow.texture;
    quad(post,null);
  }
  // Release bindings for the lost context. Keep compressed sources and mesh data.
  function releaseGPU(){
    stageToken++;stageTask=null;reefStaged=false;disposeStaged();clearUploads();
    dropRain();regatta=dropLayer(regatta);lanterns=dropLayer(lanterns);pupil=dropLayer(pupil);pupilUsed=false;
    for(const x of [baseMap,mirrorMap,solar,contact,mainMap,soft,glow,haloA,halation,waterMap,...pictures(true),...Object.values(swimmers).map(s=>s.paint.flat),...Object.values(gears).map(g=>g.paint.flat),emptyGeom,...mats,blank,...Object.values(gears).flatMap(g=>Object.values(g.shapes))])x.dispose();
    for(const layer of [scene,arms,spray])layer.traverse(obj=>{if(obj.geometry)obj.geometry.dispose();});
    reef?.dispose();glints.dispose();swimmersBelow.dispose();
  }
  function destroy(){
    disposed=true;
    releaseGPU();
    for(const tex of pictures(true))evict(tex);
    renderer.dispose();
  }
  function capture(s,mark){
    const frame=()=>{invalidate();draw(s);return renderer.domElement;};
    return mark&&s.photo&&s.reef&&reef?reef.portrait(s,frame,mark):frame();
  }
  return {resize,draw,capture,lens:data.lens,prepareVenue,stageVenue,cancelStage,isReady,queueTexture,warmSwimmer,prepareReef,releaseReef,prepareSwimmer,prepareGear,releaseGear,setHand,setNail,setWear,invalidate,releaseGPU,restore,destroy,
    get astc(){return renderer.astc;},get renderer(){return renderer.renderer;}};
}
module.exports={makeRenderer};
