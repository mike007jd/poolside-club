'use strict';
const tide=require('./tide.js');
const palms=require('../palm.js');
// Reef geometry uses the same linear colour and signed depth encoding as the swimmer and water passes.
const vertex=`
precision highp float;
attribute vec3 position, normal, color;
attribute vec2 uv,bakeUV;
varying vec2 chart;
attribute float part;
uniform mat4 projectionMatrix,viewMatrix,modelMatrix;
uniform vec3 eye;
uniform float now;
varying vec3 P,N,C,Q;
varying float K;
varying vec2 Tex;
${palms.breeze}
void main(){
  vec3 p=position;
  float a=now*.93+position.x*.61+position.z*.31;
  if(part==27.)p.xz+=vec2(.018*sin(a),.009*cos(a*.67))*(1.-uv.y);
  if(part==69.)p=windBend(p,uv,now);
  if(part==70.)p=mix(p,windBend(p,uv,now),.24);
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
  Q=p;C=color;Tex=uv;K=part;chart=bakeUV;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;

const shadowVertex=`
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute float part;
varying vec3 leafUV;
void main(){
  leafUV=vec3(uv,part);
  vec2 plane=position.xz-position.y*vec2(.35,-.77)/.65;
  float y=.5+position.y/48.;
  // Neither the sea fans nor offshore cards may cast a rectangular shadow.
  gl_Position=part==22.||part==2.||part==19.?vec4(2.,2.,2.,1.):vec4(plane/38.,1.-2.*y,1.);
}`;
const shadowFragment=`
precision highp float;
uniform sampler2D plantMap,pinnaMap,fernMap;
varying vec3 leafUV;
void main(){
  float k=floor(leafUV.z+.5);
  if(k==27.&&texture2D(plantMap,leafUV.xy).a<.43)discard;
  if(k==69.&&texture2D(pinnaMap,leafUV.xy).a<.455)discard;
  if(k==70.&&texture2D(fernMap,leafUV.xy).a<.39)discard;
}`;
const fragment=tide.lighthouse+`
uniform float mirror;
uniform sampler2D mineral,fanMap,plantMap,fernMap,rockMap,islets,yachts,plaster;
uniform sampler2D indirectMap;
varying vec2 chart;
${palms.fronds}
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
    }else c=mix(c,vec3(.465,.642,.736),air+.18*(1.-air)*smoothstep(14.,52.,d));
    gl_FragColor=vec4(hdr(c),encodeDepth(P.y,d));return;
  }
  vec2 coord=Q.xz+Q.y*vec2(.32,.67);
  mediump vec3 tex=texture2D(mineral,coord*.16).rgb;
  mediump float facing=max(0.,dot(n,sun));
  mediump vec3 surface=C;
  mediump float ao=1.;
  mediump float rim=pow(1.-sat(dot(n,V)),3.);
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
    if(Q.y>.22){
      vec2 q=vec2(Q.x+.43*Q.y,Q.z+.69*Q.y);
      vec3 bed=texture2D(rockMap,q*.56).rgb;
      float humus=smoothstep(.32,.83,Q.y+.29*(bed.r-.5)+.23*(crown-.5));
      surface=mix(surface,bed*bed*mix(vec3(.58,.48,.28),vec3(.27,.53,.092),crown),humus*.82);
    }
    ao=mix(.39+.34*crown,1.,smoothstep(-.72,.5,1.03-Q.y));
  }else if(kind==1.){
    // The quarry texture contains value and two normal channels. Blend projections in
    // island space, so veins stay in place while the whole island turns past the camera.
    vec2 upright=vec2(Q.y*.104+Q.x*.012,Q.y*.097-Q.z*.017);
    vec3 ca=texture2D(mineral,vec2(.121*Q.x+.02*Q.z,upright.x)).rgb;
    vec3 cb=texture2D(mineral,vec2(.124*Q.z-.02*Q.x,upright.y)).rgb;
    vec3 localN=vec3(n.x*cos(orbit)+n.z*sin(orbit),n.y,n.z*cos(orbit)-n.x*sin(orbit));
    vec3 face=cross(dFdx(Q),dFdy(Q));
    face*=inversesqrt(max(1.e-16,dot(face,face)));
    vec3 weights=mix(localN*localN,face*face,.61);
    vec3 rock=ca*weights.z+cb*weights.x+tex*weights.y;
    // Anchor the cliff texture in island space. Perturb the projected
    // coordinates with the existing fine-scale stone normals.
    vec2 tilt=rock.gb-.5;
    vec3 bevel=normalize(n+vec3(tilt.x,tilt.y,-tilt.x)*vec3(.73,.72,.42));
    facing=.28*facing+.72*sat(dot(bevel,sun));
    float mask=noise(vec2(Q.x*.51-Q.z*.38,Q.y*1.84+rock.r*.27));
    float fissure=smoothstep(.089,.49,rock.r);
    vec3 q=.298*Q+.012*rock.rgb;
    vec3 w=weights*weights;
    w/=dot(w,vec3(1.));
    vec3 chips=texture2D(rockMap,q.zy+vec2(.17,.37)).rgb*w.x+
               texture2D(rockMap,q.xz).rgb*w.y+texture2D(rockMap,q.xy+vec2(.52,.26)).rgb*w.z;
    float coarse=dot(chips,vec3(.33,.54,.13));
    float stratum=texture2D(rockMap,.119*vec2(Q.z+.67*Q.x,Q.y+.43*Q.z)).g;
    float pore=smoothstep(.26,.64,coarse+.37*(stratum-.52));
    surface=chips*chips*(.42+.67*pore+.42*mask)*(.74+.62*stratum);
    surface*=vec3(1.12,1.09,1.04)*(.67+.64*C);
    float growth=smoothstep(.46,.77,mask*.33+.63*stratum+.23*n.y+.18*rock.g-.12);
    float ledge=1.-smoothstep(.8,4.07,length(Q.xz-vec2(8.1,-6.35)));
    growth+=.51*ledge*smoothstep(.23,.75,mask+rock.g*.23);
    surface=mix(surface,surface*vec3(.42,.712,.127),sat(growth)*smoothstep(.28,1.8,Q.y));
    float level=Q.y+.16*(stratum-.5)+.08*tilt.x;
    float wet=(1.-smoothstep(.19,.54,level))*smoothstep(-.56,-.04,Q.y);
    surface*=1.-wet*.52;
    surface+=wet*vec3(.86,.86,.71)*smoothstep(.63,.82,coarse+.119*rock.g)*(.28+.59*mask);
    float glisten=pow(sat(dot(reflect(-V,bevel),sun)),18.);
    surface+=wet*(vec3(.11,.209,.234)*rim+.108*glisten*sat(2.4*coarse-1.02)*pore);
    ao=(.48+.56*smoothstep(-.15,.93,abs(Q.y)))*(.49+.58*fissure);
  }else if(kind==27.){
    vec4 shoot=texture2D(plantMap,Tex,-.32);
    if(shoot.a<.43)discard;
    vec3 leaf=shoot.rgb/shoot.a;
    surface*=leaf*leaf;
    facing=.28+.46*abs(dot(n,sun))+.16*(1.-Tex.y);
    ao=.86-.36*Tex.y;
  }else if(kind==70.){
    vec4 frond=texture2D(fernMap,Tex,-.36);
    if(frond.a<.39)discard;
    vec3 green=frond.rgb/frond.a;
    surface*=green*green;
    ao=.48+.58*Tex.x;
    facing=.35+.59*abs(dot(n,sun));
  }else if(kind==71.){
    surface*=.57+.83*tex.r;
    ao=.59+.38*Tex.y;
  }else if(kind==68.){
    surface=bark(Tex,Q);
  }else if(kind==69.){
    surface=pinnae(Tex,Q,n);
    facing=.26+.63*abs(dot(n,sun));
    ao=.62+.42*Tex.x;
  }else if(kind==10.){
    float edge=abs(Tex.x-.5)*2.;
    float frond=fract(Tex.y*21.-edge*2.81+.22*sin(31.*Tex.y));
    surface*=1.12+.36*frond+.21*abs(sin(293.*Tex.y));
    facing=.23+.47*abs(dot(n,sun))+.32*Tex.y;
    ao=.58+.42*Tex.y;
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
    float chips=texture2D(rockMap,vec2(Q.x+Q.z,-Q.y)*1.47).r;
    surface*=.37+.18*tex.g+.98*chips+.11*noise(Q.xz*3.22+Q.y*.64);
  }else if(kind==7.){
    vec3 ray=reflect(-V,n);
    float prism=.5+.5*cos(82.*Tex.y);
    float lamp=exp(-sq(3.8*(Tex.y-.49))-sq(5.*(1.-dot(V,n))));
    float slat=smoothstep(.38,.496,abs(fract(Tex.x*12.)-.5));
    surface=mix(vec3(.012,.046,.052),vec3(.29,.49,.57),smoothstep(-.03,.24,ray.y));
    surface*=(.62+.31*prism+.47*rim)*(1.-.67*slat);
    surface+=vec3(2.39,1.14,.32)*lamp*(.46+.54*prism);
    surface+=vec3(.53,.38,.15)*(1.-smoothstep(.012,.03,abs(abs(Tex.y-.5)-.39)));
  }else if(kind==24.){
    if(Q.y>1.6){
      // A single unwrapped wall. Keep the texture seam behind the tower.
      float row=clamp((7.38-Q.y)/5.54,.006,.995);
      vec3 lime=texture2D(plaster,vec2(Tex.x,row)).rgb;
      float wear=exp(-2.7*abs(Q.y-1.81))+exp(-2.9*abs(Q.y-7.26));
      float pitting=smoothstep(.12,.79,lime.r);
      surface=lime*lime*vec3(1.33,1.35,1.39)*(.64+.41*pitting+.15*tex.r);
      surface*=mix(vec3(1.),vec3(.82,.59,.45),wear*(1.-pitting));
      ao=1.-.52*wear;
    }else{
      vec2 cell=vec2(Tex.x*20.+.5*mod(floor(Q.y*3.72),2.),Q.y*3.72);
      vec2 edge=abs(fract(cell+.026*(tex.gb-.5))-.5);
      float joint=smoothstep(.412,.488,max(edge.x,edge.y));
      vec3 stone=texture2D(rockMap,vec2(Tex.x*4.1,Q.y*.37)).rgb;
      float relief=.19+.89*stone.r+.29*tex.r;
      surface*=relief*(.95+.22*hash(floor(cell))-.58*joint);
      ao=.35+.61*smoothstep(.11,1.,Q.y);
    }
  }else if(kind==25.){
    // The dominant axis must rotate with the island, as do the stone
    // coordinates. A world-space test stretches a riser into stripes.
    vec2 local=vec2(dot(n.xz,vec2(cos(orbit),sin(orbit))),dot(n.xz,vec2(-sin(orbit),cos(orbit))));
    vec2 face=abs(n.y)>.59?Q.xz:vec2(abs(local.y)>.63?Q.x:Q.z,-Q.y);
    vec3 stone=texture2D(rockMap,face*.719).rgb;
    float salt=texture2D(rockMap,face*1.93).g;
    float wet=1.-smoothstep(.09,.69,P.y+.24*salt-.1);
    surface*=(.07+1.27*stone+.46*salt+.19*tex.r)*(1.-.41*wet);
    surface=mix(surface,vec3(.074,.099,.045),wet*(.18+.47*tex.g));
    surface+=wet*.9*smoothstep(.76,.83,salt)*smoothstep(.59,.8,stone.g);
    ao=.72+.27*abs(n.y)+.24*salt;
  }else if(kind==28.){
    vec2 uv=vec2(dot(Q.xz,vec2(-.408,.913))*3.6,Q.y*.46);
    float grain=texture2D(rockMap,uv).g;
    vec3 wood=mix(vec3(.045,.208,.202),vec3(.165,.34,.276),grain);
    float patina=smoothstep(.61,.82,grain+.34*tex.r);
    surface=mix(wood,vec3(.24,.155,.09),patina)*(.5+.92*grain);
    surface*=.53+.47*smoothstep(.012,.09,min(Tex.x,1.-Tex.x));
    surface*=.72+.28*smoothstep(1.71,2.16,Q.y);
  }else if(kind==29.){
    float rust=texture2D(rockMap,coord*1.52).r;
    float salt=smoothstep(.51,.87,rust+.34*tex.g);
    vec3 spec=vec3(.74,.56,.32)*pow(sat(dot(reflect(-V,n),sun)),19.)+.065*rim;
    surface=mix(surface,vec3(.422,.113,.032),.56*salt*salt)*(.72+.66*rust)+spec;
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
  mediump vec3 amb=mix(vec3(.15,.167,.142),vec3(.49,.632,.773),n.y*.5+.5);
  vec2 lightPos=.5+(Q.xz-Q.y*vec2(.35,-.77)/.65)/76.;
  mediump float shade=0.;
  if(max(abs(lightPos.x-.5),abs(lightPos.y-.5))<.497){
    if(mirror>.5){
      float height=(.5-texture2D(solar,lightPos).r)*48.;
      shade=smoothstep(.063,.223,height-Q.y);
    }else if(qualityTier>.5){
      vec2 t=lightPos*solarSize-.5,f=fract(t),cell=(floor(t)+.5)/solarSize;
      vec4 h=(.5-vec4(
        texture2D(solar,cell).r,
        textureOffset(solar,cell,ivec2(1,0)).r,
        textureOffset(solar,cell,ivec2(0,1)).r,
        textureOffset(solar,cell,ivec2(1,1)).r))*48.;
      mediump vec4 s4=smoothstep(.063,.223,h-Q.y);
      shade=mix(mix(s4.x,s4.y,f.x),mix(s4.z,s4.w,f.x),f.y);
    }else{
      vec2 t=lightPos*solarSize,f=fract(t),cell=(floor(t)+.5)/solarSize;
      float inv=1./solarSize;
      vec3 wx=vec3(.5*(1.-f.x)*(1.-f.x),.5+f.x-f.x*f.x,.5*f.x*f.x);
      vec3 wy=vec3(.5*(1.-f.y)*(1.-f.y),.5+f.y-f.y*f.y,.5*f.y*f.y);
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        mediump float w=(x<0?wx.x:x>0?wx.z:wx.y)*(y<0?wy.x:y>0?wy.z:wy.y);
        float height=(.5-texture2D(solar,cell+vec2(float(x),float(y))*inv).r)*48.;
        shade+=w*smoothstep(.063,.223,height-Q.y);
      }
    }
  }
  mediump float bounce=chart.x>0.?clamp(1.39*texture2D(indirectMap,chart).r-.16,.24,1.08):1.;
  mediump vec3 c=surface*ao*((.56-.18*shade)*amb*bounce+vec3(1.08,.99,.84)*facing*(1.-.94*shade));
  if(P.y<0.){
    vec2 ca=coord*.34;
    float below=reefShade.y-P.y;
    if(reefShade.w>.0&&below>0.){
      vec2 offset=P.xz-reefShade.xz+below*sun.xz/sun.y;
      float spread=reefShade.w+.14*below;
      mediump float shadow=1.-smoothstep(.18*spread,1.27*spread,length(offset));
      c*=1.-.68*shadow;
    }
    mediump vec3 wave=texture2D(waveMap,ca+vec2(.037,-.017)*now).rgb;
    mediump float flick=texture2D(waveMap,ca.yx*.68+.039*wave.rg+vec2(.025,.036)*now).b;
    mediump float pool=pow(sat(wave.b*.72+flick*.63),3.);
    c*=vec3(.78,1.22,1.23)*(.9+1.8*pool+.34*flick)*(1.-.39*shade);
    c+=vec3(.68,1.12,1.21)*pool*(.49+.58*facing)*(1.-.65*shade);
    if((kind>=9.&&kind<=14.)||kind==22.)c+=surface*vec3(.84,.34,.24)*(.79+.66*rim);
    c*=exp(P.y*vec3(.079,.018,.01));
  }else{
    c*=.78+.22*smoothstep(.05,.77,P.y);
    // Salt haze builds behind the near waterline. Keep the first few
    // metres, the underwater pass and the moving night beam clear.
    mediump float air=1.-exp(-.0016*d-.000046*d*d);
    mediump float mist=.127*smoothstep(4.,21.,d)+.074*smoothstep(8.,52.,d);
    if(night<.5)c=mix(c,vec3(.498,.615,.697),mist*(1.-.24*smoothstep(2.,11.,P.y)));
    c=mix(c,vec3(.369,.602,.771),air);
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
  // The cloud layer drifts in island space. Crossfade only inside a
  // narrow overlap where the two sides of the panorama meet.
  float u=fract(.81+.318309886*atan(xz.x,-xz.y)+now*.00091);
  float v=clamp(.992-1.06*asin(min(.999,h)),.002,.998);
  vec3 sky=texture2D(horizon,vec2(.92*u,v)).rgb;
  if(u<.086)sky=mix(texture2D(horizon,vec2(.92+.92*u,v)).rgb,sky,smoothstep(0.,.086,u));
  vec3 c=sky*sky*vec3(1.39,1.11,1.25)+vec3(.033,.047,.072);
  c+=vec3(.65,.57,.52)*smoothstep(.68,1.,sky.r);
  c=mix(c,vec3(.051,.16,.452),smoothstep(.61,.936,h));
  c=mix(vec3(.756,1.083,1.29),c,smoothstep(0.,.064,h));
  c+=vec3(1.,.91,.61)*pow(facing,22.);
  c+=vec3(7.,6.9,5.8)*pow(facing,1860.)+vec3(2.,1.61,1.05)*pow(facing,123.);
  float sea=1.-smoothstep(-.014,.002,ray.y);
  c=mix(c,vec3(.023,.323,.486)*(.96+.14*sin(672.*ray.y+sin(now+xz.y))),sea);
  gl_FragColor=vec4(hdr(c),mirror>.5?.0:(ray.y<-.003?.014:1.));
}`;
module.exports={vertex,fragment,sky,shadowVertex,shadowFragment};
