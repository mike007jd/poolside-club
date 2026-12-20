'use strict';
const {pupilX,pupilZ}=require('./training.js');
const {probe,pose}=require('./stroke.js');
const {kick,toPool}=require('./turn.js');
// A damped height field travels with the swimmer in integer texel increments.
// Values stay fixed in pool coordinates when the head turns or accelerates.
const N=144,S=48,COUNT=540;
const clamp=(v,lo=0,hi=1)=>v<lo?lo:v>hi?hi:v;
// WebViews without Wasm SIMD, or with a policy forbidding compilation,
// run the same stencil and use the same texture format via JS.
function solver(bytes){
  if(!bytes||N!==144||S!==48)return null;
  try{return new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;}
  catch{return null;}
}
function makeWater(bytes=typeof window==='undefined'?null:require('../libs/ripples.wasm')){
  const fast=solver(bytes);
  const grid=(key,n=N*N)=>fast?new Float32Array(fast.memory.buffer,fast[key].value,n):new Float32Array(n);
  const height=grid('height'),velocity=grid('velocity'),froth=grid('foam'),drag=grid('drag',fast?9*N:N*N);
  const pixels=fast?new Uint8Array(fast.memory.buffer,fast.pixels.value,N*N*4):new Uint8Array(N*N*4);
  const buffers=[height,velocity,froth],tmp={x:0,y:0,z:0};
  const particles=Array.from({length:COUNT},()=>({birth:-32}));
  let seed=6642,ptr=0,center=600,acc=0,revision=0,epoch=0,packed=false,flat=true;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  for(let z=0;z<drag.length/N;z++)for(let x=0;x<N;x++)
    drag[z*N+x]=clamp(Math.min(x,z,N-x-1,N-z-1)*.123,0,.955);
  function shift(z){
    const c=Math.round(z*S),skip=(c-center)*N;
    if(!skip)return;
    if(fast)fast.shift(skip);
    else for(const buf of buffers){
      if(skip>0){buf.copyWithin(0,skip);buf.fill(0,Math.max(0,buf.length-skip));}
      else{buf.copyWithin(-skip,0);buf.fill(0,0,-skip);}
    }
    center=c;
  }
  // A depression along the submerged finger line and a rim of displaced water.
  function impulse(x,z,r,amount,foam,vx,vz){
    if(Math.abs(amount)<.00001&&foam<.001)return;
    flat=packed=false;
    const X=x*S+N*.5,Z=z*S-center+N*.5,R=r*S,ir=1/R;
    if(fast){seed=fast.impulse(X,Z,R,amount,foam,vx,vz,seed)>>>0;return;}
    for(let j=Math.max(1,Math.ceil(Z-R));j<=Math.min(N-2,Z+R);j++){
      for(let i=Math.max(1,Math.ceil(X-R));i<=Math.min(N-2,X+R);i++){
        const dx=(i-X)*ir,dz=(j-Z)*ir,d=dx*dx+dz*dz;
        if(d>=1)continue;
        const k=i+j*N,response=(1-d)*(1-d);
        velocity[k]+=amount*response*(4*d-1+1.75*(vx*dx+vz*dz));
        froth[k]=Math.min(1,froth[k]+foam*response*(.29+.98*random()));
      }
    }
  }
  function spray(t,p,power,count,bubbles,vx,vz){
    for(let i=0;i<count;i++){
      const a=particles[ptr++%COUNT],theta=6.283*random(),r=.01+random()*.054;
      const speed=(.087+random()*.826)*power*(bubbles?.31:1.);
      a.x=p.x+Math.cos(theta)*r;a.z=p.z+Math.sin(theta)*r;
      a.y=bubbles?Math.min(-.008,p.y)-random()*.045:.001;
      a.birth=t-random()*.015;
      a.vx=Math.cos(theta)*speed+vx*(bubbles?.16:.31);
      a.vz=Math.sin(theta)*speed+vz*(bubbles?.13:.27);
      a.vy=bubbles?-.018-random()*.431*power:power*(.39+1.32*random());
      a.radius=(.00056+random()**2.54*(bubbles?.00364:.0026))*Math.min(power,1.3);
    }
  }
  function breakSurface(time,x,z,strength){
    for(let i=0;i<103;i++){
      const p=particles[ptr++%COUNT],a=random()*6.283,r=.15+.4*random(),v=.29+1.56*random();
      p.birth=time+random()*.123;
      p.x=x+Math.cos(a)*r;p.y=.008;p.z=z+Math.sin(a)*r;
      p.vx=.93+Math.cos(a)*v;p.vy=(1.2+3.4*random())*strength;p.vz=Math.sin(a)*v;
      p.radius=.005+.019*random()**2;
    }
  }
  function hands(s){
    const t=s.time;
    for(let i=0;i<2;i++){
      const a=s.arms[i],phase=a.phase,P=a.pose;
      let drive=0;
      const impact=s.drill?.air||!s.turn&&!s.touch&&phase>.71&&phase<.935;
      const probeLine=a.probes;
      for(let j=0;j<4;j++){
        const p=probe(s,i,P,j===3?.176:j*.053,tmp),prior=probeLine[j];
        if(!prior){probeLine[j]={x:p.x,y:p.y,z:p.z};continue;}
        const dx=(p.x-prior.x)*60,dz=(p.z-prior.z)*60,dy=(p.y-prior.y)*60;
        const py=prior.y;
        prior.x=p.x;prior.y=p.y;prior.z=p.z;
        const speed=Math.sqrt(dx*dx+dz*dz+.62*dy*dy),near=clamp(1-Math.max(0,Math.abs(p.y)-.029)/.166);
        const power=Math.min(1.5,.74+.45*a.power),push=Math.min(2.45,speed)*near;
        const fx=dx/(speed+.01),fz=dz/(speed+.01);
        const drag=(a.active?.00091:.000297)*push*near*power,entry=impact&&p.y<.01&&py>=.01;
        const force=entry?.012*power:drag;
        if(near>.0){
          impulse(p.x,p.z,.089+push*.017,force,entry?.61:push*near*(impact?.041:a.active?.007:.0007),fx,fz);
        }
        if(entry){
          spray(t,p,power,36,false,dx*.26,dz*.23);spray(t,p,power,23,true,dx*.13,dz*.1);
          if(!a.entered){a.entered=true;a.hit=true;}
        }
        drive+=push;
        if(a.active&&p.y<-.03&&phase<.455&&j>0&&speed>.4){
          if(random()<.36+speed*.23)spray(t,p,power,2,true,dx,dz);
        }
      }
      if(!a.active||s.turn&&s.entry.pullAt==null||s.depth>.32)continue;
      const hand=probeLine[1],sg=a.side*s.heading;
      if(phase<.454){
        const pull=Math.sin(phase/.454*Math.PI)**2;
        // The displaced lobe rolls around the outside as the forearm loads up.
        impulse(hand.x+.045*sg,hand.z,.136,.00365*pull*a.power,.037*pull,sg*.68,s.heading*.59);
        impulse(hand.x-.035*sg,hand.z-.062*s.heading,.103,.00227*pull*a.power,.042*pull,-sg*.53,-s.heading*.53);
        if(pull>.35&&hand.y>-.155)spray(t,probeLine[0],.52,2,false,.28*sg,.42*s.heading);
        // The paired catch leaves a wider white wake at each palm, including under water.
        if(a.paired&&s.time-s.pace.duoAt<.32&&pull>.25){
          impulse(hand.x+.055*sg,hand.z,.157,.0018*pull,.084*pull,.6*sg,.83*s.heading);
          spray(t,hand,.86,3,hand.y<-.025,.53*sg,1.36*s.heading);
        }
      }
      if(phase>.84&&phase<.975&&drive>.2)spray(t,hand,.815,4,true,.17*sg,-.76*s.heading);
    }
    if(s.drill?.kind==='escort'){
      const d=s.drill,x=pupilX(s),z=pupilZ(s);
      impulse(x,z-.52,.19,.0018,.047,0,-1);
      if(d.beat>0&&Math.abs(Math.sin(d.beat))>.94){
        const side=Math.sign(Math.sin(d.beat));
        spray(t,{x:x-.07*side,y:-.015,z:z+1.15},.45,2,false,side*.3,.76);
      }
    }
    if(s.drill?.air&&!s.wet)return;
    // The body creates a much lower, steady bow wave down both sides.
    if(s.turn){
      const u=s.turn;
      // Turbulence passes the goggles as the swimmer clears the wall.
      for(const k of [-1,1]){
        if(u>.24&&u<1.41){
          const p=toPool(s,k*(.073+random()*.163),s.y-.225,.29+random()*.24,tmp);
          spray(t,p,.98,3,true,k*.43,.91*s.heading);
        }
        if(u>kick&&u<kick+1.07){
          const d=u-kick,reach=.33+.36*random();
          const p=toPool(s,k*(.062+.104*random()+.15*d),s.y-.124+random()*.253,reach,tmp);
          spray(t,p,1.27-.49*d,d<.41?7:2,true,k*1.313,-1.51*s.heading);
        }
      }
    }
    for(const k of [-1,1]){
      const q=s.speed*.00083*(1-s.dive*.54)*(s.turn?0:1)*(1-s.depth);
      impulse(s.x+k*.116,s.z-s.heading*.168,.156,q,q*7,k*.65,-s.heading*.8);
    }
    if(s.wet&&(s.time-s.sunk<1.22||s.depth>.6&&Math.sin(t*3.6)>.92)){
      const sway=.055*Math.sin(13.*t);
      const face=toPool(s,sway,s.y-.068,.25,tmp);
      spray(t,face,.68,2,true,.36*Math.cos(8*t),-.91*s.heading);
    }
  }
  function advance(s){
    shift(s.z);hands(s);
    // Still sample the hands so the first catch has the correct velocity.
    // Until an impulse, a zero field stays zero and its GPU texture is current.
    if(flat)return;
    revision++;
    if(fast){fast.advance();packed=true;return;}
    for(let k=N;k<N*N-N;k++){
      const lap=height[k-1]+height[k+1]+height[k-N]+height[k+N]-4*height[k];
      velocity[k]=clamp((velocity[k]+.287*lap)*drag[k],-.024,.024);
    }
    for(let k=N;k<N*N-N;k++){
      height[k]=clamp((height[k]+velocity[k])*.982,-.049,.049);
      froth[k]*=.934;
    }
  }
  function tick(s,dt){
    for(let i=0;i<2;i++)s.arms[i].pose=pose(s,i);
    acc+=dt;
    while(acc>=1/60-1e-7){acc-=1/60;advance(s);}
  }
  function texture(){
    if(fast){
      // Reset or an impulse between simulation steps can invalidate the
      // texture. Normal advances already emitted it from the rolling rows.
      if(!packed){fast.pack();packed=true;}
      return center/S;
    }
    for(let k=N;k<N*N-N;k++){
      const j=k*4;
      pixels[j]=clamp(128+(height[k-1]-height[k+1])*(S*65),0,255);
      pixels[j+1]=clamp(128+(height[k-N]-height[k+N])*(S*65),0,255);
      pixels[j+2]=clamp(128+height[k]*2550,0,255);
      pixels[j+3]=froth[k]*255;
    }
    return center/S;
  }
  function reset(s){
    height.fill(0);velocity.fill(0);froth.fill(0);packed=false;flat=true;
    for(const q of particles)q.birth=-32;
    epoch++;revision++;ptr=0;acc=0;center=Math.round(s.z*S);seed=6642;
    tick(s,0);
  }
  return {pixels,N,S,particles,reset,tick,texture,impulse,breakSurface,
    get births(){return ptr;},get epoch(){return epoch;},get revision(){return revision;}};
}
module.exports={makeWater,COUNT};
