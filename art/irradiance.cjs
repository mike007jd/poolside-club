'use strict';
// Bake the actual swimming meshes in their rest frame (including the runtime
// window openings). Run from project root after changing static architecture:
//   node art/irradiance.cjs export
//   c++ -O3 -std=c++17 -fopenmp art/irradiance.cpp -lembree4 -o out/light
//   for scene in out/irradiance/*.mesh; do out/light "$scene"; done
//   node art/irradiance.cjs pack
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const T=require('../tools/bundle.cjs').three();
const {VENUES}=require('../src/venues.js');
const {makeWorld}=require('../src/world.js');
const {landscape}=require('../src/expeditions.js');
const {land}=require('../src/reef/terrain.js');
const {layouts,paper}=require('../src/lightmap.js');
const dir='out/irradiance';
fs.mkdirSync(dir,{recursive:true});
function meshes(v){
  if(v.index<3){
    const file=fs.readFileSync('assets/'+v.id+'.glb');
    const w=makeWorld(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),v);
    return [{positions:w.xyz,normals:w.norm,indices:w.idx,tags:w.kind,chart:w.lm}];
  }
  const parts=v.id==='reef'?[...land(T)]:[landscape(T,v,v.id==='aurora'?fs.readFileSync('assets/ridges.bin'):null)];
  return parts.map(g=>{
    const {position,kind,part,bakeUV,normal}=g.attributes;
    return {positions:position.array,normals:normal.array,indices:g.index.array,tags:(kind||part).array,
      chart:bakeUV?.normalized?Float32Array.from(bakeUV.array,v=>v/65535):bakeUV?.array};
  });
}
function exportRoom(v,size,name){
  // Omit transparent cards, moving animals and ripples from the ray scene.
  const skip=new Set(v.id==='reef'?[2,7,10,11,18,19,22,27,69,70]:
    [13,34,35,38,43,46,47,50,51,54,55,62,65,69,72]);
  const chunks=[];
  for(const {positions:p,normals:n,indices,tags,chart} of meshes(v)){
    const data=new Float32Array(indices.length/3*19);
    let pos=0;
    for(let i=0;i<indices.length;i+=3){
      const first=indices[i],k=tags[first];
      if(skip.has(k))continue;
      const receive=v.index<3?[0,3,4,20,23].includes(k):chart?.[first*2]>0;
      data[pos++]=k;
      for(let a=0;a<3;a++)data[pos++]=n[first*3+a];
      for(let a=0;a<3;a++){
        const j=indices[i+a];
        for(let b=0;b<3;b++)data[pos++]=p[3*j+b];
        data[pos++]=receive?chart[2*j]:0;
        data[pos++]=receive?chart[2*j+1]:0;
      }
    }
    chunks.push(Buffer.from(data.buffer,0,pos*4));
  }
  const header=new Uint32Array([size,v.index,chunks.reduce((s,c)=>s+c.length/76,0)]);
  fs.writeFileSync(name,Buffer.concat([Buffer.from(header.buffer),...chunks]));
  console.log(v.id,size,header[2],'triangles');
}
// R holds the close-up transmission through the paper and bamboo hoops.
// G stores its smooth envelope so distant lanterns keep their brightness.
function lantern(src,size){
  const {width:w,height:h}=paper;
  let seed=9342;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296-.5;
  const pulp=Float32Array.from({length:w*h},random);
  const density=(x,y)=>pulp[Math.min(h-1,Math.max(0,y))*w+Math.min(w-1,Math.max(0,x))];
  const gauss=x=>Math.exp(-x*x);
  const encode=v=>Math.round(Math.min(1,Math.max(0,v))*63)*4;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=3*(y*size+x);
    if(src[i]||src[i+1]||src[i+2])throw Error('Lamp overlaps Rain Garden light charts');
    const t=x/(w-1),s=y/(h-1),rim=Math.min(t,1-t),side=Math.min(s,1-s);
    const core=.45+.54*gauss((t-.52)/.42)-.29*gauss(rim/.066);
    const frame=1-.36*gauss(side/.093);
    const rings=t*paper.ribs+.027*Math.sin(10*t+5*s)+.012*Math.sin(21*t-9*s);
    const rib=gauss((rings-Math.round(rings))/.113);
    const seam=gauss((s-.73+.006*Math.cos(t*8))/.015);
    let fibre=.069*density(x,y);
    for(let j=-2;j<=2;j++)fibre+=.045*density(x+j,y)+.024*density(x+j,y+1);
    const light=core*frame;
    src[i]=src[i+2]=encode(light*(1-.23*rib-.062*seam+fibre));
    src[i+1]=encode(light*.954);
  }
}
const [mode,...which]=process.argv.slice(2);
for(const v of VENUES){
  if(which.length&&!which.includes(v.id))continue;
  const size=layouts[v.id]?.[0]||1024,file=dir+'/'+v.id+'.mesh';
  if(mode==='export')exportRoom(v,size,file);
  else if(mode==='pack'){
    const src=fs.readFileSync(file+'.rgb');
    if(src.length!==size*size*3)throw Error(file);
    if(v.id==='rain')lantern(src,size);
    const header=Buffer.from('P6\n'+size+' '+size+'\n255\n');
    // Keep lantern irradiance independent from sky visibility, without YUV subsampling.
    const options=v.id==='rain'?['-lossless']:['-q','87'];
    execFileSync('cwebp',['-quiet','-m','6',...options,'-o','assets/light_'+v.id+'.webp','--','-'],{input:Buffer.concat([header,src])});
  }else throw Error('Use export or pack');
}
