'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {script}=require('../tools/bundle.cjs');
const {BAY,GARDEN,BATHS,STATION,LAKE,CANYON,REEF}=require('../src/venues.js');

function outputChecks(){
  const {presentation}=require('../src/presentation.js');
  let post=0,basic=0,reads=0,fail=false,black=false;
  const renderer={lost:false,hasPicture(){reads++;return !black;}};
  const screen=presentation(renderer,()=>{post++;if(fail)throw Error('link');},()=>{basic++;});
  assert(screen.draw('gallery',0));
  assert(screen.draw('gallery',16));
  assert.equal(reads,1,'a stable scene must not read back each frame');
  assert(screen.draw('swim',20));
  assert.equal(reads,2);
  fail=true;
  assert(screen.draw('swim',30));
  assert.deepEqual([post,basic,reads],[4,1,3],'link failure redraws only the final pass');
  assert(screen.draw('swim',31));
  assert.deepEqual([post,basic,reads],[4,2,3]);
  screen.reset();fail=false;
  assert(screen.draw('swim',40));
  black=true;
  assert.throws(()=>screen.draw('swim',3040),/未显示/);
  assert(screen.basic);
  black=false;
  screen.invalidate();
  assert(screen.draw('swim',3041));
  renderer.lost=true;
  assert.equal(screen.draw('swim',3050),false);
  assert.deepEqual([post,basic,reads],[6,4,7],'retry draws without replaying a swimming frame');
}

// A cancelled precompile can still be owned by the browser's linker.
function cancelCompile(){
  const {createDevice}=require('../src/device.js');
  const extension={COMPLETION_STATUS_KHR:0x91B1},deleted=[];
  let complete=false,release;
  const gl=new Proxy({
    getExtension:name=>name==='KHR_parallel_shader_compile'?extension:null,
    createProgram:()=>({}),isContextLost:()=>false,
    getProgramParameter(handle,key){
      assert.equal(key,extension.COMPLETION_STATUS_KHR);
      return complete;
    },
    deleteProgram:program=>deleted.push(program)
  },{get:(obj,key)=>obj[key]??(()=>{})});
  const device=createDevice({Vector3:class{}},{getContext:()=>gl});
  gl.drawingBufferWidth=960;gl.drawingBufferHeight=540;
  gl.readPixels=(x,y,w,h,f,t,out)=>out.set([0,0,x===240?1:0,255]);
  assert(device.hasPicture(),'a dim pool with a black center still counts');
  gl.readPixels=(x,y,w,h,f,t,out)=>out.set([0,0,0,255]);
  assert(!device.hasPicture(),'alpha is always opaque on the pool canvas');
  const material={addEventListener(_,fn){release=fn;},removeEventListener(){}};
  device.compile(material);release();device.beginFrame();
  assert.equal(deleted.length,0);
  complete=true;device.beginFrame();device.beginFrame();
  assert.equal(deleted.length,1);
  device.compile(material);release();device.reset();device.beginFrame();
  assert.equal(deleted.length,1,'restoration discards pending handles from the old context');
  // A host without completion polling can still queue links during loading.
  // No status query or useProgram should block the initiating tap.
  const linked=[];
  gl.getExtension=()=>null;
  gl.linkProgram=p=>linked.push(p);
  gl.getProgramParameter=gl.useProgram=()=>assert.fail('blocking precompile');
  device.reset();
  device.compile(material);device.compile(material);
  assert.equal(linked.length,1);
  release();device.beginFrame();
  assert.equal(deleted[1],linked[0]);
  gl.isContextLost=()=>true;
  device.compile(material);
  assert.equal(linked.length,1);
  device.dispose();
}

// Returning to HD retires only reduced ASTC images. The compressed bytes
// stay shared and the full chain is allocated only on the next upload.
function promoteAstc(){
  const {Texture,Vector3}=require('../tools/bundle.cjs').three();
  const {readKtx2}=require('../src/ktx2.js');
  const {createDevice}=require('../src/device.js');
  const sizes=[],live=new Set();
  const gl=new Proxy({
    getExtension:key=>key==='WEBGL_compressed_texture_astc',isContextLost:()=>false,
    createTexture(){const t={};live.add(t);return t;},
    deleteTexture(t){assert(live.delete(t));},
    texStorage2D(_t,_n,_fmt,w,h){sizes.push([w,h]);}
  },{get:(obj,key)=>obj[key]??(()=>{})});
  const device=createDevice({Vector3},{getContext:()=>gl});
  function load(key){
    const tex=new Texture();
    tex.asset=require('node:fs').readFileSync(__dirname+'/../assets/astc/'+key+'.ktx2');
    tex.image=readKtx2(tex.asset);
    assert(device.uploadTexture(tex));
    return tex;
  }
  device.setSkipLevels(1);
  const bay=load('bay'),light=load('light_sunset'),source=bay.asset;
  assert.deepEqual(sizes,[[1024,256],[1024,1024]]);
  assert.equal(live.size,3); // Includes device fallback.
  device.setSkipLevels(0);
  assert(device.hasTexture(light)&&!device.hasTexture(bay));
  assert.equal(live.size,2);
  assert.equal(bay.asset,source);
  assert(bay.image.mipmaps.every(level=>level.data.buffer===source.buffer));
  assert(device.uploadTexture(bay));
  assert.deepEqual(sizes.at(-1),[2048,512]);
  assert.equal(live.size,3);
  device.setSkipLevels(1);device.setSkipLevels(0);
  assert(!device.needsUpload(bay)&&!device.needsUpload(light));
  device.dispose();
  assert.equal(live.size,0);
}

// A late context restore must neither revive a departed venue nor
// overwrite a larger image that arrived while the decode was running.
async function restoring(){
  const {js}=await script("module.exports=require('./bitmap.js');",{globalName:'bitmap'});
  const pending=[],closed=[],coverage=[];
  const {install,dropImage,restoreImage,evict}=vm.runInNewContext(js+';bitmap',{
    Uint8Array,
    createImageBitmap:(source,options)=>new Promise(done=>{
      coverage.push(options.premultiplyAlpha);
      pending.push(()=>done(image(source)));
    })
  });
  const image=source=>({source,close(){closed.push(source);}});
  const tex={dispose(){},flipY:false};
  install(tex,'low',image('low'));
  dropImage(tex);
  const old=restoreImage(tex);
  tex.premultiplyAlpha=true;
  install(tex,'full',image('full'));
  pending.shift()();await old;
  assert.equal(tex.image.source,'full');
  dropImage(tex);
  const recover=restoreImage(tex);
  pending.shift()();await recover;
  assert.equal(tex.image.source,'full');
  dropImage(tex);
  const cancelled=restoreImage(tex);
  evict(tex);
  pending.shift()();await cancelled;
  assert.equal(tex.image,null);
  assert.equal(tex.asset,null);
  assert.deepEqual(closed,['low','low','full','full','full']);
  assert.deepEqual(coverage,['none','premultiply','premultiply']);
  // The new GPU cannot sample even a queued, not-yet-uploaded ASTC image.
  install(tex,new Uint8Array(4),{mipmaps:[]});
  const switched=restoreImage(tex,null,async()=>'half');
  await new Promise(r=>setImmediate(r));pending.shift()();await switched;
  assert.equal(tex.asset,'half');assert.equal(tex.image.source,'half');
  install(tex,new Uint8Array(4),{mipmaps:[]});
  const late=restoreImage(tex,null,async()=>'half');
  evict(tex);await new Promise(r=>setImmediate(r));pending.shift()();await late;
  assert.equal(tex.asset,null);assert.equal(tex.image,null);assert.equal(closed.at(-1),'half');
}

// Real pool loader with an isolated browser surface. No GPU or network needed.
module.exports=async function verify(){
  outputChecks();
  cancelCompile();
  promoteAstc();
  await restoring();
  const {js}=await script("module.exports=require('./platform/pool.js');",{globalName:'pool'});
  for(const mode of ['world','hands','crossing','late','mineral','entry','cancel','packed']){
    const calls={},marks=[],disposed=[],frames=[],planned=[];
    let textures,release,world;
    const gear=new Set();
    const pending=new Promise(resolve=>release=resolve);
    const runtime={
      T:{Texture:class {dispose(){}}},
      makeRenderer(_t,_r,maps,loadWorld){
        textures=maps;world=loadWorld;
        return {prepareSwimmer(){},prepareVenue(v){planned.push(v.id);},prepareReef(){return data('island');},
          releaseReef(){disposed.push('island');},
          prepareGear(id){gear.add(id);},releaseGear(id){assert(gear.delete(id));},
          setHand(){},setNail(){},setWear(){},invalidate(){},destroy(){},
          resize(...size){frames.push(size);},draw(s){
            if(s.venue===REEF)assert.equal(textures.loggia.image,null,'retire the old room before uploading the island');
            frames.push('paint');
          }};
      },
      unpack:async x=>x,makeWorld:x=>x
    };
    const win={PoolWorld:mode==='world'?undefined:runtime};
    const {createPool}=vm.runInNewContext(js+';pool',{
      Uint8Array,console:mode==='mineral'||mode==='packed'?{warn(){}}:console,window:win,setTimeout,clearTimeout,URLSearchParams,performance:{mark:name=>marks.push(name)},
      document:{createElement:()=>({remove(){}}),head:{appendChild:s=>s.onerror()}},
      createImageBitmap:async key=>({key,close(){disposed.push(key);}})
    });
    async function data(key){
      calls[key]=(calls[key]||0)+1;
      if(mode==='packed'&&key==='yachts')throw Error('missing KTX2');
      if(mode==='hands'&&key==='hands_female'&&calls[key]===1)throw Error('interrupted');
      if(mode==='mineral'&&(key==='mineral'||key==='bay')&&calls[key]===1)throw Error('offline');
      if((mode==='crossing'||mode==='entry')&&key==='low_loggia')await pending;
      if(mode==='cancel'&&key==='seafan')await pending;
      return key;
    }
    const ledger={};
    let astc=true;
    const screen={getContext:()=>({getExtension:()=>astc})};
    const bytes=async key=>Object.assign(new Uint8Array(4),{key:await data(key)});
    const view=createPool({screen,club:{hand:'female',ledger},assets:{blob:data,mesh:data,bytes,has:()=>mode==='packed'},install(){}});
    if(mode==='packed'){
      runtime.readKtx2=({key})=>{if(key==='marble_01')throw Error('invalid KTX2');return {key};};
      await view.open(BAY);
      assert.equal(textures.yachts.asset,'half_yachts');
      assert.equal(textures.marble_01.asset,'half_marble_01');
      assert.equal(textures.wave.asset,'low_wave');
      await view.warm();assert.equal(textures.wave.asset.key,'wave');
      astc=false;await view.prepare(GARDEN,false);
      assert.equal(textures.acer.asset,'half_acer');assert.equal(calls.acer,undefined);
      view.destroy();continue;
    }
    if(mode==='entry'){
      const room=view.open(BAY),entry=view.prepare(BAY,false,true);
      const read=view.progress(BAY,true),initial=read();
      await new Promise(r=>setImmediate(r));
      const waiting=read();
      assert(waiting.progress>initial.progress&&waiting.progress<1);
      assert.equal(waiting.phase,'正在载入场馆');
      assert.equal(calls.hands_female,1);
      assert.equal(calls.hands,undefined);
      assert.equal(calls.low_palazzo,1);
      assert.equal(calls.low_light_sunset,1);
      assert(!calls.palazzo&&!calls.light_sunset);
      release();
      await Promise.all([room,entry]);
      await view.prepare(BAY,true);
      assert.equal(read().progress,1);
      assert.equal(calls.hands_female,1);
    }
    if(mode==='world'){
      await assert.rejects(view.open(BAY),/PoolWorld/);
      win.PoolWorld=runtime;
    }
    await view.open(mode==='crossing'||mode==='late'?CANYON:BAY);
    if(mode==='cancel'){
      assert(view.draw({venue:BAY}));
      const trip=view.prepare(REEF,false);
      await new Promise(r=>setImmediate(r));
      view.cancelPrepare(BAY);
      assert(view.draw({venue:BAY}));
      assert(disposed.includes('island')&&!disposed.includes('yachts'));
      release();await trip;
      assert(view.draw({venue:BAY}));
      assert.equal(textures.seafan.image,null);
      assert.deepEqual(planned,['reef','sunset']);
      const wrist={slot:'band',id:'jade_ring'};
      const fit=view.prepare(BAY,wrist);
      view.cancelPrepare(BAY);await fit;
      assert(view.draw({venue:BAY}));
      assert(!gear.has('jade_ring'));
      const again=view.prepare(REEF,false);
      view.cancelPrepare(BAY);
      await Promise.all([again,view.prepare(REEF,false)]);
      assert(view.draw({venue:BAY})&&view.draw({venue:REEF}));
      assert.equal(calls.island,2);
      assert.equal(textures.seafan.image.key,'seafan');
      view.destroy();continue;
    }
    if(mode==='hands')await assert.rejects(view.warm(),/interrupted/);
    const trip=mode==='crossing'?view.prepare(BAY,false):null;
    const work=view.warm();
    await new Promise(r=>setImmediate(r));
    release();
    await Promise.all([trip,work]);
    if(mode==='late')await view.prepare(BAY,false);
    if(mode==='mineral'){
      assert.equal(textures.bay.image.key,'low_bay');
      await view.prepare(BAY,false);
      assert.equal(textures.bay.image.key,'bay');
      view.destroy();
      continue;
    }
    for(const key of ['wave','finish','loggia','bay','pores','dermis','mineral','palazzo','light_sunset']){
      assert.equal(textures[key].image.key,key);
      assert.equal(calls[key],1,key);
      const low=key!=='mineral'&&(!['loggia','bay','light_sunset'].includes(key)||mode!=='late');
      assert.equal(calls['low_'+key]||0,+low,key);
      assert.equal(disposed.includes('low_'+key),low,key);
    }
    assert.deepEqual(marks,['pool:swimmer','pool:detail']);
    // Changing the drawing buffer clears it. Never resize between two presented frames,
    // including when a scene is still loading or several scale changes arrive together.
    view.resize(844,390,2,1200000);
    assert(view.draw({venue:BAY}));
    view.resize(844,390,2,920000);
    view.resize(844,390,2,720000);
    assert.equal(view.draw({venue:GARDEN}),false);
    assert.deepEqual(frames,[[844,390,2,1200000],'paint']);
    assert(view.draw({venue:BAY}));
    assert(view.draw({venue:BAY}));
    assert.deepEqual(frames,[[844,390,2,1200000],'paint',[844,390,2,720000],'paint','paint']);
    // Do not make anyone download the reef for the opening pool.
    const reefMaps=['seafan','canopy','fern','islets','headstone','whale','plaster','tradecloud','light_reef'];
    for(const key of reefMaps)assert.equal(calls[key],undefined);
    assert.equal(calls.island,undefined);
    await Promise.all([view.prepare(REEF,false),view.prepare(REEF,false)]);
    // The old frame can still be presented while the next venue is ready.
    assert(view.draw({venue:BAY}));
    assert(!disposed.includes('loggia')&&!disposed.includes('light_sunset'));
    assert(view.draw({venue:REEF}));
    assert.equal(textures.light_sunset.image,null);
    assert(disposed.includes('loggia')&&!disposed.includes('yachts'));
    assert.equal(world(BAY),undefined);
    assert.equal(calls.island,1);
    assert.equal(planned.filter(id=>id==='reef').length,1);
    for(const key of reefMaps){
      assert.equal(calls[key],1);
      assert.equal(textures[key].image.key,key);
    }
    await view.prepare(BAY,false);
    assert(view.draw({venue:BAY}));
    assert.equal(world(BAY),'sunset');
    assert.equal(disposed.filter(k=>k==='island').length,1);
    assert.equal(calls.loggia,2);
    assert.equal(calls.yachts,1);
    for(const key of reefMaps){
      assert.equal(textures[key].image,null);
      assert.equal(disposed.filter(k=>k===key).length,1);
    }
    assert(!calls.koi);
    ledger.fish=4;
    for(let i=0;i<4;i++)assert(view.draw({venue:BAY,stage:'swim'}));
    await new Promise(r=>setImmediate(r));
    assert.equal(calls.koi,1);
    assert.equal(textures.koi.image.key,'koi');
    if(mode==='world'){
      // The home pool needs one stone map. Nothing from the windows,
      // snowy bank or courtyard should be fetched to show that room.
      for(const key of ['acer','inkstone','sprig','pelagic','lido'])assert.equal(calls[key],undefined);
      assert.equal(textures.pinna.image,null);
      const stone=calls.palazzo;
      for(const [v,expected] of [
        [BATHS,['palazzo','lido']],[CANYON,['palazzo','pinna']],
        [REEF,['pinna']],[STATION,['pelagic']],[GARDEN,['acer','inkstone']],
        [LAKE,['sprig']],[BAY,['palazzo']]
      ]){
        await view.prepare(v,false);
        assert(view.draw({venue:v}));
        const lights=Object.keys(textures).filter(k=>k.startsWith('light_')&&textures[k].image);
        assert.deepEqual(lights,['light_'+v.id]);
        for(const map of ['palazzo','lido','pinna','pelagic','acer','inkstone','sprig']){
          assert.equal(!!textures[map].image,expected.includes(map),v.id+' '+map);
        }
        if(v===CANYON)assert.equal(calls.palazzo,stone);
        if(v===REEF)assert.equal(calls.pinna,2,'canyon and reef share one set of fronds');
      }
      assert.equal(calls.palazzo,stone+1);
      assert.equal(calls.island,2,'prepare the reef again after eviction');
      assert.equal(world(LAKE),undefined);
      // Keep the equipped model while fitting another. Drawing between
      // load completion and the switch must not discard the incoming one.
      ledger.band='jade_ring';
      await view.prepare(BAY,true);
      const one={slot:'band',id:'tide_chain'},two={slot:'band',id:'aurora_trail'};
      await view.prepare(BAY,one);
      assert(view.draw({venue:BAY,fitting:one}));
      await view.prepare(BAY,two);
      assert(view.draw({venue:BAY,fitting:one}));
      assert.deepEqual(gear,new Set(['jade_ring','tide_chain','aurora_trail']));
      assert(view.draw({venue:BAY,fitting:two}));
      assert.deepEqual(gear,new Set(['jade_ring','aurora_trail']));
      assert(view.draw({venue:BAY}));
      assert.deepEqual(gear,new Set(['jade_ring']));
      await view.prepare(BAY,one);
      assert.equal(calls.gear_tide_chain,2);
      assert.equal(calls.gear_jade_ring,1);
    }
    view.destroy();
  }
  console.log('Verified interrupted renderer and hand loads, overlapping venues, full-size upgrades and bitmap disposal');
};
