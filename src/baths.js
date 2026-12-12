'use strict';
const {gate}=require('./turn.js');
const {sin,cos,PI}=Math;

// Each body and its fins share a bending centreline. Local +z runs towards
// the tail. All the fish travel in pool space and use the room depth buffer.
function makeShoal(T,add){
  const g=new T.BufferGeometry();
  const verts=[],uv=[],parts=[],idx=[],spans=[];
  function grid(w,h,part,point){
    for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
      const j=parts.length;
      verts.push(...point(x/w,y/h));uv.push(x/w,y/h);parts.push(part);
      if(x&&y)idx.push(j-w-2,j-w-1,j,j-w-2,j,j-1);
    }
  }
  const shape=t=>Math.pow(Math.max(.000001,sin(t*PI)),.58)*(1.25-.9*t)+.092*t;
  grid(30,18,25,(t,a)=>{
    const r=shape(t);
    return [.119*sin(a*2*PI)*r,.165*cos(a*2*PI)*r+.024*sin(t*PI),t-.43];
  });
  // Paired gauzy lobes, trailing filaments, dorsal sail and pectorals.
  for(const sign of [-1,1]){
    grid(11,10,26,(t,v)=>[.056*sign*t*sin(v*PI),sign*(.024*v+t*(.024+.207*v)),.52+t*(.27+.32*v+.054*sin(PI*v))]);
    grid(9,7,26,(t,v)=>[sign*(.08+t*(.117+.068*v)),.006-.057*v-.086*t,-.20+.135*v+t*(.109+.156*v)]);
    grid(6,5,26,(t,v)=>[sign*(.035+.08*t),-.076-.045*v-.082*t,.095+.106*v+.16*t]);
    grid(12,9,27,(a,b)=>[sign*(.086+.016*cos(a*PI*2)*sin(b*PI)),.047+.017*cos(b*PI),-.252+.018*sin(a*PI*2)*sin(b*PI)]);
  }
  grid(12,6,26,(t,v)=>[0,.126*shape(.29+.55*v)+t*(.048+.088*sin((v+.23)*PI)),-.14+.55*v+t*.157]);
  const num=parts.length,indices=idx.slice(),base=verts.slice(),template=uv.slice(),kinds=parts.slice();
  for(let i=0;i<12;i++){
    if(i){
      uv.push(...template);parts.push(...kinds);
      for(const j of indices)idx.push(j+i*num);
    }
    spans.push([i%2?1:-1,.31+.09*cos(i*4),i*.248]);
  }
  const pos=new T.Float32BufferAttribute(new Float32Array(num*3*spans.length),3);
  g.setAttribute('position',pos);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('bakeUV',new T.Float32BufferAttribute(new Float32Array(parts.length*2),2));
  g.setAttribute('kind',new T.Float32BufferAttribute(parts,1));
  g.setIndex(idx);
  const school=add(g);
  school.visible=false;school.frustumCulled=false;
  function route(i,t,state,path){
    const h=path.heading,side=spans[i][0];
    const up=gate(0,.98,t),out=gate(1.16,3.67,t);
    const spread=(.19+.11*(i%3))*(1-.48*up)+(.8+.34*(i%4))*out;
    const ahead=2.28+.27*(i%4)+.21*i;
    const progress=(path.z-state.z)*h;
    const forward=ahead+.32*t+(.24*sin(2.2*t+i)+.18*t)*up;
    const reach=progress+(1.18+.19*(i%3))+.12*sin(3*t+i);
    const z=forward+(reach-forward)*gate(.52,1.61,t)*(1-gate(2.13,3.71,t));
    const x=side*spread+.246*sin(i*.67+t*1.95)*up+side*.35*Math.max(0,t-2.57);
    const y=-1.47+up*(1.01+.125*sin(2.26*t+i*2.05)-.054*(i%4))-.72*gate(3.21,4.36,t);
    return [h*x,y,path.z-h*z];
  }
  return s=>{
    school.visible=!!(s.baths&&s.shoal);
    if(!school.visible)return;
    const age=s.time-s.fishAt,h=s.shoal.heading;
    for(let i=0;i<spans.length;i++){
      const [side,size,delay]=spans[i];
      const t=age-delay;
      const p=route(i,t,s,s.shoal),b=route(i,t+.035,s,s.shoal);
      const stretch=size*gate(-.05,.42,t)*(1-gate(3.65,4.23,t));
      const yaw=Math.atan2((b[0]-p[0])*h,.034+(p[2]-b[2])*h);
      const pitch=Math.atan2(b[1]-p[1],.046);
      const C=cos(yaw)*h,S=sin(yaw)*h,R=cos(pitch),Q=sin(pitch);
      const phase=t*13.1+i*3.7;
      for(let j=0;j<num;j++){
        const z=base[3*j+2],tail=Math.max(0,z+.135);
        const x=base[3*j]+(.022+tail*tail*.193)*sin(phase-5.24*z);
        const y=base[3*j+1]+.037*tail*sin(phase*.78-z*5.);
        const f=z*R+y*Q;
        pos.setXYZ(i*num+j,p[0]+(x*C-f*S)*stretch,p[1]+(y*R-z*Q)*stretch,p[2]+(x*S+f*C)*stretch);
      }
    }
    pos.needsUpdate=true;
    g.computeVertexNormals();
  };
}

// Direct beams through six bays along the right wall, projected onto water
// and stone. Static diffuse illumination comes from the Cycles atlas.
const windows=`
float eastWindow(vec3 p){
  float dx=13.65-p.x;
  float z=p.z-.143*dx;
  float y=p.y+.218*dx;
  float gap=abs(mod(z-1.,7.)-3.5);
  float mullion=abs(fract((z-21.5)/1.15+.5)-.5);
  return smoothstep(2.08,2.33,y)*(1.-smoothstep(7.21,7.56,y))
    *smoothstep(.84,1.09,gap)*smoothstep(.012,.12,mullion)
    *(1.-smoothstep(20.3,21.4,abs(z-.5)));
}
`;
const mosaic=`
uniform vec3 fishCue;
vec3 tesserae(vec3 p,vec3 N,float seed,float seam){
  vec2 q=vec2(p.x,abs(N.y)>.95?p.z:p.y);
  q=(floor(q/.042)+.5)*.042;
  float x=abs(q.x);
  float z=mod(q.y+1.75,3.5)-1.75;
  float blue=abs(x-1.34);
  vec3 stone=mix(vec3(.253,.541,.615),vec3(.87,.889,.72),.38*seed+.48);
  vec3 cobalt=vec3(.011,.064,.139)*(.74+.53*seed);
  vec3 gold=vec3(1.31,.535,.082)*(.74+.53*seed);
  if(abs(N.y)<.95){
    float rim=abs(q.y+.286);
    stone=mix(stone,cobalt,1.-smoothstep(.074,.114,rim));
    if(rim<.026||abs(rim-.17)<.024)stone=gold;
  }else{
    float ring=length(vec2(q.x,z));
    float angle=atan(z,q.x);
    float petal=.83+.095*cos(angle*16.);
    float gilded=0.;
    if(blue<.21||abs(x-8.46)<.17||abs(ring-.824)<.221)stone=cobalt;
    if(abs(blue-.17)<.023||abs(ring-1.074)<.027||abs(ring-.571)<.023)gilded=1.;
    if(blue<.116&&abs(blue+.099*abs(fract(z*1.713)-.5)*2.-.113)<.031)gilded=1.;
    if(abs(ring-petal)<.027||abs(ring-.824)<.038&&cos(angle*16.)>.83)gilded=1.;
    if(ring<.55){
      vec2 r=mat2(.866,.5,-.5,.866)*vec2(q.x,z);
      r*=r.y>0.?1.:-1.;
      r.y-=.233+.053*sin(r.x*9.);
      float scale=length(r*vec2(3.83,9.));
      if(scale<1.||abs(r.y)<(r.x-.15)*.62&&r.x<.42||length((r-vec2(-.02,.094))*vec2(9.5,11.))<1.){
        stone=cobalt;
        if(scale<.77||r.x>.25||r.y>.119)gilded=1.;
        if(length(r-vec2(-.103,.013))<.029)gilded=0.;
      }
    }
    float pulse=0.;
    if(fishCue.z!=0.){
      float depth=(fishCue.y-p.z)*fishCue.z;
      float lead=depth-fishCue.x*2.8;
      pulse=exp(-lead*lead*.95)*exp(-x*x*.29)*(1.-smoothstep(2.9,6.,fishCue.x));
    }
    stone=mix(stone,gold*(1.+pulse*5.),gilded);
    stone+=vec3(1.45,.51,.022)*pulse*seed;
  }
  return stone*(.87+.2*seed)*(1.-.46*seam);
}
vec3 goldfish(vec3 p,vec3 n,vec3 V,float kind,vec2 uv){
  float rim=pow(1.-abs(dot(n,V)),2.7);
  float foil=pow(sat(dot(reflect(-V,n),normalize(vec3(.42,.76,-.31)))),15.);
  if(kind==27.)return vec3(.023,.012,.009)+foil*.67;
  float rows=uv.y*16.;
  vec2 cell=fract(vec2(uv.x*17.+floor(rows)*.5,rows))-.5;
  float glimmer=smoothstep(.25,.48,length(cell))*smoothstep(.16,.26,uv.x);
  float light=.32+.45*max(.0,n.y)+.28*abs(n.x)+.226*caustic(p.xz*2.6+p.yy);
  vec3 enamel=mix(vec3(3.7,.67,.028),vec3(4.9,2.27,.24),glimmer*.6+.45*max(.0,n.y));
  if(kind==26.)enamel=mix(vec3(2.3,.52,.035),vec3(4.21,1.99,.32),.49+.45*sin(uv.y*53.))*(1.-uv.x*.37);
  // The dorsal scales catch warm highlights. Fin rays stay translucent
  // towards their tips, picking up the cool surroundings.
  vec3 body=enamel*vec3(.69,.29,.24)*light;
  if(kind==26.)body=mix(body,vec3(.049,.178,.202),.13+.53*smoothstep(.21,1.,uv.x));
  return body+vec3(1.44,.744,.204)*(.52*rim+.78*foil);
}
`;
module.exports={makeShoal,windows,mosaic};
