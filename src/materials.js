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
const materials=female=>`
uniform sampler2D dermis,pores,handDepth,stoneMap,teakMap,finishMap;
// complexion: fairness, fineness. lacquer: nail colour and cover. sheen: clear coat, pearl.
// All zero reproduces the bare default hand exactly.
uniform vec4 complexion,lacquer,sheen;${female?`
varying vec3 digit;
// Rest coordinates follow the phalanges through skinning. PIP and DIP
// folds curve around different sized caps and break up towards the flanks.
float knuckle(vec2 q,float distal,float seed){
  float x=q.x,x2=x*x;
  float z=q.y+(1.4-.56*distal)*x2+.38*x*sin(seed)+.093*sin(7.*x+seed)+.035*sin(27.*x);
  float core=.81*exp(-sq((z-.44*x)/.202))+.61*exp(-sq((z+1.73+.87*x2)/.191));
  core+=.58*exp(-sq((z-1.85-.9*x2+.38*x)/.183));
  core+=.24*exp(-sq((z-.58+1.4*x)/.138))*smoothstep(.17,.55,-x);
  float outer=.39*exp(-sq((z+3.14+.32*x)/.184))+.28*exp(-sq((z-3.35+.21*x)/.177));
  outer+=.21*exp(-sq((z+4.59-.5*x2)/.19));
  float falloff=1.-smoothstep(.19,.79,abs(x+.094*sin(z+seed)));
  return (core+outer*(1.-.8*distal))*falloff;
}`:''}
float visibilityAt(vec3 pos,float cosine){
  vec3 q=lightCoord(pos);
  if(max(abs(q.x-.5),abs(q.y-.5))>.495)return 1.;
  // Clean skin has no grain to hide the depth map's texel steps where the key light grazes it.
  float slack=complexion.y*min(.008,.0015*sqrt(1.-cosine*cosine)/max(cosine,.05));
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
  vec3 h=normalize(l+v);
  float nh=sat(dot(n,h)),nv=sat(dot(n,v)),nl=sat(dot(n,l));
  float hv=sat(dot(v,h)),a2=a*a;
  float D=a2/(3.141593*sq(nh*nh*(a2-1.)+1.));
  float vis=.5/max(.001,nl*mix(nv,1.,a)+nv*mix(nl,1.,a));
  return D*vis*nl*(.023+.977*pow(1.-hv,5.));
}
vec3 skin(vec3 p,vec3 n,vec3 v,float k,vec2 uv,vec2 meta){
  bool nail=k==16.,leg=k==19.;
  float fair=complexion.x,silk=complexion.y;
  float onBack=leg?.81:sat(abs(meta.x)-.1);
  float palm=1.-onBack,side=sign(meta.x);
  float occlusion=meta.y;
  float sunken=1.-smoothstep(-.022,.002,p.y);
  vec3 dx=dFdx(p),dy=dFdy(p);
  vec2 tx=dFdx(uv),ty=dFdy(uv);
  vec2 mm=1000.*uv;
  float arm=1.-smoothstep(-45.,9.,mm.y);
  float sideEdge=(1.-smoothstep(.15,.915,abs(onBack*2.-1.)))*(nail||leg?0.:1.);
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
  vec3 top=texture2D(dermis,chart).rgb;
  vec3 bottom=texture2D(dermis,chart+vec2(.5,0.)).rgb;
  vec3 skinData=mix(bottom,top,onBack);
  vec2 wallUV=vec2(.261+restY*2.,chart.y*.925);
  vec3 rimData=texture2D(dermis,wallUV).rgb;
  skinData=mix(skinData,rimData,sideEdge*.897);${female?`
  float backMask=smoothstep(.27,.88,onBack)*smoothstep(43.,76.,mm.y)*silk;
  float distal=step(1.5,digit.y);
  float joint=(digit.y-1.-distal)*mix(33.,24.,distal);
  // Keep the thumb saddle and the web smooth. Only the interphalangeal
  // joints get the fan of short, fine transverse creases.
  float jointMask=smoothstep(89.,99.,mm.y)*smoothstep(.6,.81,digit.y);
  float dorsal=backMask*jointMask;
  float fold=knuckle(vec2(digit.x,joint),distal,.113*mm.x)*dorsal;
  float palmLine=joint-.6+.71*sq(digit.x);
  float crease=exp(-sq(palmLine/.42))+.46*exp(-sq((palmLine+1.25)/.32));
  fold+=.56*crease*jointMask*(1.-smoothstep(.07,.43,onBack))*(1.-smoothstep(.34,.8,abs(digit.x)));
  float blush=exp(-sq(joint/6.3))*dorsal;
  float tipTint=smoothstep(2.1,2.48,digit.y);
  float socket=max(0.,digit.z)*silk;
  // Replace the original dorsal crease/blood maps, keeping pores and palm lines.
  float fresh=smoothstep(37.,88.,mm.y)*silk;
  skinData=mix(skinData,vec3(.588,.47,.442),max(fresh*.79,backMask));
  float creaseFade=1.-smoothstep(.32,1.45,length(fwidth(vec2(3.*digit.x,joint))));
  float relief=fold;
  fold*=creaseFade;
  if(nail)skinData=vec3(.588,.47,.442);`:''}
  float pigment=(skinData.r-.588)*(1.-(.66+.2*arm)*silk);
  float blood=skinData.g-.47;
  // Fine skin hides the veins and keeps only a blush over knuckles and nail folds.
  float hue=clamp(blood,-.4,.39)*(blood<0.?.39*(1.-.86*silk):1.34*(1.-.3*silk));
  vec2 grainUV=layer*15.625+side*vec2(.37,.13);
  vec3 grain=texture2D(pores,grainUV).rgb;
  grain=mix(grain,texture2D(pores,upper*15.625).rgb,sideEdge);
  vec2 poreSlope=(grain.rg-.5)*.754*(1.-.72*silk);${female?`
  // Fine striations around the fold break up the otherwise continuous sheen.
  float grainDetail=(grain.r+grain.g-1.)*(.107+.125*blush)*fresh;
  poreSlope*=1.+.72*fresh+.72*blush;
  pigment+=grainDetail;`:''}
  vec2 micro=screenSlope(poreSlope,tx,ty);
  vec2 heights=vec2(dFdx(skinData.b),dFdy(skinData.b))*(leg?.00028:.000998)*(1.-.62*silk);${female?`
  // Apply footprint filtering after differentiating the height (no nested derivatives).
  heights-=.000121*creaseFade*vec2(dFdx(relief),dFdy(relief));`:''}
  vec3 bump=gradient(heights+micro,n,dx,dy);
  vec3 fine=detailedNormal(n,bump,.212);
  vec3 sn=normalize(mix(n,fine,nail?.18:.94));
  vec3 N=normalize(mix(n,sn,nail?.13:.49));
  float rough=clamp(.302-.38*pigment+.055*arm+.032*palm+.038*through,.213,.497);
  if(nail)rough=.17;
  float ambient=1.-sat(occlusion*1.42)*(.83-.2*fair);
  if(side<0.)ambient*=1.-.39*exp(-.429*max(abs(mm.y+41.4)-10.,0.));
  vec3 flesh=mix(vec3(.618,.263,.146),vec3(.785,.35,.21),palm);
  flesh=mix(flesh,mix(vec3(.74,.415,.288),vec3(.855,.47,.335),palm),fair);
  flesh*=vec3(1.0-.052*arm,1.-.023*arm,1.+.019*arm);
  flesh*=vec3(1.+.47*hue,1.-.381*hue,1.-.43*hue);
  flesh*=vec3(1.)+min(.0,hue)*vec3(.146,.13,-.36);
  flesh*=max(.37,1.+pigment*.98+(skinData.b-.442)*.117);${female?`
  float warmth=.48*blush+.34*tipTint+.28*socket+.39*exp(-sq(digit.y*4.3))*backMask;
  flesh*=mix(vec3(1.),vec3(.998,.927,1.014),fresh)*mix(vec3(1.),vec3(1.037,.733,.785),warmth*silk);
  flesh*=1.-.365*fold-.16*socket;
  flesh=mix(flesh,vec3(.93,.655,.543),max(0.,-digit.z));`:''}
  vec3 edgeColor=vec3(.806,.135,.048);
  if(nail){${female?`
    // The lunula shows through sheer colours. At the tip the underlying
    // pink bed gives way to a narrow, milky free margin.
    float halfMoon=1.-smoothstep(.127,.17,digit.y+.197*sq(digit.x));
    float ivory=smoothstep(.834,.975,digit.y-.055*sq(digit.x));
    flesh=mix(vec3(.765,.298,.296),vec3(.933,.653,.585),max(.83*halfMoon,ivory));
    flesh*=.87+.13*smoothstep(0.,.17,digit.y);`:`
    float edge=smoothstep(.797,.904,onBack);
    float moon=1.-smoothstep(.035,.196,onBack);
    flesh=mix(mix(vec3(.724,.304,.213),vec3(.8,.43,.36),fair),vec3(.891,.661,.471),edge+.49*moon);
    flesh*=.97+.06*sin(mm.x*18.)+.32*pigment;`}
    edgeColor*=.6;
  }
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
  spec+=vec3(.745,.468,.231)*broad*(.37+.21*grain.g)*exposed;${female?`
  // Keep a soft fill from the sky on the shadow side of the fingers.
  c*=mix(vec3(1.),vec3(.86,.847,1.036),fresh);
  c+=flesh*vec3(.041,.02,.027)*ambient*fresh;
  spec*=nail?.32:mix(1.,.66,fresh);`:''}
  c+=spec*ambient*(1.-through*.65);
  if(nail&&lacquer.a>0.){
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
    float glaze=min(.24,.045+.955*pow(1.-facing,5.));${female?'':`
    vec3 shine=room*glaze*1.2;
    shine+=specLight*(1.2*min(9.,glossPeak(n,v,L,.02))+.5*glossPeak(n,v,L,.08))*exposed;`}
    // A soft skylight strip keeps a highlight on the nail where the key light is dim.
    float strip=pow(sat(dot(Rn,normalize(vec3(.12,.93,.34)))),22.)+.5*pow(sat(dot(Rn,normalize(vec3(-.3,.82,-.48)))),40.);${female?'':`
    shine+=(skylight+vec3(.2,.21,.22))*strip*(1.1+1.5*pearl);`}
    // A strip light along the finger, just off the line of sight. Across the
    // arch of the plate it always finds a normal, so the long streak that reads
    // as lacquer shows whichever way the hand is turned.
    vec3 along=normalize(gradient(vec2(tx.y,ty.y),n,dx,dy));
    vec3 lamp=v+.19*side*cross(n,along);
    lamp-=along*dot(lamp,along);
    float seen=length(lamp),box=sat(dot(n,lamp/max(seen,.001)));${female?'':`
    shine+=(skylight*1.5+direct*.2*exposed+vec3(.1))*(.9*pow(box,260.)+.2*pow(box,18.))*smoothstep(.12,.5,seen)*(1.-.8*through);`}
    float flake=texture2D(pores,uv*57.+side*.31).r;${female?`
    float across=digit.x,t=digit.y;
    float border=min(1.-abs(across),t*2.5);
    float aa=min(.18,.65*fwidth(border));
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
    vec3 rimLamp=lamp+.063*side*cross(n,along);
    float sliver=pow(sat(dot(n,rimLamp/max(.001,length(rimLamp)))),1650.);
    vec3 shine=room*glaze*.71+specLight*(.82*min(3.,glossPeak(n,v,L,.025))+.3*glossPeak(n,v,L,.09))*exposed;
    shine+=(skylight+.2)*(.37+.67*pearl)*strip;
    shine+=vec3(1.,.96,.94)*(.52*pow(box,1090.)+.037*pow(box,58.)+.095*sliver)*(.1+.9*stripe)*smoothstep(.13,.52,seen);
    shine+=pearl*direct*.35*smoothstep(.62,.9,flake)*pow(sat(dot(Rn,L)),6.)*exposed;
    shine+=vec3(.18,.2,.24)*exp(-sq((across-.79+.092*t)/.044))*stripe*(.5+.5*up);
    shine+=vec3(.092,.087,.088)*exp(-sq((border-.136)/.06))*(1.-smoothstep(.04,.16,t));
    shine*=smoothstep(.02,.22,border)*(1.-.35*through);
    c=mix(c*.84,body+shine*gloss*ambient*(1.-through*.5),enamel*silk);`:`
    shine+=pearl*direct*.34*smoothstep(.62,.9,flake)*pow(sat(dot(Rn,L)),6.)*exposed;
    c=mix(c,body+shine*gloss*ambient*(1.-through*.5),lacquer.a);`}
  }
  // Individual droplets use a separate normal lobe and disappear below the water.
  vec2 beadUV=grainUV*.527+vec2(.041*side,.06);
  beadUV+=.056*vec2(sin(uv.y*42.7+side),sin(uv.x*64.+uv.y*17.));
  float dome=texture2D(pores,beadUV).b;
  dome=mix(dome,texture2D(pores,upper*8.669+vec2(.67,.24)*side).b,sideEdge*(1.-arm));
  float film=(1.-sunken)*smoothstep(.035,.268,dome);${female?`
  film*=nail?.04:1.-silk*(.25+.39*max(tipTint,blush));`:''}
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
  if(leg)c=mix(c*vec3(.496,.611,.69),vec3(.018,.077,.098),.11);
  return c;
}
`;
module.exports={skinning,lightFrame,contactVert,materials};
