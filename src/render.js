'use strict';
const S=require('./shaders.js');
const {COUNT}=require('./ripples.js');
const {OPEN}=require('./club.js');
const {cameraPitch}=require('./turn.js');
const {SUN,canopy}=require('./world.js');

function makeRenderer(T,renderer,createCanvas,textures,loadWorld,overlay){
  const vec=(...p)=>new T.Vector3(...p);
  const pack=(width,height=width,depthBuffer=true)=>new T.WebGLRenderTarget(width,height,{depthBuffer,stencilBuffer:false});
  const scene=new T.Scene(),spray=new T.Scene(),arms=new T.Scene(),screen=new T.Scene(),camera=new T.PerspectiveCamera(74,1,.035,55),flat=new T.Camera();
  renderer.autoClear=false;
  renderer.setClearColor(0,0);
  const solar=pack(2048),contact=pack(640);
  solar.texture.minFilter=solar.texture.magFilter=T.NearestFilter;
  const baseMap=pack(1),mirrorMap=pack(1),mainMap=pack(1,1,false),soft=pack(1,1,false),glow=pack(1,1,false);
  const haloA=pack(1,1,false),halation=pack(1,1,false);
  for(const sky of [textures.bay,textures.grove]){sky.flipY=false;sky.wrapS=T.RepeatWrapping;}
  for(const bake of [textures.loggia,textures.court,textures.vault]){
    bake.flipY=bake.generateMipmaps=false;bake.minFilter=T.LinearFilter;
  }
  const waveMap=textures.wave;waveMap.flipY=false;
  waveMap.wrapS=waveMap.wrapT=T.RepeatWrapping;
  const {dermis,pores,marble_01:stoneMap,teak_veneer:teakMap,finish:finishMap}=textures;
  dermis.flipY=false;dermis.anisotropy=4;
  for(const tex of [pores,stoneMap,teakMap,finishMap]){
    tex.flipY=false;tex.anisotropy=4;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
  }
  const waterMap=new T.DataTexture(new Uint8Array(4),1,1,T.RGBAFormat);
  waterMap.magFilter=waterMap.minFilter=T.LinearFilter;waterMap.generateMipmaps=false;
  const data={
    sun:vec(...SUN).normalize(),eye:vec(),look:vec(),upV:vec(),rightV:vec(),lens:new T.Vector2(),now:0,
    horizon:textures.bay,dermis,pores,stoneMap,teakMap,finishMap,handDepth:contact.texture,handCenter:vec(),
    mirror:0,solar:solar.texture,baseMap:baseMap.texture,mirrorMap:mirrorMap.texture,mainMap:mainMap.texture,
    underlay:soft.texture,glow:glow.texture,waveMap,bounce:textures.loggia,hud:overlay.texture,halation:halation.texture,px:new T.Vector2(),
    droplets:Array.from({length:16},()=>new T.Vector4()),motion:new T.Vector4(),
    waterMap,fieldInfo:vec(),wash:0,glint:0,garden:0,baths:0,fishCue:vec(),stillness:0,veil:0,opened:0,
    stepUV:new T.Vector2(),first:1,source:mainMap.texture
  };
  const unis={};
  for(const key of Object.keys(data))unis[key]={value:data[key]};
  const mats=[];
  function mat(v,f,depth=true){
    let m=new T.RawShaderMaterial({glslVersion:'300 es',vertexShader:'#define attribute in\n#define varying out\n'+v,fragmentShader:'#define varying in\n#define texture2D texture\n#define gl_FragColor outputPixel\nout highp vec4 outputPixel;\n'+f,uniforms:unis,side:T.DoubleSide,depthTest:depth,depthWrite:depth,blending:T.NoBlending});
    mats.push(m);return m;
  }
  const shadow=mat(S.shadowVert,S.shadowFrag),tiles=mat(S.roomVert,S.roomFrag),occluder=mat(S.contactVert,S.shadowFrag);
  const [sky,water,blur,post]=[S.skyFrag,S.waterFrag,S.softFrag,S.postFrag].map(f=>mat(S.triVert,f,false));
  const copy=mat(S.triVert,S.copyFrag,false);
  const fsGeom=new T.BufferGeometry();
  fsGeom.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const tri=new T.Mesh(fsGeom,sky);tri.frustumCulled=false;screen.add(tri);
  const add=geo=>{const obj=new T.Mesh(geo,tiles);scene.add(obj);return obj;};
  const shoal=require('./baths.js').makeShoal(T,add);
  let venue=null,architecture=[];
  function useVenue(s){
    if(venue===s.venue)return;
    for(const mesh of architecture){scene.remove(mesh);mesh.geometry.dispose();}
    venue=s.venue;
    const world=loadWorld(venue),g=new T.BufferGeometry();
    for(const [name,a,n] of [['position',world.xyz,3],['normal',world.norm,3],['uv',world.uv,2],['kind',world.kind,1],['bakeUV',world.lm,2]])
      g.setAttribute(name,new T.Float32BufferAttribute(a,n));
    g.setIndex(Array.from(world.idx));
    architecture=[add(g)];
    if(world.shoots.length)architecture.push(add(canopy(T,world.shoots,venue)));
    for(const mesh of architecture)mesh.frustumCulled=false;
    unis.garden.value=s.rain?1:0;
    unis.baths.value=s.baths?1:0;
    unis.bounce.value=s.baths?textures.vault:s.rain?textures.court:textures.loggia;
    unis.horizon.value=s.rain?textures.grove:textures.bay;
    data.sun.set(...(s.baths?[1,.218,-.143]:s.rain?[-.29,.54,-.82]:SUN)).normalize();
    if(!s.baths)bakeShadow();
  }
  function bakeShadow(){
    scene.overrideMaterial=shadow;
    renderer.setRenderTarget(solar);renderer.clear();renderer.render(scene,camera);
    scene.overrideMaterial=null;renderer.setRenderTarget(null);
  }

  const swimmer=require('./swimmer.js').makeSwimmer(T,g=>{
    const arm=new T.Mesh(g,tiles);arms.add(arm);return arm;
  });
  function handShadow(s){
    data.handCenter.set(s.x,s.y,s.z);
    arms.overrideMaterial=occluder;
    renderer.setRenderTarget(contact);renderer.clear();renderer.render(arms,camera);
    arms.overrideMaterial=null;
  }
  const legs=require('./kick.js').makeKick(T,add);
  // Billboards have a spherical normal and a world-space trajectory.
  function waterEntry(){
    const g=new T.BufferGeometry(),corners=[],indices=[];
    const born=new T.Float32BufferAttribute(new Float32Array(COUNT*16),4);
    const vel=new T.Float32BufferAttribute(new Float32Array(COUNT*16),4);
    const marks=new Float64Array(COUNT).fill(-100);
    for(let j=0;j<COUNT;j++){
      const k=4*j;
      corners.push(-1,-1,0,1,-1,0,-1,1,0,1,1,0);
      indices.push(k,k+1,k+2,k+2,k+1,k+3);
    }
    g.setAttribute('position',new T.Float32BufferAttribute(corners,3));
    g.setAttribute('origin',born);g.setAttribute('velocity',vel);g.setIndex(indices);
    const obj=new T.Mesh(g,mat(S.sprayVert,S.sprayFrag,false));obj.frustumCulled=false;
    spray.add(obj);
    return particles=>{
      let dirty=false,alive=false;
      for(let j=0;j<COUNT;j++){
        const a=particles[j];
        if(unis.now.value-a.birth<1.28)alive=true;
        if(marks[j]===a.birth)continue;
        marks[j]=a.birth;dirty=true;
        for(let k=j*4;k<j*4+4;k++){
          born.setXYZW(k,a.x||0,a.y||0,a.z||0,a.birth);
          vel.setXYZW(k,a.vx||0,a.vy||0,a.vz||0,a.radius||0);
        }
      }
      obj.visible=alive;
      if(dirty)vel.needsUpdate=born.needsUpdate=true;
      return alive;
    };
  }
  const droplets=waterEntry();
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
  function focalLength(burst){
    const portrait=camera.aspect<.92;
    const gallery=2*Math.atan((portrait?18/(unis.baths.value?15.5:unis.garden.value?19:16.4):18/(unis.baths.value?18.2:unis.garden.value?24:22.7)*Math.min(1.,1./camera.aspect)))*180/Math.PI;
    const next=baseFov+4.32*burst+(gallery-baseFov)*arrival;
    if(camera.fov===next&&data.lens.x===camera.aspect*data.lens.y)return;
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
    overlay.resize(w,h,pixelRatio);
  }
  function quad(pass,target){
    renderer.setRenderTarget(target);tri.material=pass;
    renderer.render(screen,flat);
  }
  function view(state,refl){
    const h=refl?-1:1;
    unis.mirror.value=refl?1:0;
    const portrait=camera.aspect<.92;
    const pitch=(cameraPitch(state)*(1-arrival)+arrival*(state.baths?(portrait?.058:.165):state.rain?(portrait?-.082:.030):(portrait?-.129:-.059)))*h;
    const yaw=state.yaw*(1-arrival)+arrival*(state.baths?(portrait?.089:.114):state.rain?(portrait?.024:.064):(portrait?.0095:.074));
    const at=(a,b)=>a+(b-a)*arrival;
    if(state.baths)camera.position.set(at(state.x,portrait?-2.87:-3.54),h*at(state.y,portrait?1.17:1.06),at(state.z,portrait?16.88:16.1));
    else if(state.rain)camera.position.set(at(state.x,portrait?-.46:-.85),h*at(state.y,portrait?.73:.76),at(state.z,portrait?6.13:6.45));
    else camera.position.set(at(state.x,venue.origin-(portrait?2.35:2.18)),h*at(state.y,portrait?1.08:1.16),at(state.z,portrait?11.4:11.5));
    camera.rotation.set(pitch,-yaw,(state.roll+state.twist)*h,'YXZ'); camera.updateMatrixWorld();
    data.eye.copy(camera.position);
    data.look.setFromMatrixColumn(camera.matrixWorld,2).negate();
    data.rightV.setFromMatrixColumn(camera.matrixWorld,0);
    data.upV.setFromMatrixColumn(camera.matrixWorld,1);
    renderer.setRenderTarget(refl?mirrorMap:baseMap);renderer.clear();
    tri.material=sky;renderer.render(screen,flat);renderer.render(scene,camera);renderer.render(arms,camera);
  }
  function draw(s){
    const time=s.time;unis.now.value=time;
    shoal(s);
    useVenue(s);
    data.fishCue.set(s.time-s.fishAt,s.shoal?s.shoal.z:0,s.shoal?s.shoal.heading:0);
    unis.opened.value=Math.min(1,s.club.ledger.total/OPEN);
    unis.stillness.value=s.stillness;
    const cover=s.club.ledger.calm&&s.turn?Math.min(1,s.turn/.51,Math.max(0,(3.2-s.turn)/.45)):0;
    unis.veil.value=Math.max(s.travel,cover);
    rain.visible=s.rain&&s.y>.018;
    // Settle from the gallery camera into the actual swimmer's eyes. Input
    // can interrupt the approach and propels the body on the same frame.
    const u=Math.max(0,Math.min(1,(s.time-.62)/3.08));
    arrival=1-u*u*(3-2*u);
    if(s.mode!=='idle')arrival*=Math.max(0,1-(s.time-s.started)/.44)**2;
    focalLength(s.burst);
    const field=s.water;
    if(waterMap.image.data!==field.pixels)waterMap.image={width:field.N,height:field.N,data:field.pixels};
    data.fieldInfo.set(field.texture(),field.S/field.N,.5/field.N);
    waterMap.needsUpdate=true;
    for(let i=0;i<s.beads.length;i++){
      const d=s.beads[i];data.droplets[i].set(d.x,d.y,d.r,d.a);
    }
    unis.glint.value=s.glint;
    unis.wash.value=Math.min(5,s.time-s.emerged);
    data.motion.set(s.speed,s.roll,s.breathe,s.dive);
    const hasSpray=droplets(field.particles);
    swimmer.update(s);legs(s);
    arms.visible=arrival<.72;
    if(arms.visible)handShadow(s);
    overlay.paint(s);
    view(s,true);view(s,false);
    quad(water,mainMap);
    if(hasSpray||rain.visible){
      // The first blur target is a temporary refraction buffer until bloom.
      quad(copy,soft);
      renderer.setRenderTarget(mainMap);renderer.render(spray,camera);
    }
    unis.source.value=mainMap.texture;unis.first.value=1;
    data.stepUV.set(4/W,0);quad(blur,soft);
    unis.source.value=soft.texture;unis.first.value=0;
    data.stepUV.set(0,4/H);quad(blur,glow);
    unis.source.value=glow.texture;
    data.stepUV.set(16/W,0);quad(blur,haloA);
    unis.source.value=haloA.texture;
    data.stepUV.set(0,16/H);quad(blur,halation);
    quad(post,null);
  }
  function destroy(){
    for(const x of [baseMap,mirrorMap,solar,contact,mainMap,soft,glow,haloA,halation,waterMap,...Object.values(textures),fsGeom,...mats,overlay.texture])x.dispose();
    for(const layer of [scene,arms,spray])layer.traverse(obj=>{if(obj.geometry)obj.geometry.dispose();});
    renderer.dispose();
  }
  return {resize,draw,lens:data.lens,destroy};
}
module.exports={makeRenderer};
