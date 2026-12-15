'use strict';
// 原创腕饰的几何母版。node art/atelier.cjs <id> ... 在 out/atelier/ 生成 glb、同名材质表贴图与棚拍输入。
// 环绕 Z 轴，表盘朝 +X，长度按 mm。通过 art/gear.cjs 与扫描手配准。
// 在 out/atelier 运行 h5-blender --input raw --input gear.py --input gear.json --output out -- -b --factory-startup -P gear.py -- crafted <id> ...
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {sin,cos,PI,hypot}=Math,TAU=2*PI;
const norm=a=>{const n=hypot(...a)||1;return a.map(v=>v/n);};
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const around=(a,r,z,side=0)=>[r*cos(a)-side*sin(a),r*sin(a)+side*cos(a),z];
// Atlas swatches carry one of four material classes. No image source is needed for these pieces.
const rubber=0,metal=1,glass=2,lume=3;
const finishes=[
  {metal:0,rough:.49,coat:.05,glow:0},
  {metal:1,rough:.205,coat:.1,glow:0},
  {metal:0,rough:.145,coat:.95,glow:0},
  {metal:.13,rough:.23,coat:.6,glow:.42}
].map(p=>({tint:[1,1,1],...p}));

function workshop(){
  const pos=[],normal=[],uv=[],idx=[],palette=[];
  let wrapVertices=0;
  function swatch(color,kind){
    let i=palette.findIndex(p=>p.color===color&&p.kind===kind);
    if(i<0)i=palette.push({color,kind})-1;
    if(i>=16)throw Error('材质表超过 16 色');
    return i;
  }
  function vertex(p,n,c){
    pos.push(...p);normal.push(...n);
    uv.push(((c%4)+.5)/4,(Math.floor(c/4)+.5)/4);
  }
  // Periodic surfaces share their seam. Profile boundaries get separate normals for sharp bevels.
  function grid(c,n,m,point,wrap=true){
    const off=pos.length/3,cols=wrap?n:n+1;
    for(let j=0;j<=m;j++)for(let i=0;i<cols;i++){
      const u=i/n,v=j/m,h=.00005,du=sub(point(u+h,v),point(u-h,v)),
        dv=sub(point(u,Math.min(1,v+h)),point(u,Math.max(0,v-h)));
      let normal=norm(cross(du,dv));
      if(hypot(...normal)<.5){
        const lat=v===0?h:1-h;
        normal=norm(cross(sub(point(u+h,lat),point(u-h,lat)),dv));
      }
      vertex(point(u,v),normal,c);
      if(j===m||!wrap&&i===n)continue;
      const a=off+j*cols+i,b=off+j*cols+(i+1)%cols;
      idx.push(a,b,a+cols,b,b+cols,a+cols);
    }
  }
  function ring(c,rad,r,z=0,n=60,m=8){
    grid(c,n,m,(u,v)=>around(u*TAU,rad+cos(v*TAU)*r,z+sin(v*TAU)*r));
  }
  function pearl(c,a,rad,z,x,y=x,h=x,n=10,m=6){
    grid(c,n,m,(u,v)=>{
      const q=PI*(v-.5),l=cos(q);
      return around(a,rad+x*l*cos(u*TAU),z+h*sin(q),y*l*sin(u*TAU));
    });
  }
  function tube(c,center,r,n,m=6){
    grid(c,n,m,(u,v)=>{
      const p=center(u),t=norm(sub(center(u+.0001),center(u-.0001)));
      const up=norm(cross([p[0],p[1],0],t)),out=norm(cross(t,up));
      return p.map((x,i)=>x+r*(out[i]*cos(v*TAU)+up[i]*sin(v*TAU)));
    });
  }
  function profile(c,outline,n=48,convert=(a,r,z)=>around(a,r,z)){
    for(let i=1;i<outline.length;i++){
      const [r,z]=outline[i-1],[r1,z1]=outline[i];
      grid(c,n,1,(u,v)=>convert(u*TAU,r+(r1-r)*v,z+(z1-z)*v));
    }
  }
  function beadSet(){
    const silver=swatch('dce6e5',metal),sea=['218f96','62dfd5','95e5ef','ceeee4','4cb0bd'].map(v=>swatch(v,glass));
    const gold=swatch('ecbc6b',metal),glint=swatch('b4fff6',lume);
    ring(silver,32.8,.88,0,56,5);
    for(let i=0;i<24;i++){
      const a=i*TAU/24;
      const special=i%6===0;
      pearl(special?glint:sea[(i*3)%5],a,33.4,0,special?4.55:3.65,3.94,special?4.65:3.6,12,8);
      if(i%3===0)for(const side of [-1,1])pearl(gold,a+side*PI/24,33.1,0,2.85,.91,2.85,10,6);
    }
  }
  // 带倒角的腕带、编绳、装饰面。半径和前臂轴向的间距都以毫米给出。
  function strap(c,width=15,d=3,r=29.5,n=60){
    const w=width/2,b=Math.min(.72,d*.3);
    profile(c,[[r,-w+b],[r+b,-w],[r+d-b,-w],[r+d,-w+b],[r+d,w-b],[r+d-b,w],[r+b,w],[r,w-b],[r,-w+b]],n);
  }
  function braid(colors,z=0,loops=15,rad=32){
    colors.forEach((c,i)=>tube(c,u=>{
      const a=TAU*u,f=loops*a+TAU*i/colors.length;
      return around(a,rad+1.17*cos(f),z+1.18*sin(f));
    },1.08,loops*9,6));
  }
  function coral(){
    const red=swatch('ef3828',rubber),light=swatch('ff5b3b',rubber),dark=swatch('c52115',rubber);
    const gold=swatch('ffba50',metal),brass=swatch('b27927',metal);
    // Four strands cross over and under in opposite directions, leaving a round silhouette.
    ring(dark,32,1.51,0,72,8);
    for(const s of [-1,1])for(let i=0;i<2;i++){
      tube(i?red:s>0?light:dark,u=>{
        const a=u*TAU,b=s*17*a+i*PI,r=1.36+s*.47*cos(2*b);
        return around(a,32+r*cos(b),r*sin(b));
      },1.25,187,6);
    }
    wrapVertices=pos.length/3;
    pearl(gold,0,35.4,0,5.67,5.67,5.67,32,20);
    for(const side of [-1,1]){
      pearl(brass,.145*side,34,0,3.23,.8,3.23,16,8);
      pearl(gold,.164*side,33.6,0,2.93,.67,2.93,16,8);
    }
  }
  function weave(){
    const navy=swatch('172c3b',rubber),edge=swatch('85a4ae',rubber),silver=swatch('d7d5ca',metal);
    const shadow=swatch('09161f',rubber),rim=swatch('52666b',metal);
    strap(navy,14.4,2.45,29.5,96);
    // Repeat the same woven textile tile around the strap. Each repeat has its own UV seam.
    for(let j=0;j<12;j++){
      const start=pos.length/3;
      grid(navy,8,4,(u,v)=>around(TAU*(j+u)/12,32.02,12.6*(v-.5)),false);
      for(let k=start;k<pos.length/3;k++){
        const q=k-start;uv[k*2]=.025+.95*(q%9)/8;uv[k*2+1]=.54+.42*Math.floor(q/9)/4;
      }
    }
    for(const s of [-1,1]){
      ring(edge,31.47,.71,6.78*s,96,6);
      tube(edge,u=>around(TAU*u,32+.18*cos(122*TAU*u),s*6.3+.34*sin(85*TAU*u)),.36,340,4);
    }
    for(let j=0;j<7;j++){
      const a=-.32-j*.214,disc=(u,r,z)=>around(a,32.25+z,r*sin(u),r*cos(u));
      profile(shadow,[[0,0],[1.3,0]],16,disc);
      profile(rim,[[1.14,0],[1.33,.17],[1.53,-.08]],16,disc);
    }
    // Keeper loop, rounded brushed metal frame and tongue.
    grid(navy,8,6,(u,v)=>around(.335+.155*u,32.1+1.9*sin(PI*v),-8.2*cos(PI*v)),false);
    wrapVertices=pos.length/3;
    tube(silver,u=>{
      const rounded=t=>Math.sign(t)*Math.pow(Math.abs(t),.43);
      return [33.28,6.46*rounded(cos(TAU*u)),8.23*rounded(sin(TAU*u))];
    },1.49,64,10);
    block(silver,34.6,-2,0,10.2,2.05,1.45);
    pearl(silver,-.192,35.1,0,1.33,1.55,1.15,16,8);
  }
  function shell(){
    const hemp=swatch('965340',rubber),linen=swatch('eab979',rubber);
    const pink=swatch('ffaa91',glass),bone=swatch('ffdfb1',glass),gold=swatch('e6b260',metal);
    braid([linen,hemp,linen],0,16);
    for(const a of [-.64,-.48,.48,.64,PI]){
      pearl(gold,a,32,0,3.1,1.1,3.1,10,6);
      if(a!==PI)pearl(bone,a*1.02,32,0,2.8,1.6,2.85,10,6);
    }
    // 波浪边的扇贝，壳面的放射纹同时决定边缘与拱度。
    grid(bone,63,8,(u,v)=>{
      const a=(.5-u)*1.96,flute=.5+.5*cos(u*TAU*9+PI),r=(14.5+1.4*flute)*(v*.98+.02);
      return [33.5+3.4*sin(2.73*v)*(1-a*a)+1.36*flute*v,r*sin(a),6.8-r*cos(a)];
    },false);
    pearl(pink,0,34.7,5.7,2.7,3.2,2.8,16,10);
    for(const s of [-1,1])pearl(gold,.093*s,34.2,5.5,1.4,1.6,1.45);
  }
  function lantern(){
    const red=swatch('95201e',rubber),orange=swatch('f4481b',rubber),gold=swatch('ffc15b',metal);
    const glow=swatch('ff5923',lume),coral=swatch('c02217',glass);
    braid([red,orange,red],-2.1,12);braid([red,orange,red],2.1,12);
    for(const s of [-1,1]){
      for(const a of [.34,.54,.71])pearl(a===.54?coral:gold,a*s,32.7,0,3.5,a===.54?4:1.55,4.9,12,7);
    }
    grid(glow,48,12,(u,v)=>{
      const a=TAU*u,q=PI*(v-.5),l=cos(q)*(1-.065*cos(a*12));
      return [36+5*l*cos(a),7*l*sin(a),9*sin(q)];
    });
    for(const s of [-1,1]){
      pearl(gold,0,36,7.9*s,4.3,4.5,1.46,16,6);
      pearl(red,0,36,9.27*s,2.25,2.45,1.1);
    }
    for(let i=0;i<12;i++){
      const a=i*TAU/12;
      grid(gold,6,9,(u,v)=>{
        const t=(v-.5)*2.19,r=cos(t);
        return [36+4.99*r*cos(a)+.33*cos(TAU*u),7.14*r*sin(a)+.33*sin(TAU*u),9*sin(t)];
      });
    }
  }
  function ember(){
    const ash=swatch('28242c',metal),coal=swatch('331a22',rubber);
    const fire=swatch('ff4b13',lume),gold=swatch('f49752',metal),gem=swatch('af1426',glass);
    strap(coal,10,2.8);
    for(const side of [-1,1]){
      ring(fire,31.68,.93,side*4.6);ring(ash,31.2,1.45,side*6.1);
      tube(gold,u=>around(TAU*u,32.68,side*(2.6+1.7*sin(10*TAU*u))),.54,140,5);
    }
    for(let i=0;i<20;i++){
      const a=i*TAU/20;
      pearl(i%5?ash:gem,a,33,0,2.8,4,3.8,7,4);
      pearl(fire,a,35.54,0,.73,1.5,1.18,7,4);
    }
  }
  // A round cabochon or dial faces +X. Y points to 12 o'clock on a watch.
  const front=(a,r,x)=>[x,r*cos(a),r*sin(a)];
  function dial(c,x,r,h=.5,n=48,fn=front){
    profile(c,[[r,x-h],[r,x],[0,x]],n,fn);
  }
  function bezel(c,x,r,d=1,n=48,fn=front){
    profile(c,[[r-d,x-d],[r+d,x-d],[r+d,x],[r+.7*d,x+.42*d],[r-.7*d,x+.42*d],[r-d,x],[r-d,x-d]],n,fn);
  }
  function block(c,x,y,z,l,w,h,angle=0){
    const axis=[[1,0,0],[0,cos(angle),sin(angle)],[0,-sin(angle),cos(angle)]];
    const size=[h,l,w];
    for(let k=0;k<3;k++)for(const side of [-1,1]){
      const a=(k+1)%3,b=(k+2)%3;
      grid(c,1,1,(u,v)=>[x,y,z].map((p,i)=>p+axis[k][i]*side*size[k]/2+
        axis[a][i]*(u-.5)*size[a]*side+axis[b][i]*(v-.5)*size[b]),false);
    }
  }
  function ticks(c,x,r,n,major=1,l=1.7,w=.75){
    for(let i=0;i<n;i++){
      const a=i*TAU/n,scale=i%major?.55:1;
      block(c,x,(r-l*.5*scale)*cos(a),(r-l*.5*scale)*sin(a),l*scale,w*scale,.39,a);
    }
  }
  function lighthouse(){
    const bronze=swatch('cd8541',metal),gold=swatch('ffcf86',metal),sea=swatch('10425a',glass);
    const white=swatch('ffe7b4',glass),beam=swatch('ffeb8a',lume),red=swatch('b4251c',glass);
    strap(bronze,13,2.45);
    for(const s of [-1,1])ring(gold,31.98,.96,5.54*s);
    for(let i=0;i<24;i++){
      const a=i*TAU/24;if(cos(a)>.91)continue;
      pearl(i%3?sea:gold,a,31.95,0,1.37,2.31,2.32);
    }
    dial(bronze,35,12,4);bezel(gold,35.3,10.74,1.15);dial(sea,35.34,9.96);
    for(let i=0;i<4;i++)block(i%2?red:white,35.83,0,4.1-i*2.4,6.8-i*.8,2.4,.65);
    block(gold,35.82,0,-3.74,6,1,.72);
    block(beam,35.82,0,-5.27,3.2,2.2,.8);
    block(gold,35.95,0,-6.59,4.8,.87,.91);
    for(const side of [-1,1])block(beam,35.73,side*5.1,-5,2.8,.55,.36,.11*side);
    block(white,35.91,0,5.81,9.7,.71,.77);
  }
  function koi(){
    const gold=swatch('efb649',metal),copper=swatch('b34519',metal),pearlWhite=swatch('ffeed1',glass);
    const colors=['a11824','e14c23','ff912c','ffdc81'].map(c=>swatch(c,glass));
    strap(copper,14,1.98);
    for(const s of [-1,1])ring(gold,31.24,1.38,s*6.55);
    // 三排相错的锦鳞，金边压在后一片鳞上。
    for(let j=-1;j<=1;j++)for(let i=0;i<24;i++){
      const a=TAU*(i+(j===0?.5:0))/24;
      const c=(i*7+j+25)%12;
      pearl(c<2?pearlWhite:colors[c%4],a,32.4,j*4.55,2.65,4.32,3.1,8,5);
      pearl(gold,a+.109,32.5,j*4.55,1.29,.71,2.42,7,4);
    }
  }
  function watch(style){
    const dive=style==='dive',lap=style==='lap',reef=style==='reef',compass=style==='compass',regatta=style==='regatta';
    const black=swatch('161b23',rubber),blue=swatch(dive?'114376':'132b45',glass),red=swatch('ff4430',glass);
    const white=swatch('fff8de',glass),cyan=swatch('84f6eb',lume);
    const steel=swatch(regatta?'ffce77':compass?'79859b':'d4d9db',metal),gold=swatch('f3ae47',metal);
    const color=swatch(reef?'f35e32':dive?'105e8a':lap?'212838':'162435',rubber);
    const band=regatta?steel:color;
    const caseColor=lap?black:steel;
    strap(band,19.2,2.9);
    for(const s of [-1,1])ring(regatta?gold:band,32.22,.78,8.27*s,56,5);
    // Links or moulded rubber grip ridges.
    for(let i=1;i<=26;i++){
      const a=i*TAU/27;
      if(cos(a)>.72)continue;
      const span=regatta?.211:.057;
      const stripe=(c,z,w,r)=>{
        grid(c,5,4,(u,v)=>{
          const angle=a+(u-.5)*span;
          return around(angle,r+.68*sin(PI*u)+.27*sin(PI*v),z+(v-.5)*w);
        },false);
      };
      if(regatta){
        stripe(gold,0,6,32.72);
        for(const side of [-1,1])stripe(steel,side*6.12,5.85,32.42);
      }else stripe(band,0,15,32.36);
    }
    wrapVertices=pos.length/3;
    const shape=lap?(a,r,x)=>{
      const scale=(cos(a)**4+sin(a)**4)**(-.25);
      return [x,r*cos(a)*scale*.85,r*sin(a)*scale*1.07];
    }:front;
    const n=48;
    profile(caseColor,[[.1,30.8],[16.35,30.8],[18.15,32.2],[18.15,36.8],[17.6,37.8],[14.8,38],[.1,38]],n,shape);
    bezel(caseColor,38.4,16.75,1.46,n,shape);
    bezel(regatta?gold:blue,38.85,16.34,.86,n,shape);
    // Curved lugs follow the strap instead of floating above it. A single spring
    // pin traverses both lugs, with a contrasting inset cap at each end.
    for(const s of [-1,1]){
      const height=v=>33.7-9.9*v+.79*sin(v*PI);
      for(const k of [-1,1]){
        grid(caseColor,12,7,(u,v)=>{
          const a=TAU*u,S=1/(cos(a)**4+sin(a)**4)**.25;
          const b=1-.21*v*v;
          return [height(v)+S*cos(a)*b*2.63,s*(10.6+10.52*v),k*(11.6-1.29*v)-s*S*sin(a)*b*1.6];
        });
      }
      profile(steel,[[0,-11.95],[1.1,-11.95],[1.3,-11.77],[1.3,11.77],[1.1,11.95],[0,11.95]],14,
        (a,r,z)=>[25.05+r*cos(a),s*19.97+r*sin(a),z]);
    }
    // The rolled crystal rim holds a thin moving highlight on the wrist.
    for(const rad of [15.52,17.66]){
      grid(caseColor,64,6,(u,v)=>shape(u*TAU,rad+.41*cos(TAU*v),39.11+.46*sin(TAU*v)));
    }
    if(regatta||compass){
      for(let i=0;i<64;i++){
        const a=i*TAU/64;
        block(i%2?steel:regatta?gold:blue,39.16,16.71*cos(a),16.71*sin(a),1.14,.48,.32,a);
      }
    }
    // A crown and two inset pushers, aligned across the watch face.
    const crown=(y,r,c,offset=0)=>{
      profile(c,[[.1,17.2],[r*.82,17.2],[r,18.2],[r,20.2],[r*.81,20.65],[0,20.65]],20,
        (a,R,h)=>[34.25+R*cos(a),y-R*sin(a),-h-offset]);
    };
    crown(0,2.83,lap?red:steel,lap?2:0);
    if(reef||lap)for(const side of [-1,1])crown(side*7,2.15,caseColor,lap?1.8:-1.42);
    dial(reef?white:compass?swatch('085663',glass):blue,38.42,15.56,.46,n,shape);
    if(lap){
      const lcd=swatch('96c8cc',glass);
      block(lcd,38.79,0,0,13.4,27,.35);
      for(let j=0;j<4;j++){
        const z=[10.02,4.12,-4.12,-10.02][j];
        const five=j===2;
        for(const s of [-1,1])block(blue,39.14,s*4.12,z,.93,4.58,.36);
        if(five)block(blue,39.14,0,z,.92,4.52,.37);
        for(const row of [-1,1])for(const col of [-1,1]){
          if(five&&row!==col)continue;
          block(blue,39.15,row*2.1,z+col*1.99,3.67,.94,.37);
        }
      }
      for(const side of [-1,1])block(blue,39.14,side*1.55,0,1.39,1.29,.39);
      for(let i=0;i<8;i++)block(i<2?red:cyan,38.92,-9,8.5-2.4*i,1.62,1.5,.31);
      for(let i=0;i<3;i++)block(steel,38.92,9.36,2.2-2.2*i,1.55,1.32,.3);
      return;
    }
    ticks(reef?blue:steel,38.77,14.9,60,5,1.58,.71);
    ticks(reef?blue:regatta?gold:cyan,39.08,14.62,12,1,2.53,1.06);
    if(reef){
      for(const [y,z] of [[1,7],[1,-7],[-6.25,0]]){
        const offset=(a,r,x)=>[x,y+r*cos(a),z+r*sin(a)];
        dial(blue,38.78,3.77,.36,25,offset);
        bezel(steel,38.9,3.44,.32,24,offset);
        for(let i=0;i<8;i++){
          const a=i*TAU/8;
          block(steel,39.02,y+2.62*cos(a),z+2.62*sin(a),.67,.22,.14,a);
        }
        block(red,39.18,y+.43,z-.27,3.8,.47,.32,y*.4+z*.47);
      }
    }
    const fin=(c,x,a,b,d)=>{
      const i=pos.length/3;
      for(const [y,z] of [a,b,d])vertex([x,y,z],[1,0,0],c);
      idx.push(i,i+1,i+2);
    };
    if(compass){
      for(let j=0;j<8;j++){
        const a=j*PI/4,t=j%2===0?12.6:7.53;
        const point=(r,q)=>[r*cos(a)-q*sin(a),r*sin(a)+q*cos(a)];
        fin(j===0?red:cyan,39,point(0,0),point(t,0),point(1.3,2.8));
        fin(j===0?gold:steel,39,point(0,0),point(1.3,-2.8),point(t,0));
      }
    }else{
      if(regatta){
        fin(white,38.95,[4.4,1.35],[-4.32,7.27],[-4.32,1.35]);
        fin(gold,38.95,[6,.5],[-4.32,.5],[-4.32,-4.9]);
        block(gold,39,-5.7,.82,1.38,14,.37);
      }
      if(dive){
        for(let j=0;j<60;j++){
          const a=j*TAU/60;
          block(j<15?swatch('ffd148',lume):white,39.4,16.37*cos(a),16.37*sin(a),j%5?.62:1.66,.51,.32,a);
        }
        for(const s of [-1,1])block(cyan,39,5.4*s,0,.42,5.39,.38);
      }
      const hand=(c,a,reach,x,width,tail)=>{
        const r=(reach-tail)/2;
        block(c,x,r*cos(a),r*sin(a),reach+tail,width,.46,a);
      };
      hand(reef?blue:steel,.97,8.25,39.38,1.64,1.5);
      hand(reef?blue:white,-1.13,11.63,39.91,1.14,1);
      hand(red,2.52,12.76,40.29,.48,3.16);
    }
    dial(gold,40.68,1.42,1.87,16);
  }
  function finish(){
    // Collapse the duplicate triangles at poles of spheres and solid disks.
    const triangles=[];
    for(let t=0;t<idx.length;t+=3){
      const [a,b,c]=idx.slice(t,t+3).map(i=>pos.slice(3*i,3*i+3));
      if(hypot(...cross(sub(b,a),sub(c,a)))>1e-7)triangles.push(idx[t],idx[t+1],idx[t+2]);
    }
    const g={pos:Float32Array.from(pos,v=>v*.001),normal:Float32Array.from(normal),uv:Float32Array.from(uv),idx:Uint16Array.from(triangles)};
    if(pos.length/3>65535||!pos.every(Number.isFinite)||!normal.every(Number.isFinite))throw Error('invalid geometry');
    return {g,palette,wrapVertices};
  }
  return {coral,weave,beadSet,shell,lantern,ember,lighthouse,koi,watch,finish};
}
const timepiece=style=>['watch',w=>w.watch(style),{edge:-14,gap:.7,keep:22,blend:12}];
const designs={
  coral_cord:['band',w=>w.coral(),{edge:-30,gap:.88,keep:13,blend:7}],
  deep_weave:['band',w=>w.weave(),{edge:-26,gap:.85,keep:16,blend:8}],
  dive_basic:timepiece('dive'),lap_timer:timepiece('lap'),reef_chrono:timepiece('reef'),
  aurora_compass:timepiece('compass'),dawn_regatta:timepiece('regatta'),
  sea_glass:['band',w=>w.beadSet()],shell_braid:['band',w=>w.shell()],
  lantern_cord:['band',w=>w.lantern()],ember_thread:['band',w=>w.ember()],
  lighthouse:['band',w=>w.lighthouse(),{edge:-27,gap:.95,keep:21,blend:12}],koi_scale:['band',w=>w.koi()]
};
function glb({pos,normal,uv,idx}){
  const bufferViews=[],accessors=[],parts=[];
  let offset=0;
  for(const [a,type,n] of [[pos,'VEC3',3],[normal,'VEC3',3],[uv,'VEC2',2],[idx,'SCALAR',1]]){
    const data=Buffer.from(a.buffer),i=bufferViews.length;
    bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length,target:a===idx?34963:34962});
    const info={bufferView:i,componentType:a===idx?5123:5126,count:a.length/n,type};
    if(a===pos){
      const values=[0,1,2].map(k=>a.filter((_,i)=>i%3===k));
      info.min=values.map(list=>Math.min(...list));info.max=values.map(list=>Math.max(...list));
    }
    accessors.push(info);
    const pad=(4-data.length%4)%4;
    parts.push(data,Buffer.alloc(pad));offset+=data.length+pad;
  }
  const json=Buffer.from(JSON.stringify({asset:{version:'2.0',generator:'Poolside Club Atelier'},scene:0,
    scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2},indices:3}]}],
    buffers:[{byteLength:offset}],bufferViews,accessors}));
  const payload=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]),bin=Buffer.concat(parts);
  const head=Buffer.alloc(20),data=Buffer.alloc(8);
  head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(28+payload.length+bin.length,8);
  head.writeUInt32LE(payload.length,12);head.write('JSON',16);
  data.writeUInt32LE(bin.length);data.write('BIN\0',4);
  return Buffer.concat([head,payload,data,bin]);
}
function atlas(palette,size){
  const p=Buffer.alloc(size*size*4);
  for(let i=0;i<size*size;i++){
    const x=i%size,y=Math.floor(i/size);
    if(size===256&&y>=128){
      const u=TAU*(x-6)*16/244,v=TAU*y/7;
      const f=Math.round(12*cos(u+.52*sin(v))+10*sin(v)*cos(u*.5)+3*sin(v*2));
      p.set([31+f,50+f,64+f,255],i*4);continue;
    }
    const {color,kind}=palette[Math.floor(y*4/size)*4+Math.floor(x*4/size)]||palette[0];
    p.writeUInt32BE(parseInt(color,16)*256+255-80*kind,i*4);
  }
  return Buffer.concat([Buffer.from('P7\nWIDTH '+size+'\nHEIGHT '+size+'\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n'),p]);
}
function author(ids,dir){
  const raw=path.join(dir,'raw'),filename=path.join(dir,'gear.json');
  const spec=fs.existsSync(filename)?JSON.parse(fs.readFileSync(filename)):{};
  fs.mkdirSync(raw,{recursive:true});fs.copyFileSync(path.join(__dirname,'gear.py'),path.join(dir,'gear.py'));
  for(const name of ids){
    const [slot,make,fit]=designs[name],w=workshop();make(w);
    const {g,palette,wrapVertices}=w.finish();
    const count=g.idx.length/3;
    console.log(name,g.pos.length/3,'vertices',count,'tris',palette.length,'pigments');
    const texture=name==='deep_weave'?256:64;
    spec[name]={slot,tris:Math.ceil(count/100)*100,texture,palette,alloy:finishes,fit:wrapVertices?{...fit,wrapVertices}:fit||{edge:-27,gap:.9}};
    fs.writeFileSync(path.join(raw,name+'.glb'),glb(g));
    const pam=path.join(dir,name+'.'+process.pid+'.pam');
    fs.writeFileSync(pam,atlas(palette,texture));
    try{execFileSync('cwebp',['-quiet','-exact','-lossless',pam,'-o',path.join(raw,name+'.webp')]);}
    finally{fs.rmSync(pam,{force:true});}
  }
  fs.writeFileSync(filename,JSON.stringify(spec,null,2)+'\n');
}
if(require.main===module)author(process.argv.length>2?process.argv.slice(2):Object.keys(designs),'out/atelier');
