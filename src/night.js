'use strict';
const {billboards,glow}=require('./billboards.js');
// 落日湾夜泳。远山沿用原始环境探针，月光、岸灯与灯笼同时进入倒影和水下视图。
const stars=`
float nightStars(vec2 coord,float count,float threshold){
  vec2 uv=coord*count,p=floor(uv);
  vec2 point=.14+.72*vec2(hash(p),hash(p+vec2(17.,33.)));
  float seed=hash(37.19+p);
  float d=length(fract(uv)-point);
  float radial=exp(-d*d*582.)+.13*exp(-d*d*72.);
  return step(threshold,seed)*radial*(.55+.4*sin(now*(.49+seed)+seed*234.7));
}
`;
const sky=stars+`
vec3 eveningSky(vec3 ray,vec3 original,vec2 ripple,float sea){
  vec2 polar=vec2(atan(ray.x,-ray.z),asin(clamp(ray.y,-1.,1.)));
  float rise=max(0.,ray.y);
  float mountain=1.-smoothstep(.5,.74,dot(original,vec3(.21,.66,.13)));
  mountain*=1.-smoothstep(.019,.097,rise);
  vec3 sky=mix(vec3(.23,.152,.226),vec3(.017,.057,.173),smoothstep(.0,.20,rise));
  sky=mix(sky,vec3(.002,.009,.042),smoothstep(.13,.65,rise));
  float clouds=noise(polar*vec2(4.,13.)+vec2(now*.013,.2))*.64+.36*noise(polar*vec2(11.,52.)+vec2(now*.017,.15));
  sky+=vec3(.024,.012,.036)*smoothstep(.3,.71,clouds)*(.28+rise);
  float dust=nightStars(polar,34.,.67)+.49*nightStars(polar,51.,.84);
  sky+=dust*vec3(.68,.86,1.3)*smoothstep(.054,.24,rise);
  float moon=length(ray-sun);
  float disk=1.-smoothstep(.031,.0329,moon);
  float maria=.5+.5*noise(polar*180.);
  sky+=vec3(.32,.48,.72)*(.42*exp(-11.*moon)+.74*exp(-32.*moon));
  sky=mix(sky,vec3(2.63,2.58,2.28)*maria,disk);
  sky=mix(sky,vec3(.006,.014,.042)+original*vec3(.031,.047,.066),mountain);
  float town=polar.x*274.+sea*(21.*ripple.x+1.3*sin(627.*ray.y+now));
  float pattern=hash(vec2(floor(town),17.));
  float d=abs(fract(town)-.5);
  float h=.001+pattern*.004;
  float line=exp(-abs(ray.y-h)*450.)*smoothstep(.42,.56,pattern);
  vec3 lamps=mix(vec3(1.,.32,.08),vec3(1.,.79,.41),pattern);
  vec3 water=vec3(.011,.031,.081)*(.8+ripple.y)+lamps*exp(-18.*abs(ray.y))*(.38+ripple.y)*pow(pattern,13.)*.16;
  return mix(sky,water,sea)+lamps*line*(.058+.58*exp(-d*d*53.));
}
`;
// Recessed underwater lights and the lanterns' warm spill on the poolside colonnade.
const lighting=`
  if(night>.5){
    float side=abs(abs(p.x-2.8169)-5.);
    float end=abs(abs(p.z)-12.5);
    if(body){
      c=c*vec3(.43,.58,.81)+vec3(.012,.025,.047)*sat(n.y);
    }else if(k==1.&&p.y<.04){
      float strip=exp(-18.*min(side,end)-18.*abs(p.y+.22));
      float lamp=length(vec2(mod(p.z+2.1,4.2)-2.1,p.y+.58));
      float cone=exp(-.9*side-2.6*lamp);
      c=c*vec3(.052,.20,.51)+vec3(.002,.036,.092);
      c+=vec3(.014,.71,1.56)*strip+vec3(.034,.98,1.84)*cone;
    }else{
      float deck=length(vec3(side,p.y-.38,mod(p.z+2.1,4.2)-2.1));
      float shore=length(vec3(mod(p.x-.5,2.7)-1.35,p.y-.32,end));
      float lit=exp(-1.15*deck)+.44*exp(-.71*shore);
      float base=dot(c,vec3(.33));
      vec3 warm=vec3(1.35,.56,.126)*(.32+.43*min(1.8,base))*lit;
      float high=exp(-.32*abs(p.y-2.95)-1.34*abs(abs(p.x-2.8169)-6.6));
      c=min(c,vec3(1.65))*vec3(.062,.098,.215)+warm+vec3(.21,.074,.017)*high;
    }
  }
`;
const vertex=`
precision highp float;
uniform mat4 viewMatrix,projectionMatrix;
uniform vec3 eye;
uniform float now,mirror;
attribute vec3 position;
attribute vec4 light;
varying vec2 uv;
varying vec2 mode;
void main(){
  if(mirror>.5&&eye.y>=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  float j=position.z;
  uv=position.xy;
  vec3 p=light.xyz;
  float seed=fract(sin(j*124.1)*43758.5453);
  float fade=1.;
  if(j<55.){
    float t=fract(.012*now+seed);
    p.y+=t*17.;
    fade=smoothstep(.0,.08,t)*(1.-smoothstep(.9,1.,t));
    p.x+=t*3.8+.45*sin(seed*5.7+now*.38);
    p.y+=.12*sin(seed*8.+now*.81);
  }
  mode=vec2(j,fade*(.92+.08*sin(seed*17.+now*2.1)));
  vec4 v=viewMatrix*vec4(p,1.);
  v.xy+=light.w*position.xy;
  gl_Position=projectionMatrix*v;
}
`;
const fragment=`
precision highp float;
varying vec2 uv;
varying vec2 mode;
void main(){
  vec2 q=uv*3.8;
  float dist=length(q);
  float lamp=mode.x<55.?1.:0.;
  float taper=mix(.87,.71,smoothstep(.25,.9,abs(q.y)));
  vec2 a=abs(q)/vec2(taper,1.);
  float shape=length(a*a);
  float body=1.-smoothstep(.91,1.04,shape);
  float ribs=.74+.15*cos(a.x*9.)+.11*cos(a.y*24.);
  ribs*=1.-.69*smoothstep(.793,.894,a.y);
  float bulb=exp(-9.*dot(q,q));
  float shade=body*(.481+.26*lamp-.16*q.y)*ribs;
  float cap=(1.-smoothstep(.56,.69,a.x))*smoothstep(.85,.93,a.y)*(1.-smoothstep(1.,1.03,a.y));
  shade+=.061*cap;
  float halo=exp(-.94*dist)*max(0.,1.-dist*.26);
  vec3 light=vec3(.91,.27,.079)*shade+vec3(.99,.74,.41)*bulb*(.41+.21*lamp)+vec3(.39,.147,.03)*halo;
  gl_FragColor=vec4(light*mode.y,0.);
}
`;
function lanterns(T,mat){
  const layer=new T.Scene(),light=[];
  const place=(x,y,z,size)=>{
    for(let i=0;i<4;i++)light.push(x,y,z,size);
  };
  const random=i=>Math.sin(i*371.322)*.5+.5;
  for(let i=0;i<55;i++){
    const z=-18-(i*29%47);
    place((random(i*13+2)-.5)*49,.7+random(i*7)*1.9,z,.67+random(i*3)*.91);
  }
  for(const x of [-2.44,8.07])for(let n=-2;n<=2;n++)place(x,.29,n*4.2,.63);
  for(const x of [-.85,1.85,4.55,7.25])for(const z of [-12.73,12.73])place(x,.26,z,.51);
  const g=billboards(T,light.length/16);
  g.setAttribute('light',new T.Float32BufferAttribute(light,4));
  layer.add(glow(T,g,mat(vertex,fragment)));
  return {layer,dispose:()=>g.dispose()};
}
module.exports={stars,sky,lighting,lanterns};
