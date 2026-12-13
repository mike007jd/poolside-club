'use strict';
// Sliding cross-sections in metres. Right hand neutral pose, palm faces down.
// The hand, fingers and distal forearm share a continuous wrist frame.
// Hand proportions and rig landmarks come from art/handtypes.cjs.
const PI=Math.PI;
const {curve}=require('../src/stroke.js');
const TYPES=require('./handtypes.cjs');
// Smooth union of anatomical sections sampled once, polygonized with surface nets.
// All measurements in the volume are millimetres. Left and right share the topology.
const templates=new Map();
function shape(spec,tracks){
  if(templates.has(spec))return templates.get(spec);
  const {W,H,D,lo,step,left,low,coarse,arm,hand,margin}=spec.grid,WH=W*H;
  const {weld,arch:vault,palmPower}=spec;
  const depth=i=>i<coarse?lo+i*arm:lo+coarse*arm+(i-coarse)*hand;
  const field=new Float32Array(WH*D).fill(80);
  const grid=new Int32Array(field.length).fill(-1);
  for(const {rows,form} of tracks){
    for(let k=0;k<D;k++){
      const z=depth(k);if(z<rows[0][0]||z>rows[rows.length-1][0])continue;
      const [cx,cy,rx,ry]=curve(rows,z);
      const rad=Math.min(rx,ry),w=form==='palm'?weld.palm:form==='thumb'?weld.thumb:Math.max(weld.floor,weld.finger-Math.max(0,z-weld.from)*weld.rate);
      for(let i=Math.max(0,Math.floor((left+cx-rx-margin)/step));i<=Math.min(W-1,(left+cx+rx+margin)/step);i++){
        const x=i*step-left,dx=Math.abs(x-cx)/rx;
        const p=form==='palm'?palmPower:2.;
        let arch=0;
        if(form==='palm'&&z>vault.from){
          for(const [gain,shift,freq,centre,spread] of vault.terms){
            let ridge=gain*Math.cos((x+shift)*freq);
            if(spread)ridge=ridge*Math.exp(-Math.pow((z-centre)/spread,2));
            arch+=ridge;
          }
          arch*=Math.min(1,(z-vault.from)*vault.ramp);
        }
        const base=form==='palm'?Math.pow(dx,p):dx*dx;
        for(let j=0;j<H;j++){
          const y=j*step-low,dy=Math.abs(y-cy-arch)/ry;
          const q=(Math.pow(base+(p===2?dy*dy:Math.pow(dy,p)),1/p)-1)*rad;
          const index=i+W*j+WH*k,v=field[index],f=Math.max(0,w-Math.abs(v-q));
          field[index]=Math.min(v,q)-f*f/(4*w);
        }
      }
    }
  }
  const pts=[],faces=[],offset=[0,1,W,W+1,WH,WH+1,WH+W,WH+W+1],delta=[1,W,WH],corner=new Float32Array(8);
  for(let k=0;k<D-1;k++)for(let j=0;j<H-1;j++)for(let i=0;i<W-1;i++){
    const a=i+j*W+k*WH;
    let mask=0;
    for(let v=0;v<8;v++){corner[v]=field[a+offset[v]];if(corner[v]<0)mask|=1<<v;}
    if(mask===0||mask===255)continue;
    let x=0,y=0,z=0,count=0;
    for(let axis=1;axis<8;axis*=2)for(let v=0;v<8;v++){
      if((v&axis)||(corner[v]<0)===(corner[v|axis]<0))continue;
      const t=corner[v]/(corner[v]-corner[v|axis]);
      x+=v&1?1:axis===1?t:0;y+=v&2?1:axis===2?t:0;z+=v&4?1:axis===4?t:0;count++;
    }
    const n=pts.length/3;grid[a]=n;
    pts.push((i+x/count)*step-left,(j+y/count)*step-low,depth(k)+(depth(k+1)-depth(k))*z/count);
    for(let axis=0;axis<3;axis++){
      if((corner[0]<0)===(corner[1<<axis]<0))continue;
      const u=delta[(axis+1)%3],v=delta[(axis+2)%3],b=grid[a-u],c=grid[a-u-v],d=grid[a-v];
      if(b<0||c<0||d<0)continue;
      if(corner[0]<0)faces.push(n,d,c,n,c,b);else faces.push(n,b,c,n,c,d);
    }
  }
  for(let pass=0;pass<2;pass++){
    const accum=new Float32Array(pts.length),weight=new Int16Array(pts.length/3);
    for(let j=0;j<faces.length;j+=3)for(let t=0;t<3;t++){
      const a=faces[j+t],b=faces[j+(t+1)%3];weight[a]++;
      for(let i=0;i<3;i++)accum[a*3+i]+=pts[b*3+i];
    }
    for(let i=0;i<pts.length;i++)pts[i]=pts[i]*.67+.33*accum[i]/Math.max(1,weight[Math.floor(i/3)]);
  }
  // Keep the palm field for queries. Baking uses the finished surface, including the tips.
  const surface=spec.nail.root?require('./digits.cjs').sculpt(spec,tracks,pts,faces):{pts,faces};
  const template={...surface,field,depth};
  templates.set(spec,template);return template;
}

function makeHand(T,side,spec=TYPES.male){
  let pos=[],uv=[],idx=[],kind=[],weight=[];
  const {rig,warp}=spec;
  // Vertices are authored in the canonical chart. A description may then
  // narrow and shorten the result; charts, weights and nails stay canonical.
  const place=warp?(x,z)=>[x*warp.x,warp.z?curve(warp.z,z*1000)[0]*.001:z]:null;
  const vertex=(x,y,z,m,strength=0)=>{
    if(place){const [px,pz]=place(x,z);pos.push(px*side,y,-pz);}
    else pos.push(x*side,y,-z);
    uv.push(x,z);kind.push(m);weight.push(strength);
  };
  const tracks=[];
  // Profiles are distance, lateral centre, height, width radius, depth radius in millimetres.
  function loft(rows,slices,segs,kindId,form){
    if(kindId===15){tracks.push({rows,form:form||'thumb'});return;}
    const start=pos.length/3;
    for(let i=0;i<=slices;i++){
      const at=i/slices;
      const z=rows[0][0]+(rows[rows.length-1][0]-rows[0][0])*at;
      const [cx,cy,w,h]=curve(rows,z);
      for(let j=0;j<segs;j++){
        const th=j*2*PI/segs,cos=Math.cos(th),sin=Math.sin(th);
        const x=cx+w*cos,y=cy+h*sin;
        vertex(x*.001,y*.001,z*.001,kindId,Math.max(0,Math.min(1,(rig.hinge-z)/rig.span)));
        const k=start+i*segs+j,l=start+i*segs+(j+1)%segs;
        if(i>0)idx.push(k-segs,k,l-segs,k,l,l-segs);
      }
    }
  }
  loft(spec.arm,60,32,15,'palm');
  const {fingers,finger,nail,thumb}=spec;
  for(const [a,start,b,end,r,h] of fingers){
    const len=end-start;
    const rows=finger.profile.map(([t,w,d,rise=0])=>{
      const mid=h+finger.bow*Math.sin(t*PI)-finger.droop*t*t+finger.ripple*Math.cos(finger.wave*t)*Math.sin(t*PI);
      return [start+t*len,a+(b-a)*t,mid+r*rise/2,r*w,r*(d+rise/2)];
    });
    loft(rows,23,14,15,'finger');
    if(nail.root)continue;
    const plate=nail.rows.map(([t,w])=>{
      const z=start+t*len,[x,y,rx,ry]=curve(rows,z);
      return [z,x,y+ry*nail.lift-nail.dip*Math.pow((t-nail.centre)*nail.rate,2),w*r*nail.width,ry*nail.thick+nail.pad];
    });
    loft(plate,nail.slices,nail.segs,16);
  }
  loft(thumb.rows,25,18,15);
  if(thumb.nail)loft(thumb.nail,thumb.nailSlices,thumb.nailSegs,16);
  const shapeData=shape(spec,tracks),offset=kind.length;
  const {pts,plates,folds,pinned,owners}=shapeData;
  for(let j=0;j<pts.length;j+=3){
    const z=pts[j+2];
    vertex(pts[j]*.001,pts[j+1]*.001,z*.001,plates&&plates[j/3]?16:15,Math.max(0,Math.min(1,(rig.hinge-z)/rig.span)));
  }
  for(const n of shapeData.faces)idx.push(n+offset);
  const plainIndexCount=idx.length,plainVertexCount=kind.length;
  if(side<0){
    const {strap,clasp,trim}=spec.band;
    loft(strap,12,32,17);
    // Faceted clasp over the back of the wrist. It follows the forearm transform.
    loft(clasp,8,8,25);
    loft(trim,4,32,18);
  }
  if(side<0)for(let i=0;i<idx.length;i+=3){const a=idx[i];idx[i]=idx[i+1];idx[i+1]=a;}
  // At rest the backs of the two hands share a mesh. Resolve each vertex once
  // into a digit, two adjacent phalanges and a smooth influence at the knuckle.
  const joints=[],digit=[],blend=[],webBlend=[];
  const chart=fingers.map(([base,start,tip,end,r,y],f)=>{
    const range=end-start;
    return rig.knuckles.map(t=>[(base+(tip-base)*t)*.001,y*.001,(start+t*range)*.001]);
  });
  chart.push(rig.thumb);
  const sat=x=>Math.min(1,Math.max(0,x)),smooth=x=>sat(x)**2*(3-2*sat(x));
  const {split,thumbUnder:under,thumbSide:edge,thumbFade:fade,web}=rig;
  const visibility=spec.visibility;
  // A stale bake would silently speckle the skin. Only the baker passes none.
  if(visibility&&visibility.length!==plainVertexCount)throw Error(spec.id+' 手的遮蔽烘焙与网格不符，请重跑 node art/contact.cjs '+spec.id);
  const detail=[],anatomy=[];
  for(let j=0;j<weight.length;j++){
    const x=uv[2*j]*1000,z=uv[2*j+1]*1000,y=pos[3*j+1]*1000;
    let f=0;
    const gap=web?web.split-x-web.slope*Math.min(0,y):0;
    if(owners&&owners[j]!=null)f=owners[j];
    else if(web&&z>web.start&&z<under.to&&gap>0)f=4;
    else if(x< under.x-(z-under.at)*under.slope&&z>under.from&&z<under.to&&y<under.below)f=4;
    else if(x< edge.x&&z<edge.to)f=4;
    else if(x< split[0][0]-split[0][1]*(z-split[0][2]))f=0;
    else if(x<split[1][0]-split[1][1]*(z-split[1][2]))f=1;
    else if(x<split[2][0]-split[2][1]*(z-split[2][2]))f=2;
    else f=3;
    const pieces=chart[f];
    let bone=0,w=0;
    for(let n=0;n<3;n++){
      const radius=n===0?rig.reach[0]:rig.reach[1];
      const q=smooth(.5+(z-pieces[n][2]*1000)/(2*radius));
      if(q>0){bone=n;w=q;}
    }
    if(f===4&&bone===0)w*=smooth((-x-fade.x-(z-fade.at)*fade.slope)/fade.width);
    if(web&&f===4&&bone===1&&z<web.end&&gap<6){
      // At the web the near side is still palm. Blend from the palm to the
      // thumb's proximal phalanx instead of dragging it with the saddle joint.
      const release=smooth((z-web.start)/(web.end-web.start));
      const across=smooth(gap/6);
      webBlend[j]=across+(1-across)*release;
    }
    digit.push(f);joints.push(bone);blend.push(w);
    // Nail chart: 0 at the cuticle, 1 at the free edge.
    let tip,plate,inset=nail.inset;
    if(plates){
      // On skin: lateral offset in radii, station (0 MCP, 1 PIP, 2 DIP),
      // and relief (+groove, -free edge). On the plate: across, length, 0.
      // Keep the longitudinal nail coordinate in bakeUV.x. The extra chart
      // tracks each fold in rest space, including when a knuckle flexes.
      const nailPoint=plates[j],isThumb=f===4,[a,start,b,end,r]=fingers[isThumb?0:f];
      tip=isThumb?thumb.tip:start+nail.tip*(end-start);
      plate=isThumb?thumb.tip-thumb.root:(nail.tip-nail.root)*(end-start);
      inset=0;
      if(nailPoint)anatomy.push(...nailPoint);
      else if(z<35)anatomy.push(0,-1,0);
      else{
        const axis=isThumb?curve(thumb.rows,z)[0]:a+(b-a)*(z-start)/(end-start);
        const segment=z<pieces[1][2]*1000?0:1;
        const low=pieces[segment][2]*1000,high=pieces[segment+1][2]*1000;
        const station=z>high?2+(z-high)/24:segment+(z-low)/(high-low);
        anatomy.push((x-axis)/(isThumb?10:r),station,folds[j]||0);
      }
    }else if(f===4){tip=thumb.tip;plate=thumb.plate;}
    else{tip=fingers[f][3];plate=(tip-fingers[f][1])*nail.plate;}
    const occlusion=visibility&&j<visibility.length?(visibility.charCodeAt(j)-48)/64:0;
    detail.push(kind[j]===16?side*(.1+sat(1-(tip-z-inset)/plate)):0,occlusion,y*.001);
  }
  const limits=place?chart.map(digit=>digit.map(([x,y,z])=>{const [px,pz]=place(x,z);return [px,y,pz];})):chart;
  const geom=new T.BufferGeometry();
  const xyz=new T.Float32BufferAttribute(pos,3);
  geom.setAttribute('position',xyz);geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geom.setAttribute('kind',new T.Float32BufferAttribute(kind,1));geom.setIndex(idx);
  geom.computeVertexNormals();
  const original=geom.getAttribute('normal').array;
  if(plates)geom.setAttribute('anatomy',new T.Float32BufferAttribute(anatomy,3));
  // Dorsal and volar maps blend along the soft edge of each digit in rest space.
  // A signed chart index keeps the wet film different on the two arms.
  for(let i=0;i<kind.length;i++){
    const ny=original[i*3+1];
    if(kind[i]!==16)detail[i*3]=side*(.1+smooth(.5+.749*ny));
  }
  geom.setAttribute('bakeUV',new T.Float32BufferAttribute(detail,3));
  const skin=new Float32Array(weight.length*3);
  for(let j=0;j<weight.length;j++){
    const base=33+4*digit[j]+joints[j];
    skin[3*j]=weight[j]?Math.round(32*weight[j]):base;
    skin[3*j+1]=base+1;
    skin[3*j+2]=blend[j];
    if(webBlend[j]!=null){
      skin[3*j]=33+4*digit[j];
      skin[3*j+2]=webBlend[j];
    }
  }
  geom.setAttribute('rig',new T.Float32BufferAttribute(skin,3));
  return {geom,limits,plainIndexCount,plainVertexCount,digit,field:shapeData,pinned};
}
module.exports={makeHand,TYPES};
