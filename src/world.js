'use strict';
// In the swim frame +Y is up, the sea is at -Z, and the left lane is x=0.
const {BAY,GARDEN,BATHS}=require('./venues.js');
const {twig}=require('./twig.js');
const R = Math.PI/180;
const SUN=[Math.sin(17*R),Math.tan(4.3*R),-Math.cos(17*R)];

// Preserve the typed array views from the mesh decoder.
function attribute(T,array,size){
  return new T.BufferAttribute(array,size);
}

function makeWorld(buffer,venue=BAY){
  // The in-repo exporter writes a single primitive with aligned, uncompressed accessors.
  const h=new DataView(buffer);
  if(h.getUint32(0,true)!==0x46546c67||h.getUint32(8,true)!==buffer.byteLength)
    throw Error('场馆模型不完整');
  const length=h.getUint32(12,true);
  let header='';
  for(let j=0;j<length;j+=8192)header+=String.fromCharCode(...new Uint8Array(buffer,20+j,Math.min(8192,length-j)));
  const doc=JSON.parse(header);
  const mesh=doc.meshes[0],p=mesh.primitives[0];
  function read(id,n,Type=Float32Array){
    const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];
    return new Type(buffer,length+28+v.byteOffset,n*a.count);
  }
  const xyz=read(p.attributes.POSITION,3), norm=read(p.attributes.NORMAL,3);
  const lm=read(p.attributes.TEXCOORD_0,2), kind=read(p.attributes._SURFACE,1);
  const uv=new Float32Array(lm.length);
  for(let i=0;i<kind.length;i++){
    const a=i*3;
    const x=xyz[a],y=xyz[a+1],z=xyz[a+2];
    const nx=Math.abs(norm[a]),ny=Math.abs(norm[a+1]);
    uv[i*2]=nx>.707?z:x;
    uv[i*2+1]=ny>.707?z:y;
    // The atlas contains both the terrace foundation and the coping. Recess
    // the foundation 24 mm behind the pool liner and give the lip a real nose.
    // Move shared corners too, so no light leaks through the end walls.
    if((kind[i]===0||kind[i]===4)&&Math.abs(Math.abs(z)-venue.length/2)<.0031&&y<.11){
      const offset=Math.abs(z)-venue.length/2;
      if(offset>.001)xyz[a+2]-=Math.sign(z)*.024;
      else if(offset<-.001)xyz[a+2]-=Math.sign(z)*.011;
      else {
        // The wider return terrace sits behind the central apron.
        const setback=z>0&&Math.abs(x)>venue.edge+.65?.047:.024;
        xyz[a+2]+=Math.sign(z)*setback;
      }
    }
    // Close the bright gap left behind the side screens after pruning.
    if(venue.id===GARDEN.id&&kind[i]===0&&Math.abs(x)>6.7&&Math.abs(y-3.18)<.01)xyz[a+1]=3.59;
    if(venue.id===BATHS.id&&kind[i]===0&&Math.abs(x)>13.34&&Math.abs(x)<14.41&&y>=2&&y<2.23){
      // Lower the long breast wall and sill together. Keep the base
      // and the half-height iron rails fixed to the existing colonnade.
      xyz[a+1]=.68+(y-2)*.81;
    }
    if(venue.id===BATHS.id&&kind[i]===24&&Math.abs(z+20.44)<.10&&y<3.21){
      // Carry the old half-height bronze uprights through to the
      // crown of each glazed alcove, matching the side mullions.
      const centre=Math.round(x/6.08)*6.08;
      if(Math.abs(x-centre)<.065){
        xyz[a]=centre+.58*(x-centre);
        xyz[a+1]=y*1.935;
      }
    }
    xyz[a]+=venue.origin;
  }
  let idx=read(p.indices,1,Uint32Array);
  if(venue.id===GARDEN.id){
    // The timber shader reads grain along T.y. The exporter splits flat
    // faces at their edges, so beam sides can follow either corridor axis
    // without turning the grain on the posts or changing the light map.
    for(let i=0;i<idx.length;i+=3){
      const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2];
      if(kind[idx[i]]!==3||Math.min(xyz[a+1],xyz[b+1],xyz[c+1])<2.84)continue;
      const x=Math.max(xyz[a],xyz[b],xyz[c])-Math.min(xyz[a],xyz[b],xyz[c]);
      const z=Math.max(xyz[a+2],xyz[b+2],xyz[c+2])-Math.min(xyz[a+2],xyz[b+2],xyz[c+2]);
      if(Math.max(x,z)<.5)continue;
      const along=x>z?0:2;
      const across=Math.abs(norm[a+1])>.707?2-along:1;
      for(let j=i;j<i+3;j++){
        const v=idx[j];
        uv[2*v]=xyz[3*v+across];
        uv[2*v+1]=.65*xyz[3*v+along];
      }
    }
  }
  if(venue.id===BATHS.id){
    // Open the ceramic shell down to the cornices on both sides.
    // Keep the existing lattice in the same draw, including its parallax.
    // The backs of the concentric bands always face away from the
    // swimmer (also in reflection). Leave the annular end caps intact.
    const outer=new Set([11060,10800,10560,10660,10680,10762]);
    const back=kind.map((k,i)=>{
      const h=xyz[3*i+1]-8.22;
      return h>=-.001&&outer.has(Math.round(Math.hypot(xyz[3*i],h)*1000))?1:0;
    });
    let count=0;
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2];
      if(back[a]&&back[b]&&back[c])continue;
      if(kind[a]===23&&Math.min(xyz[3*a+1],xyz[3*b+1],xyz[3*c+1])>8.1)continue;
      idx[count++]=a;idx[count++]=b;idx[count++]=c;
    }
    idx=idx.subarray(0,count);
  }
  return {venue,xyz,norm,lm,uv,kind,idx,shoots:mesh.extras.shoots};
}

function maple(T,shoots,rand){
  const positions=[],uv=[],index=[];
  for(let j=0;j<shoots.length;j+=4){
    const root=shoots.slice(j,j+3),yaw=rand()*Math.PI*2;
    for(let i=0;i<3;i++){
      const size=shoots[j+3]*(.39+.21*rand());
      const leaf=twig(root,.41,size,yaw+i*2.094+.55*rand(),rand()*1.44-.27,rand()*1.87-.93);
      for(let v=0;v<3;v++)for(let u=0;u<3;u++){
        const [x,y,z,s,t]=leaf(u/2,v/2),k=positions.length/3;
        positions.push(x,y,z);uv.push(s,t);
        if(u&&v)index.push(k-4,k-3,k,k-4,k,k-1);
      }
    }
  }
  const tree=new T.BufferGeometry();
  tree.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  tree.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  tree.setAttribute('bakeUV',tree.attributes.uv);
  tree.setAttribute('kind',attribute(T,new Uint8Array(positions.length/3).fill(13),1));
  tree.setIndex(index);tree.computeVertexNormals();
  return tree;
}
// Rebuild the individual sprays of needles at their authored branch tips.
function canopy(T,shoots,venue=BAY){
  let seed=1137;
  function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
  if(venue.id===GARDEN.id)return maple(T,shoots,rand);
  const perBranch=82,count=shoots.length/4*perBranch;
  const pos=new Float32Array(count*12),normal=new Float32Array(count*12);
  const uv=new Float32Array(count*8),kind=new Float32Array(count*4).fill(13);
  const index=new Uint32Array(count*6);
  let i=0;
  for(let j=0;j<shoots.length;j+=4){
    const r=shoots[j+3];
    for(let k=0;k<perBranch;k++,i++){
      let a=rand()*Math.PI*2;
      const t=Math.sqrt(rand());
      const x=shoots[j]+venue.origin+.46*r*t*Math.cos(a);
      const y=shoots[j+1]+.14*r*(2*rand()-1)*Math.sqrt(1-t*t);
      const z=shoots[j+2]+.41*r*t*Math.sin(a);
      a+=2.6*rand()-1.3;
      const length=.148*r;
      const dx=length*Math.cos(a),dy=(rand()*.163-.045)*r,dz=length*Math.sin(a);
      const width=.027;
      const wx=-width*r*Math.sin(a),wy=(width+.004)*r*(2*rand()-1),wz=width*r*Math.cos(a);
      const b=4*i,p0=12*i,u0=8*i,i0=6*i;
      pos[p0]=x;pos[p0+1]=y;pos[p0+2]=z;
      pos[p0+3]=x+.57*dx+wx;pos[p0+4]=y+.57*dy+wy;pos[p0+5]=z+.57*dz+wz;
      pos[p0+6]=x+dx;pos[p0+7]=y+dy;pos[p0+8]=z+dz;
      pos[p0+9]=x+.57*dx-wx;pos[p0+10]=y+.57*dy-wy;pos[p0+11]=z+.57*dz-wz;
      const h=rand(),shade=t*.6+.4*h;
      const nx=dy*wz-dz*wy,ny=dz*wx-dx*wz,nz=dx*wy-dy*wx;
      for(let m=0;m<4;m++){
        const nm=p0+3*m,um=u0+2*m;
        normal[nm]=nx;normal[nm+1]=ny;normal[nm+2]=nz;
        uv[um]=shade;uv[um+1]=m===1?1:m===3?0:.5;
      }
      index[i0]=b;index[i0+1]=b+1;index[i0+2]=b+2;index[i0+3]=b;index[i0+4]=b+2;index[i0+5]=b+3;
    }
  }
  const tree=new T.BufferGeometry();
  for(const [name,a,n] of [['position',pos,3],['normal',normal,3],['uv',uv,2],['kind',kind,1],['bakeUV',uv,2]])
    tree.setAttribute(name,attribute(T,a,n));
  tree.setIndex(attribute(T,index,1));
  return tree;
}

// Order short runs from the return gate to the far wall, then the
// trees (if any) from the left crown to the right. From the
// lane the invisible runs tend to be at either end of the index buffer.
// Both cameras can trim them without uploading indices or splitting draws.
function roomBatch(T,world){
  const tree=world.shoots.length?canopy(T,world.shoots,world.venue):null;
  const g=new T.BufferGeometry();
  for(const [name,a,n] of [['position',world.xyz,3],['normal',world.norm,3],['uv',world.uv,2],['kind',world.kind,1],['bakeUV',world.lm,2]]){
    const Type=name==='kind'?Uint8Array:Float32Array;
    let values=a;
    if(tree){
      const b=tree.attributes[name].array;
      values=new Type(a.length+b.length);
      values.set(a);values.set(b,a.length);
    }else if(name==='kind')values=Uint8Array.from(a);
    g.setAttribute(name,attribute(T,values,n));
  }
  return {geometry:g,trim:orderByDepth(T,g,world,tree)};
}

// Use the same one-draw culling on the procedural straight pools. A single
// run holds the tiles near the water line. From above, the underwater
// reflection can then skip every piece of architecture above it.
function orderByDepth(T,g,world,tree){
  const idx=world?world.idx:g.index.array;
  const p=g.attributes.position.array,leaves=tree?tree.index.array:[];
  const Type=tree?Uint32Array:idx.constructor,order=new Type(idx.length+leaves.length),runs=[];
  let cursor=0;
  function run(indices,offset,length,base,mobile=false){
    const start=cursor;
    let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
    for(let i=offset;i<offset+length;i++){
      const v=indices[i]+base,j=3*v;
      order[cursor++]=v;
      x=Math.min(x,p[j]);X=Math.max(X,p[j]);
      y=Math.min(y,p[j+1]);Y=Math.max(Y,p[j+1]);
      z=Math.min(z,p[j+2]);Z=Math.max(Z,p[j+2]);
    }
    if(mobile){x=z=-55;y=.18;X=Z=55;Y=18;}
    // Include wind displacement, sub-pixel edges and camera roundoff.
    runs.push({start,end:cursor,x:x-.04,y:y-.03,z:z-.02,X:X+.04,Y:Y+.03,Z:Z+.02});
  }
  const bins=new Map(),kinds=g.attributes.kind.array;
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2];
    const z0=p[3*a+2],z1=p[3*b+2],z2=p[3*c+2];
    // Keep long strips (floor, fascia) from inflating the end bins.
    let key=Math.max(z0,z1,z2)-Math.min(z0,z1,z2)>4?0:Math.floor((z0+z1+z2)/3);
    if(!world){
      const k=kinds[a];
      // Swimming animals carry local coordinates, not world positions.
      if(k===50||k===51||k===54||k===55)key=.5;
      else if(Math.min(p[3*a+1],p[3*b+1],p[3*c+1])<.06)key=0;
      else if(key===0)key=.25;
    }
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(a,b,c);
  }
  for(const key of [...bins.keys()].sort((a,b)=>b-a)){
    const bin=bins.get(key);
    run(bin,0,bin.length,0,key===.5);
  }
  // Each shoot occupies a contiguous sequence of leaves.
  if(tree){
    const firstLeaf=world.kind.length,step=leaves.length/(world.shoots.length/4);
    const tips=[];
    for(let i=0;i<leaves.length;i+=step)tips.push(i);
    tips.sort((a,b)=>p[3*(leaves[a]+firstLeaf)]-p[3*(leaves[b]+firstLeaf)]);
    for(const offset of tips)run(leaves,offset,step,firstLeaf);
  }
  // The room index also contains a short underwater-only copy. Preserve
  // the full view's triangle order, especially at coplanar inlays.
  const count=order.length;
  let index=order;
  if(world){
    const wet=[];
    for(let i=0;i<idx.length;i+=3){
      const a=order[i],b=order[i+1],c=order[i+2];
      if(Math.min(p[3*a+1],p[3*b+1],p[3*c+1])<.06)wet.push(a,b,c);
    }
    index=new Type(count+wet.length);
    index.set(order);index.set(wet,count);
    g.userData.bakeCount=count;
  }
  g.setIndex(attribute(T,index,1));
  g.setDrawRange(0,count);

  // Skip entire groups of adjacent runs when a camera looks away from
  // the trees. Use the original boxes for the two visible boundaries.
  const groups=[],span=12;
  for(let i=0;i<runs.length;i+=span){
    const b={...runs[i]},end=Math.min(runs.length,i+span);
    for(let j=i+1;j<end;j++){
      const r=runs[j];
      b.x=Math.min(b.x,r.x);b.y=Math.min(b.y,r.y);b.z=Math.min(b.z,r.z);
      b.X=Math.max(b.X,r.X);b.Y=Math.max(b.Y,r.Y);b.Z=Math.max(b.Z,r.Z);
    }
    groups.push(b);
  }
  const clip=new T.Matrix4();
  const m=clip.elements;
  function outside(box,axis,sign){
    const a=m[3]+sign*m[axis],b=m[7]+sign*m[axis+4],c=m[11]+sign*m[axis+8];
    return a*(a>0?box.X:box.x)+b*(b>0?box.Y:box.y)+c*(c>0?box.Z:box.z)+m[15]+sign*m[axis+12]<0;
  }
  function hidden(box,mirror,y){
    if(mirror&&(y<0?box.Y<-.016:box.y>.014))return true;
    return outside(box,0,1)||outside(box,0,-1)||outside(box,1,1)||outside(box,1,-1)||outside(box,2,1);
  }
  function trim(camera,mirror){
    if(world&&mirror&&camera.position.y>=0){
      g.setDrawRange(count,index.length-count);
      return;
    }
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    let first=0,last=groups.length-1;
    while(first<=last&&hidden(groups[first],mirror,camera.position.y))first++;
    while(last>first&&hidden(groups[last],mirror,camera.position.y))last--;
    let lo=first*span,hi=Math.min((last+1)*span,runs.length)-1;
    while(lo<=hi&&hidden(runs[lo],mirror,camera.position.y))lo++;
    while(hi>=lo&&hidden(runs[hi],mirror,camera.position.y))hi--;
    if(hi<lo)g.setDrawRange(0,0);
    else g.setDrawRange(runs[lo].start,runs[hi].end-runs[lo].start);
  }
  return trim;
}
module.exports={makeWorld,canopy,roomBatch,orderByDepth,SUN,attribute};
