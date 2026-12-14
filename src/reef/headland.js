'use strict';
const {ring,sequence,TAU}=require('./geometry.js');
const {sin,cos,PI}=Math;
// Keep the lantern and the rotating shaft of light on the same centreline.
const beacon=ring(16.54,1.085,8.49);
const chalk=0xfff2d7,stone=0xc5ab85,iron=0x213944,paint=0xc33525,verdigris=0x287073,brass=0xd69545;
function lightstation({surface,rod,box,oval},crag){
  const [x,lamp,z]=beacon;
  const at=(y,a=0,r=0,t=0)=>[x+r*cos(a)-t*sin(a),y,z+r*sin(a)+t*cos(a)];
  const wire=(p,q,r=.02,c=iron)=>rod(6,c,p,q,r,r,4);
  // Revolved sections include the horizontal undersides of the gallery and eaves.
  function band(c,y0,y1,r0,r1=r0,id=6,n=20){
    surface(id,c,n,1,(u,v)=>at(v?y1:y0,u*TAU,v?r1:r0));
  }
  // Smaller rocks break up the joint between the retaining wall and the shore.
  // Give them their own sequence so the layout of the arch never moves.
  crag(ring(14.63,1.085,-.26),3.44,1.51,3.65,0xb5a481,13);
  const rand=sequence(5264);
  for(let i=0;i<15;i++){
    const a=.43+(TAU-.8)*i/14,r=2.16+rand()*.47,w=.53+rand()*.75;
    crag(at(-.28,a,r),w,1.02+.55*rand(),w*.92,i%2?0x96816a:0xb09a7a,7,1,a*3);
    if(i%3===0&&i>0)crag(at(.98,a,2.21),.48,.42,.57,0x658537,6,4,a);
  }
  band(stone,-1.23,1.32,2.58,2.06,24);
  band(iron,1.31,1.39,2.07);
  band(0xe0c59f,1.39,1.55,2.14);
  band(0xc4b596,1.55,1.55,2.14,1.12);
  // Cast iron railing, with a gap at the foot of the steps.
  for(let i=0;i<17;i++){
    const a=.37+i*TAU/18,b=a+TAU/18;
    wire(at(1.53,a,2.014),at(2.20,a,2.014),.034);
    if(i<16)for(const h of [1.85,2.16])wire(at(h,a,2.014),at(h,b,2.014),.022);
  }
  // Land the stair on the seabed, not on the shifting waterline.
  for(let i=0;i<10;i++){
    const y=1.55-i*.177,r=2.16+i*.236;
    box(25,0x998674,at((y-1.97)*.5,.02,r),.236,y+1.92,1.16,-.02);
    box(25,0xd6bd97,at(y-.036,.02,r+.012),.266,.072,1.19,-.02);
  }
  for(const side of [-.526,.526]){
    const post=i=>at(2.19-i*.177,.02,2.16+i*.236,side);
    for(const i of [0,4,8])wire(at(1.49-i*.177,.02,2.16+i*.236,side),post(i),.03);
    wire(post(0),post(8),.032,verdigris);
    wire(post(0),at(2.16,side>0?.37:.37-TAU/9,2.014),.026);
  }
  band(iron,1.54,1.77,1.32,1.30);
  band(chalk,1.77,1.89,1.32,1.18);
  const radius=y=>1.18-(y-1.89)*.069;
  band(chalk,1.89,4.15,1.18,radius(4.15),24);
  band(paint,4.15,5.78,radius(4.15),radius(5.78),24);
  band(chalk,5.78,7.35,radius(5.78),radius(7.35),24);
  // Arched reveals. The glass is behind the lintel and divided by a crossbar.
  function arch(a,y,width,h,door=false){
    const c=door?stone:chalk,border=door?.116:.065;
    const face=(t,up,out)=>at(y+up,a,radius(y+up)+out,t);
    const flat=(l,r,b,t,depth,color,kind=6)=>surface(kind,color,1,1,(u,v)=>face(u?r:l,v?t:b,depth));
    // Follow the batter of the tower, including the return behind each jamb.
    const profile=[[0,.007],[0,.068],[border,.068],[border,-.13]];
    surface(6,c,10,3,(u,v,i,j)=>{
      const [gap,depth]=profile[j],arc=Math.min(8,Math.max(0,i-1))*PI/8;
      return face((width+gap)*cos(arc),i===0||i===10?0:h+(width+gap)*sin(arc),depth);
    });
    surface(16,iron,8,1,(u,v)=>face(width*cos(u*PI),h+width*sin(u*PI)*v,.011));
    flat(-width,width,0,h,.011,door?iron:verdigris,door?6:16);
    flat(-width,width,h-.021,h+.021,.03,iron);
    box(6,c,face(0,0,.017),.183,.077,2*width+border*3,-a);
    if(door){
      for(let i=-2;i<=2;i++)flat(i*.132-.059,i*.132+.059,.06,h-.036,.015,verdigris);
      for(const up of [.43,1.17])flat(-width,width,up,up+.054,.024,iron);
      for(const t of [-.24,0,.24])wire(face(0,h,.039),face(t,h+Math.sqrt(width*width-t*t),.039),.018);
      oval(6,brass,face(.24,.66,.049),.048,.048,.048,6,4);
    }else{
      flat(-width,width,.51*h,.57*h,.023,iron);
      flat(-.014,.014,0,h+width,.026,iron);
    }
  }
  arch(.55,1.61,.346,1.42,true);
  for(let i=0;i<4;i++){
    const a=.53+i*PI/2;
    arch(a,6.12,.157,.54);
    arch(a-.76,4.46,.146,.47);
    if(i)arch(a,2.51,.171,.61);
  }
  // Gallery corbels, double rail and lantern mullions.
  band(iron,7.18,7.26,.87);
  band(chalk,7.26,7.53,.84,1.04);
  band(iron,7.53,7.62,1.04,1.28);
  band(paint,7.62,7.77,1.29);
  band(iron,7.77,7.77,1.29,.62);
  band(verdigris,7.77,7.99,.72,.69);
  band(brass,7.99,lamp-.44,.70);
  band(0x8ed1d3,lamp-.44,lamp+.44,.671,.671,7,12);
  for(let i=0;i<12;i++){
    const a=i*TAU/12,b=(i+1)*TAU/12;
    wire(at(7.26,a,.82),at(7.61,a,1.22),.047);
    wire(at(7.77,a,1.19),at(8.40,a,1.19),.027);
    for(const h of [8.068,8.38])wire(at(h,a,1.19),at(h,b,1.19),.022);
    wire(at(8.01,a,.683),at(8.99,a,.683),.038);
    wire(at(lamp,a,.68),at(lamp,b,.68),.015,brass);
  }
  band(iron,lamp+.44,9.043,.74);
  band(iron,9.043,9.065,.74,1.029);
  band(paint,9.065,9.16,1.035);
  band(paint,9.16,9.42,1.035,.528,26,32);
  band(0xae301d,9.42,9.53,.528,.197,26,32);
  band(iron,9.53,9.68,.202,.16,6,12);
  oval(6,brass,at(9.69),.122,.147,.122,10,5);
  rod(6,iron,at(9.75),at(10.19),.032,.015);
  wire(at(10,.18,-.28),at(10,.18,.28),.027,brass);
  surface(6,brass,1,1,(u,v)=>at(10+(v-.5)*.21*u,.18,-.045-.22*u));
}
module.exports={lightstation,beacon};
