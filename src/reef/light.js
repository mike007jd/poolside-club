'use strict';
// Reef geometry uses the same linear colour and signed depth encoding as the swimmer and water passes.
const vertex=`
precision highp float;
attribute vec3 position, normal, color;
attribute vec2 uv;
attribute float part;
uniform mat4 projectionMatrix,viewMatrix,modelMatrix;
uniform float now;
varying vec3 P,N,C,Q;
varying float K;
varying vec2 Tex;
void main(){
  vec3 p=position;
  float a=now*.93+position.x*.61+position.z*.31;
  if(part==3.)p+=vec3(.108*sin(a*1.4),.062*cos(a),.134*sin(a))*uv.y;
  if(part==10.)p.xz+=vec2(sin(a*1.46),cos(a*.76))*.096*uv.y*uv.y;
  P=(modelMatrix*vec4(p,1.)).xyz;N=mat3(modelMatrix)*normal;
  Q=p;C=color;Tex=uv;K=part;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;

const shadowVertex=`
precision highp float;
attribute vec3 position;
varying float y;
void main(){
  vec2 plane=position.xz-position.y*vec2(.35,-.77)/.65;
  y=.5+position.y/48.;
  gl_Position=vec4(plane/38.,1.-2.*y,1.);
}`;
const fragment=`
uniform float mirror;
uniform sampler2D mineral;
varying vec3 P,N,C,Q;
varying float K;
varying vec2 Tex;
void main(){
  if(mirror>.5&&((eye.y<0.&&P.y<-.015)||(eye.y>=0.&&P.y>.015)))discard;
  float d=length(eye-P);
  vec3 V=(eye-P)/max(.001,d),n=normalize(N+vec3(.000001));
  if(dot(n,V)<0.)n=-n;
  float kind=floor(K+.5);
  vec2 coord=Q.xz+Q.y*vec2(.32,.67);
  vec3 tex=texture2D(mineral,coord*.16).rgb;
  float facing=max(0.,dot(n,sun));
  vec3 surface=C;
  float ao=1.;
  float rim=pow(1.-sat(dot(n,V)),3.);
  if(kind==0.){
    vec3 sediment=texture2D(mineral,Q.xz*1.3).rgb;
    float sand=sin(21.*Q.z+Q.x*3.1+sin(Q.x*1.7+sediment.r)+tex.g*6.);
    surface*=.65+sediment.g*.41+.36*tex.r+.051*sand;
    surface*=.77+.23*smoothstep(.0,.38,P.y);
    float damp=smoothstep(.0,.065,abs(P.y)-.022*tex.b-.015*sin(now*1.85));
    surface+=.72*(1.-damp);
    float crown=noise(Q.xz*.83+vec2(1.4,.13));
    ao=mix(.39+.34*crown,1.,smoothstep(-.72,.5,1.03-Q.y));
  }else if(kind==1.||kind==2.){
    vec2 cliff=coord+Q.y*vec2(.83,.23);
    vec3 rock=texture2D(mineral,cliff*.62+tex.r*.17).rgb;
    float strata=noise(vec2(cliff.x*.49+tex.r*.28,Q.y*2.32+tex.g*.44));
    float cracks=noise(Q.xz*.69+Q.y*.092);
    float ridge=pow(abs(cracks-.48)*2.,.46);
    surface*=.088+tex.r*.42+rock.g*.24+.47*strata+.31*ridge;
    float drip=.68+.32*smoothstep(.39,.56,cracks+.47*strata);
    surface*=drip;
    float moss=smoothstep(.38,.76,n.y*.76+tex.r*.27+rock.r*.22+.37*cracks-.12);
    if(P.y>.5)surface=mix(surface,vec3(.082,.198,.025)*(.7+rock.g),moss*.83);
    ao=.62+.38*smoothstep(-.3,1.3,P.y);
  }else if(kind==3.||kind==10.){
    float edge=abs(Tex.x-.5)*2.;
    float frond=fract(Tex.y*21.-edge*2.81+.22*sin(31.*Tex.y));
    if(kind==3.&&edge>.23&&frond<.21*edge+sin(143.*Tex.y)*.04)discard;
    surface*=1.12+.36*frond+.21*abs(sin(293.*Tex.y));
    facing=.23+.47*abs(dot(n,sun))+.32*Tex.y;
    ao=.58+.42*Tex.y;
  }else if(kind==4.){
    surface*=.46+tex.b*.86;
    ao=.68+.38*n.y;
    vec3 detail=texture2D(waveMap,coord*.7).rgb;
    float leaf=noise(Q.xz*10.41+Q.y*.34);
    if(leaf>.66&&rim>.31)discard;
    surface*=.22+1.26*leaf+.81*smoothstep(.52,.57,detail.r);
  }else if(kind==11.){
    float w=abs(Tex.x-.5)*2.;
    if(w>pow(sin(Tex.y*3.14159),.53))discard;
    surface*=.91+.52*Tex.y-.36*w;
    facing=.36+.45*abs(dot(n,sun));
  }else if(kind==5.){
    surface*=.67+.223*tex.g+.22*sin(72.*P.y+.93*tex.r);
  }else if(kind==6.){
    surface*=.77+.26*tex.g+.125*noise(Q.xz*3.22+Q.y*.64);
  }else if(kind==7.){
    surface+=vec3(4.1,2.8,.84)*(.75+.25*sin(now*3.46));
  }else if(kind==12.){
    surface*=.74+.17*sin(314.*Tex.x)+.25*sin(146.*Tex.y)+.28*tex.r;
    surface=mix(surface,vec3(1.08,.95,.76),.92*smoothstep(.904,.997,Tex.y));
    ao=.46+.64*Tex.y;
  }else if(kind==13.||kind==14.){
    float spots=noise(vec2(Tex.x*64.,Tex.y*26.)+Q.xz*19.);
    surface*=.66+.46*smoothstep(.25,.28,spots)+.36*tex.r;
  }else if(kind==9.){
    surface*=.77+.43*noise(59.*Q.xz+Q.y*42.);
  }else{
    surface*=.77+.51*tex.r+.26*cos(Tex.x*98.+Tex.y*81.);
    ao=.58+.42*Tex.y;
  }
  vec3 amb=mix(vec3(.15,.167,.142),vec3(.49,.632,.773),n.y*.5+.5);
  vec2 lightPos=.5+(Q.xz-Q.y*vec2(.35,-.77)/.65)/76.;
  float shade=0.;
  if(max(abs(lightPos.x-.5),abs(lightPos.y-.5))<.497&&kind!=3.){
    for(int y=0;y<2;y++)for(int x=0;x<2;x++){
      vec2 t=lightPos+(vec2(float(x),float(y))-.5)/1664.;
      float height=(dot(texture2D(solar,t).rg,vec2(1.,1./255.))-.5)*48.;
      shade+=.25*smoothstep(.063,.223,height-Q.y);
    }
  }
  vec3 c=surface*ao*((.56-.18*shade)*amb+vec3(1.08,.99,.84)*facing*(1.-.94*shade));
  if(P.y<0.){
    vec2 ca=coord*.34;
    vec3 wave=texture2D(waveMap,ca+vec2(.037,-.017)*now).rgb;
    float flick=texture2D(waveMap,ca.yx*.68+.039*wave.rg+vec2(.025,.036)*now).b;
    float pool=pow(sat(wave.b*.72+flick*.63),3.);
    c*=vec3(.78,1.22,1.23)*(.9+1.8*pool+.34*flick)*(1.-.39*shade);
    c+=vec3(.75,1.31,1.42)*pool*(.68+.42*facing);
    if(kind>=8.)c+=surface*vec3(.69,.34,.29)*(.89+rim);
    c*=exp(P.y*vec3(.079,.018,.01));
  }else{
    c*=.78+.22*smoothstep(.05,.77,P.y);
    c=mix(c,vec3(.369,.602,.771),1.-exp(-.0016*d-.000046*d*d));
  }
  gl_FragColor=vec4(hdr(c),encodeDepth(P.y,d));
}`;
const sky=`
varying vec2 st;
uniform float mirror;
float cloud(vec2 p){
  mat2 m=mat2(1.76,-1.181,1.181,1.76);
  return .51*noise(p)+.29*noise(m*p)+.133*noise(m*m*p)+.067*noise(m*m*m*p);
}
void main(){
  vec3 ray=getRay(st);
  float cosA=cos(orbit),sinA=sin(orbit);
  vec2 xz=mat2(cosA,-sinA,sinA,cosA)*ray.xz;
  float h=max(.0,ray.y);
  float facing=sat(dot(ray,sun));
  vec3 c=mix(vec3(.816,1.26,1.66),vec3(.037,.236,.655),pow(sat(h*1.39),.48));
  c+=vec3(1.,.91,.61)*pow(facing,22.);
  vec2 p=2.23*xz/(h+.124)+vec2(now*.01,13.6);
  float clouds=cloud(p);
  float m=smoothstep(.525,.715,clouds+.068*cloud(p*3.5)-h*.103);
  c=mix(c,vec3(1.72,1.94,2.23)*(.34+.92*clouds+.57*facing),m);
  c+=vec3(7.,6.9,5.8)*pow(facing,1860.)+vec3(2.,1.61,1.05)*pow(facing,123.);
  float sea=1.-smoothstep(-.014,.002,ray.y);
  c=mix(c,vec3(.023,.323,.486)*(.96+.14*sin(672.*ray.y+sin(now+xz.y))),sea);
  gl_FragColor=vec4(hdr(c),mirror>.5?.0:(ray.y<-.003?.014:1.));
}`;
module.exports={vertex,fragment,sky,shadowVertex};
