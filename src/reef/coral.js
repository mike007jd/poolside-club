'use strict';
// Twelve independent patches follow the actual sand height. Leave a clear swimming lane.
const {FAUNA}=require('../reef-route.js');
const {R,ground}=require('./terrain.js');
const {builder,tone,times,ring,plus,TAU,sequence}=require('./geometry.js');
const {sin,cos,PI,abs}=Math;
const COUNT=12;
const palette=[0xe74227,0xff7140,0x9050aa,0xedef9f,0xf0a72a,0xff879e,0x3d98ad];
function garden(T,slot){
  const random=sequence(781+slot*3367),b=builder(T),{surface,rod}=b;
  const pick=a=>a[Math.floor(random()*a.length)];
  function mound(p,w,h,tint){
    const seed=random()*TAU;
    surface(8,tint,11,6,(u,v)=>{
      const a=u*TAU,lat=(v-.5)*PI;
      const r=Math.pow(sin(PI*v),.54)*(1+.13*cos(4*a+v*9)+.093*sin(a*9+seed));
      return plus(p,w*r*cos(a),h*(sin(lat)+.143*sin(seed+v*12+a*4)*r),w*r*sin(a)*1.18);
    });
  }
  function plates(p,size){
    const base=pick([0xfc7d54,0xf9b948,0xc84850,0xc18396,0xffcc85,0x5fbcaa]);
    const count=3+Math.floor(random()*3);
    for(let k=0;k<count;k++){
      const t=k/count,a=k*2.4,piece=size*(.41+.32*random())*(1-.5*t);
      const center=plus(p,size*cos(a)*.45*(1-t),.57*size*t,size*sin(a)*.41*(1-t));
      const c=tone(base,.68+t*.58);
      surface(12,c,21,4,(u,v)=>{
        const q=u*TAU,r=piece*v*(1+.092*sin(q*5+a)+.064*sin(q*9-a*3));
        const flute=sin(q*6+a)*.056+sin(q*11+v*1.6)*.028;
        return plus(center,r*cos(q),piece*(.11*v+.29*v**3+flute*v*v-.13*cos(q)*v),r*sin(q));
      });
    }
  }
  function branches(p,size){
    const c=tone(pick(palette)),a=random()*TAU;
    const point=(u,v,w=0)=>plus(p,size*(u*cos(a)-w*sin(a)),size*v,size*(u*sin(a)+w*cos(a)));
    for(let i=-2;i<=2;i++){
      const dir=.54*i,tip=.61+random()*.42,y=tip*cos(dir),x=tip*sin(dir)*.81;
      const bend=(random()-.5)*.62;
      const root=point(0,-.14),middle=point(x*.64,y*.44,bend*.34),end=point(x,y,bend);
      rod(9,times(c,.68),root,middle,.082*size,.060*size,4);
      rod(9,c,middle,end,.071*size,.034*size,4);
      for(const j of [-1,1]){
        const fork=point(.94*x+j*.19,y*.91+.102,bend+.068*j);
        rod(9,c,point(x*.76,y*.61,bend*.56),fork,.043*size,.024*size,3);
        rod(9,times(c,1.5),fork,plus(fork,.033*size*j,.134*size,.014*j*size),.028*size,.004*size,3);
      }
      rod(9,times(c,1.5),end,plus(end,.013,.132*size,-.007),.039*size,.012*size,4);
    }
  }
  function sponges(p,size){
    const c=tone(pick([0xed8c15,0xa065c3,0xffb72b,0xc95a3e]));
    for(let k=0;k<6;k++){
      const a=k*2.4,h=size*(.46+.46*random()),width=h*(.128+.13*random());
      const dx=cos(a)*size*(.15+random()*.265),dz=sin(a)*size*.28;
      surface(13,c,10,5,(u,v,i,j)=>{
        const t=[-.16,.17,.62,.94,1,.64][j],r=[.42,.68,.94,1,.82,.516][j]*width;
        const q=u*TAU,stem=.66+t*.54;
        const y=t*h+.052*h*sin(q*3+k)*t;
        return [...plus(p,dx*stem+r*cos(q),y,dz*stem+r*sin(q)),times(c,[.3,.5,.72,1,1.4,.03][j])];
      });
    }
  }
  function grass(p,size){
    for(let k=0;k<10;k++){
      const a=k*2.39,h=size*(.4+.6*random()),w=h*(.026+.042*random()),span=size*(.19+random()*.33);
      const c=tone(pick([0x389a63,0x74aa42,0x508545,0x69b28c]));
      surface(10,c,1,3,(u,v)=>{
        const angle=a+sin(v*2.5)*.3,t=(u*2-1)*w*(1-v**5);
        const dist=span*(.34+v*.72);
        return [...plus(p,dist*cos(angle)-t*sin(a),v*h,dist*sin(angle)+t*cos(a)),times(c,.34+.98*v)];
      });
    }
  }
  // Bake the fine branches together and curve their coverage map about
  // a stem anchored to the rock.
  const fanSeed=sequence(8865+slot*337);
  function fan(p,a,scale){
    const size=Math.min(scale,-p[1]-.29);
    if(size<.36)return;
    const face=a+.92*(fanSeed()-.5);
    const color=tone(fanSeed()<.44?0xff6d43:0xea4686);
    const lean=fanSeed()-.5;
    surface(22,color,4,4,(u,v)=>{
      const x=(u-.5)*size*(.87+.19*v)+.32*lean*v*size;
      const z=.16*size*v*v+.24*x*x+.051*size*sin(6.*u+4.*v);
      return plus(p,x*cos(face)+z*sin(face),v*size-.14,-x*sin(face)+z*cos(face));
    });
  }
  function star(p,size){
    surface(14,0xff6735,20,2,(u,v)=>{
      const t=u*TAU,r=size*v*(.68+.32*cos(t*5));
      return plus(p,r*cos(t),size*.18*(1.-v),r*sin(t));
    });
  }
  for(let i=0;i<9;i++){
    const side=i%2?-1:1;
    const a=TAU*(slot+(i+random()*.64)/9)/COUNT;
    const offset=1.89+random()*2.41;
    const r=R+offset*side,h=ground(r,a);
    const habitat=FAUNA.some(f=>Math.abs(f.at-a*R)<5.3);
    const tall=habitat?.46:i%3===1?1.66:.68;
    const size=Math.min(.79+random()*.79,offset*.54);
    const lift=Math.max(.09,Math.min(-h-1.19,tall*size*(side>0?1.42:.64)));
    const p=ring(r,a,h+.24*lift);
    mound(p,size,lift,pick([0x6b7156,0x6d684e,0x498370,0x707950,0x9a7f5e]));
    const patch=plus(p,0,lift*.79,0);
    const coral=pick([branches,plates,sponges,plates]);
    coral(patch,size*(.55+random()*.48));
    if(i%2===0)branches(plus(patch,-.38*size*cos(a),-.21*size,.38*size*sin(a)),.47*size);
    if(i%3)grass(plus(patch,.066,-.27,.034),size*.92);
    const closer=R+side*(1.+random()*.71);
    const bed=ring(closer,a,ground(closer,a)-.05);
    grass(bed,.38+.35*random());
    if(i%3===2)star(plus(bed,0,.19,0),.25);
    if(offset>2.31&&(i+slot)%3!==1){
      const lean=side*.28*size;
      fan(plus(patch,lean*cos(a),-.17,-lean*sin(a)),a,(.93+fanSeed()*.78)*size);
    }
  }
  if(slot===6)require('./arcade.js').arcade(b,branches,plates);
  return b.finish();
}
module.exports={COUNT,garden};
