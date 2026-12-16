'use strict';
// All measurements in metres. Generate repeated architecture from sections so
// each arch, spruce and layer of rock costs only its parameters in the package.
const {sin,cos,PI,abs,pow}=Math,TAU=2*PI,R=100/TAU;
const {palm}=require('./palm.js');
const {charts}=require('./lightmap.js');
const {spruceTree,lakeshoreSteps,waterfront}=require('./lakeshore.js');
const {computeNormalsAsync,runSteps,drain}=require('./world.js');
function* landscapeSteps(T,v,ridges,skipNormals=false){
  const light=charts(v.id);
  const geo=new T.BufferGeometry(),xyz=[],uv=[],kind=[],index=[],paths=[];
  let seed=48547;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  function grid(k,m,n,fn,scaleX=1,scaleY=1){
    const first=kind.length;
    for(let y=0;y<=n;y++)for(let x=0;x<=m;x++){
      const a=first+y*(m+1)+x,u=x/m,w=y/n,pt=fn(u,w,x,y);
      xyz.push(pt[0],pt[1],pt[2]);kind.push(k);uv.push(pt[3]??u*scaleX,pt[4]??w*scaleY);
      if(x&&y)index.push(a-m-2,a-m-1,a,a-m-2,a,a-1);
    }
    light.add(k,xyz,first,m,n);
  }
  function block(k,x,y,z,w,h,d){
    for(const side of [-1,1]){
      grid(k,1,1,(u,t)=>[x+(u-.5)*w,y+(t-.5)*h,z+side*d/2],w,h);
      grid(k,1,1,(u,t)=>[x+side*w/2,y+(t-.5)*h,z+(u-.5)*d],d,h);
      grid(k,1,1,(u,t)=>[x+(u-.5)*w,y+side*h/2,z+(t-.5)*d],w,d);
    }
  }
  function arch(k,z,r,width,d,a=0,b=PI){
    const span=Math.ceil((b-a)*(v.id==='station'?11:22));
    function at(t,s,l){
      const q=a+(b-a)*t,x=(r+width*s)*cos(q);
      return [x,.026+(r+width*s)*sin(q),z+l];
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
  function* station(){
    pool();yield;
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
      yield;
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
      observatory(s);yield;
      // A gasket and a second recessed light rotate around the vault.
      for(let j=-4;j<=4;j++){
        const z=5.4*j;
        const a=s>0?.14:PI-.31;
        arch(30,z,7.99,.12,.8,a,a+.17);
        arch(31,z,7.97,.04,.49,a+.015,a+.146);
        arch(33,z,7.96,.02,.063,a+.022,a+.105);
        if(s>0&&j%2===0)arch(32,z,8.07,.035,.093,PI/2-.13,PI/2+.13);
      }
      yield;
    }
    yield* shoals();
  }
  // A real aperture. The sill, gasket and light have different depths;
  // the sea and the animals behind them remain visible in the reflection.
  function observatory(sign){
    const z=27.34*sign,h=3.41;
    function rim(k,r1,r2,d1,d2,lo=0,hi=TAU){
      grid(k,Math.ceil((hi-lo)*13),1,(u,t)=>{
        const a=lo+(hi-lo)*u,r=r1+(r2-r1)*t;
        return [cos(a)*r,h+sin(a)*r,z-sign*(d1+(d2-d1)*t)];
      });
    }
    grid(52,84,1,(u,t)=>{
      const a=u*TAU,c=cos(a),s=sin(a);
      const max=Math.sqrt(8.57**2-(h*c)**2)-h*s;
      const r=t?Math.min(max,s<0?-(h+.08)/s:max):2.76;
      return [c*r,h+s*r,z];
    });
    for(const [k,r1,r2,d1,d2] of [
      [31,2.69,2.69,-.24,.35],[30,2.69,2.84,.35,.48],
      [53,2.84,3.15,.48,.48],[31,3.15,3.3,.48,0],
      [32,2.68,2.692,.21,.25],[30,3.49,3.56,.015,.1]
    ])rim(k,r1,r2,d1,d2);
    for(let j=0;j<16;j++){
      const a=j*PI/8;
      rim(33,3.19,3.24,.404,.24,a+.12,a+.255);
    }
    for(let i=0;i<2;i++){
      const s=i?1:-1;
      block(30,s*4.73,2.61,z-.08*sign,.76,5.22,.3);
      block(31,s*4.73,2.41,z-.29*sign,.62,4.52,.16);
      for(let j=0;j<4;j++)block(32,s*4.73,1.11+j*.81,z-.39*sign,.074,.61,.044);
    }
  }
  // In the room batch, bakeUV stores the path origin, uv stores height
  // and signed speed. The small fish have a keel so they also read from below.
  function* shoals(){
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
      yield;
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
    for(const side of [-1,1]){
      animal(54,side*1.87,4.31,side*33.8,side*.235,2.49,ray);
      for(let i=0;i<52;i++){
        const f=rand()-.5;
        animal(55,4.75*f+side,1.28+rand()*2.12+f,side*(32.+rand()*5),.81+.12*rand(),.32+rand()*.39,fish);
      }
      yield;
    }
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
    const width=h*(.32+.21*(.5+.5*sin(x*13+z)));
    if(!distant)return spruceTree(grid,x,y,z,h,width,yaw);
    if(waterfront(x,y+.68,z)<y+.68)return;
    for(let j=0;j<2;j++){
      const a=yaw+j*PI/2;
      grid(type,1,1,(u,t)=>[x+width*(u-.5)*cos(a)+.034*h*(1-t)*cos(yaw),y+h*(1-t),z+width*(u-.5)*sin(a)]);
    }
  }
  function crag(x,y,z,r,h,stone=36,spans=16){
    const offset=rand()*43;
    const profile=[.08,.53,.89,1,.88,.51,0],heights=[-1,-.64,-.29,-.05,.145,.26,.29];
    // The lower half of a canyon rock is behind the last stair.
    const buried=stone===49?2:0;
    grid(stone,spans,6-buried,(u,w,i,j)=>{
      j+=buried;
      const a=u*TAU,dx=cos(a),dz=sin(a);
      const f=field(dx*2.55+offset,dz*2.55+j*.28);
      const s=field(dx*5+offset,dz*5+j*.74);
      const q=r*profile[j]*(1+.285*f+.12*s);
      return [x+dx*q,y+h*(heights[j]+(.086*f+.04*s)*profile[j]),z+dz*q*.84];
    });
  }
  function waterfall(x){
    // Free fall leaves the upper lip with horizontal velocity, lands
    // inside the catch basin, then spills over its lower sill.
    for(let i=0;i<13;i++){
      const x0=x+(i-6)*.126+.07*(rand()-.5),width=.128+rand()*.062;
      const travel=.376+.26*rand();
      grid(43,2,7,(u,t)=>{
        const spread=width*(u-.5)*(.99-.36*t+.19*t*t);
        return [x0+spread+t*.067*sin(3.7*i),2.565-2.012*t*t,23.323-travel*t-.025*sin(u*PI)];
      });
    }
    grid(65,31,3,(u,v)=>{
      const height=.51+sin(v*PI)*(.089+.094*rand());
      return [x+2.214*(u-.5),height,23.13-v*.448];
    });
    for(let side of [-1,1]){
      grid(43,9,5,(u,t)=>[x+side*.61+.78*(u-.5)*(1+.13*t),.598-.593*t*t,22.607-.281*t-.015*sin(u*12)]);
    }
  }
  function* aurora(){
    const orbit=(a,r,y)=>[r*cos(a),y,-r*sin(a)];
    // One continuous lake bed. The swimmer still follows the 100 m orbit.
    grid(37,56,1,(u,t)=>orbit(u*TAU,75*t,-1.65));
    function bank(a,t){
      const r=t*(10.74+.54*sin(5*a)+.39*cos(9*a)+.19*sin(21*a));
      const x=r*cos(a),z=-r*sin(a);
      return [x,.12+(1-t*t)*1.54+.34*field(x*.58,z*.58)-.58*pow(t,9),z];
    }
    grid(36,128,12,(u,t)=>bank(u*TAU,t*1.18));yield;
    for(let i=0;i<64;i++){
      const a=TAU*(i+rand()*.62)/64;
      const [x,,z]=bank(a,.89+rand()*.132);
      crag(x,-.073,z,.38+rand()*.99,.47+rand()*1.66,36,10);
      if((i&7)===7)yield;
    }
    for(let i=0;i<62;i++){
      const a=rand()*TAU,t=.12+.71*rand();
      const [x,y,z]=bank(a,t);
      spruce(x,y-.49,z,(1.51+rand()*4.9)*(1.25-.63*t));
      if((i&3)===3)yield;
    }
    // An irregular treeline bridges the open water and the glacial cirque.
    function foothill(a,t){
      const r=34+31*t+3*sin(a*7)+2.4*cos(a*11);
      const x=cos(a)*r,z=-sin(a)*r;
      const ridge=field(x*.117,z*.117)+.38*field(x*.39,z*.39)+.16*field(x*1.03,z*1.03);
      return [x,-1.1+t*(7+3.9*sin(5*a)+2.2*sin(13*a))+ridge*(1+3.8*t),z];
    }
    grid(48,288,12,(u,t)=>{
      const [x,y,z]=foothill(u*TAU,t);
      return [x,waterfront(x,y,z),z];
    });yield;
    for(let i=0;i<1150;i++){
      const a=TAU*rand(),t=.11+rand()*.62;
      if(sin(11*a)+sin(29*a)>=-.69){
        const [x,y,z]=foothill(a,t);
        if(y>=-.18&&y<=5.6)spruce(x,y-.68,z,1.12+rand()*2.98,true);
      }
      if((i&63)===63)yield;
    }
    yield* lakeshoreSteps(grid,rand,orbit,R);
    // The high resolution snow, crags and shadows were already projected
    // in art/alpine.cjs. Preserve the outline and two parallax planes.
    const {columns,radii,rows,gutter,levels}=require('./ridge.js');
    if(!ridges||ridges.length!==columns*radii.length)throw Error('环湖山脊数据不完整');
    for(const [layer,r] of radii.entries()){
      const start=kind.length;
      grid(38,columns,1,(u,t,i)=>orbit(TAU*u,r,t*ridges[layer*columns+i%columns]/levels-1));
      for(let i=start;i<kind.length;i++){
        const j=2*i+1;
        uv[j]=(layer*rows+gutter+.5+(rows-1-2*gutter)*uv[j])/(radii.length*rows);
      }
      yield;
    }
  }
  function datePalm(x,z,h){
    // Keep this course's established distribution, including the random
    // sequence that places the stone shelves and agaves after each row.
    const lean=(rand()-.5)*1.87;
    const fronds=Array.from({length:16},()=>({span:h*(.24+.24*rand()),arch:.48+rand()*.86}));
    palm(grid,[x,.17,z],h,0,Math.round(x*855+z*318),{lean,fronds});
  }
  function* canyon(){
    pool();yield;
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
      yield;
      for(let j=0;j<7;j++){
        const z=-22+j*7.45+rand()*3.7;
        datePalm(side*(7.4+1.05*rand()),z,3.12+rand()*4.39);
        yield;
      }
      // Agave clumps between the boulders and the last step.
      for(let j=0;j<57;j++){
        const x=side*(7.64+rand()*1.12),z=rand()*46-23,h=.24+.74*rand();
        for(let leaf=0;leaf<12;leaf++){
          const a=leaf*2.4,span=h*(.24+rand()*.73),tip=.28+rand()*.94;
          grid(46,2,4,(u,w)=>{
            const rib=.153*h*(u-.5)*(1-w*w)*(.78+.36*sin(w*PI));
            return [x+span*w*sin(a)+rib*cos(a),.794+h*w*(tip+.46-.46*w)+.59*abs(rib),z+span*w*cos(a)-rib*sin(a)];
          });
        }
        if((j&3)===3)yield;
      }
      // Three benches of wind-eroded sandstone. Sample the same geology on
      // the top lip and the face. A weathered shoulder turns away into the cap.
      for(let j=0;j<3;j++){
        grid(40,[142,68,48][j],[19,10,7][j],(u,t)=>{
          const z=(u-.5)*[87,103,125][j];
          const spur=field(z*.116,side*5+j);
          const heel=field(z*.38,side*18+j);
          const mesa=field(z*.062+1.9*j,side*21);
          const h=9+j*6.15+4.8*mesa+3.32*spur+1.41*heel+.57*field(z*1.5,side);
          const y=t*h-.96;
          const tail=Math.max(0,abs(2*u-1)-.76)/.24;
          const bed=y+.29*sin(z*.31)+.2*sin(.44*y+.17*z);
          const shelf=.43*Math.tanh(3.1*sin(bed*1.24+.24*heel))+.17*sin(4.1*bed);
          const crack=.89*abs(field(z*.63+side,bed*.093))+.31*field(z*1.46,bed*.51);
          const setback=2.41*Math.pow(t,8)+2.31*Math.pow(t,34);
          const x=11.7+7.1*j+2.45*spur+1.54*heel+.62*mesa+shelf+crack+setback;
          return [side*(Math.max(8.38+.15*heel,x)+6*tail*tail),y-t*h*tail**4,z+.31*field(z*.6,y*.55)];
        });
        yield;
      }
      for(let i=0;i<61;i++){
        const z=(rand()-.5)*58;
        const x=8.54+rand()*2,r=.76+rand()*1.4,h=.62+rand()*3.6;
        // Leave the lit risers clear. Sink the base behind the last ledge.
        crag(side*Math.max(x,7.42+1.12*r),.62,z,r,h,49,9);
        if((i&7)===7)yield;
      }
      // Split sandstone pylons and a limestone arch frame each end.
      for(const t of [-1,1]){
        for(let j=0;j<3;j++){
          const x=side*(4.49+.66*j);
          block(41,x,2.01,22.55*t,.659,4.04,1.47);
          block(42,x,3.931,22.55*t,.659,.25,1.64);
          block(42,x,.28,22.55*t,.659,.47,1.62);
        }
        block(42,side*4.135,2.03,22.55*t,.064,3.92,1.49);
        block(33,side*4.095,2.03,21.86*t,.024,3.92,.047);
        block(63,side*4.61,2.06,21.741*t,.31,3.38,.19);
        for(const y of [.49,3.57])block(42,side*5.17,y,22.55*t,2.17,.138,1.81);
      }
      const start=kind.length,z=side*22.55;
      arch(41,z,4.166,2.47,1.44);
      arch(42,z,4.154,.267,1.604);
      arch(33,z-.69*side,4.094,.074,.051);
      arch(63,z-.76*side,4.51,.8,.134);
      arch(42,z-.73*side,5.36,.144,.19);
      arch(42,z,5.786,.142,1.552);
      for(let k=start;k<kind.length;k++)xyz[k*3+1]+=3.93;
      block(42,0,9.32,z,.91,2.59,1.89);
      grid(64,40,5,(u,v,i,j)=>{
        const r=[0,.31,.37,.45,.56,.61][j],front=[1.32,1.24,1.2,1.23,1.16,.91][j];
        return [cos(u*TAU)*r,9.198+sin(u*TAU)*r,z-side*front];
      });
      yield;
      for(let i=0;i<14;i++){
        const x=side*(8.55+rand()*15),z=(i%2?-1:1)*(31+rand()*35);
        const h=3+rand()*19,r=1.5+rand()*4;
        grid(40,12,8,(u,t)=>{
          const dx=cos(u*TAU),dz=sin(u*TAU),y=t*h;
          const joints=field(2.43*dx+z,2.43*dz+y*.06);
          const q=r*(1.22-.32*t-.73*pow(t,24)+.186*joints+.054*sin(y*2+.5*dx));
          return [x+dx*q,y-1+joints*.84,z+dz*q];
        });
        if((i&3)===3)yield;
      }
    }
    // Distant mesas enclose the vista through the two stone arches.
    for(const end of [-1,1])for(let j=0;j<3;j++){
      grid(47,110,1,(u,t)=>{
        const x=(u-.5)*100;
        const ridge=1.1+field(.055*x,41*end+j)+.46*field(.18*x,7*j)+.19*field(x*.93,j);
        const y=t*(2.8+j*4.33+(2.1+j)*ridge)-1.91;
        return [x,y,end*(48+23*j+4*t+3.7*field(x*.13,1.5*t))];
      });
    }
    yield;
    for(const z of [-20.87,20.87])for(const side of [-1,1]){
      block(42,side*3.62,1.21,z,.22,2.25,.25);
      block(33,side*3.62,2.53,z,.212,.51,.21);
    }
    for(let j=0;j<3;j++){
      const x=(j-1)*3.05;
      block(41,x,1.22,25,3.049,2.54,2.5);
      block(42,x,2.495,25,3.049,.21,2.67);
      block(63,x,2.58,23.596,1.87,.148,.54);
      block(41,x,.23,23.3,2.59,.53,1.39);
      block(42,x,.524,23.3,2.72,.108,1.41);
      waterfall(x);
      yield;
    }
  }
  if(v.id==='station')yield* station();
  if(v.id==='aurora')yield* aurora();
  if(v.id==='canyon')yield* canyon();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  yield;
  const bake=new Float32Array(kind.length*2);
  light.write(bake);
  for(const [i,x,z] of paths){bake[2*i]=x;bake[2*i+1]=z;}
  geo.setAttribute('bakeUV',new T.Float32BufferAttribute(bake,2));
  geo.setAttribute('kind',new T.BufferAttribute(Uint8Array.from(kind),1));
  geo.setIndex(index);
  if(!skipNormals)geo.computeVertexNormals();
  return geo;
}
function landscape(T,v,ridges){return drain(landscapeSteps(T,v,ridges,false));}
async function landscapeAsync(T,v,ridges,cancelled=()=>false){
  const geo=await runSteps(landscapeSteps(T,v,ridges,true),cancelled);
  if(!geo)return null;
  if(!await computeNormalsAsync(T,geo,cancelled)){geo.dispose();return null;}
  return geo;
}
module.exports={landscape,landscapeAsync,R};
