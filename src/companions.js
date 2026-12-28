'use strict';
// Water companions are modelled around a head-to-tail axis (+Z). The fins have
// independent edges. Only free swims draw them, before the two views reach water.
const {PI,sin,cos,pow}=Math;
const TAU=2*PI;
function geometry(T,ray){
  const xyz=[],uv=[],part=[],index=[];
  function patch(id,n,m,point){
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/m,k=part.length;
      xyz.push(...point(u,v));uv.push(u,v);part.push(id);
      if(i&&j)index.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
    }
  }
  function bulb(id,x,y,z,w,h,d){
    patch(id,10,6,(u,v)=>{
      const a=u*TAU,b=(v-.5)*PI;
      return [x+w*cos(a)*cos(b),y+h*sin(b),z+d*sin(a)*cos(b)];
    });
  }
  if(ray){
    // A broad diamond-shaped disk with a substantial leading edge and thin
    // flexible tips, a raised midline, pelvic fins and a tapered whip tail.
    for(const side of [-1,1]){
      patch(4,32,26,(u,v)=>{
        const a=v*TAU,l=.5-.5*cos(a);
        const z=-.249+.342*pow(u,1.2)+(.516-.505*pow(u,.76))*l;
        const h=(.033+.035*Math.exp(-u*u*42))*(1-u*.96);
        return [side*(u*.535+.006*sin(l*PI*7)*u),sin(a)*h*(1.2-l*.56)+.013*(.5-l),z];
      });
      patch(5,10,7,(u,v)=>[side*(.016+u*.073)*(1-v*.43),-.021+.01*sin(u*PI),.123+v*(.103+.041*sin(PI*u))]);
      bulb(1,side*.045,.037,-.17,.016,.013,.019);
      bulb(2,side*.045,.045,-.175,.009,.009,.011);
      patch(6,10,15,(u,v)=>[side*(.042+.014*sin(v*PI)+.025*v)+.016*(1-v*.6)*cos(u*TAU),
        -.011+.015*sin(u*TAU)*(1-v*.72)-.053*sin(v*2.67),-.162-v*.138]);
    }
    patch(5,9,25,(u,v)=>[.017*(1-v*.97)*cos(u*TAU),.013*(1-v*.91)*sin(u*TAU)-.068*v*v,.167+v*.55]);
  }else{
    // Mouth, cheeks, shoulder and tail stock. The half-height and offset
    // are independent so the forehead and lower jaw have separate arcs.
    const sections=[
      [0,.002,.002,-.008],[.02,.018,.014,-.006],[.06,.034,.026,.0],
      [.115,.046,.038,.005],[.18,.055,.047,.009],[.26,.061,.056,.012],
      [.37,.062,.061,.013],[.47,.059,.064,.012],[.59,.052,.061,.01],
      [.70,.043,.053,.009],[.81,.031,.041,.007],[.89,.021,.032,.006],
      [.96,.014,.026,.005],[1,.007,.024,.005]
    ];
    patch(0,20,sections.length-1,(u,t)=>{
      const [s,w,h,y]=sections[Math.round(t*(sections.length-1))],a=u*TAU;
      return [w*cos(a),y+h*sin(a),-.266+.414*s];
    });
    const fan=u=>pow(Math.max(0,sin(PI*u)),.68);
    // The caudal membrane stretches between a single fork and two swept tips.
    patch(3,20,6,(u,t)=>{
      const a=u*2-1,f=Math.abs(a),edge=.066+.053*f+.018*fan(f);
      return [.009*sin(PI*t)*a,.004+a*(.023+t*(.06+.018*fan(f))),.133+t*edge];
    });
    for(const side of [-1,1]){
      patch(3,12,6,(u,t)=>[side*(.039+t*(.036-.028*u+.048*fan(u))),-.017-.028*t-.012*sin(u*PI),
        -.158+.034*u+t*(.043+.047*u+.038*fan(u))]);
      patch(3,9,5,(u,t)=>[side*(.018+t*(.021+.023*fan(u)-.016*u)),-.029-.031*t,
        -.047+.022*u+t*(.035+.022*u+.02*fan(u))]);
    }
    patch(3,17,5,(u,t)=>[.004*sin(PI*u)*t,.069-.046*u*u+t*(.023+.021*fan(u)-.022*u),-.105+.211*u+.031*t]);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('kind',new T.Float32BufferAttribute(part,1));g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const vertex=`
precision highp float;
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
uniform float now,fish,fishBeat;
attribute vec3 position,normal;
attribute vec2 uv;
attribute float kind;
varying vec3 local,world,N;
varying vec2 tex;
varying float part;
void main(){
  vec3 p=position,n=normal;
  // Each school member has a constant scale. Use it for phase instead
  // of making tail speed depend on a world-space coordinate.
  float phase=fishBeat+length(modelMatrix[0].xyz)*23.;
  if(fish>1.5&&fish<2.5){
    float wave=.6*phase-p.z*3.4-abs(p.x)*2.1;
    float flap=.245*sin(wave);
    float wx=max(1.e-5,abs(p.x)*1.87);
    p.y+=pow(wx,1.62)*flap;
    n.x-=n.y*sign(p.x)*pow(wx,.62)*flap*3.;
    p.x+=.102*sin(.69*phase-8.*p.z)*smoothstep(.17,.76,p.z);
    p.y+=.095*sin(.56*phase-6.*p.z)*smoothstep(.18,.74,p.z);
  }else{
    float t=clamp((p.z+.256)/.528,0.,1.);
    float angle=phase-5.65*t;
    float sway=.008+.097*t*t;
    p.x+=sway*sin(angle);
    n.z-=n.x*(.37*t*sin(angle)-10.7*sway*cos(angle));
    if(kind==3.)p.y+=.022*sin(phase+p.z*18.)*abs(p.x)*7.;
  }
  local=position;
  N=mat3(modelMatrix)*n;part=kind;tex=uv;
  vec4 m=modelMatrix*vec4(p,1.);
  world=m.xyz;
  gl_Position=projectionMatrix*viewMatrix*m;
}
`;
const fragment=`
precision highp float;
uniform vec3 eye;
uniform float mirror,now,fish,night,lake;
uniform sampler2D waveMap,koiSkin;
varying vec3 world,local,N;
varying vec2 tex;
varying float part;
float hash(vec2 p){return fract(53.121*fract(dot(p,vec2(.06711,.00583715))));}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
void main(){
  if(mirror>.5&&eye.y<0.)discard;
  vec3 n=N*inversesqrt(max(1.e-12,dot(N,N))),v=normalize(eye-world);
  if(dot(n,v)<0.)n=-n;
  vec3 base;
  float emissive=0.;
  if(part>3.5){
    vec2 p=local.xz;
    vec2 tile=p*23.;
    float grain=noise(tile*.54);
    float dots=length(fract(tile)-.22-.57*vec2(hash(floor(tile)),hash(71.+floor(tile))));
    float spot=(1.-smoothstep(.07,.145,dots))*step(.34,hash(floor(tile)*2.1));
    float stripe=1.-smoothstep(.0,.025,abs(abs(p.x)-.043-.07*p.y));
    base=mix(vec3(.014,.078,.146),vec3(.04,.23,.35),grain);
    base=mix(base,vec3(.079,.75,1.),spot+.17*stripe);
    base=mix(vec3(.7,.84,.91),base,smoothstep(-.3,.36,n.y));
    emissive=.32*spot+.16*stripe;
  }else{
    vec2 p=local.xz*vec2(17.,14.);
    float patchy=noise(p*1.2+1.83)*.81+.19*noise(p*3.4);
    float red=1.-smoothstep(.44,.49,patchy);
    float head=1.-smoothstep(.031,.038,length(local.xz-vec2(0.,-.19)));
    red=mix(red,head,1.-smoothstep(-.18,-.133,local.z));
    base=mix(vec3(.97,.9,.78),vec3(1.12,.083,.008),red);
    float ink=smoothstep(.66,.72,noise(p.yx*1.8-31.))*smoothstep(-.16,-.04,local.z);
    base=mix(base,vec3(.019,.028,.038),ink);
    float lat=2.*abs(fract(tex.x+.25)-.5);
    float along=clamp((local.z+.266)/.414,0.,1.);
    vec3 gold=texture2D(koiSkin,vec2(along,lat)).rgb;
    float luma=dot(gold,vec3(.33,.55,.12));
    float metallic=smoothstep(.26,.88,luma);
    base*=.23+1.19*metallic;
    if(fish>3.5){
      float flash=pow(max(.0,dot(n,normalize(v+vec3(.23,.83,-.31)))),11.);
      base=gold*gold*vec3(1.45,1.14,.8)+vec3(.45,.32,.11)*flash*metallic;
      emissive=.16;
    }else if(fish>2.5){
      float side=smoothstep(.012,.04,abs(local.x));
      base=mix(vec3(.12,.48,.75),vec3(.79,.93,1.),side)*(.31+metallic);
      base=mix(base,vec3(.01,.14,.28),.72*smoothstep(.45,.7,sin(57.*local.z)));
      emissive=.28;
    }
    if(part>2.5){
      float rays=.82+.14*cos(tex.x*97.)+.06*cos(tex.x*47.);
      vec3 fin=fish>3.5?vec3(1.14,.54,.065):fish>2.5?vec3(1.15,.58,.095):vec3(1.,.79,.55);
      base=mix(fin,vec3(1.,.94,.79),tex.y*.78)*rays;
    }
  }
  if(part>.5&&part<2.5)base=part<1.5?vec3(.62,.32,.07):vec3(.012,.015,.025);
  float light=max(0.,dot(n,normalize(vec3(.25,1.,.22))));
  float rim=pow(1.-min(1.,dot(n,v)),3.);
  float caustic=texture2D(waveMap,world.xz*.7+vec2(.08,-.03)*now).b;
  float spec=pow(max(0.,dot(n,normalize(v+vec3(.21,.78,-.48)))),64.);
  vec3 c=base*(vec3(.21,.3,.44)+light*vec3(.82,.86,.79))*(.8+1.1*caustic*caustic);
  c+=vec3(.91,.978,1.)*(.42*spec+.24*rim);
  if(part>1.5&&part<2.5)c+=vec3(.96)*pow(max(0.,dot(n,normalize(v+vec3(.21,.62,-.28)))),18.);
  c=mix(c,c*vec3(.37,.58,.79),max(night,lake));
  c+=emissive*base;
  gl_FragColor=vec4(sqrt(.1*max(vec3(0.),c)),.499-.486*sqrt(min(1.,distance(eye,world)/27.)));
}
`;
function companions(T,mat){
  const layer=new T.Scene(),models=[];
  let selected=0,school=[];
  const shader=mat(vertex,fragment);
  function spawn(id){
    for(const a of school)layer.remove(a);
    const shape=id===2?1:0;
    const g=models[shape]||=geometry(T,shape);
    school=Array.from({length:id===3?7:1},(_,i)=>{
      const m=new T.Mesh(g,shader);
      const size=id===3?.4+.18*sin(i*1.78)**2:id===2?.81:1.04;
      m.scale.setScalar(size);m.frustumCulled=false;layer.add(m);
      return m;
    });
    selected=id;
  }
  function update(s,uniforms){
    const id=s.club.ledger.fish;
    if(!id||s.mode==='turn'||s.stage==='gallery'||s.fitting)return false;
    if(selected!==id)spawn(id);
    const speed=s.speed,t=s.time;
    uniforms.fish.value=id;
    uniforms.fishBeat.value=t*4.05+2.65*s.distance;
    const wall=s.venue.loop?0:Math.min(1,Math.max(0,(3.8+s.advance-s.venue.length)/2.35));
    if(wall>=1)return false;
    const course=t*.71+.21*Math.sin(.46*t);
    // Peel off consistently at the wall. Choosing the nearest side every
    // frame teleports the whole school if the lead fish crosses the lane.
    const away=wall*wall*(s.lengths%2?-1:1);
    for(let i=0;i<school.length;i++){
      const m=school[i],schoolOffset=i?sin(4.2*i)*.35:0;
      const a=course+schoolOffset+.09*sin(3*t+i);
      const d=(id===2?1.64:1.32)+.27*cos(a*1.85)+i*.14;
      const x=.78*sin(a)+schoolOffset+away*1.29;
      const y=-(id===2?.46:.29)-.11*sin(t*1.63+i*.37)-i*.032-wall*.24;
      const rate=.71+.0966*cos(.46*t)+.27*cos(3*t+i);
      const forward=Math.max(.21,.28+speed*.78-.27*1.85*rate*sin(a*1.85));
      const yaw=Math.atan2(.78*rate*cos(a)+.95*away,forward);
      m.position.set(x*s.heading-(s.venue.loop?.23*d:0),y+Math.min(0,s.y+.12),s.z-d*s.heading);
      m.rotation.set(-.084*cos(t*1.63+i*.37),s.body-yaw+(s.venue.loop?.2:0),.14*sin(a)+.09*away,'YXZ');
    }
    return true;
  }
  return {layer,update,dispose(){for(const g of models)g?.dispose();}};
}
module.exports={companions};
