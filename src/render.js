'use strict';
const {createDevice}=require('./device.js');
const {decode,install,evict,restoreImage}=require('./bitmap.js');
const {billboards}=require('./billboards.js');
const S=require('./shaders.js');
const {COUNT}=require('./ripples.js');
const {FOREARM}=require('./arm.js');
const {frustum,palmRange}=require('./visibility.js');
const {R,landscape}=require('./expeditions.js');
const {cameraPitch,cameraYaw,wash}=require('./turn.js');
const {SUN,roomBatch,orderByDepth,attribute}=require('./world.js');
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

function makeRenderer(T,canvas,textures,loadWorld,bay){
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
    waterMap,fieldInfo:vec(),fish:0,fishBeat:0,night:0,wash:0,glint:0,garden:0,baths:0,station:0,lake:0,canyon:0,reef:0,reefRadius:0,orbit:0,eventGlow:0,eventAge:0,lights:0,gear:0,stillness:0,veil:0,
    bones:null,flipX:1,bandWidth:1,stepUV:new T.Vector2(),source:mainMap.texture,
    complexion:new T.Vector4(),lacquer:new T.Vector4(),sheen:new T.Vector4(),albedo:blank,tone:vec(),tint:vec(1,1,1),
    alloy:Array.from({length:8},()=>new T.Vector4())
  };
  const unis={};
  for(const key of Object.keys(data))unis[key]={value:data[key]};
  for(const key of layers)unis[key]={value:blank};
  const mats=new Set();
  let disposed=false;
  function mat(v,f,depth=true){
    let m=new T.RawShaderMaterial({glslVersion:'300 es',vertexShader:'#define attribute in\n#define varying out\n'+v,fragmentShader:'#define varying in\n#define texture2D texture\n#define gl_FragColor outputPixel\nout highp vec4 outputPixel;\n'+f,uniforms:unis,side:T.DoubleSide,depthTest:depth,depthWrite:depth,blending:T.NoBlending});
    mats.add(m);return m;
  }
  const shadow=mat(S.shadowVert,S.architectureDepth),occluder=mat(S.contactVert,S.shadowFrag);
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
    try{reef=await createReef(T,reefMaterial,S,()=>disposed);}
    catch(e){releaseReef();throw e;}
  }
  function releaseReef(){
    reef?.dispose();
    reef=null;
    releaseMaterials(reefMaterials);
    reefMaterials.length=0;
  }
  function useVenue(s){
    if(venue===s.venue)return;
    for(const mesh of architecture){scene.remove(mesh);mesh.geometry.dispose();}
    venue=s.venue;trimRoom=null;solarNight=-1;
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
    if(s.reef){reef.bake(renderer,solar,camera);architecture=[];}
    else if(venue.index>=3){
      const g=landscape(T,venue,loadWorld(venue));
      if(!s.lake)trimRoom=orderByDepth(T,g);
      architecture=[add(g,active.surface)];
    }
    else{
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
  // What the wrists wear (setWear): the procedural band variant, and the band and watch models by id.
  const wear={gear:0,band:'',watch:''};
  function prepareSwimmer(source,id='male'){
    if(swimmers[id])return;
    // Every hand (art/scan.cjs) carries its own colour texture and a nail chart: only its material
    // compiles those inputs. The scene (including legs) keeps the original ones.
    const skin=skinMat??=mat('#define HAND\n'+S.roomVert(true),S.roomFrag(true));
    const paint=colourMap(source.albedo,source.tone),tone=vec(...source.tone),tint=vec(...source.tint);
    const meshes=[],worn=[];
    const rig=require('./swimmer.js').makeSwimmer(T,(g,palette,side)=>{
      const arm=new T.Mesh(g,skin),clip=palmRange(T,g,palette,source.plainIndexCount,-side);
      if(side>0)arm.userData.end=source.plainIndexCount;
      arm.onBeforeRender=(renderer,scene,camera,geometry,material)=>{
        const start=material===occluder?0:clip(arm.matrixWorld,armView,renderer.frame);
        const end=arm.userData.end??geometry.index.count;
        geometry.setDrawRange(start,end-start);
        unis.flipX.value=-side;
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
    swimmers[id]={rig,meshes,worn,paint,plain:source.plainIndexCount};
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
      for(let i=0;i<n;i++){
        const x=position[3*i],y=position[3*i+1],r=Math.hypot(x,y)||1;
        bake[2*i+1]=Math.max(0,-(normal[3*i]*x+normal[3*i+1]*y)/r);
      }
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
    paint.map.dispose();evict(paint.map);
    paint.map=null;
    delete gears[id];
  }
  // gear: procedural band variant (0 deep weave, 1 coral cord); band / watch: model ids, '' for none.
  // A model that has not arrived yet is simply not drawn; the platform fetches it before the swimmer enters.
  function setWear(next){
    if(next.gear===wear.gear&&next.band===wear.band&&next.watch===wear.watch)return;
    Object.assign(wear,next);dressWrists();invalidate();
  }
  function dressWrists(){
    for(const type in swimmers){
      const {meshes,worn,plain}=swimmers[type];
      ['band','watch'].forEach((slot,i)=>{
        const g=gears[wear[slot]],piece=worn[i];
        piece.visible=!!g;
        piece.geometry=g?g.shapes[type]:emptyGeom;
        piece.userData.id=wear[slot];
      });
      // The procedural band is the tail of the left arm's index buffer: leave it out under a band model.
      meshes[0].userData.end=wear.band?plain:null;
    }
  }
  // The texture travels inside the hand's mesh file as a compressed image. It decodes in the background;
  // until then the arm is drawn in the flat tone of the forearm.
  function colourMap(image,tone){
    const flat=new T.DataTexture(Uint8Array.from([...tone.map(v=>Math.round(v*255)),255]),1,1,T.RGBAFormat);
    flat.needsUpdate=true;
    const paint={map:flat},blob=new Blob([image.bytes],{type:image.type});
    const map=new T.Texture();
    map.flipY=false;map.anisotropy=4;
    decode(blob,map).then(picture=>{
      if(disposed||!paint.map){picture.close?.();return;}
      install(map,blob,picture);
      paint.map=map;flat.dispose();invalidate();
    },e=>console.warn(e));
    return paint;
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
    for(const key in swimmers)for(const arm of swimmers[key].meshes)arm.visible=key===handId;
    data.complexion.set(...presets.HANDS[handId].complexion,0,0);
    invalidate();
  }
  function handShadow(s){
    data.handCenter.set(s.x,s.y,s.z);
    arms.overrideMaterial=occluder;
    renderer.setRenderTarget(contact);renderer.clear();renderer.render(arms,camera);
    arms.overrideMaterial=null;
  }
  const kickMat=mat(S.roomVert(false),S.roomFrag(false));
  const legs=require('./kick.js').makeKick(T,g=>add(g,kickMat));
  // Billboards have a spherical normal and a world-space trajectory.
  function waterEntry(){
    // Each particle owns one origin and velocity, shared by all four corners.
    const g=billboards(T,1);
    g.isInstancedBufferGeometry=true;g.instanceCount=0;
    const born=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4);
    const vel=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4);
    g.setAttribute('origin',born);g.setAttribute('velocity',vel);
    const obj=new T.Mesh(g,mat(S.sprayVert,S.sprayFrag,false));obj.frustumCulled=false;
    spray.add(obj);
    let pool,epoch,cursor,last;
    return field=>{
      if(pool!==field||epoch!==field.epoch){
        pool=field;epoch=field.epoch;cursor=0;last=-Infinity;
      }
      const end=field.births;
      if(cursor!==end){
        for(let i=Math.max(cursor,end-COUNT);i<end;i++){
          const j=i%COUNT,a=field.particles[j];
          born.setXYZW(j,a.x,a.y,a.z,a.birth);
          vel.setXYZW(j,a.vx,a.vy,a.vz,a.radius);
          last=Math.max(last,a.birth);
        }
        vel.needsUpdate=born.needsUpdate=true;cursor=end;
      }
      g.instanceCount=Math.min(COUNT,end);
      return obj.visible=unis.now.value-last<1.28;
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
  const glints=require('./gleam.js').makeGleam(T,mat);
  const lanterns=require('./night.js').lanterns(T,mat);
  const regatta=require('./regatta.js').regatta(T,mat,S.root);
  // Start linking the opening bay while its images and mesh decode.
  if(bay){
    prepareVenue(BAY);
    for(const m of [post,radiance,blur,shadow,kickMat])renderer.compile(m);
    for(const mesh of (bay.night?lanterns:regatta).layer.children)renderer.compile(mesh.material);
  }
  const swimmersBelow=require('./companions.js').companions(T,mat);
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
  const rain=shower();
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
  function resize(w,h,pixelRatio,limit){
    const r=Math.min(Math.max(pixelRatio,1),2.7,Math.sqrt(limit/(w*h)));
    W=Math.max(2,Math.round(w*r));H=Math.max(2,Math.round(h*r));
    renderer.setSize(W,H,false);
    camera.aspect=w/h;
    baseFov=84-17*Math.min(1,Math.max(0,(w/h-.6)/1.15));
    focalLength(0);
    baseMap.setSize(W,H); mirrorMap.setSize(Math.ceil(.69*W),Math.ceil(.69*H));mainMap.setSize(W,H);
    soft.setSize(Math.ceil(W/4),Math.ceil(H/4));glow.setSize(soft.width,soft.height);
    haloA.setSize(Math.ceil(W/10),Math.ceil(H/10));halation.setSize(haloA.width,haloA.height);
    data.px.set(1/W,1/H);
    invalidate();
  }
  function quad(pass,target){
    renderer.setRenderTarget(target);renderer.fullscreen(pass);
  }
  const at=(a,b)=>a+(b-a)*arrival;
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
    if(following&&(!refl||camera.position.y>=0))renderer.render(swimmersBelow.layer,camera);
    if(venue.id===BAY.id)renderer.render(unis.night.value?lanterns.layer:regatta.layer,camera);
    if(glinting)renderer.render(glints.layer,camera);
  }
  let lastFrame=null,backdrop=-1,revision=-1;
  function invalidate(){backdrop=-1;lastFrame=null;}
  function pictures(){
    return [...Object.values(textures),...Object.values(swimmers).map(s=>s.paint.map),
      ...Object.values(gears).map(g=>g.paint.map)];
  }
  async function restore(){
    renderer.reset();
    await Promise.all(pictures().map(restoreImage));
    // Render targets have lost their contents, including the static venue shadow.
    revision=-1;venue=null;solarNight=-1;invalidate();
  }
  function draw(s){
    if(!W||!H||(s.reef&&!reef))return;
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
      if(solarNight!==unis.night.value){bakeShadow();solarNight=unis.night.value;}
    }
    unis.gear.value=wear.gear;
    unis.bandWidth.value=[1,.68][wear.gear];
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
    rain.visible=s.rain&&s.y>.018;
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
    following=(s.club.ledger.fish===2||!!textures.koi.asset)&&swimmersBelow.update(s,unis);
    legs(s);
    // The chosen hand is fetched on demand; until its mesh arrives there is nothing to pose.
    arms.visible=arrival<.72&&s.photo?.hands!==false&&!!swimmers[handId];
    if(arms.visible){
      swimmers[handId].rig.update(s);
      handShadow(s);
    }
    // In the gallery the camera pans at most 0.2 degrees per second.
    // Reuse both aligned views between slow pans; water, rain and post stay live.
    if(redraw){
      view(s,true);view(s,false);
      backdrop=gallery?s.time:-1;
    }else renderer.setView(data,unis,camera);
    quad(active.water,mainMap);
    if(hasSpray||rain.visible){
      // The first blur target is a temporary refraction buffer until bloom.
      if(hasSpray)renderer.copy(mainMap,soft);
      renderer.setRenderTarget(mainMap);renderer.render(spray,camera);
    }
    unis.source.value=mainMap.texture;
    data.stepUV.set(4/W,0);quad(radiance,soft);
    unis.source.value=soft.texture;
    data.stepUV.set(0,4/H);quad(blur,glow);
    unis.source.value=glow.texture;
    data.stepUV.set(16/W,0);quad(blur,haloA);
    unis.source.value=haloA.texture;
    data.stepUV.set(0,16/H);quad(blur,halation);
    quad(post,null);
  }
  // Release bindings for the lost context. Keep compressed sources and mesh data.
  function releaseGPU(){
    for(const x of [baseMap,mirrorMap,solar,contact,mainMap,soft,glow,haloA,halation,waterMap,...pictures(),emptyGeom,...mats,blank,...Object.values(gears).flatMap(g=>Object.values(g.shapes))])x.dispose();
    for(const layer of [scene,arms,spray])layer.traverse(obj=>{if(obj.geometry)obj.geometry.dispose();});
    reef?.dispose();glints.dispose();swimmersBelow.dispose();lanterns.dispose();regatta.dispose();
  }
  function destroy(){
    disposed=true;
    releaseGPU();
    for(const tex of pictures())evict(tex);
    renderer.dispose();
  }
  function capture(s,mark){
    const frame=()=>{invalidate();draw(s);return renderer.domElement;};
    return mark&&s.photo&&s.reef&&reef?reef.portrait(s,frame,mark):frame();
  }
  return {resize,draw,capture,lens:data.lens,prepareVenue,prepareReef,releaseReef,prepareSwimmer,prepareGear,releaseGear,setHand,setNail,setWear,invalidate,releaseGPU,restore,destroy};
}
module.exports={makeRenderer};
