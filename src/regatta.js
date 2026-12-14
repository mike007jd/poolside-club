'use strict';
const {builder}=require('./reef/geometry.js');
const {seabird}=require('./reef/animals.js');
const {sailboat}=require('./reef/harbour.js');
// One batch in both views of the bay. The hulls pitch beyond the infinity
// edge, while the gulls alternate a few beats and a banked glide.
const vertex=`
precision highp float;
attribute vec3 position,color;
attribute vec2 uv;
attribute float part;
uniform mat4 projectionMatrix,viewMatrix;
uniform float now;
varying vec3 P,C;
varying vec2 st;
varying float kind;
mat2 turn(float a){
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c);
}
void main(){
  vec3 p=position;
  C=color;st=uv;kind=part;
  if(part<2.||part>=12.){
    float j=mod(part,2.);
    float a=mod(mix(-.145+.021*now,.54-.014*now,j)+1.15,2.3)-1.15;
    float t=1.43*now+j*4.4;
    if(part<2.||part>13.5){
      if(p.y>1.)p.z+=.036*sin(t*2.31+1.5*p.y)*uv.x*uv.y;
      p.zy=turn(.15+.06*sin(t))*p.zy;
      p.xy=turn(.033*sin(1.34*t))*p.xy;
      p.y+=.032*sin(t);
    }else{
      p.z+=.084*sin(7.*p.x-now*1.7);
    }
    p*=mix(1.99,1.74,j);
    p.y-=.41;
    if(part>13.5)p.y=-.92-p.y;
    p.xz=turn(a+j*3.14159)*p.xz+vec2(sin(a),-cos(a))*mix(69.,112.,j);
  }else{
    float i=floor((part-2.)*.5);
    float t=now*.19+i*2.74;
    float r=8.3+i*.93;
    float a=now*(.49-.017*i)+i*.37+sin(i*43.7)*.44;
    if(mod(part,2.)>0.){
      float flap=sin(10.73*now-1.95*uv.y+i*2.87)*smoothstep(.12,.93,sin(7.2*t));
      float angle=.54*flap+.07-.14*uv.y;
      p.y+=abs(p.z)*sin(angle);
      p.z*=cos(angle);
    }
    p.zy=turn(-.29+.11*cos(1.5*t))*p.zy;
    p.xy=turn(-.07*cos(1.07*t))*p.xy;
    p.xz=turn(a)*p.xz+vec2(r*sin(a)-3.+2.*sin(t*.7),-23.-r*cos(a));
    p.y+=3.+i*.6+sin(t)*.92+.54*sin(a);
  }
  P=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const fragment=`
uniform float mirror;
uniform sampler2D yachts;
varying vec3 P,C;
varying vec2 st;
varying float kind;
void main(){
  if(mirror>.5&&eye.y>0.)discard;
  vec3 fn=cross(dFdx(P),dFdy(P));
  vec3 N=fn/max(length(fn),1e-6);
  vec3 V=normalize(eye-P);
  float d=length(eye-P);
  float edge=pow(sat(dot(-V,sun)),18.);
  float glow=pow(sat(dot(-V,sun)),119.);
  float nl=abs(dot(N,sun));
  vec3 c=C*vec3(1.27,.87,.55)*(.16+.51*nl);
  if(kind<1.5||kind>13.5){
    vec4 boat=texture2D(yachts,vec2(.5*(C.x+st.x),1.-st.y));
    if(boat.a<.36)discard;
    c=boat.rgb*boat.rgb*vec3(.93,.74,.58);
  }
  if(kind>13.5){
    // Reflections below the boats sit on the distant sea. The near pool
    // surface separately reflects the hull and sail in the mirror pass.
    float h=-.46-P.y;
    if(h<0.||h>4.5||mirror>.5)discard;
    float chop=noise(P.xz*2.56+vec2(.38*now,0.)+P.y*36.);
    float shade=(1.-smoothstep(.03,4.4,h))*smoothstep(.18,.65,chop);
    vec3 sea=radiance(texture2D(horizon,panorama(-V)).rgb);
    c=mix(sea,c+vec3(.082,.066,.053),shade*.77);
  }else if(kind>11.5){
    float phase=hash(vec2(floor(st.x*74.-now*4.),floor(st.y*12.)));
    float width=1.-abs(2.*st.y-1.);
    if(phase>width*(1.3-st.x*.76))discard;
    c=mix(vec3(.25,.193,.14),vec3(1.18,1.08,.84),phase);
  }else if(kind<1.5){
    float contact=P.y+.46+.056*sin(5.51*P.x+3.26*P.z+now*1.5)+.044*sin(3.87*P.x-now*2.);
    if(contact<0.)discard;
    c*=.89+.21*edge;
    c=mix(c,vec3(.61,.605,.652),.039+d*.00105);
    c+=vec3(.59,.525,.426)*(1.-smoothstep(.0,.096,contact));
  }else{
    c*=.13+.26*abs(N.y);
    c=mix(c,vec3(.49,.441,.396),min(.2,.0044*d));
  }
  c+=vec3(.065,.047,.031)*glow;
  gl_FragColor=vec4(hdr(c),encodeDepth(max(0.,P.y),d));
}`;
function regatta(T,mat,root){
  const batch=builder(T),layer=new T.Scene();
  for(const index of [0,14]){
    sailboat(batch,index,0);
    sailboat(batch,index+1,1);
  }
  for(let i=0;i<2;i++)for(const side of [-1,1]){
    batch.surface(12+i,0xffffff,32,1,(u,v)=>[1.62-u*7.5,.03+(v-.5)*(.106+.085*u),side*(.31+1.72*u)]);
    batch.surface(12+i,0xffffff,16,1,(u,v)=>[1.72-u*3.48,.022+(v-.5)*.14,side*(.11+.54*Math.sin(Math.PI*u))]);
  }
  for(let i=0;i<5;i++)seabird(batch,2+2*i);
  const geo=batch.finish(),m=new T.Mesh(geo,mat(vertex,root+fragment));
  m.frustumCulled=false;
  layer.add(m);
  return {layer,dispose:()=>geo.dispose()};
}
module.exports={regatta};
