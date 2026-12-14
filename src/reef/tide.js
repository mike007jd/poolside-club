'use strict';
// 星潮。月相和星河锁在岛屿的坐标系里，水面的光来自划手与海豚入水留下的波。
const {stars}=require('../night.js');
// Closest point between the sight ray and the rotating beam, truncated
// at the first surface. No extra render target, cone mesh or ray march.
const lighthouse=`
uniform vec3 beacon,sweep;
vec3 beaconLight(vec3 dir,float depth){
  vec3 delta=beacon-eye;
  float c=dot(dir,sweep);
  float t=(dot(dir,delta)-c*dot(delta,sweep))/max(.001,1.-c*c);
  float u=t*c-dot(delta,sweep);
  if(t<0.||u<0.||t>depth+1.||u>54.)return vec3(0.);
  vec3 closest=dir*t-delta-u*sweep;
  float width=.41+.057*u;
  float a=exp(-1.6*dot(closest,closest)/(width*width));
  float fade=smoothstep(-1.,.42,depth-t)*smoothstep(0.,.8,u)*(1.-smoothstep(24.,54.,u));
  return vec3(.297,.195,.103)*fade*a/(.88+.051*u);
}
`;
const sky=stars+lighthouse+`
vec3 tideSky(vec3 ray,vec2 xz,float h,float sea){
  vec2 polar=vec2(atan(xz.x,-xz.y),asin(clamp(ray.y,-1.,1.)));
  vec3 sphere=vec3(xz.x,ray.y,xz.y);
  float band=dot(sphere,normalize(vec3(.59,.763,.385)));
  vec2 axes=vec2(dot(sphere,vec3(.692,-.666,.274)),dot(sphere,vec3(-.457,.197,.866)));
  vec2 grain=vec2(band*5.1,axes.x*3.5)+axes.y*vec2(-2.7,1.3);
  float nebula=cloud(grain+vec2(2.8,3.1))+.39*cloud(grain*4.3+16.1);
  float dust=exp(-5.4*abs(band+.095*(nebula-.63)))*smoothstep(.36,1.,nebula);
  float mist=cloud(3.1*xz/(h+.13)+vec2(.008*now,8.));
  float cover=smoothstep(.57,.77,mist)*exp(-6.1*h);
  vec3 c=mix(vec3(.162,.073,.177),vec3(.021,.038,.131),smoothstep(.0,.237,h));
  c=mix(c,vec3(.0017,.004,.033),smoothstep(.2,.86,h));
  c+=vec3(.234,.081,.092)*exp(-14.*h)*smoothstep(-.55,.7,-xz.x);
  c+=dust*vec3(.171,.073,.246)*(.19+.77*nebula);
  c+=dust*vec3(.071,.146,.26)*(.21+cloud(4.*grain))*exp(-10.*abs(band));
  float field=nightStars(polar,23.,.66)+.54*nightStars(polar+vec2(.65,.17),39.,.69);
  float frost=nightStars(polar,72.,.47)*dust;
  c+=vec3(.93,1.11,1.55)*(.59*field+1.3*frost)*smoothstep(.027,.212,h);
  float radius=length(ray-sun);
  vec3 moon=normalize(vec3(.35,.267,-.77));
  float shadow=length(vec3(xz.x,ray.y,xz.y)-normalize(moon+vec3(-.016,.014,.0)));
  float disk=1.-smoothstep(.033,.0344,radius);
  c+=vec3(.231,.39,.9)*(.52*exp(-11.*radius)+.84*exp(-30.*radius));
  float maria=.76+.25*noise(polar*237.);
  c=mix(c,mix(vec3(.066,.099,.222),vec3(3.21,3.26,3.02)*maria,smoothstep(.029,.033,shadow)),disk);
  c=mix(c,vec3(.162,.107,.24)*(.39+mist),cover);
  c+=beaconLight(ray,180.);
  return mix(c,vec3(.002,.019,.077)+vec3(.002,.116,.184)*pow(sat(dot(ray,sun)),76.),sea);
}
`;
const land=`
  if(night>.5){
    if(P.y<0.){
      vec3 pulse=vec3(.05,.38,.79);
      c=c*vec3(.064,.132,.246)+vec3(.0,.007,.021);
      if(kind>=8.&&kind<=14.){
        float crest=pow(1.-sat(dot(n,V)),2.35);
        float tip=pow(sat(Tex.y),5.);
        float shine=.68+.32*sin(1.53*now+2.46*Q.x-.79*Q.z);
        vec3 gem=mix(vec3(.021,.84,.89),vec3(.61,.097,1.11),smoothstep(.11,.47,C.r-C.b+.34));
        float light=kind==8.?.026:kind==10.?.146:kind==9.?.473:kind==12.?.42:.39;
        float vein=kind==12.?.71+.29*cos(62.*Tex.y+tex.g*3.):1.;
        c+=gem*light*shine*vein*(.11+.88*tip+.63*crest+.27*abs(C.r-C.b));
        if(kind==12.)c+=vec3(.047,.25,.39)*tip*tip;
      }else if(kind==22.){
        vec3 tips=mix(vec3(.41,.019,.34),vec3(.99,.219,.174),C.g*3.);
        c+=tips*Tex.y*(.22+.67*surface.r)*(.76+.21*sin(1.1*now+2.*Q.x-Q.z));
      }else if(kind==20.||kind==21.){
        float edge=smoothstep(.58,.99,tex.r+.27*rim);
        float bloom=pow(noise(7.3*coord+Q.y*2.8),3.)*(.64+.36*sin(.91*now+Q.y+Q.z));
        c+=vec3(.012,.152,.174)*(.23*edge+bloom)+vec3(.051,.037,.102)*rim;
        if(kind==21.)c+=vec3(.016,.464,.657)*(.46+edge)*(.27+.73*bloom);
      }else{
        float dust=noise(39.*coord+Q.y*14.);
        c+=pulse*pow(dust,19.)*sat(.62+.54*sin(now*1.65+Q.z))*(.36+.64*facing);
      }
    }else{
      vec3 dusk=c*vec3(.038,.054,.143)+vec3(.002,.002,.007);
      float edge=rim*(.38+.62*facing);
      c=dusk+vec3(.019,.047,.117)*edge;
      if(kind==7.){
        float focus=pow(sat(dot(sweep,V)),9.);
        float lens=.5+.5*cos(82.*Tex.y);
        c+=vec3(3.7,1.67,.37)*(.23+.34*lens+.3*sat(dot(n,V))+1.04*focus);
      }
      if(kind==23.)c+=vec3(2.61,1.35,.31);
      if(kind==19.)c+=vec3(.078,.044,.026)*C*sat(P.y*.49)*(.21+facing);
      c+=beaconLight(-V,d);
      c+=vec3(1.62,.71,.17)*exp(-1.66*length(beacon-P))*(kind==6.?.31:1.);
      if(kind==24.)c+=vec3(.102,.05,.021)*exp(-2.75*abs(P.y-2.49));
      if(kind==16.)c+=vec3(1.62,.63,.17)*(.47+.38*facing);
      if(kind==15.||kind==6.)c+=vec3(.33,.119,.041)*exp(-1.3*abs(Q.y-1.71))*sat(1.17-.19*length(Q.xz-vec2(13.,10.)));
      c+=vec3(.0,.35,.69)*exp(-8.2*P.y)*(.39+.42*noise(Q.xz*2.1+now*.21));
      c=mix(c,vec3(.046,.047,.149),1.-exp(-.0011*d-.000045*d*d));
    }
  }
`;
const wet=`
  if(reef>.5&&night>.5){
    float churn=sat(.51*length(local.xy)+.54*local.w+foam*1.25);
    float sparkle=smoothstep(.169,.51,capillary.x+.27*tiny.y);
    float dots=smoothstep(.18,.68,capillary.y+.42*C.y);
    float pulse=.57+.43*sin(A.x*6.3+q.y*2.6+now*1.72);
    float shoal=smoothstep(.65,.98,nearCa+.19*B.y)*sat(.88-depth*.045);
    c+=vec3(.003,.733,1.65)*(.21+1.32*sparkle+.85*dots)*churn;
    c+=vec3(.013,.692,.977)*(.34*shoal+(.39+churn)*dots*pulse*.62);
  }
`;

// Drift in world space. The palm samples are the same ones that displace the surface.
// Render only in the direct view, against normal scene depth, before refraction.
const vert=`
precision highp float;
uniform mat4 viewMatrix,projectionMatrix;
uniform vec3 eye;
uniform float now,mirror;
uniform vec4 palmL,palmR;
attribute vec3 position;
varying vec2 uv;
varying vec3 color;
float seed(float v){
  vec3 p=fract(vec3(v)*vec3(.11369,.13787,.09987));
  p+=dot(p,p.yzx+31.32);
  return fract((p.x+p.y)*p.z);
}
float touch(vec3 p,vec4 palm){
  vec3 d=p-palm.xyz;
  return palm.w*exp(-14.*dot(d,d));
}
void main(){
  gl_Position=vec4(2.,2.,2.,1.);
  if(mirror>.5)return;
  float i=position.z+77.;
  float a=seed(i*3.39),b=seed(i*7.73),d=seed(i*5.46);
  float stream=now*.073+d*29.;
  vec3 p=vec3((a-.5)*8.,-.017-3.38*b*b,eye.z+mod(d*11.-eye.z,11.)-7.8);
  p+=vec3(.093*sin(stream*2.1),.084*sin(stream*2.82)*b,.079*cos(stream*1.74));
  p.x-=.018*(p.z-eye.z)*(p.z-eye.z);
  vec4 v=viewMatrix*vec4(p,1.);
  if(v.z>-.093)return;
  float z=length(v.xyz),side=p.z-eye.z;
  float fade=smoothstep(-7.8,-4.6,side)*(1.-smoothstep(2.,3.1,side))*smoothstep(.09,.36,z);
  float flash=touch(p,palmL)+touch(p,palmR);
  float life=pow(.5+.5*cos(1.26*now+34.*a+7.*b),5.);
  float wave=seed(3.61*i);
  float radius=(.012+.022*wave+.019*flash)*clamp(z*.47,.29,1.63);
  v.xy+=radius*position.xy;
  uv=position.xy;
  vec3 cyan=mix(vec3(.025,.36,.53),vec3(.012,.18,.63),b);
  color=cyan*fade*(.16+1.49*flash+.89*life)*(.29+.83*wave);
  gl_Position=projectionMatrix*v;
}`;
const frag=`
precision highp float;
varying vec2 uv;
varying vec3 color;
void main(){
  float r=dot(uv,uv);
  if(r>1.)discard;
  gl_FragColor=vec4(color*(.72*exp(-19.*r)+.23*exp(-4.27*r)),0.);
}`;
function plankton(T,mat){
  const {billboards,glow}=require('../billboards.js');
  const palms=[new T.Vector4(),new T.Vector4()];
  const material=mat(vert,frag);
  material.uniforms={...material.uniforms,palmL:{value:palms[0]},palmR:{value:palms[1]}};
  const mesh=glow(T,billboards(T,1350),material);
  function update(s){
    for(let i=0;i<2;i++){
      // A fitting pose has no water probes. Only a live stroke can excite the plankton.
      const a=s.arms[i],p=a.active&&a.probes[2],v=palms[i];
      if(p)v.set(p.x,p.y,p.z,Math.min(1,a.power));else v.w=0;
    }
  }
  return {mesh,update};
}
module.exports={sky,land,wet,plankton,lighthouse};
