'use strict';
const tide=require('./reef/tide.js');
const evening=require('./night.js');
const {sky,sculpture}=require('./atmosphere.js');
const {windows,mosaic,exterior}=require('./baths.js');
const {rings,rainVert,rainFrag}=require('./rain.js');
const {skinning,lightFrame,contactVert,materials}=require('./materials.js');
const palms=require('./palm.js');
const halls=require('./halls.js');
const screenVert=z=>`
precision highp float;
varying vec2 st;
void main(){
  st=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(2.*st-1.,${z}.,1.);
}
`;
const triVert=screenVert(0),skyVert=screenVert(1);
const root=`
precision highp float;
// One std140 block, updated once for each camera (see device.setView).
// Position and time also occur as individual vertex uniforms.
layout(std140) uniform Environment {
  vec4 eyeTime, lightSpeed, sight, horizontal, vertical, field;
  vec2 lens;
  float night, veil;
};
#define eye eyeTime.xyz
#define now eyeTime.w
#define sun lightSpeed.xyz
#define speed lightSpeed.w
#define look sight.xyz
#define wash sight.w
#define rightV horizontal.xyz
#define upV vertical.xyz
#define fieldInfo field.xyz
uniform sampler2D horizon;
uniform sampler2D outlook;
uniform sampler2D waveMap;
uniform highp sampler2D solar;
vec3 getRay(vec2 tex) {
  vec2 p=(tex*2.-1.)*lens;
  return normalize(look+rightV*p.x+upV*p.y);
}
uniform sampler2D waterMap;
uniform float glint,garden,baths,stillness;
uniform float station,lake,canyon,reef,orbit,eventGlow,eventAge,lights;
uniform float qualityTier,solarSize,contactInv,hasHandShadow;
vec4 waveAt(vec2 xz){
  vec2 uv=(xz-vec2(0.,fieldInfo.x))*fieldInfo.y+.5+fieldInfo.z;
  vec4 h=texture2D(waterMap,uv);
  h.rgb=(255.*h.rgb-128.)*vec3(1./130.,1./130.,.00039216);
  return h*(1.-smoothstep(.417,.485,max(abs(uv.x-.5),abs(uv.y-.5))));
}
float encodeDepth(float y,float d){
  return y<.0?.499-.486*sqrt(min(1.,d/27.)):.504+min(.493,d/90.);
}
float decodeDepth(float a){float m=max(0.,(.499-a)/.486);return 27.*m*m;}
mediump float sat(mediump float v){return clamp(v,0.,1.);}
float sq(float v){return v*v;}
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p),t=fract(p); t=t*t*(3.-2.*t);
  return mix(mix(hash(i),hash(i+vec2(1,0)),t.x),mix(hash(i+vec2(0,1)),hash(i+1.),t.x),t.y);
}
${windows}
vec2 lightUV(vec3 p){return (p.xy-p.z*sun.xy/sun.z+vec2(15.,3.7))/vec2(30.,15.);}
float lightZ(vec2 t){return 19.-texture2D(solar,t).r*38.;}
mediump float shadowFast(vec3 p){
  return 1.-smoothstep(-p.z+.065,-p.z+.208,lightZ(lightUV(p)));
}
vec4 shadowWeights(float f){
  vec2 w=1.-smoothstep(vec2(0.),vec2(2.),vec2(f+1.,f));
  return vec4(w,1.-w);
}
mediump float shadow(vec3 p) {
  vec2 t=lightUV(p)*solarSize-.5;
  vec2 interp=fract(t);
  vec2 cell=(floor(t)+.5)/solarSize;
  if(qualityTier>.5){
    vec4 z=19.-38.*vec4(
      texture2D(solar,cell).r,
      textureOffset(solar,cell,ivec2(1,0)).r,
      textureOffset(solar,cell,ivec2(0,1)).r,
      textureOffset(solar,cell,ivec2(1,1)).r);
    mediump vec4 lit=1.-smoothstep(-p.z+.065,-p.z+.208,z);
    return mix(mix(lit.x,lit.y,interp.x),mix(lit.z,lit.w,interp.x),interp.y);
  }
  vec4 wx=shadowWeights(interp.x),wy=shadowWeights(interp.y);
  mediump float sum=0.;
  float inv=1./solarSize;
  for(int j=0;j<4;j++){
    vec2 row=cell+vec2(0.,float(j-1)*inv);
    vec4 z=19.-38.*vec4(textureOffset(solar,row,ivec2(-1,0)).r,
                         texture2D(solar,row).r,
                         textureOffset(solar,row,ivec2(1,0)).r,
                         textureOffset(solar,row,ivec2(2,0)).r);
    sum+=wy[j]*dot(wx,1.-smoothstep(-p.z+.065,-p.z+.208,z));
  }
  return sum*.25;
}
mediump vec3 hdr(mediump vec3 v){return sqrt(max(vec3(0.),v)*.1);}
mediump vec3 expand(mediump vec3 v){return v*v*10.;}
// The lightmap and distant probe were view-transformed by Cycles. Invert
// the display curve to composite reflection and transmission in linear light.
mediump vec3 radiance(mediump vec3 x){
  mediump vec3 y=pow(clamp((x-.5)*.969+.5,0.,1.),vec3(2.19));
  mediump vec3 a=2.25-2.18*y,b=.058-.67*y;
  return .565*(sqrt(b*b+.604*a*y)-b)/a;
}
vec2 panorama(vec3 r){
  return vec2(.5+atan(r.x,-r.z)*.159154943,(1.35-asin(clamp(r.y,-.215,.972)))/1.57);
}
mediump vec3 haze(mediump vec3 c,float dist){
  return mix(c,vec3(.24,.263,.32),1.-exp(-.00017*dist-.000023*dist*dist));
}
`;
const shadowVert=`
precision highp float;
attribute vec3 position;
attribute float kind;
attribute vec2 uv;
uniform mat4 modelMatrix;
uniform vec3 sun;
varying vec3 maskUV;
void main(){
  vec3 p=(modelMatrix*vec4(position,1.)).xyz;
  maskUV=vec3(uv,kind);
  vec2 q=(p.xy-p.z*sun.xy/sun.z+vec2(15.,3.7))/vec2(30.,15.);
  gl_Position=vec4(q*2.-1.,p.z/19.,1.);
}
`;
const architectureDepth=`
precision highp float;
varying vec3 maskUV;
uniform sampler2D plantMap,pinnaMap;
uniform float garden;
void main(){
  float k=floor(maskUV.z+.5);
  if(k==13.&&garden>.5&&texture2D(plantMap,maskUV.xy).a<.32)discard;
  if(k==69.&&texture2D(pinnaMap,maskUV.xy).a<.45)discard;
}
`;
const shadowFrag=`
precision highp float;
varying float y;
void main(){vec2 rg=fract(vec2(1.,255.)*y);rg.x-=rg.y/255.; gl_FragColor=vec4(rg,0.,1.);}
`;

const skyFrag=venue=>root+roomFlags(venue)+sky+evening.sky+exterior+`
varying vec2 st;
uniform float mirror;
void main(){
  vec3 ray=getRay(st);
  if(lake+station+canyon>.5){
    gl_FragColor=vec4(hdr(openSky(ray)),mirror>.5?.0:1.);return;
  }
  if(baths>.5){
    float elev=smoothstep(.03,.89,ray.y);
    vec3 col=mix(vec3(.76,.954,1.06),vec3(.13,.257,.483),elev);
    float milk=noise(vec2(ray.x*4.+.004*now,ray.y*14.+ray.z*9.));
    col+=mix(vec3(.046,.083,.128),vec3(.91,.67,.4),smoothstep(.38,1.,ray.x))*(.24+.59*milk);
    col+=vec3(2.1,1.64,1.12)*pow(sat(dot(ray,sun)),26.);
    float glazing=mix(.26,.45,smoothstep(.29,.76,abs(ray.x)));
    if(ray.y>.48){
      vec2 uv=ray.xz/ray.y*1.78+vec2(now*.004,0.);
      float cloud=.62*noise(uv*1.83+3.7)+.26*noise(uv*4.7)+.12*noise(uv*11.2);
      vec3 zenith=mix(vec3(.087,.315,.65),vec3(1.32,1.46,1.62),smoothstep(.52,.77,cloud));
      col=mix(col*glazing,zenith,smoothstep(.48,.71,ray.y));
      glazing=1.;
    }
    vec3 vista=lakeside(ray);
    vista+=vec3(.73,.56,.39)*pow(sat(dot(ray,sun)),87.);
    col=mix(vista,col*glazing,smoothstep(.45,.83,ray.y));
    gl_FragColor=vec4(hdr(col),mirror>.5?.0:1.);return;
  }
  // Reproject the grove behind the moon gate from the baked probe position.
  // The distant sky and the return view stay at infinity.
  vec3 probe=ray;
  if(garden>.5&&ray.z<-.25){
    vec3 trees=eye+ray*((eye.z+17.5)/-ray.z)-vec3(-.85,.76,6.45);
    float nearGrove=smoothstep(.25,.79,-ray.z)*(1.-smoothstep(.37,.85,ray.y));
    probe=normalize(mix(ray,normalize(trees),nearGrove));
  }
  vec2 tc=panorama(probe);
  vec2 dx=dFdx(tc),dy=dFdy(tc);
  dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
  if(garden>.5){
    vec3 col=textureGrad(horizon,tc,dx,dy).rgb;
    col*=1.-.081*smoothstep(.27,.79,ray.y);
    gl_FragColor=vec4(hdr(radiance(col)),mirror>.5?.0:1.);
    return;
  }
  // The sea and air share the same light probe as the pool. Only the
  // distant water gets a travelling, vertically compressed ripple.
  float sea=1.-smoothstep(-.011,-.001,ray.y);
  vec2 q=ray.xz/max(.024,-ray.y);
  vec2 ripple=texture2D(waveMap,q*.061+now*vec2(.016,-.013)).rg-.5;
  tc.y=min(.97,tc.y+sea*(.0026*ripple.x+.0017*ripple.y));
  vec3 c=textureGrad(horizon,tc,dx,dy).rgb;
  if(night>.5){
    gl_FragColor=vec4(hdr(eveningSky(ray,c,ripple,sea)),mirror>.5?.0:1.);return;
  }
  float height=smoothstep(.04,.37,ray.y);
  c*=mix(vec3(.982,.982,.99),vec3(.847,.947,1.07),height);
  c*=mix(vec3(1.),vec3(.91,.948,.975),sea);
  // High streaks seen through the cooler part of the sky.
  vec2 wind=vec2(ray.x*5.-now*.004,ray.y*44.-ray.x*12.);
  float hazeBand=noise(wind*.37);
  float cirrus=smoothstep(.5,.83,.54*noise(wind)+.28*noise(wind*2.3)+.18*noise(wind*5.7));
  c+=vec3(.078,.061,.052)*cirrus*hazeBand*height;
  c=radiance(c);
  float d=length(ray-sun);
  c=max(c,vec3(8.,7.,5.)*(1.-smoothstep(.0054,.0074,d)));
  c*=1.+sea*(.18*ripple.x+.085*ripple.y);
  gl_FragColor=vec4(hdr(c),mirror>.5?.0:1.);
}
`;
// Keep the animated geometry on the same transform path for both views.
const sceneryMotion=venue=>`
  if(kind==62.)P.xz+=vec2(.084,.043)*uv.y*uv.y*sin(1.32*now+position.x+position.z*.37+uv.y);
  if(kind==13.){
    float motion=${venue.id==='rain'?'.82*(1.-uv.y)':'1.'};
    P.x+=motion*(.018*sin(P.z*2.3+now*.86)+.009*sin(3.1*P.x+now*1.81));
    P.y+=motion*.012*sin(P.y*2.42+P.x*1.74-now*1.29);
  }
  if(kind==50.){
    float beat=now*8.4+bakeUV.x*4.7+uv.x*1.3;
    float z=mod(bakeUV.y+now*uv.y+48.,96.)-48.;
    float bend=sin(.36*z+uv.x*.28);
    P=vec3(bakeUV.x+position.z+.82*bend+.31*min(position.x,0.)*sin(beat),
           uv.x+position.y+.31*sin(.42*z+now*.29)+.05*sin(beat*.38),
           z+sign(uv.y)*position.x+.21*sin(beat*.17));
    localNormal=vec3(normal.z,normal.y,sign(uv.y)*normal.x);
  }else if(kind==51.){
    float x=mod(bakeUV.x+now*uv.y+42.,84.)-42.;
    float wing=abs(position.z);
    P=vec3(x+sign(uv.y)*position.x,
           uv.x+position.y+.52*sin(.33*now+bakeUV.y)+.22*wing*wing*sin(1.87*now-.62*wing+bakeUV.y),
           bakeUV.y+position.z+1.6*sin(.16*x));
    localNormal.x*=sign(uv.y);
  }else if(kind==54.||kind==55.){
    // On the far side of each viewport the animals turn around a real
    // ellipse. Face along its tangent; do not reverse the swim cycle.
    bool manta=kind==54.;
    float phase=manta?now*uv.y+bakeUV.x:.32*now+.39*bakeUV.x;
    vec2 radius=manta?vec2(5.91,3.21):vec2(6.83,2.31);
    vec2 orbit=vec2(cos(phase),sin(phase));
    vec2 nose=normalize(radius*vec2(-orbit.y,orbit.x));
    mat2 orient=mat2(nose,vec2(-nose.y,nose.x));
    float wing=abs(position.z);
    float swim=1.74*now-.76*wing+phase;
    vec3 q=position;
    if(manta){
      q.y+=.22*wing*wing*sin(swim)+.35*position.z;
      q.z+=.14*min(q.x,0.)*cos(swim);
      localNormal.z-=(.39*position.z*sin(swim)+.35)*normal.y;
    }else q.z+=.36*min(q.x,0.)*cos(now*8.4+bakeUV.y);
    P=vec3(0.,uv.x+q.y+.43*sin(phase+uv.x),bakeUV.y);
    P.xz+=orbit*radius+orient*q.xz;
    localNormal.xz=orient*localNormal.xz;
  }
`;
const roomVert=(scan,venue)=>`
precision highp float;
uniform mat4 projectionMatrix,viewMatrix,modelMatrix;
uniform float now;
${venue?.id==='canyon'?palms.breeze:''}
attribute vec3 position,normal;
#ifdef HAND
attribute vec2 bakeUV;
#else
attribute vec2 uv,bakeUV;
#endif${scan?`
attribute vec3 anatomy;
attribute vec2 atlas;
varying vec3 digit;
varying vec2 A;`:''}
attribute float kind;
varying vec3 P,N;
varying vec2 T,L;
varying float K,restY;
#ifdef HAND
${skinning}
#endif
void main(){
#ifdef HAND
  // The sign of the dorsal chart is the arm side, even on the wristband.
  // Reconstruct the same rest coordinates on the mirrored arm before skinning.
  T=vec2(sign(bakeUV.x)*position.x,-position.z);restY=position.y;
  mat4 skin=modelMatrix*joint();
  P=(skin*vec4(vec3(position.x*flipX,position.yz),1.)).xyz;
  N=mat3(skin)*vec3(normal.x*flipX,normal.yz);
#else
  T=uv;restY=0.;
  P=(modelMatrix*vec4(position,1.)).xyz;
  vec3 localNormal=normal;
  ${venue?.id==='canyon'?'if(kind==69.)P=windBend(P,uv,now);':''}
  ${venue&&venue.id!=='baths'&&venue.id!=='canyon'?sceneryMotion(venue):''}
  if(kind==19.)localNormal.z/=max(.001,dot(modelMatrix[2].xyz,modelMatrix[2].xyz));
  N=mat3(modelMatrix)*localNormal;
#endif
  L=bakeUV.xy; K=kind;${scan?`
  L.x*=flipX;digit=anatomy; A=atlas;`:''}
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}
`;
// Specialize the scene pass. Keeping these switches constant
// lets the mobile compiler discard the other five rooms' material paths.
function roomFlags(venue){
  if(!venue)return '';
  return ['garden','baths','station','lake','canyon','reef'].map((name,i)=>
    '#define '+name+' '+(venue.index===i+1?'1.0':'0.0')+'\n').join('');
}
// Only the turn can draw legs and shorts. Keep skin, jewellery and architecture
// in separate programs so the tiled floor does not carry the rig's shader.
const hands=`
  if(k==26.)c=jewel(p,n,V,L);else c=skin(p,n,V,k,T,L);
`;
const kicking=`
  if(k==11.)c=vec3(.018,.029,.039)*(vec3(.143,.162,.201)+nl*sunVis*key+max(.0,n.y)*.395)+.024*skyHit(p,R);
  else c=skin(p,n,V,k,T,L);
`;
const architecture=venue=>venue.id==='aurora'?'c=finishRoom(p,n,V,R,k,dist);':`
  ${venue.index>=3?'if(k>=30.)c=finishRoom(p,n,V,R,k,dist);else ':''}if(k==1.&&station>.5&&abs(n.y)>.9&&abs(p.x)<1.36&&abs(p.z)<23.4){
    // The observation strip has no tile joints or ceramic glaze.
    float frame=abs(fract(p.z*.25)-.5);
    float web=caustic(p.xz*1.29+vec2(-1.3,.09));
    c=mix(vec3(.002,.028,.049)+vec3(.005,.102,.16)*web,vec3(.012,.052,.087),smoothstep(.431,.48,frame));
    c+=vec3(.016,.34,.68)*exp(-sq((frame-.422)*158.));
    float rim=1.36-abs(p.x);
    float bar=abs(fract(p.z*1.25)-.5);
    float chase=max(0.,eventGlow)*(1.-smoothstep(.0,2.75,abs(abs(p.z-eye.z)-13.*eventAge)));
    c+=vec3(.034,.51,.83)*(1.-smoothstep(.025,.06,rim));
    c+=vec3(.014,.36,.51)*(.83+chase*5.)*(1.-smoothstep(.019,.039,abs(rim-.15)))*(1.-smoothstep(.21,.29,bar));
    c+=vec3(.0,.38,.74)*chase*(.23+web);
    c+=vec3(.12,.32,.34)*smoothstep(.41,.5,frame)*smoothstep(.74,.92,abs(p.x));
  }else if(k==1.){
    vec3 gi=vec3(.53,.65,.689);
    float wet=1.-smoothstep(.08,.204,p.y);
    vec3 base;
    float rough=.61;
    float crack=0.;
    float marking=.0;
    vec3 oldNormal=n;
    {
      // Glazed ceramics. The chamfer is filtered in screen space separately
      // from the recessed joints so it remains a hairline at grazing angles.
      vec2 u=T/(baths>.5?.042:.102);
      vec2 ij=floor(u),f=fract(u);
      vec2 side=sign(.5-f),d=.5-abs(f-.5),foot=max(fwidth(u),vec2(.0001));
      float pixel=max(foot.x,foot.y);
      vec2 width=.48*foot;
      float fade=1.-smoothstep(.31,1.07,pixel);
      vec2 edge=smoothstep(.016-width,.016+width,d);
      vec2 roll=smoothstep(.057-width,.057+width,d);
      float gap=1.-edge.x*edge.y;
      vec2 bevel=(edge-roll)*side;
      float r=hash(ij),q=hash(ij.yx+31.14);
      vec3 glaze=texture2D(finishMap,T*1.48).rgb;
      vec3 slip=texture2D(teakMap,T*vec2(.68,.93)).rgb;
      vec3 stone=texture2D(mineral,T*.73).rgb;
      float cloud=(glaze.r-.49)*.46+(glaze.g-.65)*.44+(slip.r-.54)*.23+(stone.r-.5)*.24;
      float depth=.031*noise(T*4.12)+.043*noise(T*10.6);
      float salt=smoothstep(.665,.88,glaze.r)*.16;
      float body=.987+fade*(.29*(r-.5)+cloud+salt)+depth;
      vec2 lilt=fade*(vec2(r-.5,q-.5)*.045+bevel*.247+(f-.5)*.041+(glaze.rg-vec2(.49,.65))*.067+(stone.gb-.5)*.077);
      vec3 tileSlope=gradient(screenSlope(lilt,dFdx(T),dFdy(T)),n,dFdx(p),dFdy(p));
      n=detailedNormal(n,tileSlope,.31);
      base=mix(vec3(.467,.751,.758),vec3(.661,.883,.878),q*fade+.49*(1.-fade))*body;
      float lane=abs(p.x-2.81690*clamp(floor(.5+p.x/2.81690),0.,2.));
      float ax=max(.0006,fwidth(p.x)*.55),az=max(.0006,fwidth(p.z)*.55);
      float stroke=(1.-smoothstep(.102-ax,.102+ax,lane))*(1.-smoothstep(10.65-az,10.65+az,abs(p.z)));
      float bar=(1.-smoothstep(.102-az,.102+az,abs(abs(p.z)-10.65)))*(1.-smoothstep(.51-ax,.51+ax,lane));
      if(abs(oldNormal.z)>.95){
        stroke=1.-smoothstep(.102-ax,.102+ax,lane);
        bar=(1.-smoothstep(.1,.104,abs(p.y+.612)))*(1.-smoothstep(.51-ax,.51+ax,lane));
      }
      if(abs(oldNormal.x)>.95)stroke=1.-smoothstep(.032,.045,abs(p.y+.059));
      marking=max(stroke,bar);
      if(canyon>.5){
        // Travertine courses and a copper-and-malachite border. Keep
        // the hue variation in the individual tiles under the water.
        vec2 face=abs(oldNormal.y)>.95?p.xz:vec2(abs(oldNormal.z)>.95?p.x:p.z,p.y);
        float stoneBand=sin(face.y*3.1+.81*cloud+sin(face.x*2.26)+stone.g*3.1);
        base=mix(vec3(.23,.48,.394),vec3(.851,.864,.582),sat(.41+.38*q+.14*stoneBand+cloud))*body;
        float across=abs(oldNormal.y)>.95?abs(abs(p.x)-1.29):abs(p.y+.531);
        float along=abs(oldNormal.y)>.95?p.z:face.x;
        float border=abs(.31*abs(fract(along*1.46+.5)-.5)+across-.155);
        float brass=(1.-smoothstep(.013,.032,border))+(1.-smoothstep(.017,.036,abs(across-.229)));
        if(across<.20)base=vec3(.019,.099,.092)*body;
        base=mix(base,vec3(1.49,.674,.167)*(.69+.52*r)*body,sat(brass));
        marking=0.;
      }
      if(garden>.5){
        // A submerged jade border and a brass threshold replace lane stripes.
        float inset=abs(abs(p.z)-6.31);
        float border=abs(abs(p.x)-2.61);
        float trim=1.-smoothstep(.021,.032,min(inset,border));
        marking=.36*trim*abs(oldNormal.y);
        base*=vec3(.48,.758,.716);
        if(abs(oldNormal.z)>.95)base*=vec3(.68,.803,.761);
      }
      if(station>.5){
        marking=(1.-smoothstep(.085,.107,abs(abs(p.x)-2.32)))*abs(oldNormal.y);
        base*=vec3(.24,.62,.76);gi*=.49;
      }
      base=mix(base,vec3(.003,.014,.029)*(.93+.63*fade*(q-.42)+.49*cloud),marking);
      crack=mix(.064,gap,fade);
      base=mix(base,vec3(.22,.333,.32)*(.87+(glaze.r-.4)*.67),crack*.63);
      base*=1.-.11*crack-.071*dot(abs(bevel),vec2(1.))*fade;
      if(baths>.5){
        marking=0.;
        gi=vec3(.38,.53,.575);
        base=tesserae(p,oldNormal,r,crack)*mix(.89,1.05,body);
      }
      rough=mix(.165+.214*q*fade,.845,crack);
    }
    R=reflect(-V,n);nl=sat(dot(n,sd));
    float nv=abs(dot(n,V));
    c=base*(gi*.739+vec3(.011,.017,.027)+nl*sunVis*key*.838);
    if(p.y<.021){
      vec2 proj=mix(p.xz,vec2(T.x,p.y),1.-abs(oldNormal.y));
      vec2 f=proj+vec2(.119,-.651)*p.y;
      float ca=caustic(f);
      float depthMix=smoothstep(.075,.20,.2-eye.y);
      float web=caustic(proj*1.29+vec2(-1.3,.09));
      float flash=pow(min(2.4,ca),1.45);
      vec3 offset=vec3(.035,.161,.221);
      c+=base*vec3(.089,.266,.313)*(.157+web*1.42)*depthMix;
      c*=vec3(.34,.929,.974)*(.542+ca*.73+flash*.26);
      // Light refracted across slightly dished tiles. Deep blue lane markers
      // retain a specular response even where the base colour is almost black.
      float sparkle=glossPeak(n,V,keyDir,rough*.586);
      float grazing=.014+.155*pow(1.-sat(nv),4.6);
      vec3 env=mix(vec3(.054,.228,.281),vec3(.37,.75,.98),sat(R.y));
      float wavering=texture2D(waveMap,p.xz*.19+.05*R.xz+now*.011).g;
      float pane=pow(sat(dot(R,keyDir)),48.)*(.35+wavering+ca);
      c+=(env*grazing+offset*(sparkle*.56+pane*.066))*(1.-crack*.74);
      c+=vec3(.002,.046,.087)*smoothstep(.2,1.,-p.y);
      c*=mix(vec3(.91,.91,.98),vec3(1.,.48,.465),smoothstep(-.13,.145,eye.y));
      c*=1.-marking*.81;
      c*=1.-(1.-abs(oldNormal.y))*.38*smoothstep(.04,.26,eye.y);
      c+=vec3(.017,.115,.153)*max(0.,web-.513)*(.18+.69*marking)*(1.-crack*.68);
      float edge=station>.5?min(25.-abs(p.z),6.-abs(p.x)):canyon>.5?min(20.-abs(p.z),5.-abs(p.x)):baths>.5?min(17.5-abs(p.z),9.-abs(p.x)):garden>.5?min(7.5-abs(p.z),3.-abs(p.x)):min(12.5-abs(p.z),5.-abs(p.x-2.8169));
      if(baths>.5){
        c*=vec3(1.61,.92,.88)*(1.+.76*skylight(p));
        c+=max(vec3(0.),base-vec3(1.,.58,.91))*vec3(.96,.48,.024)*(.63+ca);
      }
      if(canyon>.5){
        c*=vec3(1.48,1.02,.86);
        c+=vec3(.77,.253,.046)*smoothstep(.83,1.36,base.r)*(1.-crack)*(.38+ca);
      }
      if(station>.5){
        vec2 q=abs(p.xz);
        float rim=1.-smoothstep(.025,.06,abs(q.x-1.36));
        c+=vec3(.034,.51,.83)*rim;
      }
      float contact=smoothstep(.0,.26,max(.0,-p.y));
      c*=mix(.74,1.,mix(contact,1.,abs(oldNormal.y)));
      float corner=mix(max(0.,p.y+1.5),edge,abs(oldNormal.y));
      c*=1.-.476*exp(-corner*6.8);
    }
  }${venue.index<3?`else if(k==0.||k==3.||k==4.||k==20.||k==23.){
    // Direct shadow and bounced sunset illumination from the authored surfaces.
    vec3 lit=radiance(texture2D(bounce,L).rgb);
    float facing=sat(abs(dot(n,V)));
    vec2 board=T.yx*vec2(.42,.73);
    if(garden>.5&&k==3.){
      // Horizontal grain in the source. Wrap it up the columns, keeping
      // the long fibres parallel to the axis on both sides of the pool.
      float axis=abs(p.x)-3.85;
      float offset=mod(p.z-7.5+1.43,2.86)-1.43;
      if(abs(axis)<.16&&abs(offset)<.16&&p.y<2.86)
        board=vec2(.61*p.y,atan(offset,-axis)*.31831);
      else if(abs(n.y)<.6&&p.y<2.86)board=vec2(.64*p.y,1.36*(p.z+p.x));
    }
    vec2 stone=T*.47;
    vec3 grain=texture2D(stoneMap,stone).rgb;
    vec3 wood=texture2D(teakMap,board).rgb;
    vec3 finish=texture2D(finishMap,stone).rgb;
    vec3 vein=texture2D(mineral,T*.34+vec2(.1,.2)).rgb;
    vec2 slope=k==3.?wood.gb-.5:grain.gb-.49+.74*(vein.gb-.5);
    vec3 bump=gradient(screenSlope(-1.81*slope,dFdx(T),dFdy(T)),n,dFdx(p),dFdy(p));
    n=detailedNormal(n,bump,.147);
    R=reflect(-V,n);
    float wet=1.-smoothstep(.07,.27,p.y);
    float rough=k==3.?.42:(.52+finish.r*.22-.29*wet);
    vec3 tint=k==3.?vec3(.963,.88,.766):vec3(1.53,1.56,2.12);
    if(baths>.5)tint=k==23.?vec3(.974,1.09,1.1):vec3(1.19,1.17,1.155);
    if(garden>.5)tint=k==3.?vec3(1.06,.95,.84):vec3(.973,.965,.94);
    c=lit*tint*(1.+(k==3.?.36*(wood.x-.46):.36*(grain.x-.62)));
    if(k!=3.)c*=clamp(1.+.95*(vein.r-.48),.57,1.39);
    c+=vec3(.004,.006,.009)*(.7+.3*n.y);
    c+=skyHit(p,R)*(.006+.11*pow(1.-facing,4.5))*(.29+.71*wet);
    c+=vec3(1.27,.81,.486)*sunVis*min(1.4,glossPeak(n,V,sun,rough*rough));
    if(garden<.5)c+=vec3(.028,.108,.125)*caustic(T+vec2(.39*p.y,.26*p.z))*exp(-abs(p.y-.28)*2.3)*(.48+.52*wet);
    if(garden>.5){
      // The original atlas includes a trunk silhouette on the plaster.
      // Reconstruct this strip from the plaster grain and eave occlusion.
      if(k==0.&&abs(p.x)>6.7){
        float cover=(1.-smoothstep(1.54,3.53,p.y))*.71+.29;
        c=vec3(.118,.108,.087)*cover*(.48+grain.r)*(.67+.53*vein.r);
      }
      if(k==3.){
        float fibre=clamp(.93+4.26*(wood.r-.51),.44,1.54);
        c*=vec3(1.05,.91,.72)*fibre*(.62+.38*smoothstep(.32,.81,p.y));
      }
      c+=vec3(.012,.018,.023)*wet*pow(1.-facing,2.);
    }else if(baths>.5){
      // Concave grooves on the 32-flute shafts. Filter the shadow
      // on the flanks where many flutes project into a single pixel.
      vec2 axis=vec2(abs(p.x)-10.63,mod(p.z+3.,7.)-3.5);
      if(p.y>1.35&&p.y<6.84&&length(axis)<.72){
        float flute=atan(axis.y,axis.x)*32.;
        float weight=1.-smoothstep(1.1,3.4,fwidth(flute));
        c*=(1.+.134*weight*(cos(flute)+.47*sin(2.*flute)));
      }
      // Echo the mosaic along the eight bays of the barrel vault.
      float halo=exp(-sq((abs(p.z)-eventAge*3.2)*.62))*eventGlow;
      c+=halo*vec3(1.22,.67,.158)*smoothstep(1.,5.5,p.y);
      float floorLight=exp(-p.y*.66);
      if(p.y<2.)c+=vec3(.018,.067,.071)*floorLight*caustic(vec2(p.x+p.z,p.y)*.59);
      if(p.y>8.){
        float bay=abs(mod(p.z+3.,7.)-3.5);
        float nearRib=1.-smoothstep(.46,1.37,bay);
        float opening=smoothstep(14.,18.,p.y);
        c*=1.-.49*nearRib;
        c+=vec3(.195,.253,.32)*opening*(.25+.75*abs(n.z))*(.52+.48*n.z);
      }else c+=vec3(.39,.341,.232)*skylight(p)*(.21+.79*abs(n.y));
      if(k==23.)c=c*vec3(.69,.84,1.02)+vec3(.007,.015,.025);
      c+=vec3(.025,.021,.016)*(.52+.48*sat(n.y));
    }
    ${venue.id==='rain'?halls.rain:`
    c*=clamp(.32+.82*texture2D(indirectMap,L).r,.41,1.06);
    ${venue.id==='baths'?halls.tiles:halls.bay}`}
  }else if(k==5.) c=vec3(.024,.017,.01);
  else if(k==6.) c=vec3(5.7,3.33,1.47);
  else if(k==24.){
    float gleam=pow(.5+.5*sin(p.z*2.05+n.x*6.+n.y*7.3+R.z*6.6),4.);
    c=vec3(.356,.169,.033)*(.39+.65*abs(n.y)+.31*nl);
    c+=vec3(.86,.542,.168)*(.15+.58*gleam+.62*pow(1.-abs(dot(n,V)),4.));
    c+=vec3(1.8,1.19,.44)*pow(sat(dot(R,sd)),39.);
    c=c*.43+vec3(.036,.026,.019);
  }
  else if(k==21.){
    ${halls.roof}
  }
  ${venue.id==='rain'?halls.lantern:''}`:''}
  else if(k==7.){
    c=metal(p,n,V,R,sunVis,nl);
    if(n.y>.95&&p.y<.096&&p.y>.08){
      float stripe=abs(fract((p.z-12.5)/.048)-.5);
      float slot=smoothstep(.21-fwidth(p.z)*6.,.26+fwidth(p.z)*6.,stripe);
      c*=.037+.098*slot;
    }
  }
  ${venue.index<3?`else if(k==9.||k==10.||k==11.||k==12.){
    vec2 slat=vec2(p.z*.616+p.y*.519,p.x*.942-p.y*1.29);
    float veneer=texture2D(teakMap,slat).r;
    float edge=mix(.86,1.08,hash(vec2(floor((abs(p.x)-5.07)/.148),.92)));
    vec3 wood=vec3(.42,.167,.068)*pow(veneer/.536,2.37)*edge;
    vec3 base=k==9.?wood:(k==11.?vec3(.018,.029,.039):k==10.?vec3(.38,.175,.04):vec3(.946,.896,.808));
    c=base*(vec3(.143,.162,.201)+nl*sunVis*key+max(.0,n.y)*.395)+.024*skyHit(p,R);
  }`:''}
  ${venue.index<2?halls.trees:''}
  else c=vec3(.01);
`;
function roomMaterials(venue){
  if(!venue)return '';
  let code=mosaic;
  if(venue.index<3||venue.id==='canyon')code+=halls.patterns;
  if(venue.id==='baths')code+=exterior;
  if(venue.id==='canyon')code+=palms.fronds;
  return code+sculpture(venue);
}
const roomFrag=(scan,venue)=>root+roomFlags(venue)+lightFrame+`
uniform sampler2D bounce,mineral,rockMap,summits,firMap,cabins;
uniform sampler2D plantMap,cladding,indirectMap;
uniform float mirror;

varying vec3 P,N;
varying vec2 T,L;
varying float K,restY;

mediump vec3 skyHit(vec3 P,mediump vec3 R){
  if(reef>.5)return night>.5?mix(vec3(.004,.02,.05),vec3(.04,.09,.19),sat(R.y)):mix(vec3(.05,.38,.52),vec3(.45,.76,.98),sat(R.y));
  if(station>.5)return vec3(.069,.414,.681)*(.36+.61*sat(R.y));
  if(lake>.5)return vec3(.073,.319,.359)*(.24+.8*sat(R.y));
  if(canyon>.5)return vec3(.873,.441,.206)*(.41+.49*sat(R.y));
  if(baths>.5)return mix(vec3(.074,.122,.142),vec3(.85,.94,1.03),smoothstep(-.02,.55,R.y))+.51*pow(sat(abs(R.x)),6.);
  mediump vec3 cool=mix(vec3(.002,.145,.16),vec3(.64,.795,1.1),smoothstep(-.17,.64,R.y));
  mediump vec3 outside=radiance(textureLod(horizon,panorama(R),4.1).rgb);
  cool=mix(cool,outside,.62*smoothstep(-.08,.15,R.y));
  if(garden>.5)return cool*.46;
  return mix(cool,vec3(2.9,1.75,.84),pow(sat(dot(R,sun)),21.));
}
mediump float caustic(vec2 uv){
  vec2 uv0=uv*.24;
  mediump vec2 w=texture2D(waveMap,uv0*.64+vec2(now*.020,.01*now)).rg-.5;
  mediump vec3 a=texture2D(waveMap,uv0+w*.048+vec2(.019,-.013)*now).rgb;
  mediump float b=texture2D(waveMap,uv0.yx*.86+vec2(-.017,.012)*now+a.rg*.055).b;
  return 1.97*(a.b*a.b+b*b);
}
mediump vec3 metal(vec3 p,mediump vec3 n,mediump vec3 v,mediump vec3 R,mediump float s,mediump float nl){
  mediump float a=R.y+.1*sin(6.*R.x+3.*R.z);
  mediump float stripe=sin(15.*R.x+6.*R.z+3.*R.y);
  mediump vec3 wall=mix(vec3(.044,.070,.083),vec3(.67,.75,.74),smoothstep(-.38,-.02,stripe));
  mediump vec3 env=mix(vec3(.045,.054,.054)+.034*sin(23.*a+5.*R.x),wall,smoothstep(-.15,-.11,a));
  env=mix(env,vec3(.044,.067,.073),smoothstep(.24,.28,a));
  env+=vec3(.981,1.1,1.2)*smoothstep(.38,.46,a);
  env+=vec3(.9)*pow(sat(1.-abs(a-.16)),16.);
  env+=skyHit(p,R)*.129;
  env+=4.6*pow(max(0.,dot(R,sun)),92.)*s;
  return max(vec3(.01),env)*vec3(.57,.532,.5)*(.56+.23*s+nl*.069);
}
`+materials(scan,!venue)+(scan?'':roomMaterials(venue))+`
void main(){
  vec3 p=P,n=N*inversesqrt(max(1.e-12,dot(N,N)));
  if(mirror>.5){
    if((eye.y<0.&&p.y<-.016)||(eye.y>=0.&&p.y>.014))discard;
  }
  float dist=distance(eye,p);
  vec3 V=normalize(eye-p),R=reflect(-V,n);
  float k=floor(K+.5);
  mediump vec3 sd=normalize(sun);

  mediump float nl=max(0.,dot(n,sd));
  mediump float sunVis=station+lake>.5?.44:baths>.5?eastWindow(p):k>=15.||k==13.?1.:garden>.5&&k<=4.&&k!=1.?0.:(mirror>.5?shadowFast(p+n*.026):shadow(p+n*.026));
  mediump vec3 key=station>.5?vec3(.21,.75,.91):lake>.5?vec3(.31,.56,.65):canyon>.5?vec3(2.63,1.68,.89):baths>.5?vec3(1.73,1.36,.91):garden>.5?vec3(.68,.878,.85):vec3(5.26,2.64,.961);
  mediump vec3 c;
  ${scan?hands:venue?architecture(venue):kicking}
  if(k<30.)c=haze(c,dist);
  // The swimmer (arms, legs, wristwear) takes each venue's grade.
  bool body=(k>=15.&&k<=19.)||k==26.;
  if(body){
    if(station>.5)c*=vec3(.554,.844,1.08);
    if(lake>.5)c=c*vec3(.405,.61,.811)+vec3(.0,.032,.037);
  }
  if(baths>.5){
    if(body)c*=vec3(.852,.946,1.);
    c=mix(c,vec3(.414,.425,.45),1.-exp(-.0042*dist));
  }
  if(garden>.5){
    if(body)c=mix(c,c.gbr,.071)*vec3(.84,.939,.986);
    c=mix(c,vec3(.329,.407,.449),.21*smoothstep(6.,29.,dist));
  }
  ${evening.lighting}
  float alpha=encodeDepth(p.y,dist);
  gl_FragColor=vec4(hdr(c),clamp(alpha,.0,1.));
}
`;
const waterFrag=venue=>root+roomFlags(venue)+rings+`
uniform float reefRadius;
uniform vec4 breakers[4];
uniform sampler2D baseMap,mirrorMap,pores;

varying vec2 st;
vec3 water(vec3 dir,vec4 raw){
  float depth=eye.y/max(.001,-dir.y);
  vec3 p=eye+dir*depth;
  vec2 q=p.xz;
  vec2 A=texture2D(waveMap,q*.219+now*vec2(.026,-.026)).gr-.5;
  vec2 B=texture2D(waveMap,q.yx*.348+.038*A+now*vec2(-.024,.031)).gr-.5;
  vec2 C=texture2D(waveMap,q*.813+.08*B+now*vec2(.016,.041)).rg-.5;
  float small=1.-smoothstep(.1,3.1,depth);
  vec2 grad=(A*.209+B*.136+C*(.034+small*.056))*mix(1.,.52,smoothstep(1.,15.,depth));
  // Wind blows in from the bay. Long ripples break up the broad solar path.
  vec2 wind=texture2D(waveMap,q*vec2(.167,.676)+.029*B+vec2(-.006,-.049)*now).rg-.5;
  grad+=vec2(.064,.179)*wind*smoothstep(.28,2.8,depth);
  grad+=.019*vec2(sin(dot(q,vec2(4.9,7.9))+now*2.45),cos(dot(q,vec2(1.4,10.9))-now*2.12));
  float foam=.0;
  grad+=small*C*speed*.028;
  grad+=A*.017*small*sin(now*3.14+depth*14.);

  if(baths>.5)grad*=.658;
  if(lake>.5)grad*=vec2(.36,.26);
  if(reef>.5)grad*=vec2(.72,.64);
  vec4 sweep=waveAt(q);
  // Approximate the displaced ray intersection, then break long wave fronts
  // into finer capillary ripples without disturbing the open pool.
  vec2 distorted=q-dir.xz*sweep.z/max(.33,-dir.y)+.028*(C+.57*B);
  vec4 local=waveAt(distorted);
  vec2 capillary=texture2D(waveMap,distorted*2.74+now*vec2(.065,-.071)+sweep.rg*.081).rg-.5;
  vec2 push=local.xy;
  float force=sat(length(push)*2.67+local.w*.74);
  grad+=push*.787+(C*.282+capillary*.331)*force;
  float damp=1.-smoothstep(.04,1.79,depth);
  vec2 tiny=texture2D(waveMap,q.yx*1.332+vec2(-1.,.94)*now*.041+.043*C).gr-.5;
  grad+=damp*(.028*tiny+.013*capillary);
  if(local.w>0.){
  vec2 bubbles=texture2D(waveMap,q*2.93+A*.15+now*.059).rb;
  vec2 flecks=texture2D(waveMap,q*8.63+B*.28+now*.097).rg;
  foam=local.w*(.014+.8*smoothstep(.41,.731,bubbles.x)*smoothstep(.31,.67,flecks.r)+.46*smoothstep(.49,.62,flecks.g)*smoothstep(.47,.64,bubbles.y));
  float cells=texture2D(pores,q*5.71+now*vec2(.071,.148)+.253*C+.05*push).b;
  foam+=local.w*1.41*exp(-sq((cells-.215)*10.))*smoothstep(.012,.42,bubbles.r);
  }
  if(garden>.5){
    vec2 rain=impacts(q,0.)+impacts(q,1.);
    grad*=.46+.54*force;
    grad+=rain*.124*(1.-force)*(.98-.77*stillness);
  }
  if(reef>.5){
    for(int i=0;i<4;i++){
      vec4 b=breakers[i];if(b.z>2.4)continue;
      vec2 delta=q-b.xy;float r=length(delta),front=r-.35-1.066*b.z;
      float strength=b.w*(1.-smoothstep(.06,2.4,b.z));
      float wave=exp(-4.17*abs(front))*strength;
      foam+=wave*(.62+smoothstep(.15,.36,capillary.x));
      grad+=delta/max(.04,r)*sin(18.*front)*wave*.36;
    }
  }
  mediump vec3 n=normalize(vec3(grad.x,1.,grad.y));
  mediump float F=.021+.979*pow(1.-sat(-dot(n,dir)),4.67);
  vec3 refl=reflect(dir,n),rr=refl*vec3(1.,-1.,1.);
  vec2 duv=.5+vec2(dot(rr,rightV),-dot(rr,upV))*.5/max(dot(rr,look),.45)/lens;
  vec2 flatUV=vec2(st.x,1.-st.y);
  vec2 refUV=mix(flatUV,duv,.42+.52*smoothstep(.01,.21,-dir.y));
  mediump vec3 sky=expand(texture2D(mirrorMap,clamp(refUV,.001,.999)).rgb);
  sky*=1.-.36*force;
  vec2 T=vec2(dot(n,rightV),dot(n,vec3(look.x,0.,look.z)));
  // Deep reef silhouettes at the far limit of the depth encoding are still covered by water.
  float original=reef>.5&&raw.a<=.016?.36:max(.0,-eye.y-dir.y*decodeDepth(raw.a));
  float bend=mix(.022,.168,smoothstep(.65,1.96,depth));
  vec2 rUV=st+bend*(T+vec2(.0,.14))/lens;
  rUV+=vec2(dot(vec3(push.x,0.,push.y),rightV),dot(push,look.xz))*.015/lens;
  vec4 below=texture2D(baseMap,clamp(rUV,.001,.999));
  if(below.a>.5)below=raw;
  float thick=max(.003,-eye.y-dir.y*decodeDepth(below.a));
  if(reef>.5&&below.a<=.016)thick=6.;
  float dist=thick/max(.3,-dir.y);
  mediump vec3 absorption=exp(-vec3(.806,.305,.256)*dist);
  mediump float visible=reef>.5?1.:station+lake>.5?.48:baths>.5?eastWindow(p):1.-smoothstep(-p.z+.07,-p.z+.28,lightZ(lightUV(p)));
  if(reef>.5){
    vec2 rel=vec2(p.x+reefRadius,p.z-eye.z);
    vec2 coord=mat2(cos(orbit),-sin(orbit),sin(orbit),cos(orbit))*rel;
    visible=1.-smoothstep(.497,.512,1.-texture2D(solar,clamp(.5+coord/76.,.001,.999)).r);
  }
  mediump float lit=mix(.54,1.,visible);
  mediump vec3 scatter=vec3(.02,.093,.108)*lit*(.96+.32*A.x+.16*B.y);
  mediump vec3 transmitted=expand(below.rgb)*absorption+scatter*(1.-absorption);
  // Preserve the dark blue markings and the sharp sun caustics close to the eye.
  mediump float shallow=smoothstep(.21,.8,eye.y);
  F*=1.-.31*shallow;
  mediump float nearCa=shallow>0.||baths>.5||(reef>.5&&night>.5)?texture2D(waveMap,(p.xz+dir.xz*.82)*.295+vec2(.031,-.009)*now+.09*B).b:0.;
  transmitted+=vec3(.146,.228,.254)*shallow*smoothstep(.36,.8,nearCa)*smoothstep(.046,.135,transmitted.g);
  if(garden>.5){
    F=min(.96,F*1.15+.056);
    transmitted*=vec3(.605,.783,.763);
    vec2 lampDelta=vec2(abs(p.x)-3.69,abs(p.z+.543)-2.86);
    transmitted+=vec3(.692,.361,.116)*exp(-1.39*length(lampDelta));
  }
  if(baths>.5){
    F=min(.975,F*1.14+.09);
    transmitted*=vec3(.577,.911,1.093);
    transmitted+=vec3(.017,.044,.061);
    sky*=vec3(.86,.963,1.02);
    transmitted+=vec3(.082,.107,.076)*visible*(.32+nearCa);
    transmitted+=vec3(.13,.171,.16)*skylight(p)*(.55+.64*nearCa);
  }
  if(station>.5){transmitted=transmitted*vec3(.43,.92,1.1)+vec3(.001,.017,.032);F=min(.99,F*1.23+.117);}
  if(lake>.5){transmitted*=vec3(.13,.29,.37);F=min(.989,F*1.08+.36);}
  if(canyon>.5){transmitted*=vec3(.71,1.12,.854);F=min(.98,F*1.1+.073);}
  if(reef>.5){
    mediump float depthHue=smoothstep(.6,4.9,thick);
    mediump vec3 dye=mix(vec3(.063,.682,.629),vec3(.014,.359,.512),depthHue);
    if(night>.5)dye=mix(vec3(.004,.088,.195),vec3(.002,.026,.094),depthHue);
    mediump vec3 glass=exp(-vec3(.56,.192,.161)*dist);
    transmitted=expand(below.rgb)*glass+dye*(1.-glass)*lit;
    F*=.84+.16*smoothstep(.0,.32,-dir.y);
  }
  if(night>.5){transmitted*=vec3(.22,.51,.82);F=min(.98,F*1.04+.17);}
  mediump vec3 c=mix(transmitted,sky*.89,F);
  c+=vec3(.74,.94,1.06)*foam;
  mediump float rim=pow(sat(length(push)*1.64),1.86);
  c+=vec3(.056,.201,.22)*rim*(.45+.79*B.y+.73*C.x+.51*capillary.x);
  c+=vec3(.53,.856,.91)*pow(sat(dot(refl,normalize(vec3(.08,.8,-.62)))),25.)*force*.79;
  c+=vec3(.36,.72,.79)*force*pow(sat(dot(refl,normalize(vec3(-.21,.41,.78)))),31.);
  if(garden+baths+station+lake<.5){
  float solarDisk=pow(sat(dot(refl,sun)),2130.);
  float solarBloom=pow(sat(dot(refl,sun)),167.);
  c+=mix(vec3(1.,.691,.389),vec3(.3,.46,.73),night)*(solarDisk*2.56+solarBloom*.081)*visible;
  vec3 sunFlecks=reflect(dir,normalize(n+vec3(capillary.x,.0,capillary.y)*(.057+.27*force)));
  float facets=pow(sat(dot(sunFlecks,sun)),4080.);
  c+=mix(vec3(3.71,2.34,1.13),vec3(.62,1.06,1.47),night)*facets*visible;
  if(glint>.0){
    // An elongated reflection follows the real solar bearing and moving crests.
    vec3 halfV=normalize(sun-dir);
    vec2 transverse=normalize(vec2(sun.z,-sun.x));
    vec2 stretch=vec2(dot(q,transverse)*.72,dot(q,sun.xz)*3.51);
    vec2 crest=texture2D(waveMap,stretch+vec2(-.026,.13)*now+.073*C).rg-.5;
    vec2 slope=halfV.xz-n.xz+.31*crest+.081*capillary;
    float lobe=exp(-sq(dot(slope,transverse)*21.)-sq(dot(slope,sun.xz)*5.4));
    float horizon=smoothstep(.69,.96,dot(dir.xz,sun.xz));
    float streak=lobe*smoothstep(-.046,.14,crest.y+.23*capillary.x);
    c+=glint*visible*horizon*vec3(1.,.51,.154)*(.34*solarBloom+.19*lobe+4.9*streak);
  }
  }
  c+=vec3(.2,.63,.667)*pow(1.-sat(n.y),.85)*.32;
  ${tide.wet}
  c=mix(expand(raw.rgb),c,smoothstep(.002,.012,original));
  return haze(c,min(depth,31.)*.51);
}
vec3 belowWater(vec3 dir,vec4 raw){
  float distanceToHit=decodeDepth(raw.a);
  float d=distanceToHit;
  vec3 c=expand(raw.rgb);
  if(raw.a>.5){
    // Looking up through the moving surface. Beyond the critical angle the
    // underside is a near-total reflection of the tiled floor and the hands.
    d=max(.019,-eye.y)/max(.006,dir.y);
    vec3 p=eye+dir*d;
    vec2 xz=p.xz;
    vec4 sheet=waveAt(xz);
    vec2 ripple=texture2D(waveMap,xz*.279+now*vec2(.019,-.031)).gr-.5;
    vec2 fine=texture2D(waveMap,xz.yx*.616+ripple*.04+now*vec2(-.036,.027)).rg-.5;
    vec2 slope=ripple*.277+fine*.172+sheet.xy*.792;
    slope+=.047*(texture2D(waveMap,xz*1.31+ripple*.084+now*vec2(.037,-.021)).rg-.5);
    vec3 normal=normalize(vec3(slope.x,1.,slope.y));
    vec3 rr=reflect(dir,normal)*vec3(1.,-1.,1.);
    vec2 uv=.5+vec2(dot(rr,rightV),-dot(rr,upV))*.5/max(dot(rr,look),.32)/lens;
    vec4 mirrored=texture2D(mirrorMap,clamp(uv,vec2(.001),vec2(.999)));
    vec3 reflected=expand(mirrored.rgb);
    float reflectedDist=mirrored.a<.5?decodeDepth(mirrored.a):16.;
    reflected=mix(reflected,vec3(.012,.223,.307),1.-exp(-.175*reflectedDist));
    float crit=smoothstep(.635,.735,dot(dir,normal));
    c=mix(reflected*vec3(.46,.902,.96),expand(raw.rgb)+vec3(.31,.68,.89),crit);
    float glow=pow(sat(dot(dir,sun)),23.);
    c+=vec3(.146,.34,.402)*(.16+glow)*(.36+2.13*abs(slope.y));
    c+=vec3(.62,.91,.98)*sheet.w*(.39+smoothstep(.04,.36,fine.x));
    c+=vec3(1.,1.62,1.45)*pow(sat(dot(dir,normal)*1.33),14.)*(.24+glow);
    if(reef>.5&&night>.5)c=mix(reflected*vec3(.21,.27,.47),expand(raw.rgb)+vec3(.006,.059,.149),crit)
      +vec3(.08,.51,.87)*sheet.w+vec3(.061,.112,.27)*glow;
    if(lake>.5)c=mix(reflected*.48,expand(raw.rgb)+vec3(.008,.052,.081),crit);
  }
  d=min(d,25.);
  vec3 transmission=exp(-vec3(.559,.149,.104)*d);
  float gold=(1.-garden-lake-station)*pow(sat(dot(dir,sun)),9.);
  if(baths>.5)transmission=exp(-vec3(.387,.154,.147)*d);
  vec3 scatter=mix(vec3(.003,.082,.165),vec3(.007,.295,.33),smoothstep(-.5,.39,dir.y));
  if(baths>.5)scatter=mix(vec3(.003,.086,.145),vec3(.008,.262,.312),smoothstep(-.52,.28,dir.y));
  if(station+lake>.5)scatter*=vec3(.44,.61,.86);
  scatter+=vec3(.13,.32,.293)*gold;
  if(canyon>.5){
    transmission=exp(-vec3(.396,.151,.179)*d);
    scatter=mix(vec3(.017,.167,.149),vec3(.032,.474,.396),smoothstep(-.64,.46,dir.y));
  }
  if(reef>.5){
    transmission=exp(-vec3(.161,.091,.059)*d)*(1.-smoothstep(16.,25.,d));
    scatter=mix(vec3(.001,.102,.183),vec3(.01,.461,.547),smoothstep(-.63,.64,dir.y));
    if(night>.5)scatter=mix(vec3(.001,.007,.046),vec3(.004,.091,.236),smoothstep(-.68,.69,dir.y));
  }
  c=c*transmission+scatter*(1.-transmission);
  if(lake>.5){
    float ribbon=texture2D(waveMap,(eye.xz+dir.xz*min(6.,d))*.143+vec2(now*.008,.067*dir.y)).r;
    float gleam=.047+.018*lights+.071*eventGlow;
    return c*vec3(.58,.68,.73)+vec3(.006,.173,.17)*gleam*ribbon*ribbon*min(1.,d*.37);
  }
  if(reef>.5&&night>.5){
    // The moon shafts are infinitely long compared with the swimming
    // lane. Project onto a plane through the moon and integrate only up
    // to the visible surface, so the hand and nearby animals occlude them.
    vec2 axis=dir.xz*.8-.61*dir.y*sun.xz;
    vec2 screen=axis/max(.29,length(axis))+.0028*eye.xz;
    vec2 beam=texture2D(waveMap,screen*.44+vec2(.008,-.006)*now).rg;
    float w=texture2D(waveMap,screen*1.13+beam*.024+.003*now).g;
    float rays=pow(sat(.64*beam.r+.67*beam.g),3.)*(.16+.59*w);
    float mist=smoothstep(1.1,14.,d)*(.22+.78*smoothstep(-.43,.31,dir.y));
    c+=vec3(.016,.106,.164)*mist*rays;
    return c+vec3(.019,.083,.187)*gold*min(1.,d*.25)*(.7+rays);
  }
  if(night>.5)return c*vec3(.65,.65,.84);
  // Integrate shafts of sunlight along the water path using projected caustics.
  float beams=0.;
  float lengthInWater=min(d,7.2);
  for(int j=0;j<6;j++){
    vec3 p=eye+dir*(lengthInWater*(float(j)+.38)/6.);
    vec2 pt=p.xz+p.y*sun.xz*1.12;
    vec3 q=texture2D(waveMap,pt*vec2(.371,.136)+vec2(now*.011,-now*.017)).rgb;
    float window=baths>.5?eastWindow(p+vec3(-p.y*.64,-p.y,-p.y*.24)):1.;
    beams+=(.56*q.b*q.b+.69*sq(max(0.,q.g-.279)))*window;
  }
  c+=vec3(.229,.611,.57)*beams*lengthInWater*(.012+.053*gold);
  c+=vec3(.019,.083,.106)*gold*min(1.,d*.45);
  return c;
}
void main(){
  vec3 dir=getRay(st);
  vec4 raw=texture2D(baseMap,st);
  vec3 c;
  float line=eye.y+dir.y*.168;
  // The waterline can move at most .037 m. Only the extra .018 m
  // around it can contribute the folded film.
  if(abs(eye.y)<.181&&abs(line)<.056){
    vec2 nearPoint=eye.xz+dir.xz*.151;
    vec4 wave=waveAt(nearPoint);
    float ripple=texture2D(waveMap,nearPoint*.56+now*vec2(.052,-.056)).r-.5;
    line+=.012*ripple-.52*wave.z+.0021*sin(st.x*16.+now*4.8)+.0024*sin(st.x*7.3-now*6.2);
  }
  if(line<0.&&(eye.y<=0.||raw.a<=.5))c=belowWater(dir,raw)*mix(vec3(1.),vec3(.69,.794,.635),garden);
  else if(eye.y>.0&&dir.y<-.0001&&raw.a<.5)c=water(dir,raw);
  else c=expand(raw.rgb);
  // A shallow layer of wind-blown steam. Integrate only up to the first
  // visible wall or the water intersection, never in front of a close hand.
  if(canyon>.5&&line>.0&&eye.y>0.&&dir.y<.32){
    float distanceToSurface=raw.a<.5?eye.y/max(.001,-dir.y):(raw.a-.504)*90.;
    float run=clamp(distanceToSurface,0.,20.);
    if(run>1.2){
      vec3 pos=eye+dir*run*.59;
      float wind=now*.067;
      vec2 driftUV=pos.xz*.42+vec2(wind,-wind*.51);
      vec2 plume=texture2D(waveMap,driftUV*.27).rg;
      float roll=noise(driftUV+plume*.24+vec2(.21,-1.5)*pos.y);
      float billow=texture2D(waveMap,driftUV*.69+.38*plume+vec2(-.019*now,pos.y*.52+.047*now)).b;
      float haze=exp(-2.99*max(.0,pos.y));
      float steam=(smoothstep(.28,.97,roll)*.016+.013*billow)*haze*run;
      float bank=smoothstep(1.8,4.7,abs(pos.x));
      c=mix(c,vec3(1.28,.884,.58),steam*(.69+.79*bank));
    }
  }
  if(abs(line)<.018){
    float q=line/.0093;
    float edge=exp(-abs(q)*2.4);
    float film=exp(-sq((q-.34)*7.));
    vec2 ref=st-vec2(.005,.032)*edge;
    vec3 fold=expand(texture2D(baseMap,clamp(ref,0.,1.)).rgb);
    c=mix(c,fold*vec3(.52,.79,.87),.52*edge);
    c*=1.-.63*edge;
    c+=vec3(.79,1.11,1.13)*(.58*film+.19*exp(-sq((q+.18)*12.)));
  }
  gl_FragColor=vec4(hdr(c),1.);
}
`;
const softFrag=first=>root+`
varying vec2 st;
uniform vec2 stepUV;
uniform sampler2D source,baseMap;

mediump vec3 gatherBright(vec2 t){
  mediump vec3 p=expand(texture2D(source,t).rgb);
  return p${first?'*smoothstep(.52,2.31,dot(p,vec3(.27,.62,.11)))':''};
}
void main(){
  // Hardware-bilinear 5-tap separable Gaussian, matching the 9-tap kernel.
  vec2 s1=stepUV*1.41605241,s2=stepUV*3.31195399;
  mediump vec3 sum=gatherBright(st)*.195;
  sum+=(gatherBright(st+s1)+gatherBright(st-s1))*.307430471;
  sum+=(gatherBright(st+s2)+gatherBright(st-s2))*.105657684;
  ${first?`if(eye.y>0.&&station+lake+reef+night<.5){
    vec3 dir=getRay(st);
    float z=texture2D(baseMap,st).a;
    float farEnd=z>.5?(z-.504)*90.:eye.y/max(.01,-dir.y);
    float dist=min(28.,farEnd);
    mediump float weight=.0;
    float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(baths>.5){
      if(qualityTier>.5){
        for(int i=0;i<5;i++){
          vec3 p=eye+dir*dist*((float(i)+jitter)*.2);
          mediump float lit=eastWindow(p)+.57*skylight(p);
          weight+=lit*smoothstep(.0,.27,p.y)*(1.-smoothstep(4.,6.,p.y));
        }
        weight*=13./5.;
      }else{
        for(int i=0;i<7;i++){
          vec3 p=eye+dir*dist*((float(i)+jitter)/7.);
          mediump float lit=eastWindow(p)+.57*skylight(p);
          weight+=lit*smoothstep(.0,.27,p.y)*(1.-smoothstep(4.,6.,p.y));
        }
        weight*=13./7.;
      }
    }else{
      if(qualityTier>.5){
        for(int i=0;i<8;i++){
          vec3 p=eye+dir*dist*((float(i)+jitter)*.125);
          mediump float lit=smoothstep(-.084,.075,-p.z-lightZ(lightUV(p)));
          weight+=lit*smoothstep(.0,.27,p.y)*(1.-smoothstep(4.,6.,p.y));
        }
        weight*=13./8.;
      }else{
        for(int i=0;i<13;i++){
          vec3 p=eye+dir*dist*((float(i)+jitter)/13.);
          mediump float lit=smoothstep(-.084,.075,-p.z-lightZ(lightUV(p)));
          weight+=lit*smoothstep(.0,.27,p.y)*(1.-smoothstep(4.,6.,p.y));
        }
      }
    }
    sum+=vec3(.87,.529,.254)*weight*.00128*dist*smoothstep(0.,.172,eye.y)*(.22+1.44*pow(sat(dot(dir,sun)),16.));
  }`:''}
  gl_FragColor=vec4(hdr(sum),1.);
}
`;
const film=`
mediump vec3 film(mediump vec3 x){
  return clamp((x*(2.25*x+.058))/(x*(2.18*x+.67)+.151),.0,1.);
}
`;
// mainMap stores sqrt(linear / 10). Retain the normal exposure and film curve
// even when the driver's shader compiler cannot handle the full post pass.
const basicFrag=`
precision mediump float;
uniform sampler2D mainMap;
varying highp vec2 st;
${film}
void main(){
  vec3 c=texture2D(mainMap,st).rgb;
  gl_FragColor=vec4(pow(film(c*c*9.),vec3(.457)),1.);
}
`;
const postFrag=root+`
precision highp int;
uniform sampler2D mainMap,glow,halation;
uniform vec4 droplets[16], dropZones[8];
uniform vec2 px;
varying vec2 st;
${film}
void main(){
  vec2 ratio=vec2(lens.x/lens.y,1.);
  vec2 center=(st-.5)*ratio;
  mediump float vign=dot(st-.5,st-.5);
  vec2 droop=vec2(0.);
  mediump float beads=0.,blur=0.;
  if(eye.y>-.012){
    ivec2 cell=min(ivec2(15),ivec2(st*16.));
    highp int mask=int(dropZones[cell.x>>2][cell.x&3])&int(dropZones[4+(cell.y>>2)][cell.y&3]);
    while(mask!=0){
      // Each set bit is an exactly representable power of two. Its
      // exponent gives the bead index, in the original blending order.
      int i=(floatBitsToInt(float(mask&-mask))>>23)-127;
      mask&=mask-1;
      vec4 drop=droplets[i];if(drop.w<=.001)continue;
      vec2 r=(st-drop.xy)*ratio;
      float radius=max(.0001,drop.z);
      r.y*=.714;
      // Outside the union of the lens and its trail both contributions are zero.
      if(abs(r.x)>1.27*radius||r.y< -1.1*radius||r.y>6.3*radius)continue;
      vec2 u=r/radius;
      u.x+=.158*sin(4.7*u.y+drop.y*19.1)*smoothstep(.01,1.3,u.y);
      float q=length(u);
      mediump float edge=drop.w*(1.-smoothstep(.89,1.1,q));
      mediump float trail=drop.w*(1.-smoothstep(.04,.36,abs(u.x)))*smoothstep(.12,.82,u.y)*(1.-smoothstep(.94,6.3,u.y));
      droop+=r*(1.37+.34*q)*edge+vec2(r.x*1.03,.0029)*trail;
      beads+=edge*(.035+.44*exp(-sq((q-.81)*7.1)))*sat(.28-u.y-.36*u.x)+trail*.044;
      beads+=edge*.411*exp(-dot(u-vec2(-.34,.47),u-vec2(-.34,.47))*45.);
      blur+=edge+.52*trail;
    }
    if(wash<.57){
      mediump vec2 fluid=texture2D(waveMap,st*vec2(.53,.754)+vec2(.09,wash*.98)).rg-.5;
      float bottom=1.-wash*2.41+fluid.x*.141+.055*sin(st.x*22.+wash*3.5);
      mediump float wetFilm=1.-smoothstep(bottom-.13,bottom+.03,st.y);
      droop+=fluid*.052*wetFilm;
      blur+=.816*wetFilm;
      beads+=.09*exp(-sq((bottom-st.y)*82.));
    }
  }
  vec2 tc=st-(.019*vign*center+droop)/ratio;
  vec2 fringe=(st-.5)*(.0007+.0022*vign);
  mediump vec3 sample0=vec3(texture2D(mainMap,tc+fringe).r,texture2D(mainMap,tc).g,texture2D(mainMap,tc-fringe).b);
  mediump vec3 linear;
  if(qualityTier>1.5){
    linear=expand(sample0);
  }else{
    // Use a short, contrast-adaptive reconstruction along thin edges. Keep
    // low-contrast skin and tile texture intact.
    mediump vec3 tl=texture2D(mainMap,tc+vec2(-.68,-.68)*px).rgb;
    mediump vec3 tr=texture2D(mainMap,tc+vec2(.68,-.68)*px).rgb;
    mediump vec3 bl=texture2D(mainMap,tc+vec2(-.68,.68)*px).rgb;
    mediump vec3 br=texture2D(mainMap,tc+vec2(.68,.68)*px).rgb;
    mediump vec3 mean=(tl+tr+bl+br)*.25;
    mediump float contrast=length(sample0-mean);
    linear=expand(mix(sample0,mean,.57*smoothstep(.034,.21,contrast)));
  }
  if(blur>.01){
    mediump vec3 diff=expand(texture2D(mainMap,tc+px*2.).rgb)+expand(texture2D(mainMap,tc-px*2.).rgb);
    linear=mix(linear,diff*.5,sat(blur*.52));
  }
  mediump vec3 add=expand(texture2D(glow,tc).rgb);
  if(qualityTier>1.5){
    linear+=add*vec3(.064,.057,.047);
  }else{
    mediump vec3 soft=expand(texture2D(halation,tc).rgb);
    linear+=add*vec3(.042,.038,.032)+soft*vec3(.032,.027,.021);
  }
  float facing=dot(look,sun);
  vec2 solarPos=.5*vec2(dot(rightV,sun),dot(upV,sun))/max(facing,.09)/lens;
  vec2 delta=(st-.5-solarPos)*ratio;
  mediump float inView=step(max(abs(solarPos.x),abs(solarPos.y)),.52);
  mediump float angular=(1.-night-garden-baths-station-lake-reef)*inView*smoothstep(.72,.963,facing)*smoothstep(.0,.122,eye.y);
  if(angular!=0.){
    mediump float flare=smoothstep(1.,4.7,dot(expand(texture2D(glow,solarPos+.5).rgb),vec3(.412,.447,.141)))*angular;
    linear+=vec3(1.,.437,.147)*flare*(.125*exp(-7.*length(delta))+.056*exp(-145.*abs(delta.y)-6.*abs(delta.x)));
    linear+=vec3(.037,.076,.068)*flare*exp(-29.*length((st-.5+solarPos*.83)*ratio));
  }
  linear+=vec3(1.38,1.3,.93)*beads;
  if(glint!=0.){
    linear+=glint*vec3(1.,.432,.09)*(.21*exp(-6.2*length(delta))+beads*.71);
    linear*=1.+glint*vec3(.114,.012,-.063);
  }
  linear*=1.05-.415*vign;
  mediump vec3 c=pow(film(linear*vec3(.885,.892,.899)),vec3(.457));
  c=(c-.5)*1.032+.5+vec3(.004,.006,.009)*(1.-c.g);
  c+=.009*(hash(st*8289.+mod(floor(now*15.),71.))-.5);
  if(station>.5)c*=vec3(.92,1.,1.03);
  if(canyon>.5)c+=vec3(.089,.035,.008)*eventGlow;
  if(veil>.001){
    // A close wash of air while the gaze changes sides. Keep it at the local pool brightness.
    mediump vec2 w=texture2D(waveMap,center*.29+vec2(.07,-.17)*now).rg-.5;
    float level=veil*1.48-.23+sin(st.x*13.+now*.48)*.035+.12*w.y-st.y;
    mediump float day=1.-.37*garden-.46*station-.41*night;
    mediump vec2 flow=texture2D(waveMap,center*.58+w*.08-vec2(.01,.235)*now).rb;
    mediump float mist=smoothstep(.34,.72,flow.x+w.x*.6)*(.21+.69*flow.y);
    mediump vec3 surge=mix(vec3(.023,.343,.399),vec3(.16,.647,.715),st.y)+.094*w.x;
    surge+=vec3(.45,.42,.37)*(mist+.14*flow.y);
    c=mix(c,surge*day,smoothstep(-.124,.064,level))+.18*exp(-sq((level+.056)*32.));
  }
  gl_FragColor=vec4(c,1.);
}
`;
const sprayVert=`
precision highp float;
uniform mat4 projectionMatrix,viewMatrix;
uniform float now;
attribute vec3 position;
attribute vec4 origin,velocity;
varying vec2 disc;
varying float dist,bubble,alt,radiusUV;
void main(){
  float t=now-origin.w;
  disc=position.xy;
  gl_Position=vec4(2.,2.,2.,1.);
  if(t<0.||t>1.18)return;
  bubble=step(origin.y,0.);
  vec3 p=origin.xyz;
  if(bubble>.5){
    p+=velocity.xyz*(1.-exp(-4.63*t))*.216;
    p.y+=t*(.085+velocity.w*24.)+.085*t*t;
    p.x+=.016*sin(13.*t+origin.z*32.)*t;
    if(p.y>-.003)return;
  }else{
    p+=velocity.xyz*t;p.y-=4.905*t*t;
    if(p.y<.0)return;
  }
  vec4 v=viewMatrix*vec4(p,1.);
  dist=length(v.xyz);alt=p.y;
  if(dist<.068)return;
  float radius=velocity.w*(1.-smoothstep(.84,1.18,t));
  vec2 shape=bubble>.5?vec2(1.04,.903+.092*sin(now*16.+p.z*23.)):vec2(.92,1.+.71*abs(velocity.y-9.81*t));
  radiusUV=.5*projectionMatrix[1][1]*radius/max(.067,-v.z);
  v.xy+=disc*shape*radius;
  gl_Position=projectionMatrix*v;
}
`;
const sprayFrag=root+`
uniform sampler2D underlay,baseMap;
uniform vec2 px;
varying vec2 disc;
varying float dist,bubble,alt,radiusUV;
void main(){
  vec2 center=gl_FragCoord.xy*px;
  float scene=texture2D(baseMap,center).a;
  float z=scene<.5?decodeDepth(scene):max(.0,(scene-.504)*90.);
  if(dist>z+.015&&scene<.99)discard;
  vec2 d=disc;
  d.x+=.094*d.y*d.y*sin(27.*dist+now*8.);
  d.y+=.083*d.x*d.x*cos(now*6.+dist*19.);
  float r=length(d);
  if(r>=.991)discard;
  float b=1.-smoothstep(-.018,.026,eye.y);
  if(bubble>.5&&b<.007&&alt<-.21)discard;
  // The combined caustics, tiles, arms and moving surface are available here.
  // The surrounding medium has a higher index for air trapped under water.
  vec3 n=vec3(d,sqrt(max(.0,1.-r*r)));
  float angle=dot(n.xy,n.xy);
  vec2 aspect=vec2(px.x/px.y,1.);
  vec2 shift=d*aspect*min(radiusUV,.026);
  float bend=mix(-1.54-.36*angle,.28+2.61*angle,bubble);
  vec3 refracted=expand(texture2D(underlay,clamp(center+shift*bend,.002,.998)).rgb);
  vec3 reversed=expand(texture2D(underlay,clamp(center-shift*1.92-vec2(.0,.028),.002,.998)).rgb);
  vec3 base=expand(texture2D(underlay,center).rgb);
  vec3 dir=getRay(center);
  vec3 axis=normalize(rightV*n.x+upV*n.y-dir*n.z);
  vec3 w=reflect(dir,axis);
  float arc=pow(sat(1.-abs(r-.862)*3.68),1.7);
  float edge=smoothstep(.901,.994,r);
  float mirror=pow(sat(dot(w,sun)),29.);
  float white=pow(sat(dot(n,vec3(-.418,.476,.774))),52.);
  vec3 airLight=night>.5?vec3(.52,.82,1.15):station+lake>.5?vec3(.95,1.45,1.65):reef>.5?vec3(2.4,2.2,1.85):vec3(3.74,1.95,.64);
  vec3 light=mix(airLight,vec3(.828,1.39,1.68),bubble);
  vec3 c;
  if(bubble>.5){
    vec3 env=mix(reversed*.36,reversed+vec3(.14,.38,.439),smoothstep(-.1,.815,w.y));
    c=mix(refracted,env,smoothstep(.68,.755,r));
    c*=1.-.69*exp(-sq((r-.75)*21.));
    c+=light*(arc*(.153+.24*sat(-d.y))+white*1.49+mirror*1.46);
    c+=vec3(.42,.84,1.12)*exp(-sq((d.y+.641-d.x*d.x*.25)*16.))*(1.-angle);
    c=mix(c,base,1.-(.52+.45*b)*(.743+.25*r));
  }else{
    c=mix(refracted,reversed,smoothstep(.32,.86,r));
    c*=.86-.347*arc;
    c+=light*(.35*arc*sat(.12+d.y)+.34*white+1.05*mirror);
    c+=vec3(.1,.198,.265)*arc*sat(.32-d.y);
  }
  if(reef>.5&&night>.5){
    float glitter=(.13+.62*arc+.66*white)/(1.+4.*dist);
    c+=vec3(.011,.94,1.76)*glitter;
  }
  c=mix(c,base,.55*edge);
  gl_FragColor=vec4(hdr(c),1.);
}
`;
module.exports={root,rainVert,rainFrag,contactVert,sprayVert,sprayFrag,triVert,skyVert,roomVert,roomFrag,shadowVert,architectureDepth,shadowFrag,skyFrag,waterFrag,softFrag,postFrag,basicFrag};
