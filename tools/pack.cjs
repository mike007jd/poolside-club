'use strict';
const fs=require('fs'),zlib=require('zlib'),vm=require('vm');
const {execFileSync}=require('child_process');
const {createHash}=require('crypto');

// Reversible 32-bit prediction. Isolate byte planes so repeated edge loops,
// coplanar normals, UV islands and triangle strides compress independently.
function mesh(data,start,layout,extra={}){
  let offset=start;
  const buf=Buffer.allocUnsafe(data.length);
  data.copy(buf,0,0,start);
  for(const [key,n,count] of layout){
    for(let j=0;j<n;j++){
      let prev=0,p=offset+4*j*count;
      for(let i=0;i<count;i++,p++){
        const word=data.readUInt32LE(offset+4*(i*n+j)),d=word-prev;
        buf[p]=d;buf[p+count]=d>>>8;buf[p+count*2]=d>>>16;buf[p+count*3]=d>>>24;
        prev=word;
      }
    }
    offset+=count*n*4;
  }
  if(offset!==data.length)throw Error('Unexpected mesh layout');
  const body=zlib.deflateSync(buf,{level:9});
  return {layout,start,size:data.length,...extra,bytes:body};
}
function scene(key){
  const data=fs.readFileSync('assets/'+key+'.glb'),len=data.readUInt32LE(12);
  const doc=JSON.parse(data.toString('utf8',20,20+len));
  const layout=doc.accessors.map(a=>['',{SCALAR:1,VEC2:2,VEC3:3}[a.type],a.count]);
  return mesh(data,len+28,layout);
}
async function hands(three,type='male'){
  const {MeshoptSimplifier:opt}=await import('meshoptimizer/simplifier');
  await opt.ready;
  const T=vm.runInNewContext(three+';PoolThree');
  const {makeHand,TYPES}=require('../art/hand.cjs'),spec=TYPES[type];
  const {geom,limits,plainIndexCount,plainVertexCount,pinned}=makeHand(T,-1,spec);
  const {position,normal,rig,kind}=geom.attributes;
  // Preserve joint transitions, nails and their beds, silhouettes and the entire band.
  const lock=new Uint8Array(position.count);
  for(let i=0;i<plainVertexCount;i++){
    const w=rig.array[3*i+2];
    lock[i]=kind.array[i]===16||(w>0&&w<1)||(pinned&&pinned[i])?1:0;
  }
  const [reduced]=opt.simplifyWithAttributes(
    Uint32Array.from(geom.index.array.subarray(0,plainIndexCount)),
    Float32Array.from(position.array),3,Float32Array.from(normal.array),3,[.003,.003,.003],lock,
    Math.floor(plainIndexCount*spec.reduce.keep/3)*3,spec.reduce.error,['LockBorder','ErrorAbsolute']);
  const idx=new Uint32Array(reduced.length+geom.index.count-plainIndexCount);
  idx.set(reduced);idx.set(geom.index.array.subarray(plainIndexCount),reduced.length);
  // Compact in original vertex order: every accessory is still in the tail.
  const map=new Uint32Array(position.count);
  for(const i of idx)map[i]=1;
  const kept=map.slice();
  let count=0,plain=0;
  for(let j=0;j<map.length;j++)if(map[j]){
    if(j<plainVertexCount)plain++;
    map[j]=count++;
  }
  for(let j=0;j<idx.length;j++)idx[j]=map[idx[j]];
  if(count>65535)throw Error('Hand exceeds 16-bit index range');
  const rows=[],parts=[];
  for(const [name,attr] of Object.entries(geom.attributes)){
    const n=attr.itemSize,arr=new Float32Array(count*n);
    // Retained vertices have consecutive new indices, including vertex 0.
    for(let j=0,t=0;j<map.length;j++){
      if(!kept[j])continue;
      for(let c=0;c<n;c++)arr[t++]=attr.array[j*n+c];
    }
    rows.push([name,n,count]);parts.push(Buffer.from(arr.buffer));
  }
  rows.push(['index',1,idx.length]);parts.push(Buffer.from(idx.buffer));
  console.log(type==='male'?'Hand triangles':'Hand ('+type+') triangles',plainIndexCount/3,'->',reduced.length/3);
  const extra={limits,plainIndexCount:reduced.length,plainVertexCount:plain};
  // Per-type trims for the shared finger animation travel with the joints.
  if(spec.style)extra.style=spec.style;
  return mesh(Buffer.concat(parts),0,rows,extra);
}
const lod={wave:[320,320],bay:[1600,400],finish:[128,128],loggia:[768,768]};
function texture(key,small=false){
  // Do not subsample RGB channels which encode different physical quantities.
  const options=['wave','finish','pores'].includes(key)?['-lossless']:
    ['-sharp_yuv','-q',key==='dermis'?'96':key==='bay'||key==='grove'?'95':'93'];
  if(small)options.push('-resize',...lod[key].map(String));
  else if(key==='bay'||key==='grove')options.push('-resize','3072','768');
  else if(['loggia','court','vault'].includes(key))options.push('-resize','1536','1536');
  const input='assets/'+key+'.png';
  const hash=createHash('sha256').update(fs.readFileSync(input)).update(options.join(' ')).digest('hex').slice(0,16);
  const dir='out/texture-cache';
  fs.mkdirSync(dir,{recursive:true});
  const file=dir+'/'+key+'-'+hash+'.webp';
  if(!fs.existsSync(file)){
    const tmp=file+'.'+process.pid;
    try{execFileSync('cwebp',['-quiet','-mt',...options,input,'-o',tmp]);}
    catch(err){if(err.code==='ENOENT')throw Error('需要安装 libwebp 的 cwebp 工具');throw err;}
    fs.renameSync(tmp,file);
  }
  return fs.readFileSync(file);
}
module.exports={scene,hands,texture,lod};
