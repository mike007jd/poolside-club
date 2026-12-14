'use strict';
const {ring,sequence,TAU,tone}=require('./geometry.js');
const {plant}=require('./flora.js');
const {sin,cos,PI}=Math;
// Keep the lantern and the rotating shaft of light on the same centreline.
const beacon=ring(16.54,1.085,8.49);
const chalk=0xfff2d7,stone=0xc5ab85,iron=0x28383a,paint=0xc33525,verdigris=0x245a53,brass=0xd69545;
function lightstation({surface,rod,box,oval},crag){
  const [x,lamp,z]=beacon;
  const at=(y,a=0,r=0,t=0)=>[x+r*cos(a)-t*sin(a),y,z+r*sin(a)+t*cos(a)];
  const wire=(p,q,r=.02,c=iron)=>rod(29,c,p,q,r,r,6);
  // Revolved sections include the horizontal undersides of the gallery and eaves.
  function band(c,y0,y1,r0,r1=r0,id=6,n=20){
    surface(id,c,n,1,(u,v)=>at(v?y1:y0,(u-.5)*TAU,v?r1:r0));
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
  // Rubble and plants growing through the joint at the foot of the wall.
  for(const side of [-1,1]){
    for(let i=0;i<8;i++){
      const r=2.41+.19*i,w=.19+.28*rand();
      crag(at(.09+rand()*.28,.02,r,side*(.73+rand()*.38)),w,.19+rand()*.31,w,0x897768,6,1,2.1*i);
    }
    plant(surface,at(.31,.02,2.76,side*1.17),2,.96,.82*side,.86);
    plant(surface,at(.52,.02,2.14,side*1.69),3,.76,side,.82);
  }
  band(stone,-1.23,1.32,2.58,2.06,24,38);
  band(0x907763,1.31,1.375,2.07,2.102,25,38);
  band(0xe0c59f,1.375,1.517,2.172,2.17,25,38);
  band(0xe6d0b0,1.517,1.55,2.17,2.136,25,38);
  band(0xc4b596,1.55,1.55,2.136,1.12,25,38);
  // Cast iron railing, with a gap at the foot of the steps.
  for(let i=0;i<17;i++){
    const a=.37+i*TAU/18,b=a+TAU/18;
    wire(at(1.53,a,2.014),at(2.20,a,2.014),.034);
    if(i<16)for(const h of [1.85,2.16])wire(at(h,a,2.014),at(h,b,2.014),.022);
  }
  // The caps are individual sandstone blocks. A rounded, chipped nose
  // catches the sun from the swimming camera just above the water.
  function cap(r,y,left,right){
    const edge=[[.146,-.089],[.153,-.056],[.144,-.019],[.12,0],[-.124,0]];
    const offset=rand()*.007,colour=tone(0xe3caa9,.78+.31*rand());
    const wear=Array.from({length:6},()=>rand()*.012);
    const point=(i,j)=>{
      const [front,lift]=edge[j],side=left+(right-left)*i/5;
      return at(y+lift-offset-(j===2||j===3?wear[i]:0),.02,r+front-(j<3?wear[i]:0),side);
    };
    surface(25,colour,5,4,(u,v,i,j)=>point(i,j));
    for(const i of [0,5])surface(25,colour,1,3,(u,v,k,j)=>
      k?point(i,j):at(y+edge[j][1]-offset,.02,r-.124,i?right:left));
  }
  for(let i=0;i<10;i++){
    const y=1.55-i*.177,r=2.16+i*.236;
    box(25,0xc1ac8f,at((y-2.01)*.5,.02,r),.236,y+1.88,1.17,-.02);
    const joint=(i%2?-.11:.13)+.13*(rand()-.5);
    cap(r,y,-.612,joint-.004);cap(r,y,joint+.004,.612);
  }
  for(const side of [-.526,.526]){
    const post=i=>at(2.19-i*.177,.02,2.16+i*.236,side);
    for(const i of [0,4,8]){
      const foot=at(1.51-i*.177,.02,2.16+i*.236,side);
      wire(foot,post(i),.024);
      wire(foot,at(1.62-i*.177,.02,2.16+i*.236,side),.046);
      oval(29,iron,post(i),.041,.041,.041,7,4);
    }
    wire(post(0),post(8),.029);
    wire(post(0),at(2.16,side>0?.37:.37-TAU/9,2.014),.026);
  }
  band(iron,1.54,1.77,1.32,1.30);
  band(chalk,1.77,1.89,1.32,1.18);
  const radius=y=>1.18-(y-1.89)*.069;
  band(chalk,1.89,7.35,1.18,radius(7.35),24,48);
  // Arched reveals. The glass is behind the lintel and divided by a crossbar.
  function arch(a,y,width,h,door=false){
    const c=door?stone:chalk,border=door?.124:.069;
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
      for(let i=-2;i<=2;i++)flat(i*.14-.068,i*.14+.068,.06,h-.036,.017,verdigris,28);
      for(const up of [.43,1.17]){
        flat(-width,width*.68,up,up+.04,.031,iron,29);
        for(const t of [-.31,-.14,.19])oval(29,iron,face(t,up+.02,.032),.015,.015,.015,6,3);
      }
      for(let i=0;i<9;i++){
        const gap=border*(i===4?1.28:1);
        surface(25,i%2?0xe5cea9:0xd8bb96,1,1,(u,v)=>{
          const angle=(i+.026+.948*u)*PI/9,r=width+v*gap;
          return face(r*cos(angle),h+r*sin(angle),.073);
        });
      }
      for(const t of [-.24,0,.24])wire(face(0,h,.039),face(t,h+Math.sqrt(width*width-t*t),.039),.018);
      oval(6,brass,face(.24,.66,.049),.048,.048,.048,6,4);
    }else{
      flat(-width,width,.51*h,.57*h,.023,iron);
      flat(-.014,.014,0,h+width,.026,iron);
    }
  }
  arch(.42,1.61,.357,1.42,true);
  for(let i=0;i<4;i++){
    const a=.53+i*PI/2;
    arch(a,6.12,.157,.54);
    arch(a-.76,4.46,.146,.47);
    if(i)arch(a,2.51,.171,.61);
  }
  // Gallery corbels, double rail and lantern mullions.
  band(iron,7.18,7.26,.87);
  band(chalk,7.26,7.53,.84,1.04);
  band(iron,7.53,7.62,1.04,1.28,29,32);
  band(paint,7.62,7.77,1.29,1.29,29,32);
  band(iron,7.77,7.77,1.29,.62);
  band(verdigris,7.77,7.99,.72,.69);
  band(brass,7.99,lamp-.44,.70);
  band(0x8ed1d3,lamp-.44,lamp+.44,.671,.671,7,12);
  for(let i=0;i<12;i++){
    const a=i*TAU/12,b=(i+1)*TAU/12;
    wire(at(7.09,a,.839),at(7.61,a,1.22),.047);
    wire(at(7.06,a,.833),at(7.42,a,.914),.062);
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
