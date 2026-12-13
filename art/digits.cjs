'use strict';
// 女手。保留距离场的虎口和指蹼，从五指已经分开的地方接上截面环。
// 在同一环上放指腹、侧甲襞和甲板，材质交界处只拆法线，位置和蒙皮一致。
const {curve}=require('../src/stroke.js');
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t);};

// 单独截断拇指。截口处剩下的有向边（沿指背从左到右）构成五个环。
function trim(points,indices,web){
  const pts=[],faces=[],edges=new Map(),map=[];
  for(let i=0;i<points.length;i+=3){
    const x=points[i],y=points[i+1],z=points[i+2];
    if(z>(x+web.slope*Math.min(0,y)<web.split?101.6:112))continue;
    map[i/3]=pts.length/3;
    pts.push(x,y,z);
  }
  for(let i=0;i<indices.length;i+=3){
    const a=map[indices[i]],b=map[indices[i+1]],c=map[indices[i+2]];
    if(a==null||b==null||c==null)continue;
    faces.push(a,b,c);
    if(Math.max(pts[3*a+2],pts[3*b+2],pts[3*c+2])<94)continue;
    for(const [u,v] of [[a,b],[b,c],[c,a]]){
      if(Math.min(pts[3*u+2],pts[3*v+2])<95)continue;
      if(!edges.delete(u+':'+v))edges.set(v+':'+u,[v,u]);
    }
  }
  const next=new Map(edges.values()),loops=[];
  while(next.size){
    const first=next.keys().next().value,ring=[];
    let v=first;
    do{
      if(!next.has(v))throw Error('指根截口未闭合');
      ring.push(v);const w=next.get(v);next.delete(v);v=w;
    }while(v!==first);
    loops.push(ring);
  }
  if(loops.length!==5)throw Error('分指截面不是五个独立的环');
  loops.sort((a,b)=>pts[3*a[0]]-pts[3*b[0]]);
  loops.push(loops.shift()); // 食、中、无名、小、拇
  return {pts,faces,loops};
}

function sculpt(spec,tracks,points,indices){
  const {pts,faces,loops}=trim(points,indices,spec.rig.web);
  const plates=[],folds=[],pinned=[],owners=[];
  const add=([x,y,z],plate,fold,lock)=>{
    const id=pts.length/3;pts.push(x,y,z);
    if(plate)plates[id]=plate;
    if(fold)folds[id]=fold;
    if(lock)pinned[id]=1;
    return id;
  };
  const dist=(a,b)=>(pts[3*a]-pts[3*b])**2+(pts[3*a+1]-pts[3*b+1])**2+(pts[3*a+2]-pts[3*b+2])**2;
  // 距离场截口不等距，以短对角线逐边缝合到第一圈规则截面。
  function stitch(a,b){
    let start=0;
    for(let i=1;i<a.length;i++)if(dist(a[i],b[0])<dist(a[start],b[0]))start=i;
    const A=i=>a[(i+start)%a.length],B=j=>b[j%b.length];
    for(let i=0,j=0;i<a.length||j<b.length;){
      if(j===b.length||i<a.length&&dist(A(i+1),B(j))<dist(A(i),B(j+1))){
        faces.push(A(i),A(i+1),B(j));i++;
      }else{
        faces.push(A(i),B(j+1),B(j));j++;
      }
    }
  }
  function strip(a,b){
    for(let j=1;j<a.length;j++)faces.push(a[j-1],a[j],b[j-1],b[j-1],a[j],b[j]);
  }
  // 一圈以背侧的 N 段开始，经两侧各 S 段、腹侧 N 段返回。
  const N=16,S=6,M=N+2*S;
  const span=Array.from({length:N+1},(_,i)=>Math.sin(1.32*(2*i/N-1))/Math.sin(1.32));
  for(let f=0;f<5;f++){
    const start=pts.length/3;
    const thumb=f===4,rows=tracks[f+1].rows;
    const {nail}=spec,form=thumb?spec.thumb:nail;
    const at=t=>mix(rows[0][0],rows[rows.length-1][0],t);
    const root=thumb?form.root:at(form.root),tip=thumb?form.tip:at(form.tip);
    const r=thumb?10:spec.fingers[f][4],w=thumb?form.width:r*form.width;
    const joint=thumb?spec.rig.thumb[2][2]*1000:at(spec.rig.knuckles[2]);
    // 拇指甲向外转；其余四指沿末节略带扭转。横向的弧度在实际尺寸下计算。
    function point(x,y,z){
      const [cx,cy]=curve(rows,z);
      const a=nail.roll[f]*smooth((z-joint+(thumb?3:16))/(thumb?14:26));
      const c=Math.cos(a),s=Math.sin(a),scale=spec.warp.x;
      return [cx+c*x-s*y/scale,cy+c*y+s*x*scale,z];
    }
    // 近端为弧形甲根，远端为圆钝的椭圆。甲板纵向有拱顶，横向有 C 弧。
    function face(u,t){
      const arc=1-Math.sqrt(1-.986*u*u);
      const z=mix(root+.94*w*arc,tip-(thumb?.69:.89)*w*arc,t);
      const x=w*u*(.919+.091*Math.sin(Math.PI*t)-.123*t*t);
      const q=(z-root)/(tip-root),lateral=x/w;
      const y=r*((thumb?.748:.697)+.064*Math.sin(Math.PI*q)-.083*q*q
        -.15*lateral*lateral-.018*lateral**4);
      return [x,y,z];
    }
    let back,side;
    function ring(dorsal,outer){
      if(!back)stitch(loops[f],dorsal.concat(outer.slice(1,-1)));
      else{strip(back,dorsal);strip(side,outer);}
      back=dorsal;side=outer;
    }
    // 掌侧截面略圆，指背较平。近甲根的几圈随上皮的弧线弯过去。
    function shaft(z,blend=0,lift=0,groove=0){
      const [,,rx,ry]=curve(rows,z);
      const dorsal=span.map(u=>{
        const [x,y,h]=face(u,0);
        const px=mix(rx*.62*u,x,blend),py=mix(ry*Math.sqrt(1-.62**2*u*u),y,blend)+lift;
        return add(point(px,py,z+blend*(h-root)),null,groove,blend>0);
      });
      const outer=[dorsal[N]];
      for(let i=1;i<M;i++){
        const j=Math.min(i,M-i),a=Math.acos(.62)*(1-j/S);
        let x=rx*Math.cos(a),y=ry*Math.sin(a);
        if(j>=S){
          const angle=Math.PI*(i-S)/N;
          x=Math.abs(rx*Math.cos(angle));y=-ry*Math.sin(angle);
        }
        const [sx,sy,sz]=wall(0,j);
        outer.push(add(point((i>M/2?-1:1)*mix(x,sx,blend),mix(y,sy,blend),z+blend*(sz-root)),null,0,blend>0));
      }
      outer.push(dorsal[0]);ring(dorsal,outer);
    }
    // 甲沟外抬一小道侧襞，再滚到指腹。末两圈的指腹向前鼓出、向上收圆。
    function wall(t,j){
      const [x,y,z]=face(1,t),end=smooth((t-.59)/.41);
      const width=r*(thumb?.944:.829)-r*(.058*t+.124*end);
      const height=r*(.68+.028*Math.sin(Math.PI*t)-.22*end);
      if(j>=S){
        const angle=Math.PI*(j-S)/N;
        return [width*Math.cos(angle),-height*Math.sin(angle),z-.97*end];
      }
      const k=j/S;
      const sx=mix(x,width,[0,.085,.213,.49,.77,.944][j]);
      const sy=[y,y+.095,y+.19,y-.07,y*.65,y*.34][j];
      return [sx,mix(sy,[y,y-.18,y-.45,y-.79,y*.59,y*.31][j],end),z-.97*end*k*k];
    }
    if(thumb){shaft(104.3);shaft(106.4);}
    else{
      shaft(115);
      for(const [t] of spec.finger.profile)if(at(t)>116.4&&t<=.813)shaft(at(t));
    }
    shaft(root-2.05,.47,.04);
    shaft(root-.92,.84,.17);
    shaft(root-.43,.96,.225);
    shaft(root-.16,1,.135,.45);
    shaft(root,1,0,1);

    // 甲面边界与甲沟共点。分开顶点，避免漆面法线被皮肤的坡度带偏。
    for(const t of [0,.044,.125,.25,.4,.55,.7,.83,.92,.974,1]){
      const dorsal=span.map(u=>add(point(...face(u,t)),[u,t,0]));
      if(!t){back=dorsal;continue;}
      const outer=[];
      for(let i=0;i<=M;i++){
        const j=Math.min(i,M-i),[x,y,z]=wall(t,j);
        outer.push(add(point(i>M/2?-x:x,y,z),null,j===0?1:j===1?.18:0,true));
      }
      ring(dorsal,outer);
    }
    // 游离缘倒圆并折回甲下，封住圆润的指腹。两侧直接沿用最后一圈的端点。
    back=span.map((u,i)=>!i?side[M]:i===N?side[0]:add(point(...face(u,1)),null,.2,true));
    const width=wall(1,S)[0];
    for(let j=1;j<=S;j++){
      const row=span.map((u,i)=>{
        const [,y,z]=face(u,1),[sx,sy,sz]=wall(1,j);
        const across=1-u*u;
        if(j===S)return side[S+N-i];
        if(!i||i===N)return side[i?j:M-j];
        const drop=[0,.15,.42,.98,.33*r,.71*r][j],dz=[0,.07,-.15,-1.1,-.59,-1.63][j];
        const px=mix(sx*u,width*Math.sin(Math.PI*(i/N-.5)),smooth((j-2)/4));
        return add(point(px,mix(sy,y-drop,across),mix(sz,z+dz,across)),null,j<=2?-.9:0,true);
      });
      strip(back,row);back=row;
    }
    // 截口和新顶点归属已知，不能再用掌部的平面切分扭转后的指尖。
    for(const i of loops[f])owners[i]=f;
    for(let i=start;i<pts.length/3;i++)owners[i]=f;
  }
  return {pts,faces,plates,folds,pinned,owners};
}
module.exports={sculpt};
