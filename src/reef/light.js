'use strict';
const tide=require('./tide.js');
// Reef geometry uses the same linear colour and signed depth encoding as the swimmer and water passes.
const vertex=`
precision highp float;
attribute vec3 position, normal, color;
attribute vec2 uv;
attribute float part;
uniform mat4 projectionMatrix,viewMatrix,modelMatrix;
uniform vec3 eye;
uniform float now;
varying vec3 P,N,C,Q;
varying float K;
varying vec2 Tex;
void main(){
  vec3 p=position;
  float a=now*.93+position.x*.61+position.z*.31;
  if(part==3.)p+=vec3(.108*sin(a*1.4),.062*cos(a),.134*sin(a))*uv.y;
  if(part==10.)p.xz+=vec2(sin(a*1.46),cos(a*.76))*.096*uv.y*uv.y;
  if(part==22.)p.xz+=vec2(.133*cos(a),.095*sin(a*.83))*uv.y*uv.y;
  if(part==18.){
    float lift=sin(4.82*now-5.*uv.x+position.z);
    p.x+=.143*uv.x*lift;p.z+=.08*uv.x*lift;p.y+=.081*uv.x*cos(a*5.);
  }
  if(part==19.){
    float offset=(uv.x-.5)*color.y;
    p.x-=offset;
    vec2 localEye=(vec4(eye-modelMatrix[3].xyz,0.)*modelMatrix).xz;
    vec2 dir=normalize(localEye-p.xz);
    float t=now*1.48+dot(p.xz,vec2(.37,.09));
    p.xz+=vec2(dir.y,-dir.x)*(offset+.024*p.y*sin(t));
    p.y+=.061*sin(t)+.018*offset*cos(t);
  }
  P=(modelMatrix*vec4(p,1.)).xyz;N=mat3(modelMatrix)*normal;
  Q=p;C=color;Tex=uv;K=part;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;

const shadowVertex=`
precision highp float;
attribute vec3 position;
attribute float part;
varying float y;
void main(){
  vec2 plane=position.xz-position.y*vec2(.35,-.77)/.65;
  y=.5+position.y/48.;
  // Neither the sea fans nor offshore cards may cast a rectangular shadow.
  gl_Position=part==22.||part==2.||part==19.?vec4(2.,2.,2.,1.):vec4(plane/38.,1.-2.*y,1.);
}`;
const fragment=tide.lighthouse+`
uniform float mirror;
uniform sampler2D mineral,fanMap,canopy,rockMap,islets,yachts,plaster;
uniform vec4 reefShade;
varying vec3 P,N,C,Q;
varying float K;
varying vec2 Tex;
void main(){
  if(mirror>.5&&((eye.y<0.&&P.y<-.015)||(eye.y>=0.&&P.y>.015)))discard;
  float d=length(eye-P);
  vec3 V=(eye-P)/max(.001,d),n=normalize(N+vec3(.000001));
  if(dot(n,V)<0.)n=-n;
  float kind=floor(K+.5);
  if(kind==19.){
    vec4 boat=texture2D(yachts,vec2(.5*(C.x+Tex.x),1.-Tex.y));
    if(boat.a<.36)discard;
    vec3 c=boat.rgb*boat.rgb;
    if(night>.5)c=c*vec3(.092,.113,.24)+beaconLight(-V,d);
    else c=mix(c*vec3(.99,1.05,1.13),vec3(.44,.68,.79),1.-exp(-.0032*d));
    gl_FragColor=vec4(hdr(c),encodeDepth(P.y,d));return;
  }
  if(kind==2.){
    // One texture lookup includes the cliff relief, sunlight and high foliage.
    vec4 cliff=texture2D(islets,C.xy+vec2(.25*Tex.x,.005+.488*(1.-Tex.y)));
    if(cliff.a<.47)discard;
    float face=.42+.58*sat(dot(n,sun));
    float base=.24+.76*smoothstep(-.08,1.28,P.y);
    vec3 c=cliff.rgb*cliff.rgb*C.z*base*face;
    float air=1.-exp(-.0018*d-.000047*d*d);
    if(night>.5){
      c=mix(c*vec3(.065,.091,.195)+vec3(.002,.002,.009),vec3(.046,.047,.149),air);
      c+=beaconLight(-V,d);
    }else c=mix(c,vec3(.38,.632,.764),air);
    gl_FragColor=vec4(hdr(c),encodeDepth(P.y,d));return;
  }
  vec2 coord=Q.xz+Q.y*vec2(.32,.67);
  vec3 tex=texture2D(mineral,coord*.16).rgb;
  float facing=max(0.,dot(n,sun));
  vec3 surface=C;
  float ao=1.;
  float rim=pow(1.-sat(dot(n,V)),3.);
  if(kind==0.){
    vec3 sediment=texture2D(mineral,Q.xz*1.3).rgb;
    float wind=texture2D(waveMap,Q.xz*.093).g;
    float sand=sin(25.*Q.z+Q.x*6.1+sin(Q.x*1.7)+wind*4.4+tex.g*4.);
    float shells=smoothstep(.66,.94,sediment.r);
    surface*=.45+sediment.g*.44+.47*tex.r+.108*sand+.37*shells;
    surface*=.77+.23*smoothstep(.0,.38,P.y);
    float damp=smoothstep(.0,.065,abs(P.y)-.022*tex.b-.015*sin(now*1.85));
    surface+=.72*(1.-damp);
    float crown=noise(Q.xz*.83+vec2(1.4,.13));
    ao=mix(.39+.34*crown,1.,smoothstep(-.72,.5,1.03-Q.y));
  }else if(kind==1.){
    // The quarry texture contains value and two normal channels. Blend projections in
    // island space, so veins stay in place while the whole island turns past the camera.
    vec2 upright=vec2(Q.y*.104+Q.x*.012,Q.y*.097-Q.z*.017);
    vec3 ca=texture2D(mineral,vec2(.121*Q.x+.02*Q.z,upright.x)).rgb;
    vec3 cb=texture2D(mineral,vec2(.124*Q.z-.02*Q.x,upright.y)).rgb;
    vec3 localN=vec3(n.x*cos(orbit)+n.z*sin(orbit),n.y,n.z*cos(orbit)-n.x*sin(orbit));
    vec3 weights=localN*localN;
    vec3 rock=ca*weights.z+cb*weights.x+tex*weights.y;
    // The same granite map used on the lake shore supplies a rougher second scale
    // to the cliffs above water. Keep the coral garden's limestone untouched.
    float dry=smoothstep(-.2,.27,Q.y);
    vec2 plane=vec2(Q.x*.152-Q.z*.105,Q.y*.25+Q.z*.037);
    vec3 fracture=texture2D(rockMap,plane+.035*rock.gb).rgb;
    rock=mix(rock,fracture,.55*dry);
    vec2 tilt=rock.gb-.5;
    vec3 bevel=normalize(n+vec3(tilt.x,tilt.y,-tilt.x)*vec3(.73,.72,.42));
    facing=.28*facing+.72*sat(dot(bevel,sun));
    float mask=noise(vec2(Q.x*.51-Q.z*.38,Q.y*1.84+rock.r*.27));
    float fissure=smoothstep(.089,.49,rock.r);
    float foliage=noise(Q.xz*.92+Q.y*.126);
    float roughness=smoothstep(.25,.63,rock.r+.19*mask);
    float karst=noise(vec2(3.3*(Q.x+.74*Q.z)+.13*Q.y,.53*Q.y+rock.g));
    float wall=.37*mask+.63*karst;
    surface*=.09+fissure*(.036+.45*wall+.88*rock.r)+.31*roughness;
    surface*=.63+.52*smoothstep(.13,.54,fissure+.26*karst);
    surface*=mix(1.,.42+.79*fracture.r+.18*wall,dry);
    surface+=vec3(.119,.101,.082)*smoothstep(.61,.89,rock.r)*smoothstep(.01,.69,bevel.y);
    float ledge=smoothstep(.18,.85,bevel.y*.82+.59*foliage+.22*mask-.145);
    float trees=smoothstep(.18,.65,(Q.y-.12)*.235+foliage*.31)*ledge;
    vec3 scrub=mix(vec3(.021,.079,.03),vec3(.145,.256,.039),sat(.12+.34*mask+.71*rock.r));
    float scrubEdge=smoothstep(.19,.77,foliage*1.23-.24*karst);
    surface=mix(surface,scrub*(.23+.83*foliage+.58*rock.r),.94*trees*scrubEdge);
    surface+=vec3(.097,.083,.064)*exp(-2.42*abs(P.y-.39))*karst;
    surface*=.37+.63*smoothstep(.03,.57,abs(P.y)+.08*mask);
    ao=(.64+.36*smoothstep(-.3,1.1,P.y))*(.63+.47*fissure);
  }else if(kind==3.||kind==10.){
    float edge=abs(Tex.x-.5)*2.;
    float frond=fract(Tex.y*21.-edge*2.81+.22*sin(31.*Tex.y));
    if(kind==3.&&edge>.23&&frond<.21*edge+sin(143.*Tex.y)*.04)discard;
    surface*=1.12+.36*frond+.21*abs(sin(293.*Tex.y));
    facing=.23+.47*abs(dot(n,sun))+.32*Tex.y;
    ao=.58+.42*Tex.y;
  }else if(kind==4.){
    vec2 sprig=Tex*vec2(2.,1.12)+C.gb*6.4;
    float leaf=texture2D(canopy,sprig).r;
    if(leaf<.097+.28*rim)discard;
    surface*=.16+.48*leaf+1.86*leaf*leaf;
    surface+=vec3(.073,.078,.009)*pow(leaf,3.);
    ao=.47+.42*Tex.y+.15*n.y;
    facing=.21+.47*facing+.16*leaf;
  }else if(kind==11.){
    float w=abs(Tex.x-.5)*2.;
    if(w>pow(max(1.e-5,sin(Tex.y*3.14159)),.53))discard;
    float side=abs(Tex.x-.5);
    float veins=sin(57.*Tex.y-18.*side);
    surface*=.54+.64*Tex.y-.32*w+.08*veins+.18*(1.-smoothstep(.0,.054,side));
    facing=.36+.45*abs(dot(n,sun));
  }else if(kind==5.){
    surface*=.67+.223*tex.g+.22*sin(72.*P.y+.93*tex.r);
  }else if(kind==6.){
    surface*=.77+.26*tex.g+.125*noise(Q.xz*3.22+Q.y*.64);
  }else if(kind==7.){
    vec3 ray=reflect(-V,n);
    float prism=.5+.5*cos(82.*Tex.y);
    float lamp=exp(-sq(3.8*(Tex.y-.49))-sq(5.*(1.-dot(V,n))));
    surface=mix(vec3(.012,.046,.052),vec3(.35,.61,.74),smoothstep(-.03,.24,ray.y));
    surface*=.53+.43*prism+.47*rim;
    surface+=vec3(1.8,.98,.29)*lamp*(.46+.54*prism);
  }else if(kind==24.){
    // Limewash runs continuously across the red and white bands.
    float base=1.-step(1.6,Q.y);
    float y=Q.y*mix(3.9,3.04,base);
    vec2 cell=vec2(Tex.x*mix(14.,23.,base)+.5*mod(floor(y),2.),y);
    vec2 edge=abs(fract(cell+.014*(tex.gb-.5))-.5);
    float mortar=smoothstep(.437,.5,max(edge.x,edge.y));
    vec2 wall=vec2(Tex.x*mix(2.,4.,base),Q.y*.34);
    float lime=texture2D(plaster,wall).r;
    float runoff=texture2D(plaster,wall*vec2(3.,.31)+.12).r;
    float stains=1.-smoothstep(.12,.54,runoff*.72+lime*.28);
    float wear=exp(-2.7*abs(Q.y-1.81))+exp(-2.9*abs(Q.y-7.26));
    surface*=.12+1.53*lime+.18*runoff+.16*tex.r;
    surface*=1.-(.065+.32*base)*mortar*(1.-smoothstep(13.,32.,d));
    surface=mix(surface,vec3(.13,.085,.041),(.19+.61*wear)*stains);
    ao=(.5+.5*smoothstep(.04,.84,Q.y))*(1.-.46*wear);
    float band=abs(abs(Q.y-4.965)-.815);
    surface*=1.-.19*(1.-smoothstep(.005,.051,band));
  }else if(kind==25.){
    float salt=texture2D(plaster,coord*.76).r;
    float wet=1.-smoothstep(.0,.46,P.y+.21*salt);
    surface*=(.45+.74*salt+.27*tex.r)*(1.-.38*wet);
    surface=mix(surface,vec3(.074,.099,.045),wet*(.28+.37*tex.g));
    ao=.53+.29*abs(n.y)+.18*salt;
  }else if(kind==26.){
    float seam=smoothstep(.36,.5,abs(fract(32.*Tex.x)-.5));
    float streak=texture2D(plaster,vec2(Tex.x*8.,Q.y)).r;
    surface*=.49+.84*streak-.22*seam;
    surface+=vec3(.42,.29,.21)*pow(sat(dot(reflect(-V,n),sun)),24.);
  }else if(kind==15.){
    float slat=fract(Q.y*6.1);
    surface*=(.71+.43*tex.r)*(.79+.21*smoothstep(.04,.15,slat));
    ao=.54+.46*smoothstep(.0,.61,2.72-P.y);
  }else if(kind==16.){
    vec3 ray=reflect(-V,n);
    vec3 glass=mix(vec3(.038,.115,.127),vec3(.46,.784,.93),sat(.25+ray.y*.72));
    surface=glass*(.74+.29*noise(vec2(ray.x+ray.z,ray.y)*8.13));
    facing=.41+.31*rim;ao=1.;
  }else if(kind==17.){
    vec2 tile=fract(Tex*vec2(33.,11.));
    float depth=.5+.5*cos(tile.x*6.283);
    surface*=(.76+.32*tex.r+.41*depth)*(.76+.24*smoothstep(.86,.99,1.-tile.y));
    ao=.55+.45*smoothstep(-.2,.7,n.y);
  }else if(kind==18.){
    surface*=.92+.16*tex.r;
    facing=.38+.68*abs(dot(n,sun));
    ao=1.23;
  }else if(kind==12.){
    float fan=cos(100.531*Tex.x+1.3*sin(Tex.y*12.));
    float rib=sin(58.*Tex.y+fan+tex.g*3.);
    surface*=.61+.087*fan+.21*pow(.5+.5*rib,3.)+.51*tex.r;
    surface=mix(surface,vec3(1.16,.99,.69),.87*smoothstep(.935,.992,Tex.y));
    ao=.34+.68*Tex.y;
  }else if(kind==13.||kind==14.){
    float spots=noise(vec2(Tex.x*64.,Tex.y*26.)+Q.xz*19.);
    surface*=.66+.46*smoothstep(.25,.28,spots)+.36*tex.r;
  }else if(kind==9.){
    surface*=.77+.43*noise(59.*Q.xz+Q.y*42.);
  }else if(kind==22.){
    float vein=texture2D(fanMap,vec2(Tex.x,1.-Tex.y)).r;
    if(vein<mix(.34,.187,smoothstep(2.,9.,d)))discard;
    surface*=.23+1.8*vein*vein;
    surface+=vec3(.46,.227,.091)*smoothstep(.73,.91,vein);
    facing=.44+.48*abs(dot(n,sun));ao=.46+.54*Tex.y;
  }else if(kind==20.||kind==21.){
    vec2 plane=vec2(Q.x+.4*Q.z,Q.y);
    float patina=noise(plane*3.72+.49*tex.gb);
    float pits=texture2D(mineral,plane*.94).r;
    float joint=abs(fract(Q.y*1.22+tex.b*.084)-.5);
    float groove=.5-.5*cos(100.531*Tex.x);
    surface*=.37+.59*tex.r+.52*pits;
    surface*=.53+.47*smoothstep(.006,.034,joint);
    surface*=.76+.24*groove;
    float moss=smoothstep(.46,.71,.63*patina+.3*pits+.18*n.y);
    surface=mix(surface,vec3(.031,.213,.133)*(.36+patina),moss);
    ao=.33+.67*smoothstep(-5.,-1.24,Q.y);
    if(kind==21.)surface+=vec3(.39,.197,.041)*smoothstep(.38,.78,pits);
  }else if(kind==8.){
    vec2 uv=coord*.47;
    float grit=texture2D(mineral,uv).r;
    float crust=texture2D(waveMap,uv*.58).g;
    surface*=.39+.83*grit+.53*crust;
    surface=mix(surface,vec3(.038,.167,.078),smoothstep(.44,.88,crust+.12*n.y));
    ao=.46+.44*Tex.y;
  }else{
    surface*=.77+.51*tex.r+.26*cos(Tex.x*98.+Tex.y*81.);
    ao=.58+.42*Tex.y;
  }
  vec3 amb=mix(vec3(.15,.167,.142),vec3(.49,.632,.773),n.y*.5+.5);
  vec2 lightPos=.5+(Q.xz-Q.y*vec2(.35,-.77)/.65)/76.;
  float shade=0.;
  if(max(abs(lightPos.x-.5),abs(lightPos.y-.5))<.497&&kind!=3.){
    vec2 t=lightPos*2048.,f=fract(t),cell=(floor(t)+.5)/2048.;
    vec3 wx=vec3(.5*(1.-f.x)*(1.-f.x),.5+f.x-f.x*f.x,.5*f.x*f.x);
    vec3 wy=vec3(.5*(1.-f.y)*(1.-f.y),.5+f.y-f.y*f.y,.5*f.y*f.y);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      float w=(x<0?wx.x:x>0?wx.z:wx.y)*(y<0?wy.x:y>0?wy.z:wy.y);
      float height=(dot(texture2D(solar,cell+vec2(float(x),float(y))/2048.).rg,vec2(1.,1./255.))-.5)*48.;
      shade+=w*smoothstep(.063,.223,height-Q.y);
    }
  }
  vec3 c=surface*ao*((.56-.18*shade)*amb+vec3(1.08,.99,.84)*facing*(1.-.94*shade));
  if(P.y<0.){
    vec2 ca=coord*.34;
    float below=reefShade.y-P.y;
    if(reefShade.w>.0&&below>0.){
      vec2 offset=P.xz-reefShade.xz+below*sun.xz/sun.y;
      float spread=reefShade.w+.14*below;
      float shadow=1.-smoothstep(.18*spread,1.27*spread,length(offset));
      c*=1.-.68*shadow;
    }
    vec3 wave=texture2D(waveMap,ca+vec2(.037,-.017)*now).rgb;
    float flick=texture2D(waveMap,ca.yx*.68+.039*wave.rg+vec2(.025,.036)*now).b;
    float pool=pow(sat(wave.b*.72+flick*.63),3.);
    c*=vec3(.78,1.22,1.23)*(.9+1.8*pool+.34*flick)*(1.-.39*shade);
    c+=vec3(.68,1.12,1.21)*pool*(.49+.58*facing)*(1.-.65*shade);
    if((kind>=9.&&kind<=14.)||kind==22.)c+=surface*vec3(.84,.34,.24)*(.79+.66*rim);
    c*=exp(P.y*vec3(.079,.018,.01));
  }else{
    c*=.78+.22*smoothstep(.05,.77,P.y);
    c=mix(c,vec3(.369,.602,.771),1.-exp(-.0016*d-.000046*d*d));
  }
  ${tide.land}
  gl_FragColor=vec4(hdr(c),encodeDepth(P.y,d));
}`;
const sky=`
varying vec2 st;
uniform float mirror;
float cloud(vec2 p){
  mat2 m=mat2(1.76,-1.181,1.181,1.76);
  return .51*noise(p)+.29*noise(m*p)+.133*noise(m*m*p)+.067*noise(m*m*m*p);
}
${tide.sky}
void main(){
  vec3 ray=getRay(st);
  float cosA=cos(orbit),sinA=sin(orbit);
  vec2 xz=mat2(cosA,-sinA,sinA,cosA)*ray.xz;
  float h=max(.0,ray.y);
  if(night>.5){
    vec3 c=tideSky(ray,xz,h,1.-smoothstep(-.014,.002,ray.y));
    gl_FragColor=vec4(hdr(c),mirror>.5?.0:(ray.y<-.003?.014:1.));return;
  }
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
