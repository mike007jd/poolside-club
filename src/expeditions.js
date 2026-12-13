'use strict';
// All measurements in metres. Generate repeated architecture from sections so
// each arch, spruce and layer of rock costs only its parameters in the package.
const {sin,cos,PI,abs,pow}=Math,TAU=2*PI,R=100/TAU;
function landscape(T,v,ridges){
  const geo=new T.BufferGeometry(),xyz=[],uv=[],kind=[],index=[],paths=[];
  let seed=48547;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  function grid(k,m,n,fn,scaleX=1,scaleY=1){
    const first=kind.length;
    for(let y=0;y<=n;y++)for(let x=0;x<=m;x++){
      const a=first+y*(m+1)+x,u=x/m,w=y/n;
      xyz.push(...fn(u,w,x,y));kind.push(k);uv.push(u*scaleX,w*scaleY);
      if(x&&y)index.push(a-m-2,a-m-1,a,a-m-2,a,a-1);
    }
  }
  function block(k,x,y,z,w,h,d){
    for(const side of [-1,1]){
      grid(k,1,1,(u,t)=>[x+(u-.5)*w,y+(t-.5)*h,z+side*d/2],w,h);
      grid(k,1,1,(u,t)=>[x+side*w/2,y+(t-.5)*h,z+(u-.5)*d],d,h);
      grid(k,1,1,(u,t)=>[x+(u-.5)*w,y+side*h/2,z+(t-.5)*d],w,d);
    }
  }
  function arch(k,z,r,width,d,a=0,b=PI,rotate=0,offset=0){
    const span=Math.ceil((b-a)*(v.id==='station'?16:28));
    function at(t,s,l){
      const q=a+(b-a)*t,x=(r+width*s)*cos(q)+offset;
      return [x*cos(rotate)+l*sin(rotate),.026+(r+width*s)*sin(q),z+l*cos(rotate)-x*sin(rotate)];
    }
    for(let j=0;j<2;j++){
      grid(k,span,1,(u,t)=>at(u,t,d*(j-.5)));
      grid(k,span,1,(u,t)=>at(u,j,d*(t-.5)));
      grid(k,1,1,(u,t)=>at(j,u,d*(t-.5)));
    }
  }
  const edge=v.edge,L=v.length,D=L*.5;
  function pool(){
    grid(1,1,1,(u,t)=>[(u-.5)*edge*2,-1.5,(.5-t)*L],edge*2,L);
    for(const s of [-1,1]){
      grid(1,1,1,(u,t)=>[s*edge,-1.5+1.57*t,(u-.5)*s*L],L,1.57);
      grid(1,1,1,(u,t)=>[(.5-u)*2*edge*s,-1.5+1.57*t,s*D],2*edge,1.57);
      block(30,s*(edge+1.67),.06,0,3.38,.07,L+.04);
      block(30,0,.053,s*(D+1.49),2*edge+.6,.066,3.02);
      block(31,s*(edge+.22),.097,0,.18,.012,L);
      block(32,s*(edge+.39),.101,0,.031,.01,L);
      for(let i=-1;i<=1;i+=2){
        const z=s*D*.54+i*.31;
        grid(7,24,9,(u,w)=>{
          const r=.357+.021*cos(w*TAU);
          return [s*(edge+.07-r*cos(u*PI)),.06+sin(u*PI)*r,z+.021*sin(w*TAU)];
        });
        block(7,s*(edge-.287),-.565,z,.04,1.28,.04);
      }
      for(let j=1;j<5;j++)block(7,s*(edge-.287),-.25*j,s*D*.54,.049,.046,.62);
    }
  }
  function station(){
    pool();
    for(let i=-5;i<=5;i++){
      const z=i*5.4;
      arch(31,z,8.12,.51,.62);
      arch(30,z+.219,8.09,.278,.26);
      arch(30,z-.219,8.09,.278,.26);
      for(const a of [.36,PI-.54]){
        arch(31,z,8.01,.1,.32,a-.024,a+.204);
        arch(32,z,7.995,.019,.104,a,a+.18);
      }
      for(const s of [-1,1]){
        block(30,8.016*s,.82,z,.548,1.56,1.13);
        block(31,8.016*s,1.45,z,.568,.131,1.14);
        block(33,7.73*s,1.45,z,.012,.036,.31);
      }
    }
    for(const s of [-1,1]){
      for(const theta of [.19,.78,1.37]){
        const X=8.36*cos(theta)*s,Y=8.36*sin(theta);
        block(30,X,Y,0,.09,.11,54.36);
        block(31,X-.065*s,Y-.04,0,.051,.051,54.36);
      }
      block(31,8.2*s,.403,0,.78,.66,52);
      block(30,8.2*s,.789,0,.83,.135,52);
      block(32,7.78*s,.67,0,.022,.028,52);
      for(let i=0;i<51;i++){
        block(31,7.2*s,.099,i-25,1.18,.009,.015);
        if(i%5===0)block(33,7.19*s,.105,i-24.9,.54,.014,.039);
        if(i%4===0)block(7,s*7.61,.59,i-24,.057,1.01,.054);
      }
      block(7,s*7.61,1.09,0,.044,.043,50);
      const z=27.32*s;
      arch(31,z,.005,8.63,.24);
      for(const r of [4.6,6.86,7.87])arch(30,z-.186*s,r,.17,.161);
      arch(31,z-.255*s,6.91,.112,.1);
      block(32,0,4.55,z-.35*s,1.63,.07,.14);
      for(const k of [-1,1]){
        block(30,k*1.63,2.131,z-.35*s,3.21,4.29,.62);
        block(31,k*3.34,2.14,z-.51*s,.054,4.14,.12);
      }
    }
    shoals();
  }
  // In the room batch, bakeUV stores the path origin, uv stores height
  // and signed speed. The small fish have a keel so they also read from below.
  function shoals(){
    function animal(k,x,y,z,speed,size,shape){
      function point(u,h,w){
        xyz.push(u*size,h*size,w*size);uv.push(y,speed);
        paths.push([kind.length,x,z]);kind.push(k);
        return kind.length-1;
      }
      shape(point);
    }
    function fish(pt){
      const snout=pt(.51,0,0),top=pt(.17,.139,0),belly=pt(.16,-.114,0),tail=pt(-.34,0,0);
      for(const side of [-1,1]){
        const flank=pt(.113,0,.069*side);
        index.push(snout,top,flank,top,tail,flank,tail,belly,flank,belly,snout,flank);
      }
      index.push(tail,pt(-.53,.136,0),pt(-.427,0,0),tail,pt(-.427,0,0),pt(-.54,-.124,0),
        top,pt(-.091,.186,0),pt(-.05,.065,0));
    }
    for(const side of [-1,1])for(let j=0;j<6;j++){
      const sign=j%2?1:-1,far=j%3===2;
      const height=[5.3,8.7,6.8,6.1,10.2,8.1][j],speed=sign*(.72+.52*rand());
      for(let i=0;i<(far?48:27);i++){
        const f=rand()-.5,breadth=1-2.8*f*f;
        const z=(j-2)*15.5+f*12+side*1.4;
        const x=side*((far?19:11.6)+3.2*breadth*(rand()-.5)+1.3*f);
        const y=height+3.7*breadth*(rand()-.5)+1.6*sin(.41*z+j);
        animal(50,x,y,z,speed,.41+rand()*.56,fish);
      }
    }
    // Broad, swept pectoral fins, two cephalic lobes and a tapering whip.
    function ray(pt){
      for(const side of [-1,1]){
        let last;
        for(let j=0;j<=12;j++){
          const t=j/12,w=t*side;
          const front=.39-.54*t-.19*t*t+.063*sin(t*PI);
          const back=front-(.91-.48*t)*pow(1-t,.69);
          const row=[pt(front,0,w),pt(front*.62+back*.38,-.113*(1-t),w),pt(back,.023,w)];
          if(last)for(let i=0;i<2;i++)index.push(last[i],row[i],row[i+1],last[i],row[i+1],last[i+1]);
          last=row;
        }
        index.push(pt(.28,0,.07*side),pt(.57,-.02,.112*side),pt(.22,0,.169*side));
      }
      index.push(pt(-.42,0,.019),pt(-.42,0,-.019),pt(-1.31,-.07,0));
    }
    for(const [x,z,s] of [[-12,-8,1.21],[-7,11,1.06],[26,-22,-1.14]])
      animal(51,x,11.6+rand()*2,z,s,2.34+rand()*.51,ray);
  }
  // Smooth value noise in metres. Keep angular rings periodic at the seam.
  function field(x,y){
    function hash(i,j){
      let v=Math.imul(i,1597334677)^Math.imul(j,3812015801);
      v=Math.imul(v^(v>>>16),0x7feb352d);
      return ((v^(v>>>15))>>>0)/2147483648-1;
    }
    const i=Math.floor(x),j=Math.floor(y),dx=x-i,dy=y-j;
    const a=dx*dx*(3-2*dx),b=dy*dy*(3-2*dy);
    return (1-b)*((1-a)*hash(i,j)+a*hash(i+1,j))+b*((1-a)*hash(i,j+1)+a*hash(i+1,j+1));
  }
  function spruce(x,y,z,h,distant=false){
    const yaw=TAU*rand(),type=rand()<.51?34:35;
    for(let j=0;j<(distant?2:3);j++){
      const a=yaw+j*PI/(distant?2:3);
      grid(type,1,1,(u,t)=>[x+h*.51*(u-.5)*cos(a),y+h*(1-t),z+h*.51*(u-.5)*sin(a)]);
    }
  }
  function crag(x,y,z,r,h,stone=36,spans=16){
    const offset=rand()*43;
    const profile=[.08,.53,.89,1,.88,.51,0],heights=[-1,-.64,-.29,-.05,.145,.26,.29];
    grid(stone,spans,6,(u,w,i,j)=>{
      const a=u*TAU,dx=cos(a),dz=sin(a);
      const f=field(dx*2.55+offset,dz*2.55+j*.28);
      const s=field(dx*5+offset,dz*5+j*.74);
      const q=r*profile[j]*(1+.285*f+.12*s);
      return [x+dx*q,y+h*(heights[j]+(.086*f+.04*s)*profile[j]),z+dz*q*.84];
    });
  }
  function waterfall(x,y,z,w,kind){
    if(kind===39){
      // Radial flow clears the rock face, breaks into streams then dissipates.
      const a=Math.atan2(-x,-z),sa=sin(a),ca=cos(a);
      for(let i=0;i<14;i++){
        const drift=rand()*.34+.42,offset=(rand()-.5)*.65;
        const width=w*(.071+.13*rand());
        grid(kind,2,12,(u,t)=>{
          const j=offset*(1.+.44*t*t)+width*(u-.5)+.024*sin(7*t+i);
          const r=w*(.74+t*drift-1.04*Math.max(0,1-6*t))+.05*sin(i)+.017*sin(PI*u);
          return [x+sa*r+ca*j,y*(1-t*t)-.04-.12*Math.max(0,1-12*t),z+ca*r-sa*j];
        });
      }
      return;
    }
    for(let j=0;j<18;j++){
      const offset=x+w*(rand()-.5),depth=z-.067*rand(),arc=.38+.36*rand();
      const radius=(.024+.094*rand())*w;
      grid(kind,2,9,(u,t)=>[offset+radius*(u-.5)*(1+t*.74)+sin(t*9+j)*.021,y*(1-t*t),depth-arc*t-.034*sin(u*PI)],1,1);
    }
  }
  function aurora(){
    const orbit=(a,r,y)=>[r*cos(a),y,-r*sin(a)];
    grid(1,256,1,(u,t)=>orbit(u*TAU,R+4-8*t,-1.5),100,8);
    grid(37,320,1,(u,t)=>orbit(u*TAU,R+4.36+109*t,-.063),100,109);
    grid(36,256,1,(u,t)=>orbit(u*TAU,(R-4.36)*t,.096));
    for(const sign of [-1,1]){
      const r=R+4*sign;
      grid(1,256,1,(u,w)=>orbit(u*TAU,r,.064-1.564*w),100,1.564);
      grid(30,256,1,(u,w)=>orbit(u*TAU,r+w*sign*.432,.064),100,.432);
      grid(32,256,1,(u,w)=>orbit(u*TAU,r-sign*.014,.04+w*.035));
      for(let j=0;j<50;j++)grid(j%5===0?32:10,1,1,(u,t)=>orbit(j*TAU/50+.002*u,r-sign*t,-1.478));
    }
    for(let i=0;i<4;i++){
      const a=.866+PI*i/2;
      arch(10,0,4,.235,.31,0,PI,a,R);
      arch(32,0,3.972,.021,.36,0,PI,a,R);
      arch(i?32:33,0,4.048,.027,.369,0,PI,a,R);
      arch(30,0,4.103,.094,.383,0,PI,a,R);
    }
    for(let i=0;i<46;i++){
      const a=TAU*i/46,p=orbit(a,9.2+rand()*.92,.12);
      crag(p[0],p[1],p[2],.85+rand()*.98,.69+rand()*1.29);
      if(i%3!==0)spruce(p[0]*.84,.19,p[2]*.84,1.5+rand()*4.3);
      if(i%2===0)crag(p[0]*1.115,.14,p[2]*1.115,.38+rand()*.53,.48+rand()*.75);
    }
    for(let i=0;i<20;i++){
      const p=orbit(TAU*i/20,4+rand()*2,.12);
      spruce(p[0],p[1],p[2],3.2+rand()*4.23);
    }
    for(const [x,z,y,r] of [[14.6,-25,5.87,2.59],[-17,-21,5.02,2.28],[6,25,4.4,2.43],[-24,6,5.2,2.11]]){
      crag(x,y,z,r,r*1.17,36,32);
      for(let j=0;j<10;j++){
        const a=TAU*j/10;
        crag(x+.68*r*cos(a),y-.22*r*rand(),z+.56*r*sin(a),(.28+.26*rand())*r,(.37+.44*rand())*r);
      }
      for(let i=0;i<5;i++)spruce(x+(rand()-.5)*r,y+.18*r,z+(rand()-.5)*r,r*(.64+rand()*.85));
      const dist=Math.hypot(x,z);
      waterfall(x*(1-.68*r/dist),y+.276*r,z*(1-.68*r/dist),1.14,39);
    }
    // An irregular treeline bridges the open water and the glacial cirque.
    function foothill(a,t){
      const r=34+31*t+3*sin(a*7)+2.4*cos(a*11);
      const x=cos(a)*r,z=-sin(a)*r;
      const ridge=field(x*.117,z*.117)+.38*field(x*.39,z*.39)+.16*field(x*1.03,z*1.03);
      return [x,-1.1+t*(7+3.9*sin(5*a)+2.2*sin(13*a))+ridge*(1+3.8*t),z];
    }
    grid(48,480,20,(u,t)=>foothill(u*TAU,t));
    for(let i=0;i<1150;i++){
      const a=TAU*rand(),t=.11+rand()*.62;
      if(sin(11*a)+sin(29*a)<-.69)continue;
      const [x,y,z]=foothill(a,t);
      if(y<-.18||y>5.6)continue;
      spruce(x,y-.68,z,1.12+rand()*2.98,true);
    }
    if(!ridges||ridges.length!==768*49)throw Error('环湖山脊数据不完整');
    grid(38,768,48,(u,t,i,j)=>orbit(TAU*u,52+76*t,ridges[j*768+i%768]*.2-1));
  }
  function palm(x,z,h){
    const tilt=(rand()-.5)*1.87;
    grid(44,8,12,(u,t)=>[x+tilt*t*t+.115*cos(TAU*u),.17+t*h,z+.115*sin(TAU*u)]);
    for(let j=0;j<16;j++){
      const a=j*2.399,span=h*(.24+.24*rand()),arch=.48+rand()*.86;
      function leaf(t,d){return [x+tilt+span*t*cos(a)+sin(a)*d,h+.11+span*(arch*t-1.13*t*t)-abs(d)*.76,z+span*t*sin(a)-cos(a)*d];}
      grid(44,1,9,(u,t)=>leaf(t,(u-.5)*.044));
      for(let k=0;k<12;k++)for(const s of [-1,1]){
        const t=.12+k/14;
        grid(45,1,2,(u,w)=>leaf(t+u*(1-w)*.074+w*.14,s*span*.18*w*sin(t*PI)));
      }
    }
  }
  function canyon(){
    pool();
    for(const side of [-1,1]){
      for(let j=0;j<4;j++){
        block(41,side*(5.81+j*.61),.15+j*.212,0,.609,.27,40.1);
        block(33,side*(5.496+j*.61),.226+j*.212,0,.036,.028,40.1);
      }
      for(let j=0;j<13;j++){
        const z=-19+j*3.17;
        block(44,side*6.2,.55,z,.26,.44,.26);
        block(33,side*6.2,.799,z,.168,.217,.168);
        block(44,side*6.2,.929,z,.26,.062,.26);
      }
      for(let j=0;j<7;j++){
        const z=-22+j*7.45+rand()*3.7;
        palm(side*(7.4+1.05*rand()),z,3.12+rand()*4.39);
      }
      // Agave clumps between the boulders and the last step.
      for(let j=0;j<57;j++){
        const x=side*(7.64+rand()*1.12),z=rand()*46-23,h=.24+.74*rand();
        for(let leaf=0;leaf<17;leaf++){
          const a=leaf*2.4,span=h*(.24+rand()*.73),tip=.28+rand()*.94;
          grid(46,1,2,(u,w)=>{
            const rib=.144*h*(u-.5)*(1-w*w);
            return [x+span*w*sin(a)+rib*cos(a),.794+h*w*(tip+.46-.46*w),z+span*w*cos(a)-rib*sin(a)];
          });
        }
      }
      // Three benches of wind-eroded sandstone. Sample the same geology on
      // the top lip and the face. A weathered shoulder turns away into the cap.
      for(let j=0;j<3;j++){
        grid(40,[202,126,84][j],[33,21,13][j],(u,t)=>{
          const z=(u-.5)*[87,103,125][j];
          const spur=field(z*.116,side*5+j);
          const heel=field(z*.38,side*18+j);
          const mesa=field(z*.062+1.9*j,side*21);
          const h=9+j*6.15+4.8*mesa+3.32*spur+1.41*heel+.57*field(z*1.5,side);
          const y=t*h-.96;
          const bed=y+.29*sin(z*.31)+.2*sin(.44*y+.17*z);
          const shelf=.43*Math.tanh(3.1*sin(bed*1.24+.24*heel))+.17*sin(4.1*bed);
          const crack=.89*abs(field(z*.63+side,bed*.093))+.31*field(z*1.46,bed*.51);
          const setback=2.41*Math.pow(t,8)+2.31*Math.pow(t,34);
          const x=11.7+7.1*j+2.45*spur+1.54*heel+.62*mesa+shelf+crack+setback;
          return [side*Math.max(8.38+.15*heel,x),y,z+.31*field(z*.6,y*.55)];
        });
      }
      for(let i=0;i<61;i++){
        const z=(rand()-.5)*58;
        crag(side*(8.54+rand()*2),.54,z,.76+rand()*1.4,.62+rand()*3.6,40,11);
      }
      // Split sandstone pylons and a limestone arch frame each end.
      for(const t of [-1,1]){
        for(let j=0;j<3;j++){
          const x=side*(4.49+.66*j);
          block(41,x,2.01,22.55*t,.659,4.04,1.47);
          block(42,x,3.931,22.55*t,.659,.25,1.64);
          block(42,x,.28,22.55*t,.659,.47,1.62);
        }
        block(33,side*4.135,2.03,22.55*t,.048,3.92,1.47);
      }
      const start=kind.length,z=side*22.55;
      arch(41,z,4.166,2.47,1.44);
      arch(42,z,4.154,.267,1.604);
      arch(33,z,4.127,.047,1.564);
      arch(42,z,5.786,.142,1.552);
      for(let k=start;k<kind.length;k++)xyz[k*3+1]+=3.93;
      for(let i=0;i<14;i++){
        const x=side*(8.55+rand()*15),z=(i%2?-1:1)*(31+rand()*35);
        const h=3+rand()*19,r=1.5+rand()*4;
        grid(40,16,13,(u,t)=>{
          const dx=cos(u*TAU),dz=sin(u*TAU),y=t*h;
          const joints=field(2.43*dx+z,2.43*dz+y*.06);
          const q=r*(1.22-.32*t-.73*pow(t,24)+.186*joints+.054*sin(y*2+.5*dx));
          return [x+dx*q,y-1+joints*.84,z+dz*q];
        });
      }
    }
    // Distant mesas enclose the vista through the two stone arches.
    for(const end of [-1,1])for(let j=0;j<3;j++){
      grid(47,110,3,(u,t)=>{
        const x=(u-.5)*100;
        const ridge=1.1+field(.055*x,41*end+j)+.46*field(.18*x,7*j)+.19*field(x*.93,j);
        const y=t*(2.8+j*4.33+(2.1+j)*ridge)-1.91;
        return [x,y,end*(48+23*j+4*t+3.7*field(x*.13,1.5*t))];
      });
    }
    for(const z of [-20.87,20.87])for(const side of [-1,1]){
      block(42,side*3.62,1.21,z,.22,2.25,.25);
      block(33,side*3.62,2.53,z,.212,.51,.21);
    }
    for(let j=0;j<3;j++){
      const x=(j-1)*3.05;
      block(41,x,1.22,25,3.049,2.54,2.5);
      block(42,x,2.495,25,3.049,.21,2.67);
      waterfall(x,2.585,23.642,1.66,43);
    }
  }
  if(v.id==='station')station();
  if(v.id==='aurora')aurora();
  if(v.id==='canyon')canyon();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const bake=new Float32Array(kind.length*2);
  for(const [i,x,z] of paths){bake[2*i]=x;bake[2*i+1]=z;}
  geo.setAttribute('bakeUV',new T.Float32BufferAttribute(bake,2));
  geo.setAttribute('kind',new T.Float32BufferAttribute(kind,1));
  geo.setIndex(index);geo.computeVertexNormals();
  return geo;
}
module.exports={landscape,R};
