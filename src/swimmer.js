'use strict';
// Sliding cross-sections in metres. Right hand neutral pose, palm faces down.
// The hand, fingers and distal forearm share a continuous wrist frame.
const PI=Math.PI;
const {curve}=require('./stroke.js');
// Smooth union of anatomical sections sampled once, polygonized with surface nets.
// All measurements in the volume are millimetres. The two hands share the topology.
const visibility=require('./visibility.js');
let template;
function shape(tracks){
  if(template)return template;
  const W=63,H=49,D=198,WH=W*H,lo=-675.5,step=2.21;
  const depth=i=>i<55?lo+i*11.3:lo+55*11.3+(i-55)*1.82;
  const field=new Float32Array(WH*D).fill(80);
  const grid=new Int32Array(field.length).fill(-1);
  for(const {rows,form} of tracks){
    for(let k=0;k<D;k++){
      const z=depth(k);if(z<rows[0][0]||z>rows[rows.length-1][0])continue;
      const [cx,cy,rx,ry]=curve(rows,z);
      const rad=Math.min(rx,ry),w=form==='palm'?5.8:form==='thumb'?5.61:Math.max(1.47,5.73-Math.max(0,z-92)*.42);
      for(let i=Math.max(0,Math.floor((69+cx-rx-11)/step));i<=Math.min(W-1,(69+cx+rx+11)/step);i++){
        const x=i*step-69,dx=Math.abs(x-cx)/rx;
        const p=form==='palm'?2.34:2.;
        const arch=form==='palm'&&z>19?(1.7*Math.cos((x+7)*.058)+1.51*Math.cos((x+10)*.309)*Math.exp(-Math.pow((z-85)/20,2))+.99*Math.cos((x+9)*.37)*Math.exp(-Math.pow((z-55)/33,2)))*Math.min(1,(z-19)*.096):0;
        const base=form==='palm'?Math.pow(dx,p):dx*dx;
        for(let j=0;j<H;j++){
          const y=j*step-53,dy=Math.abs(y-cy-arch)/ry;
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
    pts.push((i+x/count)*step-69,(j+y/count)*step-53,depth(k)+(depth(k+1)-depth(k))*z/count);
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
  template={pts,faces};return template;
}

function makeHand(T,side){
  let pos=[],uv=[],idx=[],kind=[],weight=[];
  const vertex=(x,y,z,m,strength=0)=>{
    pos.push(x*side,y,-z);
    uv.push(x,z);kind.push(m);weight.push(strength);
  };
  const tracks=[];
  // Profiles are distance, lateral centre, height, width radius, depth radius in millimetres.
  function loft(rows,slices,segs,kindId,form){
    if(kindId===15){tracks.push({rows,form:form||'thumb'});return;}
    const start=pos.length/3;
    for(let i=0;i<=slices;i++){
      const z=rows[0][0]+(rows[rows.length-1][0]-rows[0][0])*i/slices;
      const [cx,cy,w,h]=curve(rows,z);
      for(let j=0;j<segs;j++){
        const th=j*2*PI/segs,cos=Math.cos(th),sin=Math.sin(th);
        const x=cx+w*cos,y=cy+h*sin;
        vertex(x*.001,y*.001,z*.001,kindId,Math.max(0,Math.min(1,(11-z)/35)));
        const k=start+i*segs+j,l=start+i*segs+(j+1)%segs;
        if(i>0)idx.push(k-segs,k,l-segs,k,l,l-segs);
      }
    }
  }
  loft([[-663,0,0,16,15],[-612,0,0,53,49],[-555,0,0,55,49],[-446,0,0,48,46],[-379,0,0,43,39],[-354,0,0,42,39],[-292,0,1,46,44],[-224,0,0,44,42],[-141,0,0,36.7,34],[-68,0,0,30,24.8],[-34,0,0,27.8,21.4],[-13,1,0,28.9,20.4],[0,0,0,27.8,18.1],[17,-2,0,31.6,17.8],[36,-4,0,37.1,16.5],[59,-3,0,40.1,14.6],[79,0,1,40.7,13.1],[90,-1,1,39.4,11.8],[99,-4,0,34,8.7],[105,-10,0,23,4.6],[108,-11,0,5,.7]],60,32,15,'palm');
  const fingers=[[-30.2,82,-37.8,182,8.82,.95],[-10.1,85,-11.87,193,9.18,1.56],[10.4,82,14.63,184,8.62,.58],[29.2,76,39.9,160,7.42,-2.8]];
  for(const [a,start,b,end,r,h] of fingers){
    const len=end-start;
    const rows=[[0,.04,.11],[.1,1.11,1.11],[.224,1.03,1.06],[.39,.956,.928],[.54,1.022,1.029],[.642,.862,.815],[.77,.898,.847],[.864,.807,.736],[.942,.695,.61],[.98,.442,.378],[1,.055,.046]].map(([t,w,d])=>[
      start+t*len,a+(b-a)*t,h+1.97*Math.sin(t*PI)-4.58*t*t+.54*Math.cos(26*t)*Math.sin(t*PI),r*w,r*d
    ]);
    loft(rows,23,14,15,'finger');
    const nail=[[.814,.033],[.836,.45],[.88,.607],[.936,.6],[.956,.518],[.967,.266],[.971,.016]].map(([t,w])=>{
      const z=start+t*len,[x,y,rx,ry]=curve(rows,z);return [z,x,y+ry*.68-.52*Math.pow((t-.89)*12,2),w*r*.818,ry*.365+.066];
    });
    loft(nail,9,10,16);
  }
  loft([[20,-13,-2,4,5],[31,-22,-3,13,12],[47,-30,-4,15.4,13.61],[61,-36,-6,13.73,13.4],[78,-43,-8,11.96,10.9],[91,-48,-10,10.9,10.35],[103,-51,-12,9.84,9.45],[118,-54,-14,9.07,8.43],[125,-54,-15,6.33,5.31],[128,-54,-16,.76,.51]],25,18,15);
  loft([[105,-53,-6.28,1,.6],[109,-53,-6.31,3.91,2.73],[117,-54,-7.44,5.04,2.39],[122,-54,-9.87,3.1,2.05],[124,-54,-11.7,.37,.31]],9,12,16);
  const shapeData=shape(tracks),offset=kind.length;
  for(let j=0;j<shapeData.pts.length;j+=3){
    const x=shapeData.pts[j],y=shapeData.pts[j+1],z=shapeData.pts[j+2];
    vertex(x*.001,y*.001,z*.001,15,Math.max(0,Math.min(1,(11-z)/35)));
  }
  for(const n of shapeData.faces)idx.push(n+offset);
  if(side<0){
    loft([[-53,0,0,29,22],[-51.6,0,0,32,25.9],[-50,0,0,32.65,26.49],[-32,0,0,31.8,24.8],[-31,0,0,30.9,23.95],[-30,0,0,26.3,20]],12,32,17);
    // Faceted clasp over the back of the wrist. It follows the forearm transform.
    loft([[-52,0,24,1,.5],[-46,0,25,8,4.2],[-41,0,25,12,5.7],[-36,0,25,8,4.2],[-30,0,23,1,.5]],8,8,25);
    loft([[-48.2,0,0,32.55,26.17],[-47.6,0,0,32.82,26.85],[-46.3,0,0,32.94,26.68],[-45.7,0,0,32.,26.04]],4,32,18);
  }
  if(side<0)for(let i=0;i<idx.length;i+=3){const a=idx[i];idx[i]=idx[i+1];idx[i+1]=a;}
  // At rest the backs of the two hands share a mesh. Resolve each vertex once
  // into a digit, two adjacent phalanges and a smooth influence at the knuckle.
  const joints=[],digit=[],blend=[];
  const limits=fingers.map(([base,start,tip,end,r,y],f)=>{
    const range=end-start;
    return [.154,.559,.792].map(t=>[(base+(tip-base)*t)*.001,y*.001,(start+t*range)*.001]);
  });
  limits.push([[-.022,-.004,.035],[-.043,-.008,.077],[-.052,-.012,.104]]);
  const sat=x=>Math.min(1,Math.max(0,x)),smooth=x=>sat(x)**2*(3-2*sat(x));
  const detail=[];
  for(let j=0;j<weight.length;j++){
    const x=uv[2*j]*1000,z=uv[2*j+1]*1000,y=pos[3*j+1]*1000;
    let f=0;
    if(x< -36-(z-59)*.142&&z>36&&z<131&&y<-1.28)f=4;
    else if(x< -43.8&&z<129)f=4;
    else if(x< -20.1-.053*(z-93))f=0;
    else if(x<.06)f=1;
    else if(x<19.92+.094*(z-83))f=2;
    else f=3;
    const pieces=limits[f];
    let bone=0,w=0;
    for(let n=0;n<3;n++){
      const radius=n===0?14:6.8;
      const q=smooth(.5+(z-pieces[n][2]*1000)/(2*radius));
      if(q>0){bone=n;w=q;}
    }
    if(f===4&&bone===0)w*=smooth((-x-36.1-(z-59)*.135)/7.7);
    digit.push(f);joints.push(bone);blend.push(w);
    const tip=f===4?128:fingers[f][3];
    const plate=f===4?20:(tip-fingers[f][1])*.15;
    const occlusion=j<visibility.length?(visibility.charCodeAt(j)-48)/64:0;
    detail.push(kind[j]===16?side*(.1+sat(1-(tip-z-3)/plate)):0,occlusion,y*.001);
  }
  const geom=new T.BufferGeometry();
  const xyz=new T.Float32BufferAttribute(pos,3);
  geom.setAttribute('position',xyz);geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geom.setAttribute('kind',new T.Float32BufferAttribute(kind,1));geom.setIndex(idx);
  geom.computeVertexNormals();
  const N=geom.getAttribute('normal'),original=new Float32Array(N.array);
  // Dorsal and volar maps blend along the soft edge of each digit in rest space.
  // A signed chart index keeps the wet film different on the two arms.
  for(let i=0;i<kind.length;i++){
    const ny=original[i*3+1];
    if(kind[i]!==16)detail[i*3]=side*(.1+smooth(.5+.749*ny));
  }
  geom.setAttribute('bakeUV',new T.Float32BufferAttribute(detail,3));
  const wrist=new T.Quaternion(),arm=new T.Quaternion(),V=new T.Vector3(),Q=new T.Quaternion(),body=new T.Vector3(),elbow=new T.Vector3();
  const back=new T.Vector3(0,0,1),axis=new T.Vector3(),euler=new T.Euler();
  const one=new T.Vector3(1,1,1),tmp=new T.Vector3();
  const frames=Array.from({length:5},()=>Array.from({length:4},()=>new T.Matrix4()));
  const forearm=Array.from({length:33},()=>new T.Matrix4());

  function move(x,y,z,flare,down,tilt,elX,elY,elZ,bones,style){
    const width=[1,.68,.9,1.07,1.65,1.23][style];
    body.set(x*side,y,-z);
    elbow.set(elX*side,elY,-elZ);
    axis.copy(elbow).sub(body).normalize();
    arm.setFromUnitVectors(back,axis);
    arm.multiply(Q.setFromAxisAngle(back,.66*tilt*side));
    wrist.setFromEuler(euler.set(-down,flare*side,tilt*side,'YXZ'));
    for(let i=0;i<=32;i++)forearm[i].compose(body,Q.copy(wrist).slerp(arm,i/32),one);
    for(let f=0;f<5;f++){
      const chain=frames[f];
      chain[0].copy(forearm[0]);
      for(let j=0;j<3;j++){
        const [X,Y,Z]=limits[f][j];
        V.set(X*side,Y,-Z);
        const flex=bones[5*f+j],spread=j===0?bones[5*f+3]:0;
        const twist=j===0?bones[5*f+4]:0;
        Q.setFromEuler(euler.set(-flex,spread,twist,'YXZ'));
        tmp.copy(V).applyQuaternion(Q).negate().add(V);
        chain[j+1].compose(tmp,Q,one).premultiply(chain[j]);
      }
    }
    const out=xyz.array,nor=N.array;
    for(let j=0;j<weight.length;j++){
      const i=j*3,w=blend[j],k=joints[j],chain=frames[digit[j]];
      const m=(weight[j]?forearm[Math.round(32*weight[j])]:chain[k]).elements;
      const nx=original[i],ny=original[i+1],nz=original[i+2];
      let X=pos[i],Y=pos[i+1],Z=pos[i+2];
      if(kind[j]>=17){
        const offset=Z-.041;
        Z=.041+offset*width;
        const scale=1+(width-1)*offset*2.7;
        X*=scale;Y*=scale;
        if(kind[j]===25&&!style)Y*=.62;
      }
      for(let l=0;l<3;l++){
        let a=m[l],b=m[l+4],c=m[l+8],d=m[l+12];
        if(w){
          const m1=chain[k+1].elements;
          a+=w*(m1[l]-a);b+=w*(m1[l+4]-b);c+=w*(m1[l+8]-c);d+=w*(m1[l+12]-d);
        }
        out[i+l]=a*X+b*Y+c*Z+d;nor[i+l]=a*nx+b*ny+c*nz;
      }
    }
    xyz.needsUpdate=N.needsUpdate=true;
  }
  return {geom,move};
}
function makeSwimmer(T,add){
  const limbs=[-1,1].map(side=>{
    const hand=makeHand(T,side);
    const mesh=add(hand.geom);mesh.frustumCulled=false;
    return {hand,mesh};
  });
  function update(s){
    for(let i=0;i<2;i++){
      const {hand,mesh}=limbs[i];
      const a=s.arms[i],p=a.pose;
      hand.move(p[0],p[1]-s.y,p[2],p[3],p[4],p[5],p[6],p[7]-s.y,p[8],a.bones,s.club.ledger.gear);
      mesh.position.set(s.x,s.y,s.z);
      mesh.rotation.set(-PI*s.somersault,-s.body,s.twist,'YXZ');
    }
  }
  return {update};
}
module.exports={makeSwimmer};
