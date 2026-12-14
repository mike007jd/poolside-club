'use strict';
// Branching gorgonian, baked once into a single coverage and light map.
// The moving surface has only a handful of vertices in the game.
// node art/seafan.cjs
const {execFileSync}=require('node:child_process');
const {sequence}=require('../src/reef/geometry.js');
const rand=sequence(68291),W=640,H=576;
const {min,max,sin,cos,hypot}=Math;
const mask=Buffer.alloc(W*H);
function trace([x,y],[a,b],width,tip,light){
  const dx=a-x,dy=b-y,n=Math.ceil(hypot(dx,dy)*1.34);
  for(let i=0;i<=n;i++){
    const f=i/n,r=width+(tip-width)*f;
    const bend=.16*f*(1-f)*sin(3.14*f+x);
    const s=x+dx*f+dy*bend,t=y+dy*f-dx*bend;
    for(let j=Math.floor(t-r);j<=t+r+1;j++)for(let k=Math.floor(s-r);k<=s+r+1;k++){
      if(j<0||j>=H||k<0||k>=W)continue;
      const d=hypot(k-s,j-t);
      const density=min(1,max(0,r+.72-d));
      const v=light*density*(.89+.11*(s-k)/r);
      mask[W*j+k]=max(mask[W*j+k],Math.round(v*255));
    }
  }
}
// Child branches share a point with their parent. Branches at the rim
// curve back toward the light; short connections give the fan its net.
let row=[[318,576]];
for(let j=1;j<=38;j++){
  const age=j/38,next=[];
  const number=Math.round(1+age**1.8*88);
  for(let i=0;i<number;i++){
    const f=number===1?0:(2*(i+(rand()-.5)*.6*age)/(number-1)-1);
    const a=f*(.42+.77*Math.min(1,age*2.35));
    const h=age*(1+.038*sin(9*f)+.052*cos(18*f)+.028*sin(5*f+2.)+.034*rand());
    const x=312+h*276*sin(a)+5*sin(j*.31+a),y=574-497*h*(.34+.66*cos(a));
    let parent=Math.round((i+.5)*(row.length/number)-.5);
    parent=min(row.length-1,max(0,parent+(j>10?Math.round((rand()-.5)*1.25):0)));
    const p=row[parent];
    const width=1.37+5*(1-age)**7;
    const v=[x+(1+8*age)*(rand()-.5),y+6*age*(rand()-.5)];
    trace(p,v,width+.61,width,.56+.38*age+.05*rand());
    if(i>0&&age>.23&&rand()<.38)trace(next.at(-1),v,.83,1.12,.72+.21*age);
    if(j>10&&rand()<.66)trace(v,[v[0]+16*(rand()-.5),v[1]-rand()*14],1.4,.82,.97);
    next.push(v);
  }
  row=next;
}
const header=Buffer.from('P5\n'+W+' '+H+'\n255\n');
execFileSync('cwebp',['-quiet','-q','89','-m','6','-o','assets/seafan.webp','--','-'],{input:Buffer.concat([header,mask])});
