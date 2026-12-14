'use strict';
const {builder,tone,times,plus,ring,mix,sequence,TAU}=require('./geometry.js');
const {boathouse,boats}=require('./harbour.js');
const {REEF}=require('../venues.js');
const {PI,sin,cos,abs,pow}=Math;
const R=REEF.length/TAU;
const beacon=ring(14.2,1.12,10.79);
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

// Keep landmarks in separate batches so the renderer can skip the ones behind the swimmer.
function* land(T){
  const b=builder(T),{rod,box,oval,surface}=b,random=sequence(31873);
  function crag(p,width,height,depth,tint,density=8,rock=1){
    const twist=random()*6.28;
    const cols=density,rows=Math.max(4,Math.floor(density*.64));
    surface(rock,tint,cols,rows,(u,v)=>{
      const a=u*TAU,t=(v-.5)*PI;
      const joint=.103*sin(4*a+twist+.9*sin(5*t))+.15*cos(7*a+3*v)+.09*sin(t*9.+a*3+twist);
      const rough=rock===2?.074*cos(a*12+twist+v*2.17):0;
      const r=(1+joint+rough)*pow(Math.max(0,cos(t)),rock===2?.48:.6);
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
  function stackRock(a,r,h,radius){
    const jag=sequence(Math.floor(r*318+215*a));
    const base=ring(r,a,-3),offset=jag()*TAU;
    // Clustered limestone needles and shelves. Erosion follows mostly vertical joints.
    for(let j=0;j<6;j++){
      const theta=offset+j*2.4;
      const progress=j?(.49+.56*jag()):0;
      const top=h*(1-.54*progress+.13*jag())+2;
      const w=radius*(j?.26+.32*jag():.83);
      const core=plus(base,progress*radius*cos(theta),0,progress*radius*sin(theta));
      const lean=(jag()-.5)*.8*w,twist=jag()*TAU;
      surface(1,0xa7a896,j?7:18,j?6:13,(u,v)=>{
        const z=u*TAU;
        const flutes=sin(z*5+twist+v*.59)+.42*sin(z*11+v*.46);
        const edge=1+.17*flutes+.056*sin(z*13+v*8.23)+.04*sin(v*31.+twist);
        const profile=1.23-.36*v-.21*pow(v,4)-.648*pow(v,21);
        const ledge=.08*Math.tanh(sin(v*17.+.65*flutes));
        const radius=w*(edge*profile+ledge*(1-v));
        return plus(core,cos(z)*radius+lean*v,top*v+(1-v)*.51*flutes,sin(z)*radius*.9);
      });
      for(let k=0;k<5;k++){
        const t=TAU*jag(),m=.15+.41*jag();
        crag(plus(core,lean+w*m*cos(t),top*(.99-.29*m)+.36*jag(),w*m*sin(t)),w*.41,w*.28,w*.4,0x487736,5,4);
      }
    }
  }
  // Far cliffs beyond the channel. Leave long openings onto the horizon.
  for(let i=0;i<28;i++){
    const a=random()*TAU,h=3+17*random()**2,r=67+random()*44;
    const x=3.5+random()*8.7;
    crag(ring(r,a,h*.12-1),x,h,x*1.14,0x76837a,h>6?13:8,2);
    if(i%2)crag(ring(r,a+.064,h*.59-1),x*.54,.68*h,x*.61,0x547b57,h>6?9:6,2);
  }
  yield b.finish();
  for(const [a,r,h,width] of [[.1,55,6,4],[1.15,57,15,5.05],[1.38,53,10,4.4],[.86,60,6.35,3.4],[2.85,48,6,8],[4.47,44,11,4],[4.81,48,5,6],[5.38,47,16,6.4]]){
    stackRock(a,r,h,width);yield b.finish();
  }
  // A broken crown of basalt, with dense scrub below.
  for(let i=0;i<26;i++){
    const a=i/26*TAU,r=2.8+random()*4.2,h=3.2+random()*5+2.6*sin(3*a);
    crag(ring(r,a,2.15),1.61+random()*2.2,h,1.75+random()*1.92,0x917f68,10);
    crag(ring(r,a,1.58+h),2.1,1.08,2.05,0x436d25,8,4);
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
  function shrubs(){
    const rand=sequence(45761);
    for(let i=0;i<212;i++){
      const a=TAU*rand(),r=shore(a)-rand()*1.8-.24;
      const base=ring(r,a,ground(r,a)-.09),h=.48+rand()**2*1.38;
      for(let j=0;j<8;j++){
        const th=2.4*j+5*a,dx=cos(th),dz=sin(th),lift=.42+rand()*.93,span=h*(.24+.62*rand());
        const w=h*(.11+.16*rand());
        const green=times(tone(j%2?0x619337:0x46732c),.47+rand()*.97);
        surface(11,green,1,2,(u,v)=>{
          const t=w*(u*2-1),d=span*v;
          return plus(base,d*dx-t*dz,h*v*(lift+.35-.53*v),d*dz+t*dx);
        });
      }
    }
  }
  shrubs();yield b.finish();
  function palm(p,h,angle){
    const bend=(.14+random()*.29)*h;
    const along=u=>plus(p,cos(angle)*u*u*bend,h*u,sin(angle)*u*u*bend);
    const top=along(1);
    surface(5,0x96603c,6,6,(u,v)=>plus(along(v),cos(u*TAU)*(.154-.071*v),0,sin(u*TAU)*(.154-.071*v)));
    for(let j=0;j<12;j++){
      const a=j*2.4+angle,c=cos(a),s=sin(a),len=h*(.39+.25*random());
      const droop=1.31-.082*j+.23*random(),width=len*(.12+.05*random());
      const green=times(tone(j>9?0x9ab83d:j%2?0x408332:0x397042),.76+random()*.52);
      surface(3,green,2,6,(u,v)=>{
        const dx=u*2-1,w=dx*width*pow(sin(v*PI),.66);
        const d=len*v,y=d*(.86-droop*v)-abs(w)*.49+.054*h*sin(v*PI);
        return plus(top,c*d-s*w,y,s*d+c*w);
      });
    }
  }
  for(let i=0;i<33;i++){
    const a=i*TAU/33+random()*.106;
    if(a>.37&&a<1.48)continue;
    const r=shore(a)-.32-random()*3.25;
    palm(ring(r,a,ground(r,a)-.38),3.15+random()*3.72,-a+(random()-.5)*1.75);
  }
  yield b.finish();
  // The old light sits on a headland. Cylindrical masonry, lantern gallery and cap.
  const p=[beacon[0],0,beacon[2]];
  crag(plus(p,0,-.05,0),3.62,1.4,3.7,0xb5a481,13);
  const red=0xbd3a22,ivory=0xfff5db,trim=0x32515a;
  const at=(y,u=0,r=0)=>plus(p,cos(u)*r,y,sin(u)*r);
  const stack=(y,h,r,w,c,k=6)=>rod(k,c,at(y),at(y+h),r,w,24);
  stack(.93,.65,1.57,1.47,trim);
  for(let i=0;i<5;i++)stack(1.58+i*1.63,1.63,1.36-.112*i,1.248-.112*i,i%2?red:ivory);
  stack(9.73,.28,.81,1.18,trim);
  stack(10.01,.17,1.19,1.19,red);
  stack(10.17,1.24,.68,.68,0xffdd7e,7);
  stack(11.43,.63,1.04,.14,red);
  stack(12.06,.68,.048,.028,trim);
  for(let j=0;j<12;j++){
    const a=j*TAU/12;
    rod(6,trim,at(10.12,a,1.14),at(10.71,a,1.14),.026,.026,4);
    rod(6,trim,at(10.71,a,1.14),at(10.71,a+TAU/12,1.14),.03,.03,4);
    rod(6,trim,at(10.14,a,.685),at(11.46,a,.685),.041,.041,4);
  }
  for(let j=0;j<10;j++){
    const angle=j*2.27,y=2.68+j*.716;
    box(6,trim,at(y,angle,1.355-.055*j),.16,.51,.31,-angle);
  }
  yield b.finish();
  // Natural stone arch crossing the route, with a wide navigable opening.
  const bridge=1.61;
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
  for(let k=0;k<19;k++){
    const x=random()*2-1;
    crag(ring(R+7.9*x,bridge,7*Math.sqrt(1-.7*x*x)-.67),.45+random(),.48+random()*.82,1.11,0x53792d,6,4);
  }
  // Weathered overhangs and low shrubs catch the sun above the opening.
  const stone=sequence(750);
  for(let j=0;j<28;j++){
    const u=.17+stone()*.66,a=u*PI;
    const radius=7.6+1.23*stone();
    const w=radius*cos(a),y=sin(a)*radius*.78-.82+stone()*.51,d=1.31+.47*stone();
    const base=plus(ring(R+w,bridge,y),d*sin(bridge),0,d*cos(bridge));
    crag(base,.39+stone()*.77,.37+stone()*.78,.56+.71*stone(),j%5?0xb1a087:0x548447,j%3?7:9,j%5?1:4);
    if(j%3)continue;
    for(let k=0;k<4;k++){
      const lift=.32+stone()*1.24,local=plus(base,.79,-.16,stone()*.76-.38);
      rod(10,0x376029,base,plus(local,0,.5,0),.019,.012,4);
      surface(10,0x50852a,1,4,(u,v)=>plus(local,.29*v,.5-lift*v,.058*(u-.5)*(1.-v)));
      for(let i=0;i<6;i++){
        const t=i/6;
        oval(10,i%2?0x3a742f:0x669339,plus(local,.29*t,.5-t*lift,i%2?-.052:.055),.077,.14,.081,3,2);
      }
    }
  }
  yield b.finish();
  // The pier comes into view on the home stretch.
  boathouse(b);yield b.finish();
  boats(b);yield b.finish();
}
module.exports={R,ground,land,beacon};
