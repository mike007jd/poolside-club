'use strict';
// All measurements in metres. Generate repeated architecture from sections so
// each arch, spruce and layer of rock costs only its parameters in the package.
const {sin,cos,PI,abs,pow}=Math,TAU=2*PI,R=100/TAU;
function landscape(T,v){
  const geo=new T.BufferGeometry(),xyz=[],uv=[],kind=[],index=[];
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
    const span=Math.ceil((b-a)*28);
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
      block(30,s*(edge+1.68),.03,0,3.36,.13,L+1);
      block(30,0,.005,s*(D+1.5),2*edge+.6,.15,3);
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
    for(const z of [-26.6,-22.6,-17,-11,-5,.4,6.1,11.25,17.5,23.6,26.6]){
      arch(31,z,8.12,.51,.62);
      arch(30,z+.219,8.09,.278,.26);
      arch(30,z-.219,8.09,.278,.26);
      for(const a of [.155,.876,1.84,2.56])arch(32,z,8.053,.09,.15,a,a+.38);
      for(const s of [-1,1]){
        block(30,8.016*s,.82,z,.548,1.56,1.13);
        block(31,8.016*s,1.45,z,.568,.131,1.14);
        block(33,7.73*s,1.45,z,.012,.036,.31);
      }
    }
    for(const s of [-1,1]){
      for(const theta of [.16,.2,.61,1.22]){
        const X=8.36*cos(theta)*s,Y=8.36*sin(theta);
        block(30,X,Y,0,.09,.11,54.36);
        block(31,X+.04*s,Y+.22,0,.051,.051,54.36);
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
      for(let j=0;j<10;j++)arch(30,z-.186*s,4.6+.192*j,.053,.161);
      arch(32,z-.255*s,6.91,.112,.1);
      if(s===1)arch(33,z-.26*s,4.25,.035,.078);
      for(const k of [-1,1]){
        block(30,k*1.63,2.131,z-.35*s,3.21,4.29,.62);
        block(32,k*3.34,2.14,z-.51*s,.054,4.14,.12);
      }
    }
  }
  function spruce(x,y,z,h){
    block(31,x,y+h*.42,z,.027*h,h*.94,.026*h);
    for(let j=0;j<17;j++){
      const f=(j+.4)/17;
      for(let k=0;k<8;k++){
        const a=TAU*(k/8+j*.179)+rand()*.23;
        const r=h*(.16+.095*rand())*(1-f)**.77;
        const k0=rand()>.53?35:34;
        grid(k0,2,2,(u,t)=>[x+r*(t*cos(a)+(u-.5)*(.46+.65*t)*sin(a)),
          y+h*(.19+.84*f)+r*(.28-.52*t+.345*t*t-.22*abs(u-.5)*2+.06*rand()),
          z+r*(t*sin(a)-(u-.5)*(.46+.65*t)*cos(a))]);
      }
    }
  }
  function crag(x,y,z,r,h){
    const spans=[.12,.7,.98,1,.89,.5,.01],heights=[-1,-.54,-.16,.03,.16,.25,.31];
    const radii=Array.from({length:27},()=>.8+rand()*.25);
    grid(36,27,6,(u,w,i,j)=>{
      const a=u*TAU,q=r*spans[j]*(radii[i%27]+.1*rand());
      return [x+cos(a)*q,y+h*(heights[j]+.04*rand()),z+sin(a)*q];
    });
  }
  function waterfall(x,y,z,w,kind){
    for(let j=0;j<29;j++){
      const offset=x+w*(rand()-.5),depth=z+.19*rand(),arc=.22+.23*rand();
      const radius=(.009+.074*rand())*w;
      grid(kind,2,14,(u,t)=>[offset+radius*(u-.5)*(1+t*.74)+sin(t*9+j)*.021,y*(1-t*t),depth+arc*t+.026*sin(u*PI)],1,1);
    }
  }
  function aurora(){
    const orbit=(a,r,y)=>[r*cos(a),y,-r*sin(a)];
    grid(1,256,1,(u,t)=>orbit(u*TAU,R+4-8*t,-1.5),100,8);
    grid(37,1,1,(u,t)=>[(u-.5)*280,-.063,(t-.5)*280],280,280);
    grid(36,184,1,(u,t)=>orbit(u*TAU,(R-4)*t,.115));
    for(const sign of [-1,1]){
      const r=R+4*sign;
      grid(30,256,1,(u,w)=>orbit(u*TAU,r,.06-1.59*w),100,1.59);
      grid(30,256,1,(u,w)=>orbit(u*TAU,r+w*sign*.432,.064),100,.432);
      grid(32,256,1,(u,w)=>orbit(u*TAU,r-sign*.014,.04+w*.035));
      for(let j=0;j<50;j++)grid(j%5===0?32:10,1,1,(u,t)=>orbit(j*TAU/50+.002*u,r-sign*t,-1.493));
    }
    for(let i=0;i<4;i++){
      const a=.866+PI*i/2;
      arch(10,0,4,.235,.34,0,PI,a,R);
      arch(32,0,3.98,.038,.35,0,PI,a,R);
      arch(i?32:33,0,4.048,.027,.369,0,PI,a,R);
      arch(30,0,4.103,.094,.383,0,PI,a,R);
    }
    for(let i=0;i<28;i++){
      const a=TAU*i/28,p=orbit(a,8.73+rand()*1.45,.13);
      crag(p[0],p[1],p[2],.89+rand()*1.22,.96+rand());
      if(i%4!==0)spruce(p[0],.25,p[2],2+rand()*4);
    }
    for(const [x,z,y,r] of [[14.6,-25,5.87,2.59],[-17,-21,5.02,2.28],[6,25,4.4,2.43],[-24,6,5.2,2.11]]){
      crag(x,y,z,r,r*1.17);
      for(let i=0;i<4;i++)spruce(x+(rand()-.5)*r,y+.13*r,z+(rand()-.5)*r,r*(.57+rand()*.95));
      waterfall(x-.33,y+.13*r,z+Math.sign(-z)*r*.86,.88,39);
    }
    // Broken ridges encircle the swimmer so the far view closes at 360 degrees.
    for(let l=0;l<3;l++){
      const rough=Array.from({length:336},()=>rand()-.5);
      grid(38,672,19,(u,w,i,j)=>{
        const a=u*TAU,profile=1+.17*sin(a*7+3*l)+.12*cos(a*13+l)+.086*sin(a*35-l)+.046*cos(a*83)+.155*rough[(i>>1)%336];
        const h=5.7+l*7.16;
        return orbit(a,39+28*l+w*(16+l*4)+2.8*cos(a*19),-1.18+h*(w*profile+.054*(rand()-.5))-.31*sin(a*113+w*2.2));
      });
    }
  }
  function palm(x,z,h){
    const tilt=rand()-.5;
    grid(44,8,12,(u,t)=>[x+tilt*t*t+.115*cos(TAU*u),.17+t*h,z+.115*sin(TAU*u)]);
    for(let j=0;j<16;j++){
      const a=j*2.399,span=h*(.29+.23*rand()),arch=.58+rand()*.66;
      function leaf(t,d){return [x+tilt+span*t*cos(a)+sin(a)*d,h+.11+span*(arch*t-1.13*t*t)-abs(d)*.76,z+span*t*sin(a)-cos(a)*d];}
      grid(44,1,9,(u,t)=>leaf(t,(u-.5)*.044));
      for(let k=0;k<14;k++)for(const s of [-1,1]){
        const t=.12+k/16;
        grid(45,1,2,(u,w)=>leaf(t+u*(1-w)*.074+w*.14,s*span*.18*w*sin(t*PI)));
      }
    }
  }
  function canyon(){
    pool();
    for(const side of [-1,1]){
      for(let j=0;j<4;j++){
        block(41,side*(5.81+j*.61),.15+j*.212,0,1.12,.27,40.1);
        block(33,side*(5.255+j*.61),.226+j*.212,0,.036,.028,40.1);
      }
      for(let j=0;j<13;j++){
        const z=-19+j*3.17;
        block(44,side*6.2,.55,z,.26,.44,.26);
        block(33,side*6.2,.799,z,.168,.217,.168);
        block(44,side*6.2,.929,z,.26,.062,.26);
      }
      for(let j=0;j<7;j++){
        const z=-22+j*7.45+rand()*2;
        palm(side*(7.4+.65*rand()),z,3.7+rand()*3.14);
      }
      for(let j=0;j<2;j++){
        grid(40,188,46,(u,t)=>{
          const z=(u-.5)*124;
          const h=11.6+6.22*sin(z*.147+side)+4.2*cos(z*.276)+4.6*j+1.2*sin(z*1.477);
          const y=t*h-1.14;
          const bend=sin(z*.314+side+y*.22)+.61*cos(z*.67-y*.45)+.22*sin(z*1.83+y);
          const x=10.3+4.38*j+2.21*bend+.47*sin(.33*z+.96*y)+.16*rand();
          return [side*x,y+.12*rand(),z];
        });
      }
      // Split sandstone pylons and a limestone arch frame each end.
      for(const t of [-1,1]){
        for(let j=0;j<3;j++){
          const x=side*(4.76+.66*j);
          block(41,x,2.01,22.55*t,1.16,4.04,1.47);
          block(42,x,3.931,22.55*t,1.39,.25,1.64);
          block(42,x,.28,22.55*t,1.38,.47,1.62);
        }
        block(33,side*4.156,2.03,22.55*t,.048,3.92,1.47);
      }
      const start=kind.length,z=side*22.55;
      arch(41,z,4.166,2.47,1.44);
      arch(42,z,4.154,.267,1.604);
      arch(33,z,4.127,.047,1.564);
      arch(42,z,5.786,.142,1.552);
      for(let k=start;k<kind.length;k++)xyz[k*3+1]+=3.93;
      for(let i=0;i<12;i++){
        const x=side*(4.32+rand()*12.7),z=(rand()-.5)*110;
        const h=4+rand()*19,r=2+rand()*5;
        if(abs(z)<25)continue;
        grid(40,30,18,(u,t)=>[x+cos(u*TAU)*r*(1-.32*t+.06*sin(t*13)),h*t-1,z+sin(u*TAU)*r]);
      }
    }
    for(const z of [-20.87,20.87])for(const side of [-1,1]){
      block(42,side*3.62,1.21,z,.22,2.25,.25);
      block(33,side*3.62,2.53,z,.212,.51,.21);
    }
    for(let j=0;j<3;j++){
      const x=(j-1)*3.05;
      block(41,x,1.22,25,3.1,2.54,2.5);
      block(42,x,2.495,25,3.2,.21,2.67);
      waterfall(x,2.57,23.61,1.5,43);
    }
  }
  if(v.id==='station')station();
  if(v.id==='aurora')aurora();
  if(v.id==='canyon')canyon();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('bakeUV',new T.Float32BufferAttribute(new Float32Array(kind.length*2),2));
  geo.setAttribute('kind',new T.Float32BufferAttribute(kind,1));
  geo.setIndex(index);geo.computeVertexNormals();
  return geo;
}
module.exports={landscape,R};
