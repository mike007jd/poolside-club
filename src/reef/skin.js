'use strict';
const vertex=`
precision highp float;
attribute vec3 position,normal,color;
attribute vec2 uv;
attribute float part;
uniform mat4 projectionMatrix,viewMatrix,modelMatrix;
#ifdef FLOCK
uniform mat4 transforms[32];
#endif
uniform float now;
varying vec3 P,Q,N,C;
varying vec2 Tex;
varying float K;
void main(){
#ifdef FLOCK
  mat4 world=transforms[gl_InstanceID];
#else
  mat4 world=modelMatrix;
#endif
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
    // Offset each animal's stroke by its scale, which stays constant
    // while the world coordinates move with the swimmer.
    float t=time*(k>19.?.92:5.45)+p.x*2.2+length(world[0].xyz)*9.;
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
    float beat=sin(time*2.26-1.56*uv.y+11.*length(world[0].xyz));
    p.xz*=1.+.126*beat;
    if(k>40.)p.xz+=uv.y*vec2(sin(time*1.47-uv.y*4.),cos(time*1.75-uv.y*6.))*.093;
    else p.y*=1.-.19*beat;
  }
  if(k==61.){
    float flap=sin(8.7*time-1.65*uv.y+world[3].y*2.)*smoothstep(-.29,.87,sin(time*1.37+world[3].x*.1));
    float angle=.69*flap-.13;
    p.y+=abs(p.z)*sin(angle);p.z*=cos(angle);
    n.yz=mat2(cos(angle),-sign(p.z)*sin(angle),sign(p.z)*sin(angle),cos(angle))*n.yz;
  }
  if(k>=50.&&k<60.){
    float phase=time*11.2+p.x*19.+16.*length(world[0].xyz);
    float bend=max(.0,.042-p.x);
    p.z+=.74*bend*bend*sin(phase);
    n.x+=n.z*bend*(1.48*sin(phase)-14.06*bend*cos(phase));
    if(k==53.)p.z+=sign(p.z)*.008*uv.y*sin(time*6.2+phase*.46);
  }
  P=(world*vec4(p,1.)).xyz;Q=position;N=mat3(world)*n;K=k;C=color;Tex=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const fragment=`
uniform float mirror;
uniform sampler2D whaleSkin;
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
  mediump float facing=max(0.,dot(n,sun)),f=pow(1.-sat(dot(n,v)),2.4);
  vec3 hv0=sun+v;
  mediump float gloss=pow(sat(dot(n,hv0*inversesqrt(max(1.e-12,dot(hv0,hv0))))),77.);
  mediump float pattern=noise(Q.xz*13.+Q.y*4.1);
  mediump vec3 base=C;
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
  if(k==10.){
    float pale=1.-smoothstep(-.134,.07,Q.y+Q.x*.061+.042*pattern);
    base=mix(base*(.78+.25*pattern),vec3(.84,.9,.87),pale);
    float line=Q.y-.009+.005*sin(15.*(Q.x-.76));
    base*=1.-.76*smoothstep(.74,.816,Q.x)*exp(-sq(line*185.));
    vec2 iris=(Q.xy-vec2(.702,.067))*vec2(39.,51.);
    base=mix(vec3(.004,.009,.018),base,smoothstep(.58,1.24,length(iris)));
    base+=vec3(1.12)*exp(-sq(length(iris-vec2(.26,.31))*5.));
  }
  if(k==20.){
    // Latitude is continuous over both flanks and follows the moving mesh.
    float latitude=2.*abs(fract(Tex.x+.25)-.5);
    float face=smoothstep(.304,.499,Q.x);
    vec2 chart=vec2((Q.x-.37)/.796,latitude);
    float ink=texture2D(whaleSkin,chart).r;
    ink=mix(ink,.305,smoothstep(.958,1.,chart.x));
    float speck=noise(Q.xy*67.+Q.z*31.);
    float pleat=cos(144.513*latitude+Q.x*1.83);
    float throat=smoothstep(-.25,.47,Q.x)*smoothstep(.58,.83,latitude);
    float grain=texture2D(whaleSkin,vec2(.077+.073*sin(7.5*Q.x),latitude+.027*pattern)).r;
    vec3 back=vec3(.051,.071,.094)*(.09+.32*pattern+.29*speck+2.1*grain);
    vec3 belly=vec3(.39,.428,.402)*(.79+.34*speck+.15*pleat);
    vec3 body=mix(back,belly,throat);
    vec3 head=vec3(.55,.746,.85)*ink*ink*(.89+.26*speck);
    base=mix(body,head,face);
    // Small skylight reflected in the cornea, registered to the baked lid.
    vec2 iris=(chart-vec2(.217,.468))*vec2(48.,60.);
    base+=vec3(.57,.84,1.)*exp(-sq(3.1*length(iris-vec2(.19,-.26))));
    gloss*=.42;
  }
  if(k==23.||k==22.){
    float tip=smoothstep(.13,.84,Tex.y+.23*(pattern-.5));
    base=mix(base,vec3(.89,.93,.91),tip*(.56+.44*pattern));
  }
  if(k==30.||k==31.){
    vec2 tile=Q.xz*9.7;
    float spots=1.-smoothstep(.058,.14,length(fract(tile)-.28-.4*hash(floor(tile))));
    base=mix(base*(.54+pattern),vec3(.74,.87,.94),spots*step(.39,hash(floor(tile))));
    base=mix(base,vec3(.93,.96,1.),.86*smoothstep(-.44,.0,-n.y));
    if(k==30.)base+=vec3(.15,.33,.41)*smoothstep(.7,.96,Tex.y);
  }
  if(k==50.){
    float y=Q.y,x=Q.x;
    float stripe=cos(69.*x+9.*y+1.5*sin(y*25.));
    vec3 back=mix(vec3(.76,.873,.724),vec3(.038,.21,.297),smoothstep(-.037,.069,y));
    float band=smoothstep(.047,.109,.124-abs(x))*smoothstep(.04,.76,stripe)*smoothstep(-.047,.03,y);
    base=mix(back,vec3(.015,.073,.087),band*.79);
    float cheek=x-.061-.009*cos((y-.004)*50.);
    base*=1.-.53*exp(-sq(cheek*430.))*(1.-smoothstep(.029,.059,abs(y)));
    float lateral=exp(-sq((y-.011*sin((x+.12)*19.))*285.));
    base=mix(base,vec3(1.07,.639,.081),.65*lateral*(1.-smoothstep(.033,.077,x)));
    base=mix(base,vec3(1.09,.607,.018),1.-smoothstep(-.121,-.061,x));
    // Resolve staggered scale rows only when the fish swims close.
    if(d<2.7){
      vec2 q=vec2(x*114.,y*129.);
      q.x+=.5*mod(floor(q.y),2.);
      float scale=length(fract(q)-.5);
      float edge=smoothstep(.361,.465,scale);
      float sheen=(.55+.45*sin(14.*n.z+91.*x+12.*pattern))*smoothstep(.19,.76,n.y+.46);
      float blend=(1.-smoothstep(1.06,2.7,d))*(1.-smoothstep(.044,.081,x));
      base+=blend*(vec3(.051,.135,.156)*edge*sheen-.113*base*(1.-edge));
    }
    base*=1.-.76*smoothstep(.138,.158,x)*exp(-sq((y+.006)*560.));
    if(x>.093&&x<.124){
      vec2 uv=(Q.xy-vec2(.108,.018))/.0131;
      float radius=length(uv);
      base=mix(vec3(.004,.012,.018),base,smoothstep(.56,.7,radius));
      base=mix(base,vec3(.94,.54,.08),smoothstep(.5,.77,radius)*(1.-smoothstep(.77,1.,radius)));
      base+=vec3(1.77,2.12,2.17)*exp(-38.*sq(length(uv-vec2(.21,.32))));
      gloss*=mix(.19,1.,smoothstep(.85,1.,radius));
    }
  }
  if(k==51.||k==53.){
    float ray=.5+.5*cos(Tex.x*75.398);
    base*=vec3(1.03,.94,.87)*(.54+.47*Tex.y+.26*ray);
    if(k==53.)base=mix(base,vec3(.37,.517,.408),.41);
    base+=vec3(.34,.245,.132)*smoothstep(.86,1.,Tex.y);
  }
  if(k>=40.&&k<50.){
    float beat=now*1.67+.31*Q.z;
    vec3 light=mix(vec3(.61,.224,.94),vec3(.184,.889,1.18),Tex.y);
    float g;
    if(k==40.){
      float rim=pow(sat(Tex.y),14.);
      float vein=pow(.5+.5*cos(100.531*Tex.x+.41*sin(7.*Tex.y)),10.);
      float split=pow(.5+.5*sin(201.062*Tex.x+cos(14.*Tex.y)),8.);
      vec2 centre=abs(Q.xz)-vec2(.074);
      float clover=exp(-sq((length(centre)-.057)*81.))*(1.-smoothstep(.067,.11,-centre.y-centre.x));
      g=.029+.39*f+.24*vein*(.64+.36*Tex.y)+.46*rim+.068*split+.29*clover;
      light+=vec3(.77,.27,.25)*clover;
    }else{
      g=(k==42.?.45:.29)*(.41+.46*f+.18*sin(38.*Tex.y+beat))*(1.-.89*Tex.y);
      light=mix(vec3(.98,.671,1.09),vec3(.328,.671,1.17),Tex.y);
    }
    float strength=(.84+.12*night+.062*cos(beat))*exp(-d*.095);
    gl_FragColor=vec4(hdr(light*max(.0,g))*strength,encodeDepth(P.y,d));return;
  }
  mediump vec3 amb=mix(vec3(.122,.18,.2),vec3(.39,.52,.64),n.y*.5+.5);
  mediump vec3 c=base*(amb+vec3(1.08,.99,.92)*facing);
  mediump float wave=texture2D(waveMap,P.xz*.384+now*vec2(.017,-.014)+P.y*.08).b;
  if(P.y<0.)c*=.84+.98*wave*wave;
  c+=vec3(.71,.89,1.)*(.57*gloss+.184*f);
  if(k>=50.&&k<52.)c+=base*.46;
  if(k>=60.){
    if(k==60.){
      float eyeDist=length(Q.xy-vec2(.227,.082));
      base=mix(vec3(.013,.017,.019),base,smoothstep(.007,.016,eyeDist));
      base*=mix(vec3(.52,.61,.68),vec3(1.),smoothstep(-.083,.036,Q.y));
    }else{
      float web=abs(fract(Tex.y*19.+.38*Tex.x)-.5);
      base*=.84+.16*smoothstep(.0,.12,web);
      base+=vec3(.42)*smoothstep(.56,.84,Tex.y)*smoothstep(.74,.97,Tex.x);
    }
    c=base*(.42+.72*facing+.24*abs(n.y));
  }

  if(night>.5){
    c*=vec3(.21,.36,.58);
    c+=vec3(.015,.202,.42)*f*(.52+.63*wave);
    if(k>=60.)c*=.38;
  }
  gl_FragColor=vec4(hdr(c),encodeDepth(P.y,d));
}`;
module.exports={vertex,fragment};
