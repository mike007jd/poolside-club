'use strict';
// Sliding cross-sections in metres. Right hand neutral pose, palm faces down.
// The hand, fingers and distal forearm share a continuous wrist frame.
// Every dimension comes from a hand description in art/handtypes.cjs.
const PI=Math.PI;
const {curve}=require('../src/stroke.js');
const TYPES=require('./handtypes.cjs');
// Smooth union of anatomical sections sampled once, polygonized with surface nets.
// All measurements in the volume are millimetres. The two hands share the topology.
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
  // The sampled field is kept so that bakes and checks can query the same volume.
  const template={pts,faces,field,depth};
  templates.set(spec,template);return template;
}

// Height of the back of the finished skin over the canonical chart of the digits.
function relief({pts,faces}){
  const cell=.25,left=-76,near=86,W=560,H=520,top=new Float32Array(W*H).fill(-1e9);
  for(let f=0;f<faces.length;f+=3){
    const a=faces[f]*3,b=faces[f+1]*3,c=faces[f+2]*3;
    if(Math.max(pts[a+2],pts[b+2],pts[c+2])<near)continue;
    const ax=(pts[a]-left)/cell,az=(pts[a+2]-near)/cell,bx=(pts[b]-left)/cell,bz=(pts[b+2]-near)/cell,cx=(pts[c]-left)/cell,cz=(pts[c+2]-near)/cell;
    const area=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
    if(Math.abs(area)<1e-9)continue;
    for(let j=Math.max(0,Math.ceil(Math.min(az,bz,cz)));j<=Math.min(H-1,Math.max(az,bz,cz));j++)
      for(let i=Math.max(0,Math.ceil(Math.min(ax,bx,cx)));i<=Math.min(W-1,Math.max(ax,bx,cx));i++){
        const u=((bx-i)*(cz-j)-(bz-j)*(cx-i))/area,v=((cx-i)*(az-j)-(cz-j)*(ax-i))/area,w=1-u-v;
        if(u<-1e-6||v<-1e-6||w<-1e-6)continue;
        const y=u*pts[a+1]+v*pts[b+1]+w*pts[c+1],k=i+j*W;
        if(y>top[k])top[k]=y;
      }
  }
  return (x,z)=>{
    const u=(x-left)/cell,v=(z-near)/cell,i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i>=W-1||j>=H-1)return -1e9;
    const a=top[i+j*W],b=top[i+1+j*W],c=top[i+(j+1)*W],d=top[i+1+(j+1)*W];
    if(Math.min(a,b,c,d)<-1e8)return -1e9;
    return a+(b-a)*(u-i)+(c-a+(a-b-c+d)*(u-i))*(v-j);
  };
}
// Rest a nail plate on the skin. Lanes along the nail follow the back of the
// finger over the nail bed, each smoothed by a cubic, so the plate wraps the
// fingertip like a real nail but stays glossy on a coarse skin mesh. It floats
// a hair above the skin, rim included, so the authored outline is what shows;
// past the bed the free edge leaves along the tangent.
function cubic(points){
  const mid=(points[0][0]+points[points.length-1][0])/2,m=Array.from({length:4},()=>[0,0,0,0,0]);
  for(const [z,h] of points){
    const d=z-mid;
    for(let i=0;i<4;i++){
      for(let j=0;j<4;j++)m[i][j]+=d**(i+j);
      m[i][4]+=h*d**i;
    }
  }
  for(let i=0;i<4;i++){
    let best=i;
    for(let k=i+1;k<4;k++)if(Math.abs(m[k][i])>Math.abs(m[best][i]))best=k;
    [m[i],m[best]]=[m[best],m[i]];
    for(let k=0;k<4;k++){
      if(k===i)continue;
      const f=m[k][i]/m[i][i];
      for(let j=i;j<5;j++)m[k][j]-=f*m[i][j];
    }
  }
  const c=m.map((row,i)=>row[4]/row[i]);
  return z=>{const d=z-mid;return c[0]+d*(c[1]+d*(c[2]+d*c[3]));};
}
function seat({first,rows,stations,segs},skin,nail,pos){
  const lo=rows[0][0],hi=rows[rows.length-1][0],last=lo+(hi-lo)*nail.bed,LANES=16;
  let widest=0;for(const row of rows)widest=Math.max(widest,row[3]);
  const lanes=[];
  for(let lane=0;lane<=LANES;lane++){
    const points=[];
    for(let i=0;i<=60;i++){
      const z=lo+(last-lo)*i/60,h=skin(curve(rows,z)[0]+(2*lane/LANES-1)*widest,z);
      if(h>-1e8)points.push([z,h]);
    }
    if(points.length<30)throw Error('指甲下面没有找到足够的皮肤');
    lanes.push(cubic(points));
  }
  // Height of the smoothed skin under the plate, u across in half widths.
  const bed=(u,z)=>{
    const at=Math.min(LANES-1e-6,Math.max(0,(u+1)*LANES/2)),k=Math.floor(at);
    return lanes[k](z)+(lanes[k+1](z)-lanes[k](z))*(at-k);
  };
  const slope=(bed(0,last)-bed(0,last-.5))/.5;
  // The plate thins towards both ends, and the free edge is filed thin.
  const section=z=>{
    const [cx,,w,thick]=curve(rows,z),held=Math.min(z,last),free=z-held;
    const body=Math.min(1,w/(.42*widest)),filed=1-(1-nail.edge)*Math.min(1,free/1.5);
    const deep=free>0?2*thick*Math.max(Math.pow(body,.7),.4)*filed:Math.max(2*thick*Math.pow(body,.7),nail.clear+.3);
    return {cx,w,held,deep,top:nail.clear*(.5+.5*body)+slope*free-nail.hook*free*free};
  };
  for(let i=0;i<stations.length;i++){
    const {w,held,deep,top}=section(stations[i]);
    for(let j=0;j<segs;j++){
      const th=j*2*PI/segs,sin=Math.sin(th);
      // The upper half of the loop is the lacquered face, rim to rim; the lower half closes it underneath.
      pos[3*(first+i*segs+j)+1]=(bed(Math.cos(th)*w/widest,held)+top-(sin<-1e-9?deep*Math.pow(-sin,nail.square):0))*.001;
    }
  }
  // Height of the lacquered face over a point, and how far inside the outline the point lies.
  return (x,z)=>{
    if(z<lo-1||z>hi)return null;
    const {cx,w,held,top}=section(Math.max(lo,z)),inside=Math.min(w-Math.abs(x-cx),z-lo);
    return inside<-1?null:[bed(Math.max(-1,Math.min(1,(x-cx)/widest)),held)+top,inside];
  };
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
  // pinch gathers the slices towards both ends, where an outline turns fastest.
  function loft(rows,slices,segs,kindId,form,pinch){
    if(kindId===15){tracks.push({rows,form:form||'thumb'});return;}
    const start=pos.length/3,stations=[];
    for(let i=0;i<=slices;i++){
      const at=pinch?i/slices-pinch*Math.sin(2*PI*i/slices)/(2*PI):i/slices;
      const z=rows[0][0]+(rows[rows.length-1][0]-rows[0][0])*at;
      stations.push(z);
      const [cx,cy,w,h]=curve(rows,z);
      for(let j=0;j<segs;j++){
        const th=j*2*PI/segs,cos=Math.cos(th),sin=Math.sin(th);
        const x=cx+w*cos,y=cy+h*sin;
        vertex(x*.001,y*.001,z*.001,kindId,Math.max(0,Math.min(1,(rig.hinge-z)/rig.span)));
        const k=start+i*segs+j,l=start+i*segs+(j+1)%segs;
        if(i>0)idx.push(k-segs,k,l-segs,k,l,l-segs);
      }
    }
    return {first:start,rows,stations,segs};
  }
  loft(spec.arm,60,32,15,'palm');
  const {fingers,finger,nail,thumb}=spec,seats=[];
  for(const [a,start,b,end,r,h] of fingers){
    const len=end-start;
    // A fourth profile column raises the centre line, in radii: it keeps the
    // back of a fingertip straight under a long nail while the pulp rounds up.
    const rows=finger.profile.map(([t,w,d,up])=>[
      start+t*len,a+(b-a)*t,h+finger.bow*Math.sin(t*PI)-finger.droop*t*t+finger.ripple*Math.cos(finger.wave*t)*Math.sin(t*PI)+(up?r*up:0),r*w,r*d
    ]);
    loft(rows,23,14,15,'finger');
    if(nail.clear){
      // Only the outline of a seated nail is authored; its height comes from the finished skin.
      seats.push(loft(nail.rows.map(([t,w])=>[start+t*len,a+(b-a)*t,0,w*r*nail.width,nail.thick]),nail.slices,nail.segs,16,'',nail.pinch));
      continue;
    }
    const plate=nail.rows.map(([t,w])=>{
      const z=start+t*len,[x,y,rx,ry]=curve(rows,z);
      return [z,x,y+ry*nail.lift-nail.dip*Math.pow((t-nail.centre)*nail.rate,2),w*r*nail.width,ry*nail.thick+nail.pad];
    });
    loft(plate,nail.slices,nail.segs,16);
  }
  loft(thumb.rows,25,18,15);
  const plate=loft(thumb.nail,thumb.nailSlices,thumb.nailSegs,16,'',nail.pinch);
  if(nail.clear)seats.push(plate);
  const shapeData=shape(spec,tracks),offset=kind.length;
  // Skin under a seated nail is pressed down clear of the plate, easing out
  // over the fold around it, and pinned so that reducing the mesh cannot lift it through.
  const covers=[],pinned=[];
  if(seats.length){
    const skin=relief(shapeData);
    for(const plate of seats)covers.push(seat(plate,skin,nail,pos));
  }
  for(let j=0;j<shapeData.pts.length;j+=3){
    const x=shapeData.pts[j],z=shapeData.pts[j+2];
    let y=shapeData.pts[j+1];
    for(const cover of covers){
      const under=cover(x,z);
      if(!under||y<under[0]-2)continue;
      pinned[offset+j/3]=1;
      y=Math.min(y,under[0]-nail.tuck*Math.min(1,.3*Math.max(0,1+under[1])+Math.max(0,under[1])));
    }
    vertex(x*.001,y*.001,z*.001,15,Math.max(0,Math.min(1,(rig.hinge-z)/rig.span)));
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
  const joints=[],digit=[],blend=[];
  const chart=fingers.map(([base,start,tip,end,r,y],f)=>{
    const range=end-start;
    return rig.knuckles.map(t=>[(base+(tip-base)*t)*.001,y*.001,(start+t*range)*.001]);
  });
  chart.push(rig.thumb);
  const sat=x=>Math.min(1,Math.max(0,x)),smooth=x=>sat(x)**2*(3-2*sat(x));
  const {split,thumbUnder:under,thumbSide:edge,thumbFade:fade}=rig;
  const visibility=spec.visibility;
  // A stale bake would silently speckle the skin. Only the baker passes none.
  if(visibility&&visibility.length!==plainVertexCount)throw Error(spec.id+' 手的遮蔽烘焙与网格不符，请重跑 node art/contact.cjs '+spec.id);
  const detail=[];
  for(let j=0;j<weight.length;j++){
    const x=uv[2*j]*1000,z=uv[2*j+1]*1000,y=pos[3*j+1]*1000;
    let f=0;
    if(x< under.x-(z-under.at)*under.slope&&z>under.from&&z<under.to&&y<under.below)f=4;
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
    digit.push(f);joints.push(bone);blend.push(w);
    // Nail chart: 0 at the cuticle, 1 at the free edge.
    let tip,plate,inset=nail.inset;
    if(f===4){tip=thumb.tip;plate=thumb.plate;if(thumb.inset!==undefined)inset=thumb.inset;}
    else if(nail.clear){
      const [,start,,end]=fingers[f],rows=nail.rows;
      tip=start+rows[rows.length-1][0]*(end-start);plate=(rows[rows.length-1][0]-rows[0][0])*(end-start);
    }else{tip=fingers[f][3];plate=(tip-fingers[f][1])*nail.plate;}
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
  // The rim of a seated nail takes the slope of its face, not of the wall underneath.
  for(const {first,stations,segs} of seats)for(let i=0;i<stations.length;i++){
    const row=first+Math.min(stations.length-2,Math.max(1,i))*segs,to=first+i*segs,half=segs/2;
    for(let j=0;j<=half;j++){
      const from=row+Math.min(half-1,Math.max(1,j));
      for(let c=0;c<3;c++)original[3*(to+j)+c]=original[3*from+c];
    }
  }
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
  }
  geom.setAttribute('rig',new T.Float32BufferAttribute(skin,3));
  return {geom,limits,plainIndexCount,plainVertexCount,digit,field:shapeData,pinned:covers.length?pinned:null};
}
module.exports={makeHand,relief,TYPES};
