'use strict';
// A seamless luminance and coverage tile. Each twig carries alternating pairs of
// leaves; overlap, vein and occlusion are baked instead of shaded per fragment.
const {execFileSync}=require('node:child_process');
const {sequence,TAU}=require('../src/reef/geometry.js');
const {sin,cos,floor,ceil,min,max,abs}=Math;
const rnd=sequence(59105),size=384,data=Buffer.alloc(size*size);
function leaf(x,y,a,len,breadth,light){
  const c=cos(a),s=sin(a),reach=ceil(len);
  x+=len*c*.5;y+=len*s*.5;
  for(let j=floor(y-reach);j<=y+reach;j++)for(let i=floor(x-reach);i<=x+reach;i++){
    const u=((i-x)*c+(j-y)*s)*2/len,v=((j-y)*c-(i-x)*s)/breadth;
    const bend=v+.16*u*u-.17;
    const edge=1.-u*u-abs(bend)*(1+.17*u);
    if(edge<=0)continue;
    const density=min(1,edge*4.5),k=((j+size)%size)*size+(i+size)%size;
    const lit=light*(.94+.14*u+.21*bend+.19*max(0,1-11*abs(bend)));
    data[k]=Math.round(min(255,data[k]*(1-density)+density*lit));
  }
}
for(let layer=0;layer<5;layer++){
  // Small, darker leaves underneath, wider and better lit near the surface.
  for(let j=0;j<70;j++){
    const x=rnd()*size,y=rnd()*size,base=rnd()*TAU,len=21+32*rnd(),light=(47+22*layer)*(.7+.64*rnd());
    for(let i=0;i<8;i++){
      const f=i/8,a=base+.4*(f-.5),b=a+(i%2?1:-1)*(.45+rnd()*.84)*(1.4-f);
      const d=(.2+.8*f)*len,l=(9+11*rnd())*(.86+.067*layer);
      leaf(x+d*cos(a),y+d*sin(a),b,l,l*(.134+.166*rnd()),light*(.76+.34*f+.43*rnd()));
    }
  }
}
const header=Buffer.from('P5\n'+size+' '+size+'\n255\n');
execFileSync('cwebp',['-quiet','-q','86','-m','6','-o','assets/canopy.webp','--','-'],{input:Buffer.concat([header,data])});
