'use strict';
// Refracted light frame for the moving arms. RG stores linear blocker depth.
const lightFrame=`
uniform vec3 handCenter;
const vec3 keyDir=vec3(.214,.684,-.697);
vec3 lightCoord(vec3 p){
  vec3 U=normalize(vec3(-keyDir.z,0.,keyDir.x));
  vec3 V=cross(keyDir,U);
  vec3 q=p-handCenter;
  return .5+vec3(dot(q,U),dot(q,V),dot(q,keyDir))/vec3(1.21,1.5,2.25);
}
`;
const skinning=`
attribute vec3 rig;
uniform mat4 bones[53];
uniform float bandWidth;
mat4 joint(){
  mat4 a=bones[int(rig.x)];
  if(rig.z>0.)a+=(bones[int(rig.y)]-a)*rig.z;
  return a;
}
vec3 dressed(vec3 p,float k){
  if(k==17.||k==18.||k==25.){
    float offset=p.z-.041;
    p.z=.041+offset*bandWidth;
    p.xy*=1.+(bandWidth-1.)*offset*2.7;
  }
  return p;
}
`;
const contactVert='precision highp float;'+lightFrame+skinning+`
attribute float kind;
uniform float gear;
attribute vec3 position;
uniform mat4 modelMatrix;
varying float y;
void main(){
  vec3 p=dressed(position,kind);
  if(kind==25.&&gear<.5)p.y*=.62;
  vec3 v=lightCoord((modelMatrix*joint()*vec4(p,1.)).xyz);
  y=v.z;
  gl_Position=vec4(2.*v.xy-1.,1.-2.*y,1.);
}
`;
// scan：手（art/scan.cjs 转出的扫描手模）。底色取自图集贴图，指甲按顶点带来的甲面坐标在片元里裁，甲油只上在手上。
// 不带 scan 的是场景里的腿：底色、毛孔和静脉取自 dermis 图集。光照、湿膜、水珠、透光和水下焦散两边共用。
const materials=scan=>`
uniform sampler2D dermis,pores,handDepth,stoneMap,teakMap,finishMap;
// complexion: fairness, fineness. lacquer: nail colour and cover. sheen: clear coat, pearl.
// All zero reproduces the bare default hand exactly.
uniform vec4 complexion,lacquer,sheen;${scan?`
uniform sampler2D albedo;
uniform vec3 tone,tint;
// digit: across the nail plate (-1..1), along it (0 cuticle, 1 free edge), texture weight.
varying vec3 digit;
varying vec2 A;`:''}
float visibilityAt(vec3 pos,float cosine){
  vec3 q=lightCoord(pos);
  if(max(abs(q.x-.5),abs(q.y-.5))>.495)return 1.;
  // Clean skin has no grain to hide the depth map's texel steps where the key light grazes it.
  float slack=complexion.y*min(.008,.0015*sqrt(max(0.,1.-cosine*cosine))/max(cosine,.05));
  float a=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 h=texture2D(handDepth,q.xy+vec2(float(i),float(j))/640.).rg;
    float d=(h.x+h.y/255.-q.z)*2.25-slack;
    a+=smoothstep(.0017,.005+.004*(1.-cosine),d);
  }
  return 1.-a/9.;
}
// Convert slopes in the rest chart to a surface gradient on the deformed mesh.
// The tangent frame is reconstructed in metres so the feature scale stays constant.
vec3 gradient(vec2 delta,vec3 n,vec3 dx,vec3 dy){
  vec3 a=cross(dy,n),b=cross(n,dx);
  float det=dot(dx,a);
  return (a*delta.x+b*delta.y)*(sign(det)/max(abs(det),1.e-11));
}
vec2 screenSlope(vec2 g,vec2 tx,vec2 ty){return vec2(dot(g,tx),dot(g,ty));}
vec3 detailedNormal(vec3 n,vec3 slope,float limit){
  return normalize(n-slope*min(1.,inversesqrt(max(.0001,dot(slope,slope)))*limit));
}
float glossPeak(vec3 n,vec3 v,vec3 l,float a){
  vec3 hv0=l+v,h=hv0*inversesqrt(max(1.e-12,dot(hv0,hv0)));
  float nh=sat(dot(n,h)),nv=sat(dot(n,v)),nl=sat(dot(n,l));
  float hv=sat(dot(v,h)),a2=a*a;
  float D=a2/(3.141593*sq(nh*nh*(a2-1.)+1.));
  float vis=.5/max(.001,nl*mix(nv,1.,a)+nv*mix(nl,1.,a));
  return D*vis*nl*(.023+.977*pow(1.-hv,5.));
}
vec3 skin(vec3 p,vec3 n,vec3 v,float k,vec2 uv,vec2 meta){
  bool leg=k==19.;
  float fair=complexion.x,silk=complexion.y;
  float onBack=leg?.81:sat(abs(meta.x)-.1);
  float palm=1.-onBack,side=sign(meta.x);
  float occlusion=meta.y;
  float sunken=1.-smoothstep(-.022,.002,p.y);
  vec3 dx=dFdx(p),dy=dFdy(p);
  vec2 tx=dFdx(uv),ty=dFdy(uv);
  vec2 mm=1000.*uv;
  float arm=leg?0.:1.-smoothstep(-45.,9.,mm.y);
  float sideEdge=(1.-smoothstep(.15,.915,abs(onBack*2.-1.)))*(leg?0.:1.);
  float through=sunken*(.111+.767*smoothstep(.032,.174,-p.y));
  float right=smoothstep(0.,1.,side);
  float arc=atan(uv.x,restY+.000001)*.029;
  float u=mix(uv.x,arc,arm);
  vec2 layer=vec2(u,uv.y);
  vec2 upper=vec2(restY+.953*uv.y,uv.y-.39*restY);
  float finger=smoothstep(83.,136.,mm.y);
  vec2 chart=vec2(mm.x+68.,mm.y+312.)/vec2(256.,512.);
  // Reuse the forearm between the upper arm and the edge of the camera.
  if(chart.y<.02)chart.y=.02+abs(chart.y-.02)*.31;
  if(leg)chart=vec2(.22+.18*sin(uv.x*17.),.032+.435*uv.y);
  chart.x+=right*.006*arm*sin(uv.y*42.);
${scan?`
  // The plate has a rounded cuticle and a rounded free edge. The chart already pushes the
  // side of each digit that faces away from its nail outside the plate.
  float across=digit.x,along=digit.y;
  float border=min(min(1.-abs(across),(along-.2*sq(across))*2.5),(1.-.24*sq(across)-along)*2.5);
  float aa=min(.18,.65*fwidth(border));
  float plate=smoothstep(-aa,.05+aa,border);
  vec3 paint=texture2D(albedo,A).rgb;
  // sRGB to linear. The sleeve behind the scanned forearm fades to its average tone.
  paint=mix(tone,paint,digit.z);
  paint*=paint*(.4+.6*paint)*tint;
  float shade=dot(paint,vec3(.3,.5,.2));
  vec3 skinData=vec3(.588,.47,.442);
  float fresh=smoothstep(37.,88.,mm.y)*silk;`:`
  vec3 top=texture2D(dermis,chart).rgb;
  vec3 bottom=texture2D(dermis,chart+vec2(.5,0.)).rgb;
  vec3 skinData=mix(bottom,top,onBack);
  vec2 wallUV=vec2(.261+restY*2.,chart.y*.925);
  vec3 rimData=texture2D(dermis,wallUV).rgb;
  skinData=mix(skinData,rimData,sideEdge*.897);`}
  float pigment=(skinData.r-.588)*(1.-(.66+.2*arm)*silk);
  float blood=skinData.g-.47;
  // Fine skin hides the veins and keeps only a blush over knuckles and nail folds.
  float hue=clamp(blood,-.4,.39)*(blood<0.?.39*(1.-.86*silk):1.34*(1.-.3*silk));
  vec2 grainUV=layer*15.625+side*vec2(.37,.13);
  vec3 grain=texture2D(pores,grainUV).rgb;
  grain=mix(grain,texture2D(pores,upper*15.625).rgb,sideEdge);
  vec2 poreSlope=(grain.rg-.5)*.754*(1.-.72*silk);
  vec2 micro=screenSlope(poreSlope,tx,ty);${scan?`
  // The painted creases double as a height field: darker is deeper.
  vec2 heights=vec2(dFdx(shade),dFdy(shade))*.0021*(1.-plate);`:`
  vec2 heights=vec2(dFdx(skinData.b),dFdy(skinData.b))*(leg?.00028:.000998)*(1.-.62*silk);`}
  vec3 bump=gradient(heights+micro,n,dx,dy);
  vec3 fine=detailedNormal(n,bump,.212);
${scan?`
  vec3 sn=normalize(mix(n,fine,mix(.94,.18,plate)));
  vec3 N=normalize(mix(n,sn,mix(.49,.13,plate)));`:`
  vec3 sn=normalize(mix(n,fine,.94));
  vec3 N=normalize(mix(n,sn,.49));`}
  float rough=clamp(.302-.38*pigment+.055*arm+.032*palm+.038*through,.213,.497);
${scan?`
  rough=mix(rough,.19,plate);`:''}
  float ambient=1.-sat(occlusion*1.42)*(.83-.2*fair);
  if(side<0.)ambient*=1.-.39*exp(-.429*max(abs(mm.y+41.4)-10.,0.));
  vec3 flesh=mix(vec3(.618,.263,.146),vec3(.785,.35,.21),palm);
  flesh=mix(flesh,mix(vec3(.74,.415,.288),vec3(.855,.47,.335),palm),fair);
  flesh*=vec3(1.0-.052*arm,1.-.023*arm,1.+.019*arm);
  flesh*=vec3(1.+.47*hue,1.-.381*hue,1.-.43*hue);
  flesh*=vec3(1.)+min(.0,hue)*vec3(.146,.13,-.36);
  flesh*=max(.37,1.+pigment*.98+(skinData.b-.442)*.117);${scan?`
  flesh=paint*vec3(1.-.052*arm,1.-.023*arm,1.+.019*arm);`:''}
  vec3 edgeColor=vec3(.806,.135,.048);${scan?`
  edgeColor*=1.-.4*plate;`:''}
  // Warm transmission at the fingertips, broader scattering across the palm.
  vec3 L=normalize(mix(sun,keyDir,through));
  float d=dot(N,L),nv=sat(dot(v,N)),up=sat(.49+.51*N.y);
  float facingKey=sat(dot(n,keyDir));
  float exposed=visibilityAt(p+n*(.0013+.004*silk*sqrt(1.-facingKey*facingKey)),facingKey);
  vec3 shadowTint=mix(vec3(.39,.213,.16),vec3(1.),exposed);
  float back=pow(sat(dot(-v,L)),3.);
  float wrap=pow(sat((d+.39)/1.39),1.51);
  float rim=pow(1.-nv,2.41);
  vec3 skylight=mix(vec3(.078,.168,.206),vec3(.312,.366,.461),up);
  skylight+=vec3(.117,.217,.227)*sat(-N.y);
  skylight+=vec3(.063,.234,.23)*up*through;
  vec3 direct=mix(vec3(2.08,1.01,.376),vec3(.879,.691,.483),through);
  vec3 subsurface=edgeColor*(rim*(.158+.411*back)+(.024+.144*finger)*back*sat(-d));
  // Light through fair skin keeps its shade from turning grey.
  vec3 c=flesh*(skylight*mix(vec3(1.),vec3(1.16,1.,.9),fair)*ambient+direct*shadowTint*wrap)*(.911+.089*ambient);
  c+=subsurface*(.61+.39*exposed)*ambient;
  vec3 R=reflect(-v,sn);
  float fresnel=.019+.41*pow(1.-sat(dot(sn,v)),4.6);
  vec3 env=skyHit(p,R);
  env=mix(env,vec3(.037,.297,.363),1.-smoothstep(-.14,.101,R.y));
  vec3 spec=env*fresnel*(1.-.73*rough);
  vec3 specLight=mix(vec3(2.07,1.32,.613),vec3(1.24,1.33,1.35),through);
  float reflected=glossPeak(sn,v,L,rough*rough+.008);
  spec+=specLight*(.96*reflected+.68*glossPeak(N,v,L,.32))*exposed;
  spec+=vec3(.17,.258,.302)*sq(sat(dot(R,normalize(vec3(.34,.88,.31)))))*(.33+.44*up);
  float broad=pow(sat(dot(R,sun)),94.);
  spec+=vec3(.745,.468,.231)*broad*(.37+.21*grain.g)*exposed;${scan?`
  // Keep a soft fill from the sky on the shadow side of the fingers.
  c*=mix(vec3(1.),vec3(.86,.847,1.036),fresh);
  c+=flesh*vec3(.041,.02,.027)*ambient*fresh;
  spec*=mix(mix(1.,.66,fresh),.32,plate);`:''}
  c+=spec*ambient*(1.-through*.65);
${scan?`
  if(plate>0.&&lacquer.a>0.){
    // Opaque colour under a clear coat. The coat reflects off the geometric
    // normal with its own tight lobe, apart from the pore-broken sheen of wet skin.
    float gloss=sheen.x,pearl=sheen.y;
    float facing=sat(dot(n,v)),dn=dot(n,L);
    vec3 coat=lacquer.rgb;
    // Pearl: interference colours turn with the angle of view.
    vec3 lustre=.5+.5*cos(6.2832*(facing*1.1+vec3(0.,.33,.67)));
    coat=mix(coat,coat*(.72+.5*lustre)+vec3(.04,.0,.05)*(1.-facing),pearl*.6);
    coat*=1.-.16*(1.-onBack)*(1.-onBack);
    vec3 body=coat*(skylight*ambient+direct*shadowTint*pow(sat((dn+.24)/1.24),1.2))*(.911+.089*ambient);
    vec3 Rn=reflect(-v,n);
    vec3 room=skyHit(p,Rn);
    room=mix(room,vec3(.037,.297,.363),1.-smoothstep(-.14,.101,Rn.y));
    float glaze=min(.24,.045+.955*pow(1.-facing,5.));
    // A soft skylight strip keeps a highlight on the nail where the key light is dim.
    float strip=pow(sat(dot(Rn,normalize(vec3(.12,.93,.34)))),22.)+.5*pow(sat(dot(Rn,normalize(vec3(-.3,.82,-.48)))),40.);
    // A strip light along the finger, just off the line of sight. Across the
    // arch of the plate it always finds a normal, so the long streak that reads
    // as lacquer shows whichever way the hand is turned.
    vec3 ax0=gradient(vec2(tx.y,ty.y),n,dx,dy);
    vec3 axis=ax0*inversesqrt(max(1.e-12,dot(ax0,ax0)));
    vec3 lamp=v+.19*side*cross(n,axis);
    lamp-=axis*dot(lamp,axis);
    float seen=length(lamp),box=sat(dot(n,lamp/max(seen,.001)));
    float flake=texture2D(pores,uv*57.+side*.31).r;
    float t=along;
    float enamel=smoothstep(.031-aa,.072+aa,border);
    float depth=smoothstep(.02,.47,border);
    float translucent=1.-smoothstep(.925,1.,lacquer.a);
    // Pigment under the clear layer, fading into the natural cuticle.
    // Only deepen coloured lacquer. Keep the value and lustre of white pearl.
    float density=1.-smoothstep(.25,.82,min(coat.r,min(coat.g,coat.b)));
    body*=mix(vec3(.96),mix(vec3(.53,.47,.5),vec3(.69,.68,.79),depth),density);
    body*=1.+.16*t;
    body=mix(body,c,.51*translucent);
    body+=.036*translucent*vec3(1.,.65,.68);
    body*=mix(1.,.84+.22*smoothstep(-.25,.27,dn),1.-translucent);
    float stripe=smoothstep(.09,.34,t)*(1.-smoothstep(.49,.92,t));
    vec3 rimLamp=lamp+.063*side*cross(n,axis);
    float sliver=pow(sat(dot(n,rimLamp/max(.001,length(rimLamp)))),1650.);
    vec3 shine=room*glaze*.71+specLight*(.82*min(3.,glossPeak(n,v,L,.025))+.3*glossPeak(n,v,L,.09))*exposed;
    shine+=(skylight+.2)*(.37+.67*pearl)*strip;
    shine+=vec3(1.,.96,.94)*(.52*pow(box,1090.)+.037*pow(box,58.)+.095*sliver)*(.1+.9*stripe)*smoothstep(.13,.52,seen);
    shine+=pearl*direct*.35*smoothstep(.62,.9,flake)*pow(sat(dot(Rn,L)),6.)*exposed;
    shine+=vec3(.18,.2,.24)*exp(-sq((across-.79+.092*t)/.044))*stripe*(.5+.5*up);
    shine+=vec3(.092,.087,.088)*exp(-sq((border-.136)/.06))*(1.-smoothstep(.04,.16,t));
    shine*=smoothstep(.02,.22,border)*(1.-.35*through);
    c=mix(c,body+shine*gloss*ambient*(1.-through*.5),enamel);
  }`:''}
  // Individual droplets use a separate normal lobe and disappear below the water.
  vec2 beadUV=grainUV*.527+vec2(.041*side,.06);
  beadUV+=.056*vec2(sin(uv.y*42.7+side),sin(uv.x*64.+uv.y*17.));
  float dome=texture2D(pores,beadUV).b;
  dome=mix(dome,texture2D(pores,upper*8.669+vec2(.67,.24)*side).b,sideEdge*(1.-arm));
  float film=(1.-sunken)*smoothstep(.035,.268,dome);${scan?`
  film*=mix(1.-.25*silk,.04,plate);`:''}
  vec2 surf=vec2(dFdx(dome),dFdy(dome));
  if(film>.0001){
    vec3 bead=detailedNormal(n,gradient(surf*.00109,n,dx,dy),1.34);
    vec3 w=reflect(-v,bead);
    float F=pow(1.-sat(dot(bead,v)),3.);
    float hot=pow(sat(dot(w,sun)),69.);
    float cool=pow(sat(w.y),8.);
    vec3 glint=vec3(2.4,1.38,.49)*hot*exposed+vec3(.53,.721,.91)*cool;
    glint+=skyHit(p,w)*(.056+.38*F);
    c=mix(c,c*(.49+.81*dome)+glint*ambient,film);
  }
  float shimmer=caustic(p.xz*2.72+vec2(.411*p.y,p.y*1.78));
  vec3 bent=c*vec3(.634,.83,.925)*(.771+min(shimmer,1.76)*.429);
  bent+=vec3(.076,.245,.267)*sat(N.y)*(.14+shimmer)*sat(-p.y*3.8)*ambient;
  c=mix(c,bent,smoothstep(.04,.16,-p.y));
  if(leg)c=mix(c*vec3(.739,.79,.84),vec3(.018,.077,.098),.085);
  return c;
}
${scan?`
// 腕饰模型（kind 26，art/gear.cjs）：底色贴图的 A 是材质类别（255 - 80×类别号），alloy 每类两格：
// 底色乘数 rgb 与金属度；粗糙度、自发光、清漆（表镜、珐琅、玉的那层亮面）。光照、接触阴影、出水湿亮和水下焦散与手同一套。
// meta.y 是朝向前臂轴线的内侧面，压在手臂的阴影里。
uniform vec4 alloy[8];
vec3 jewel(vec3 p,vec3 n,vec3 v,vec2 meta){
  vec4 tex=texture2D(albedo,A);
  vec3 col=tex.rgb*tex.rgb*(.4+.6*tex.rgb);
  float cls=(1.-tex.a)*3.1875;
  vec4 m0=vec4(0.),m1=vec4(0.);
  for(int i=0;i<4;i++){float w=max(0.,1.-abs(cls-float(i)));m0+=w*alloy[2*i];m1+=w*alloy[2*i+1];}
  col*=m0.rgb;
  float metal=m0.a,rough=m1.x,glow=m1.y,coat=m1.z;
  float sunken=1.-smoothstep(-.022,.002,p.y);
  float through=sunken*(.111+.767*smoothstep(.032,.174,-p.y));
  // Fresh out of the water the film makes every surface a little sharper.
  rough*=1.-.35*(1.-sunken)*(1.-smoothstep(1.,5.,wash));
  vec3 Ld=normalize(mix(sun,keyDir,through));
  float facingKey=sat(dot(n,keyDir));
  float exposed=visibilityAt(p+n*.0016,facingKey);
  float ambient=1.-.82*sat(meta.y);
  float nl=sat(dot(n,Ld)),nv=max(dot(n,v),.03),up=sat(.49+.51*n.y);
  vec3 skylight=mix(vec3(.078,.168,.206),vec3(.312,.366,.461),up)+vec3(.117,.217,.227)*sat(-n.y)+vec3(.063,.234,.23)*up*through;
  vec3 direct=mix(vec3(2.08,1.01,.376),vec3(.879,.691,.483),through);
  vec3 specLight=mix(vec3(2.07,1.32,.613),vec3(1.24,1.33,1.35),through);
  vec3 R=reflect(-v,n);
  vec3 sky=skyHit(p,R);
  sky=mix(sky,vec3(.037,.297,.363),1.-smoothstep(-.14,.101,R.y));
  // Polished metal needs contrast: a bright band above the horizon over a dark floor, blurred with roughness.
  float strip=smoothstep(.05,.3,R.y)*(1.-smoothstep(.62,.9,R.y));
  vec3 env=sky*(.45+.8*strip)+vec3(.62,.6,.56)*pow(sat(1.-abs(R.y-.22)*3.2),4.)*(1.-.6*through);
  env=mix(env,skylight*1.2,sat(rough*1.7-.15));
  vec3 F0=mix(vec3(.04),col,metal);
  vec3 F=F0+(1.-F0)*pow(1.-nv,5.)*(1.-.6*rough);
  vec3 hv0=Ld+v,h=hv0*inversesqrt(max(1.e-12,dot(hv0,hv0)));
  float nh=sat(dot(n,h)),a=max(rough*rough,.003),a2=a*a;
  float D=a2/(3.141593*sq(nh*nh*(a2-1.)+1.));
  float vis=.5/max(.001,nl*mix(nv,1.,a)+nv*mix(nl,1.,a));
  vec3 Fh=F0+(1.-F0)*pow(1.-sat(dot(v,h)),5.);
  vec3 c=col*(1.-metal)*(skylight*ambient+direct*exposed*pow(sat((dot(n,Ld)+.2)/1.2),1.3));
  c+=env*F*ambient+specLight*Fh*min(D*vis*nl,24.)*exposed;
  // Clear coat: a near-mirror layer over dials, enamel and jade.
  float Fc=coat*(.04+.96*pow(1.-nv,5.));
  float Dc=.0001/(3.141593*sq(nh*nh*(.0001-1.)+1.));
  c=c*(1.-Fc)+sky*Fc*ambient+coat*specLight*.04*min(Dc*.25*nl,60.)*exposed;
  c+=col*glow*(.6+.4*(1.-through));
  float shimmer=caustic(p.xz*2.72+vec2(.411*p.y,p.y*1.78));
  vec3 bent=c*vec3(.634,.83,.925)*(.771+min(shimmer,1.76)*.429);
  bent+=vec3(.076,.245,.267)*sat(n.y)*(.14+shimmer)*sat(-p.y*3.8)*ambient*(1.-metal);
  return mix(c,bent,smoothstep(.04,.16,-p.y));
}`:''}
`;
module.exports={skinning,lightFrame,contactVert,materials};
