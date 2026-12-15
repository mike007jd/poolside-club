'use strict';
const {builder,tone,times,plus,ring,mix,sequence,TAU}=require('./geometry.js');
const {boathouse,boats}=require('./harbour.js');
const {beacon,lightstation}=require('./headland.js');
const {REEF}=require('../venues.js');
const {plant,fern}=require('./flora.js');
const {palm}=require('../palm.js');
const {PI,sin,cos,abs,pow}=Math;
const R=REEF.length/TAU;
const cut=n=>Math.min(1,Math.max(0,n));
const shore=a=>14.48+1.43*sin(3*a+.32)+1.04*cos(5*a-1)+.81*cos(8*a+1.8)+.29*sin(14*a);
function ground(r,a){
  const t=shore(a)-r;
  if(t>=0){
    const hills=1.4+.73*sin(4*a)+.48*cos(2*a+.58);
    return .171*t+Math.min(1,r*.25)*Math.max(0,t-2.7)*.245*hills;
  }
  const deep=(1-cos(2*a-1.76))*.29;
  return t*(.201+cut(-t*.17)*.19+deep*.28)+.215*sin(t*1.4)*sin(8*a)-Math.max(0,r-R-2.6)*.49;
}

// A diving swimmer can see under the outer foot of the arch. Continue
// the headland down the slope, overlapping the seabed at every azimuth.
function footing(surface,crag,r,a,across,along){
  const centre=ring(r,a,0);
  function ledge(u,v){
    const t=TAU*u;
    const seam=.112*cos(5*t+2*v)+.097*sin(t*7-3*v)+.056*sin(t*11+v*9.);
    const radius=(.83+.46*(1-v)+seam+.047*cos(23*v+t))*Math.min(1,(1-v)*7.6);
    const x=across*radius*cos(t),z=along*radius*sin(t);
    const p=plus(centre,x*cos(a)+z*sin(a),0,z*cos(a)-x*sin(a));
    const bed=ground(Math.hypot(p[0],p[2]),-Math.atan2(p[2],p[0]));
    p[1]=mix(Math.min(bed-1.4,-3.65),-.33,v)+.24*sin(t*6.-v*3.)*sin(PI*v);
    return p;
  }
  surface(1,0x927a63,30,11,ledge);
  if(r<R)return;
  // Break up the outer face with partly embedded shelves. Root the fans
  // in these ledges so neither the current nor a low camera exposes a gap.
  const rand=sequence(1741);
  for(let i=0;i<13;i++){
    const direction=.27+.46*(i+.5)/13,angle=direction*TAU-a;
    const p=ledge(direction,.62+.23*rand()),w=.73+.81*rand();
    crag(p,w,.42+.56*rand(),w*.93,0x936c58,5,1,rand()*TAU);
    if(i%3===1)continue;
    const h=Math.min(-p[1]-.39,.76+rand()*.91);
    surface(22,i%2?0xf3574d:0xff9e52,3,3,(u,v)=>{
      const across=h*(u-.5),out=.76*w+v*h*.24;
      return plus(p,out*cos(angle)-across*sin(angle),h*v+.1,out*sin(angle)+across*cos(angle));
    });
  }
}

// Keep landmarks in separate batches so the renderer can skip the ones behind the swimmer.
function* land(T){
  const b=builder(T,require('../lightmap.js').charts('reef')),{surface}=b,random=sequence(1939460851);
  const leaves=sequence(45761);
  function scrub(p,h,w,light=.9){
    const spread=.9+.2*leaves();
    const tint=light*(.76+.48*leaves());
    const angle=Math.atan2(-p[2],p[0]);
    if(angle>.52&&angle<1.39&&Math.hypot(p[0],p[2])>9.2&&p[1]<4.5){
      fern(surface,p,Math.min(1.03,h*.63));
      return;
    }
    plant(surface,p,false,h,w*spread,tint);
  }
  function vine(p,h,w){
    plant(surface,p,true,h,w*(.9+.2*leaves()),.77+leaves()*.51);
  }
  function crag(p,width,height,depth,tint,density=8,rock=1,twist=random()*6.28){
    if(rock===4){
      const base=plus(p,0,-height*.52,0);
      scrub(base,height*1.84,width/height*.91);
      if(height>1.)scrub(plus(base,.47*width,-.23,.31*depth),height*1.21,width/height,.71);
      return;
    }
    const cols=density+2,rows=Math.max(5,Math.floor(density*.78));
    surface(rock,tint,cols,rows,(u,v)=>{
      const a=u*TAU,t=(v-.5)*PI;
      const joint=.103*sin(4*a+twist+.9*sin(5*t))+.15*cos(7*a+3*v)+.09*sin(t*9.+a*3+twist);
      const cleft=density>18?.043*cos(a*17+twist+t*1.54)+.021*sin(t*18.3+twist+sin(4*a)):.0;
      const r=(1+joint+cleft)*pow(Math.max(0,cos(t)),.6);
      const h=sin(t)+cos(t)*(.076*sin(3*a+twist)+.084*cos(a*4+v*6));
      return plus(p,(r*cos(a)+.08*v)*width,h*height,(r*sin(a)+.16*sin(t))*depth);
    });
  }
  // Sand banks on the inside of the ring; a deep channel on its outer rim.
  const sand=tone(0xf6dbaa),greener=tone(0x507632);
  // Save samples for the shoreline and the shallow shelf, not the
  // unseen centre of the island or the deep end of the drop-off.
  surface(0,sand,196,34,(u,v,i,j)=>{
    const a=u*TAU,r=.004+(j<5?j*2:j<30?10+(j-5)*.74:28.5+(j-30)*2.375),y=ground(r,a);
    const t=cut((y-.77)*2.2+.3*sin(19*a)+.22*sin(2*r));
    const p=ring(r,a,y);
    p.push(sand.map((c,k)=>mix(c,greener[k],t)));
    return p;
  });
  yield b.finish();
  // Two offshore belts with real parallax and water reflections. Each group
  // is a single bowed strip. The v coordinate runs up from below the waves.
  function islet(a,r,height,width,tile){
    const origin=[tile%4*.25,Math.floor(tile/4)*.5,r>64?.69:1];
    surface(2,origin,4,1,(u,v)=>{
      const lane=(u-.5)*width;
      const centre=ring(r+lane*lane*.016,a,(height+1.25)*v-1.25);
      return plus(centre,lane*sin(a),0,lane*cos(a));
    });
  }
  for(const model of [
    [.11,55,6.8,15,3],[1.142,57,16.4,22,0],[1.42,53,9.2,14,7],[.87,60,6.9,11,5],
    [2.85,48,7.4,23,2],[4.47,44,12.7,18,4],[4.81,48,5.8,13,6],[5.38,47,16,22,1]
  ])islet(...model);
  const distant=sequence(78214);
  for(let i=0;i<13;i++){
    const h=4+12*distant()**2;
    islet(TAU*(i+.81*distant())/13,82+24*distant(),h,h*1.29+10,(i*5+3)%8);
  }
  yield b.finish();
  // A broken crown of basalt, with dense scrub below.
  for(let i=0;i<26;i++){
    const a=i/26*TAU,r=2.8+random()*4.2,h=3.2+random()*5+2.6*sin(3*a);
    crag(ring(r,a,2.15),1.61+random()*2.2,h,1.75+random()*1.92,0x917f68,a>.21&&a<1.79?26:10);
    crag(ring(r,a,1.58+h),2.1,1.08,2.05,0x436d25,8,4);
  }
  yield b.finish();
  // Break the exposed slope into shelves below the lighthouse. Keep the
  // sequence independent of the beach, the arch and the boat positions.
  const outcrop=sequence(87814);
  for(let j=0;j<41;j++){
    const a=.38+.84*outcrop(),r=8.9+outcrop()*3.32;
    const h=ground(r,a),w=.3+.76*outcrop(),s=.22+.45*outcrop();
    if(h<.48)continue;
    crag(ring(r,a,h-.11),w,s,w*.89,0x81795c,9,1,TAU*outcrop());
    if(j%3!==0)fern(surface,ring(r,a,h+s*.98-.19),.47+.43*outcrop());
  }
  yield b.finish();
  for(let i=0;i<115;i++){
    const a=random()*TAU,r=shore(a)-1.7-random()*5.2,y=ground(r,a);
    crag(ring(r,a,y+.41),1.1+random()*.8,.82+random()*1.85,1.44,
      times(tone(i%3?0x417737:0x779633),.74+.59*random()),6,4);
  }
  yield b.finish();
  for(let i=0;i<78;i++){
    const a=random()*TAU,r=shore(a)+random()*1.66+.3,sz=.09+1.21*random()**2;
    crag(ring(r,a,ground(r,a)),sz,sz*(.41+random()),sz*.94,0xa19274,7);
  }
  yield b.finish();
  // Keep the sightline to the stairs and the rocks below the beacon clear.
  for(let i=0;i<108;i++){
    const a=TAU*leaves(),r=shore(a)-leaves()*2.06-.18;
    const h=.49+leaves()**2*.93;
    scrub(ring(r,a,ground(r,a)-.16),a>.61&&a<1.28?h*.56:h,.86+.36*leaves(),.81);
  }
  yield b.finish();
  const palms=sequence(89179);
  const stem=(k,w,h,at)=>surface(k,0xffffff,w,h,(u,v)=>{
    const [x,y,z,s,t]=at(u,v);
    return [x,y,z,null,[s,t]];
  });
  for(let i=0;i<24;i++){
    const a=i*TAU/24+palms()*.14;
    if(a>.34&&a<1.58)continue;
    const r=Math.min(10.85,shore(a)-3.3)-palms()*1.73;
    palm(stem,ring(r,a,ground(r,a)-.38),4.1+palms()*2.71,-a+.71*(palms()-.5),5141+i*131);
    if(i%6===5)yield b.finish();
  }
  lightstation(b,crag);
  footing(surface,crag,17.14,.999,3.11,3.44);
  yield b.finish();
  // Natural stone arch crossing the route, with a wide navigable opening.
  const bridge=1.61;
  footing(surface,crag,R+9.02,bridge,4.56,4.14);
  footing(surface,crag,R-8.65,bridge,3.86,3.72);
  surface(1,0xcbb28e,13,45,(u,v)=>{
    const a=v*PI,t=u*TAU,r=7.6+(.86+.311*sin(27*v)+.24*sin(47*v))*(.37+cos(t))*1.94;
    const w=r*cos(a),h=sin(a)*r*.78-.7;
    const d=2.06*sin(t)*(1+.28*cos(11*t+v*9));
    return [cos(bridge)*(R+w)+sin(bridge)*d,h,-sin(bridge)*(R+w)+cos(bridge)*d];
  });
  for(const side of [-1,1])for(let k=0;k<6;k++){
    const r=R+side*(7.6+random()*3.4);
    crag(ring(r,bridge+(random()-.5)*.15,.07),2.71,1.62+random()*1.83,2.6,0xbaa582,9);
  }
  for(let k=0;k<13;k++){
    const x=random()*2-1;
    const top=ring(R+7.9*x,bridge,6.55*Math.sqrt(1-.76*x*x)-.44);
    scrub(top,.9+random()*.7,1.18);
  }
  // Weathered overhangs and low shrubs catch the sun above the opening.
  const stone=sequence(750);
  for(let j=0;j<28;j++){
    const u=.17+stone()*.66,a=u*PI;
    const radius=7.6+1.23*stone();
    const w=radius*cos(a),y=sin(a)*radius*.78-.82+stone()*.51,d=1.31+.47*stone();
    const base=plus(ring(R+w,bridge,y),d*sin(bridge),0,d*cos(bridge));
    crag(base,.39+stone()*.77,.37+stone()*.78,.56+.71*stone(),j%5?0xb1a087:0x548447,j%3?7:9,j%5?1:4);
    if(j%3===0)vine(plus(base,1.,.33,0),1.78+.71*stone(),1.);
  }
  yield b.finish();
  // The pier comes into view on the home stretch.
  boathouse(b);yield b.finish();
  boats(b);yield b.finish();
}
module.exports={R,ground,land,beacon};
