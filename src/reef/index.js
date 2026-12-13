'use strict';
const {R,land}=require('./terrain.js');
const light=require('./light.js');
const {fauna}=require('./fauna.js');
const {garden,COUNT}=require('./coral.js');
function createReef(T,mat,shaders){
  const layer=new T.Scene();
  const material=mat(light.vertex,shaders.root+light.fragment);
  const island=new T.Mesh(land(T),material);
  layer.add(island);island.frustumCulled=false;
  const corals=Array.from({length:COUNT},(_,slot)=>{
    const mesh=new T.Mesh(garden(T,slot),material);
    mesh.frustumCulled=false;layer.add(mesh);return mesh;
  });
  const animals=fauna(T,mat,shaders);
  const shadow=mat(light.shadowVertex,shaders.shadowFrag);
  const sky=mat(shaders.skyVert,shaders.root+light.sky);
  sky.depthWrite=false;
  function bake(renderer,solar,camera){
    for(const bed of corals)bed.visible=true;
    layer.overrideMaterial=shadow;
    renderer.setRenderTarget(solar);renderer.clear();renderer.render(layer,camera);
    layer.overrideMaterial=null;renderer.setRenderTarget(null);
  }
  function update(s,uniforms){
    animals.update(s,uniforms);
    uniforms.reefRadius.value=R;
    const a=s.advance/R;
    island.position.set(-R,0,s.z);island.rotation.y=-a;
    uniforms.orbit.value=a;
    uniforms.sun.value.set(.35*Math.cos(a)+.77*Math.sin(a),.65,-.77*Math.cos(a)+.35*Math.sin(a)).normalize();
  }
  function place(s,mirror){
    const t=s.advance/s.venue.length;
    for(let i=0;i<COUNT;i++){
      const mesh=corals[i],angle=(i+.5)/COUNT;
      const gap=Math.abs(angle-t);
      mesh.visible=(!mirror||s.y<0)&&Math.min(gap,1-gap)<.235;
      if(mesh.visible){mesh.position.copy(island.position);mesh.rotation.y=island.rotation.y;}
    }
  }
  function dispose(){animals.dispose();island.geometry.dispose();for(const bed of corals)bed.geometry.dispose();}
  return {layer,animals:animals.layer,sky,bake,update,place,dispose};
}
module.exports={createReef};
