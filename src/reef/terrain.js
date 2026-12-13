'use strict';
const {builder,tone,times,plus,ring,mix,sequence,TAU}=require('./geometry.js');
const {REEF}=require('../venues.js');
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

function land(T){
  const b=builder(T),{rod,box,oval,surface}=b,random=sequence(31873);
  function crag(p,width,height,depth,tint,density=8,rock=1){
    const twist=random()*6.28;
    const cols=density,rows=Math.max(4,Math.floor(density*.64));
    surface(rock,tint,cols,rows,(u,v)=>{
      const a=u*TAU,t=(v-.5)*PI;
      const joint=.103*sin(4*a+twist+.9*sin(5*t))+.15*cos(7*a+3*v)+.09*sin(t*9.+a*3+twist);
      const r=(1+joint)*pow(Math.max(0,cos(t)),.6);
      const h=sin(t)+cos(t)*(.076*sin(3*a+twist)+.084*cos(a*4+v*6));
      return plus(p,(r*cos(a)+.08*v)*width,h*height,(r*sin(a)+.16*sin(t))*depth);
    });
  }
  // Sand banks on the inside of the ring; a deep channel on its outer rim.
  const sand=tone(0xf6dbaa),greener=tone(0x507632);
  surface(0,sand,240,54,(u,v)=>{
    const a=u*TAU,r=.004+v*38,y=ground(r,a);
    const t=cut((y-.77)*2.2+.3*sin(19*a)+.22*sin(2*r));
    const p=ring(r,a,y);
    p.push(sand.map((c,k)=>mix(c,greener[k],t)));
    return p;
  });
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
      surface(1,0xa7a896,j?10:24,j?10:21,(u,v)=>{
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
        crag(plus(core,lean+w*m*cos(t),top*(.99-.29*m)+.36*jag(),w*m*sin(t)),w*.41,w*.28,w*.4,0x487736,6,4);
      }
    }
  }
  // Far cliffs beyond the channel. Leave long openings onto the horizon.
  for(let i=0;i<28;i++){
    const a=random()*TAU,h=3+17*random()**2,r=67+random()*44;
    const x=3.5+random()*8.7;
    crag(ring(r,a,h*.12-1),x,h,x*1.14,0x607b79,11,2);
    if(i%2)crag(ring(r,a+.064,h*.59-1),x*.54,.68*h,x*.61,0x547b57,8,2);
  }
  for(const [a,r,h,width] of [[.1,55,6,4],[1.15,57,15,5.05],[1.38,53,10,4.4],[.86,60,6.35,3.4],[2.85,48,6,8],[4.47,44,11,4],[4.81,48,5,6],[5.38,47,16,6.4]]){
    stackRock(a,r,h,width);
  }
  // A broken crown of basalt, with dense scrub below.
  for(let i=0;i<26;i++){
    const a=i/26*TAU,r=2.8+random()*4.2,h=3.2+random()*5+2.6*sin(3*a);
    crag(ring(r,a,2.15),1.61+random()*2.2,h,1.75+random()*1.92,0x917f68,10);
    crag(ring(r,a,1.58+h),2.1,1.08,2.05,0x436d25,8,4);
  }
  for(let i=0;i<115;i++){
    const a=random()*TAU,r=shore(a)-1.7-random()*5.2,y=ground(r,a);
    crag(ring(r,a,y+.41),1.1+random()*.8,.82+random()*1.85,1.44,
      times(tone(i%3?0x417737:0x779633),.74+.59*random()),6,4);
  }
  for(let i=0;i<78;i++){
    const a=random()*TAU,r=shore(a)+random()*1.66+.3,sz=.09+1.21*random()**2;
    crag(ring(r,a,ground(r,a)),sz,sz*(.41+random()),sz*.94,0xa19274,7);
  }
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
  shrubs();
  function palm(p,h,angle){
    const bend=(.14+random()*.29)*h;
    const along=u=>plus(p,cos(angle)*u*u*bend,h*u,sin(angle)*u*u*bend);
    const top=along(1);
    surface(5,0x96603c,7,9,(u,v)=>plus(along(v),cos(u*TAU)*(.154-.071*v),0,sin(u*TAU)*(.154-.071*v)));
    for(let j=0;j<12;j++){
      const a=j*2.4+angle,c=cos(a),s=sin(a),len=h*(.39+.25*random());
      const droop=1.31-.082*j+.23*random(),width=len*(.12+.05*random());
      const green=times(tone(j>9?0x9ab83d:j%2?0x408332:0x397042),.76+random()*.52);
      surface(3,green,2,7,(u,v)=>{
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
  // The old light sits on a headland. Cylindrical masonry, lantern gallery and cap.
  const a=1.12,p=ring(14.2,a,0);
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
  // The wooden pier and small island boathouse come into view on the home stretch.
  const quay=5.65;
  const deck=(r,d,h)=>plus(ring(r,quay,h),d*sin(quay),0,d*cos(quay));
  box(5,0xab7850,deck(16.3,0,.58),8,.19,2.4,quay);
  box(5,0xb78b59,deck(18.2,0,.57),3.8,.21,7.8,quay);
  box(6,ivory,deck(15.95,0,1.64),3.85,2.1,4.45,quay);
  for(const x of [-1,1])for(let j=-3;j<=3;j++){
    const pt=deck(18.26+x*1.88,j*1.25,0);
    rod(5,0x81512e,plus(pt,0,-3.5,0),plus(pt,0,1.08,0),.115,.086);
  }
  for(const j of [-1,1]){
    box(6,0x3e6966,deck(17.93,j*1.31,1.83),.05,1.05,1.13,quay);
    surface(6,0xb34425,1,1,(u,v)=>deck(13.45+5.23*u,2.63*(1-v)*j,2.64+v*1.32));
    surface(5,0xe9cd96,1,1,(u,v)=>deck(15.95+j*1.9,(u-.5)*4.42*(1-v),2.64+v*1.32));
  }
  box(5,trim,deck(17.92,0,1.56),.08,1.94,.92,quay);
  // A few pale sails on the outer horizon. Each sail is curved to catch the wind.
  for(const [theta,r,scale] of [[.65,36,1],[1.5,45,.8],[3.47,41,1.42],[5.71,38,.91]]){
    const center=ring(r,theta,.1),h=scale*4.35;
    const sailColor=theta>.7?0xf5a347:0xee5f38;
    surface(6,0x4c271b,24,5,(u,v)=>{
      const t=u*TAU;
      const x=cos(t),z=sin(t)*(.58+.1*x);
      return plus(center,x*(1.52+.34*v)*scale,(-.41+v*.65+x*x*.13)*scale,z*(.81+.19*v)*scale);
    });
    oval(6,ivory,plus(center,0,.28*scale,0),1.74*scale,.096*scale,.69*scale,14,4);
    box(6,ivory,plus(center,-.38*scale,.5*scale,0),.86*scale,.31*scale,.65*scale);
    for(const side of [-1,1])box(6,0x1e374c,plus(center,-.36*scale,.525*scale,side*.33*scale),.56*scale,.16*scale,.021);
    rod(6,trim,center,plus(center,0,h,0),.026,.02);
    for(const side of [-1,1]){
      rod(6,trim,plus(center,0,h,0),plus(center,side*1.8*scale,.42*scale,0),.009);
      for(let j=0;j<4;j++)surface(6,side<0||j===2?ivory:sailColor,6,3,(u,t)=>{
        const v=(j+t)/4;
        return plus(center,side*(.09+u*(1-v)*scale*(side<0?1.33:1.66)),.67*scale+v*(h-.77*scale)*(side<0?1:.82),.63*sin(PI*u)*(1-v));
      });
    }
  }
  return b.finish();
}
module.exports={R,ground,shore,land};
