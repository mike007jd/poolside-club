'use strict';
const {R,land}=require('./terrain.js');
const light=require('./light.js');
const {fauna}=require('./fauna.js');
const {garden,COUNT}=require('./coral.js');

function* parts(T){
  for(const geo of land(T))yield {geo};
  for(let slot=0;slot<COUNT;slot++)yield {geo:garden(T,slot),slot};
}

// Build on first selection only. Yield between batches so input and the loading UI keep moving on phones.
async function createReef(T,mat,shaders,closed){
  const layer=new T.Scene(),material=mat(light.vertex,shaders.root+light.fragment);
  let start=performance.now();
  for(const {geo,slot} of parts(T)){
    geo.computeBoundingSphere();geo.boundingSphere.radius+=.25;
    geo.computeBoundingBox();
    const mesh=new T.Mesh(geo,material);
    mesh.userData.slot=slot;layer.add(mesh);
    if(performance.now()-start>6){
      if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
      else await new Promise(done=>setTimeout(done,0));
      if(closed())return;
      start=performance.now();
    }
  }
  const animals=fauna(T,mat,shaders);
  const shadow=mat(light.shadowVertex,shaders.shadowFrag);
  const sky=mat(shaders.skyVert,shaders.root+light.sky);
  sky.depthWrite=false;
  function bake(renderer,solar,camera){
    // The solar pass projects the whole island in local space, independently of the swim camera.
    for(const m of layer.children){m.visible=true;m.frustumCulled=false;}
    layer.overrideMaterial=shadow;
    renderer.setRenderTarget(solar);renderer.clear();renderer.render(layer,camera);
    layer.overrideMaterial=null;renderer.setRenderTarget(null);
    for(const m of layer.children)m.frustumCulled=true;
  }
  function update(s,uniforms){
    animals.update(s,uniforms);
    uniforms.reefRadius.value=R;
    const a=s.advance/R;
    layer.position.set(-R,0,s.z);layer.rotation.y=-a;
    uniforms.orbit.value=a;
    uniforms.sun.value.set(.35*Math.cos(a)+.77*Math.sin(a),uniforms.night.value?.267:.65,-.77*Math.cos(a)+.35*Math.sin(a)).normalize();
  }
  function place(s,mirror,camera){
    const t=s.advance/s.venue.length;
    for(const mesh of layer.children){
      const box=mesh.geometry.boundingBox,slot=mesh.userData.slot;
      const gap=slot===undefined?0:Math.abs((slot+.5)/COUNT-t);
      const reflected=camera.position.y<0?box.max.y>-.21:box.min.y<.21;
      mesh.visible=(!mirror||reflected)&&Math.min(gap,1-gap)<.235;
    }
  }
  function dispose(){
    animals.dispose();
    for(const mesh of layer.children)mesh.geometry.dispose();
  }
  return {layer,animals:animals.layer,portrait:animals.portrait,sky,bake,update,place,dispose};
}
module.exports={createReef};
