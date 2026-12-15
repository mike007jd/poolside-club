'use strict';
const {R,land,beacon}=require('./terrain.js');
const light=require('./light.js');
const {fauna}=require('./fauna.js');
const {garden,COUNT}=require('./coral.js');
const {frustum}=require('../visibility.js');

function* parts(T){
  for(const geo of land(T))yield {geo};
  for(let slot=0;slot<COUNT;slot++)yield {geo:garden(T,slot),slot};
}

// Reflection only sees one half of a mesh. Split its existing index
// buffer into dry / crossing / wet runs once, without adding a draw.
// Keep mobile leaves, sails and boats on both sides of the cut.
function waterline(geo){
  const a=geo.attributes.position.array,part=geo.attributes.part.array;
  const data=geo.index.array;
  let dry=0,wet=data.length;
  const swap=(i,j)=>{for(let d=0;d<3;d++){
    const value=data[i+d];data[i+d]=data[j+d];data[j+d]=value;
  }};
  for(let i=0;i<wet;){
    const j=data[i],k=part[j];
    const margin=k===18||k===19?.13:.032;
    const y=a[j*3+1],b=a[data[i+1]*3+1],c=a[data[i+2]*3+1];
    if(Math.max(y,b,c)< -margin){wet-=3;swap(i,wet);continue;}
    if(Math.min(y,b,c)>margin){swap(i,dry);dry+=3;}
    i+=3;
  }
  return {dry,wet};
}

// The island and coral patches share one material and transform. Pack
// adjacent patches into 16-bit batches, preserving each patch's bounds
// and its three waterline ranges. No index data changes while swimming.
function batch(T,parts,vertices,material){
  const g=new T.BufferGeometry(),patches=[];
  // Only static architecture has a light chart. In a mixed batch the
  // uncharted coral patches keep the zero coordinates.
  const layout=parts.find(p=>p.geo.attributes.bakeUV)||parts[0];
  for(const [name,a] of Object.entries(layout.geo.attributes)){
    const data=new a.array.constructor(vertices*a.itemSize);
    let off=0;
    for(const {geo} of parts){
      const input=geo.attributes[name];
      if(input)data.set(input.array,off);
      off+=geo.attributes.position.count*a.itemSize;
    }
    g.setAttribute(name,new T.BufferAttribute(data,a.itemSize,a.normalized));
  }
  const index=new Uint16Array(parts.reduce((n,p)=>n+p.geo.index.count,0));
  let base=0,start=0;
  for(const {geo,slot} of parts){
    const {dry,wet}=waterline(geo);
    geo.computeBoundingSphere();
    const {center,radius}=geo.boundingSphere;
    const count=geo.index.count;
    // Allow for the small leaf and sail displacement in the vertex pass.
    patches.push({center,radius:radius+.25,slot,start,dry,wet,count});
    for(let i=0;i<count;i++)index[start+i]=base+geo.index.array[i];
    start+=count;base+=geo.attributes.position.count;
  }
  g.setIndex(new T.BufferAttribute(index,1));
  g.userData.ranges={offsets:new Int32Array(parts.length),counts:new Int32Array(parts.length),length:0};
  const mesh=new T.Mesh(g,material);
  mesh.frustumCulled=false;mesh.userData.patches=patches;
  return mesh;
}

// Build on first selection only. Yield between batches so input and the loading UI keep moving on phones.
async function createReef(T,mat,shaders,closed,compile){
  const layer=new T.Scene(),material=mat(light.vertex,shaders.root+light.fragment);
  const shadow=mat(light.shadowVertex,light.shadowFragment);
  const sky=mat(shaders.skyVert,shaders.root+light.sky);
  sky.depthWrite=false;
  // Overlap linking the first view with patch generation.
  for(const m of [material,shadow,sky])compile(m);
  let start=performance.now(),vertices=0;
  const group=[];
  for(const part of parts(T)){
    const n=part.geo.attributes.position.count;
    if(vertices+n>65535){
      layer.add(batch(T,group,vertices,material));
      group.length=0;vertices=0;
    }
    group.push(part);vertices+=n;
    if(performance.now()-start>6){
      // Boosted scheduler.yield continuations can run back to back for
      // the entire island build, starving the gallery's animation frames.
      await new Promise(done=>setTimeout(done,0));
      if(closed()){for(const m of layer.children)m.geometry.dispose();return;}
      start=performance.now();
    }
  }
  if(group.length)layer.add(batch(T,group,vertices,material));
  const animals=fauna(T,mat,shaders,compile);
  function bake(renderer,solar,camera){
    // The solar pass projects the whole island in local space, independently of the swim camera.
    for(const m of layer.children){
      m.geometry.userData.ranges.length=0;m.visible=true;
    }
    layer.overrideMaterial=shadow;
    renderer.setRenderTarget(solar);renderer.clear();renderer.render(layer,camera,true);
    layer.overrideMaterial=null;renderer.setRenderTarget(null);
  }
  function update(s,uniforms){
    animals.update(s,uniforms);
    uniforms.reefRadius.value=R;
    const a=s.advance/R;
    layer.position.set(-R,0,s.z);layer.rotation.y=-a;
    layer.updateMatrix();
    uniforms.orbit.value=a;
    const x=Math.cos(a),z=Math.sin(a);
    uniforms.sun.value.set(.35*x+.77*z,uniforms.night.value?.267:.65,-.77*x+.35*z).normalize();
    if(uniforms.night.value){
      const phase=s.time*.43+a-1.72;
      uniforms.beacon.value.set(x*beacon[0]-z*beacon[2]-R,beacon[1],z*beacon[0]+x*beacon[2]+s.z);
      uniforms.sweep.value.set(Math.cos(phase),-.049,Math.sin(phase)).normalize();
    }
  }
  const view=frustum(),point=new T.Vector3();
  function place(s,mirror,camera){
    animals.place(camera,mirror);
    view.prepare(camera,false);
    const t=s.advance/s.venue.length;
    for(const mesh of layer.children){
      const ranges=mesh.geometry.userData.ranges,{counts,offsets}=ranges;
      let n=0;
      for(const p of mesh.userData.patches){
        const gap=p.slot===undefined?0:Math.abs((p.slot+.5)/COUNT-t);
        if(Math.min(gap,1-gap)>=.235)continue;
        const lo=mirror&&camera.position.y>=0?p.dry:0;
        const hi=mirror&&camera.position.y<0?p.wet:p.count;
        if(hi<=lo||view.outside(point.copy(p.center).applyMatrix4(layer.matrix),p.radius))continue;
        const offset=(p.start+lo)*2;
        if(n&&offsets[n-1]+2*counts[n-1]===offset)counts[n-1]+=hi-lo;
        else{offsets[n]=offset;counts[n++]=hi-lo;}
      }
      ranges.length=n;mesh.visible=n>0;
    }
  }
  function dispose(){
    animals.dispose();
    for(const mesh of layer.children)mesh.geometry.dispose();
  }
  return {layer,animals:animals.layer,portrait:animals.portrait,sky,bake,update,place,dispose};
}
module.exports={createReef};
