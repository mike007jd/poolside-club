'use strict';
const {twig}=require('../twig.js');
const {sequence,plus}=require('./geometry.js');
const {cos,sin}=Math;

// A low crown of arching fern leaves between the headland rocks.
function fern(surface,p,size){
  const rand=sequence(Math.floor(1719*p[0]+3865*p[2]));
  for(let i=0;i<11;i++){
    const age=i/10,a=2.4*i+.31*rand();
    const l=size*(.66+.47*rand()),w=l*(.12+.048*rand());
    const pitch=1.48-.91*age+.19*rand(),curl=.58+.69*age+.21*rand();
    const turn=rand()-.5;
    const value=.59+.44*rand();
    surface(70,[value*.83,value,value*.89],6,2,(u,v)=>{
      const t=pitch-u*curl,side=w*(2*v-1);
      const run=.046+l*(sin(pitch)-sin(t))/curl;
      const rise=l*(cos(t)-cos(pitch))/curl;
      const y=rise+side*turn-.42*Math.abs(side);
      return plus(p,run*cos(a)-side*sin(a),y,run*sin(a)+side*cos(a));
    });
  }
}

// Each plant has three short stems bearing individual sea-grape shoots.
// Faces are folded in world space and never turn towards the swimmer.
function plant(surface,p,trailing,h,width,light){
  const rand=sequence(Math.floor(1931*p[0]+719*p[1]+4729*p[2]));
  const size=Math.min(1.47,h),radius=size*Math.min(1.28,width);
  for(let i=0;i<3;i++){
    const a=2.39996*i+rand()*1.34;
    const spread=radius*(.12+.19*rand()),rise=size*(.14+.17*rand())*(trailing?-.89:1);
    const tip=plus(p,spread*cos(a),rise,spread*sin(a));
    surface(71,0x45371e,4,1,(u,v)=>{
      const r=.011*size*(1.45-.8*v);
      return plus(v?tip:p,r*cos(6.283*u),0,r*sin(6.283*u));
    });
    for(let j=0;j<4;j++){
      const pitch=(trailing?-1:1)*(.21+rand()*1.28);
      const length=size*(.34+.33*rand());
      const shoot=twig(tip,.468,length,a+j*2.39996,pitch,(rand()-.5)*2.41);
      const tone=light*(.74+.45*rand());
      surface(27,[.83*tone,1.16*tone,1.01*tone],2,2,(u,v)=>{
        const [x,y,z,s,t]=shoot(u,v);
        return [x,y,z,null,[s,t]];
      });
    }
  }
}
module.exports={plant,fern};
