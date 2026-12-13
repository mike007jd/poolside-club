'use strict';
const vertex=`
precision highp float;
attribute vec3 position,normal,color;
attribute vec2 uv;
attribute float part;
uniform mat4 projectionMatrix,viewMatrix,modelMatrix;
uniform float now;
varying vec3 P,Q,N,C;
varying vec2 Tex;
varying float K;
void main(){
  vec3 p=position,n=normal;
  float k=part,time=now;
  if(k==4.||k==5.){
    float stroke=sin(time*2.34-.63*uv.y)*.61+.08;
    float a=(k==4.?stroke:-.37*stroke)*uv.y;
    p.y+=abs(p.z)*sin(a);p.z*=cos(a);
    p.x+=.14*uv.y*cos(time*2.34)*uv.y;
    n.yz=mat2(cos(a),-sign(p.z)*sin(a),sign(p.z)*sin(a),cos(a))*n.yz;
  }
  if(k>=10.&&k<30.){
    float t=time*(k>19.?.92:5.45)+p.x*2.2;
    float tail=max(0.,.25-p.x);
    float y=sin(t)*tail*tail*.107;
    p.y+=y;
    p.x+=tail*.047*sin(t-.38)*sin(t-.38);
    n.x-=n.y*(.231*tail*tail*cos(t)-.214*tail*sin(t));
    if(k==23.||k==13.)p.y+=sin(time*1.48)*.103*uv.y;
  }
  if(k==30.){
    float t=time*1.76-.66*abs(p.z);
    p.y+=.31*sin(t)*p.z*p.z;
    p.z*=1.-.127*uv.y*uv.y*sin(t)*sin(t);
    n.z-=.62*p.z*n.y*sin(t);
  }
  if(k==32.&&p.x<-.7)p.z+=.096*sin(time*1.51+p.x*2.3)*(-p.x-.7);
  if(k>=40.&&k<50.){
    float beat=sin(time*2.26-1.56*uv.y);
    p.xz*=1.+.126*beat;
    if(k>40.)p.xz+=uv.y*vec2(sin(time*1.47-uv.y*4.),cos(time*1.75-uv.y*6.))*.093;
    else p.y*=1.-.19*beat;
  }
  if(k==61.){
    float flap=sin(8.7*time-1.65*uv.y)*smoothstep(-.29,.87,sin(time*1.37+modelMatrix[3].x*.1));
    float angle=.69*flap-.13;
    p.y+=abs(p.z)*sin(angle);p.z*=cos(angle);
  }
  if(k>=50.&&k<60.)p.z+=.79*pow(max(.0,.039-p.x),2.)*sin(time*11.2+p.x*22.);
  P=(modelMatrix*vec4(p,1.)).xyz;Q=position;N=mat3(modelMatrix)*n;K=k;C=color;Tex=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const fragment=`
uniform float mirror;
varying vec3 P,Q,N,C;
varying vec2 Tex;
varying float K;
vec2 cell(vec2 uv){
  const vec2 size=vec2(1.,1.73205);
  vec2 a=mod(uv,size)-size*.5,b=mod(uv-size*.5,size)-size*.5;
  return dot(a,a)<dot(b,b)?a:b;
}
float edge(vec2 tile){vec2 v=abs(tile);return max(dot(vec2(.5,.8660254),v),v.x);}
void main(){
  if(mirror>.5&&((eye.y<0.&&P.y<-.02)||(eye.y>=0.&&P.y>.015)))discard;
  vec3 v=normalize(eye-P);
  float d=length(eye-P),k=floor(K+.5);
  vec3 n=normalize(N+vec3(.000001));
  if(dot(n,v)<0.)n=-n;
  float facing=max(0.,dot(n,sun)),f=pow(1.-sat(dot(n,v)),2.4);
  float gloss=pow(sat(dot(n,normalize(sun+v))),77.);
  float pattern=noise(Q.xz*13.+Q.y*4.1);
  vec3 base=C;
  if(k==1.){
    // Thin golden seams around scutes, dark growth rings and irregular amber patches.
    vec2 pos=Q.xz*vec2(3.9,4.88)+vec2(.46,.013);
    vec2 tile=cell(pos);
    float r=edge(tile);
    float streaks=noise(tile*8.+floor(pos)*3.1);
    float m=.43*pattern+.34*noise(Q.xz*35.)+.23*streaks;
    base=mix(vec3(.056,.064,.018),vec3(.58,.347,.061),smoothstep(.29,.72,m));
    base*=.81+.227*sin(73.*r+m*2.);
    base=mix(base,vec3(.016,.024,.011),smoothstep(.424,.452,r));
    base=mix(base,vec3(1.06,.757,.35),smoothstep(.46,.49,r));
    if(Tex.y>.906)base=mix(vec3(.877,.623,.28),base,.41+.35*sin(Tex.x*150.));
  }
  if(k==3.||k==4.||k==5.){
    vec2 axis=k==3.?vec2(Q.x,Q.y+.41*abs(Q.z)):Q.xz;
    vec2 tile=cell(axis*(k==3.?22.:15.)+pattern*.071);
    base=mix(base*(.28+.93*pattern),vec3(.96,.78,.39),smoothstep(.377,.467,edge(tile)));
  }
  if(k==6.)gloss*=.24;
  if(k==10.||k==20.){
    float spot=noise(Q.xy*67.+Q.z*31.);
    float band=Q.y+Q.x*.061;
    float pale=1.-smoothstep(-.134,.07,band+.062*pattern);
    if(k==20.)pale=1.-smoothstep(-.205,-.094,Q.y+Q.x*.016+.089*spot);
    vec3 light=k==10.?vec3(.84,.9,.87):vec3(.71,.748,.686);
    base=mix(base*(.78+.22*pattern+.155*spot),light,pale);
    if(k==20.)base*=.86+.14*sin(Tex.x*182.+Q.y*9.);
    else base*=.93+.07*smoothstep(.0,.11,Q.y);
  }
  if(k==23.||k==22.)base=mix(base,vec3(.91,.95,.93),smoothstep(.17,.72,Tex.y)*(.6+.4*pattern));
  if(k==30.||k==31.){
    vec2 tile=Q.xz*9.7;
    float spots=1.-smoothstep(.058,.14,length(fract(tile)-.28-.4*hash(floor(tile))));
    base=mix(base*(.54+pattern),vec3(.74,.87,.94),spots*step(.39,hash(floor(tile))));
    base=mix(base,vec3(.93,.96,1.),.86*smoothstep(-.44,.0,-n.y));
    if(k==30.)base+=vec3(.15,.33,.41)*smoothstep(.7,.96,Tex.y);
  }
  if(k==50.){
    base=mix(base,vec3(.041,.125,.194),.84*smoothstep(.48,.66,sin(61.*Q.x))*(1.-smoothstep(.006,.05,abs(Q.y))));
    base=mix(base,vec3(1.3,.76,.037),1.-smoothstep(-.122,-.072,Q.x));
  }
  if(k>=40.&&k<50.){
    float strand=pow(.5+.5*sin(50.265*Tex.x),11.);
    vec3 light=mix(vec3(.55,.139,.744),vec3(.29,.8,1.),Tex.y);
    float g=k==40.?.058+.54*f+.33*strand+.5*smoothstep(.87,.99,Tex.y):.64*(1.-.8*Tex.y);
    gl_FragColor=vec4(hdr(light*g)*exp(-d*.086),.0);return;
  }
  vec3 amb=mix(vec3(.122,.18,.2),vec3(.39,.52,.64),n.y*.5+.5);
  vec3 c=base*(amb+vec3(1.08,.99,.92)*facing);
  float wave=texture2D(waveMap,P.xz*.384+now*vec2(.017,-.014)+P.y*.08).b;
  if(P.y<0.)c*=.84+.98*wave*wave;
  c+=vec3(.71,.89,1.)*(.57*gloss+.184*f);
  if(k>=50.&&k<52.)c+=base*.46;
  if(k>=60.)c=base*(.56+.68*facing+.28*abs(n.y));
  if(k==20.)c+=vec3(.066,.086,.102)*(.86+pattern);
  if(night>.5){
    c*=vec3(.21,.36,.58);
    c+=vec3(.015,.202,.42)*f*(.52+.63*wave);
    if(k>=60.)c*=.38;
  }
  gl_FragColor=vec4(hdr(c),encodeDepth(P.y,d));
}`;
module.exports={vertex,fragment};
