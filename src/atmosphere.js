'use strict';
const sky=`
vec3 openSky(vec3 r){
  float y=max(0.,r.y);
  if(station>.5){
    // Intersect the barrel once. The reflected light and dark ribs stay
    // locked to the panes even as the swimmer passes underneath.
    if(r.y<.012)return vec3(.002,.023,.044);
    vec2 normal=normalize(r.xy);
    float along=dot(r.xy,normal);
    vec3 pane=eye+r*((8.43-dot(eye.xy,normal))/max(.03,along));
    vec3 reflected=reflect(r,vec3(normal,0.));
    float grazing=sq(1.-along);
    vec2 q=eye.xz*.019+r.xz*.37/(.14+y);
    vec2 swell=texture2D(waveMap,q+vec2(.006,-.003)*now).rg-.5;
    // Apparent compression through curved glass, broad sun columns and
    // a finer moving pattern on the underside of the distant sea surface.
    vec2 refracted=r.xz/(.27+y)+.032*swell;
    vec3 fleck=texture2D(waveMap,refracted*1.52+eye.xz*.048-now*.008).rgb;
    vec2 shaft=vec2(dot(r.xz,vec2(.91,.42)),dot(r.xz,vec2(-.42,.91))-.7*y);
    vec2 beamUV=shaft/max(.28,length(shaft))*.69+eye.xz*.004+now*.0019;
    vec2 beams=texture2D(waveMap,beamUV+swell*.012).rg;
    float light=sat(dot(r,sun));
    float top=smoothstep(.32,.94,y);
    float flux=sq(.22+.88*beams.x+.43*beams.y);
    vec3 c=mix(vec3(.001,.022,.042),vec3(.012,.227,.297),smoothstep(.04,.92,y));
    c+=vec3(.025,.25,.268)*flux*(.17+.83*light*light)*smoothstep(.03,.56,y);
    c+=vec3(.31,.67,.67)*top*sq(fleck.g+.41*swell.y)*(.27+.93*light);
    c+=vec3(1.51,1.94,1.73)*pow(light,19.)*(.09+fleck.b+.33*flux);
    float frame=abs(mod(pane.z+2.7,5.4)-2.7);
    float echo=abs(mod(pane.z+reflected.z*7.6+2.7,5.4)-2.7);
    c*=.67+.33*smoothstep(.19,.83,frame);
    vec3 room=vec3(.013,.044,.063)+vec3(.19,.25,.23)*(1.-smoothstep(.045,.18,echo));
    c=mix(c,room,.043+.76*grazing);
    return c+vec3(.073,.092,.097)*exp(-sq((frame-.46)*19.))*(.21+grazing);
  }
  if(lake>.5){
    // Stereographic sky coordinates avoid a radial pinch at the zenith.
    vec2 dir=mat2(cos(orbit),-sin(orbit),sin(orbit),cos(orbit))*r.xz;
    vec2 chart=dir/(1.+y);
    vec3 c=mix(vec3(.083,.124,.202),vec3(.001,.004,.019),smoothstep(.03,.67,y));
    vec2 px=chart*157.;
    vec2 cell=floor(px);
    float star=hash(cell);
    vec2 offset=fract(px)-.2-.6*vec2(hash(cell+.71),hash(cell-1.29));
    c+=vec3(.49,.64,.87)*smoothstep(.969,1.,star)*exp(-dot(offset,offset)*52.);
    // Two long folds, with a sharp green lower edge and diffuse violet tops.
    float u=dot(chart,vec2(.92,.39))+.009*now;
    float curtain=.425+.117*sin(4.8*u)+.057*sin(12.*u+.4)+.022*sin(27.*u);
    float h=y-curtain;
    vec2 wave=texture2D(waveMap,vec2(u*1.83+.08*y,now*.006+y*.048)).rg;
    float rays=.37+.52*wave.x+.21*wave.y+.12*sin(174.*u+wave.x*4.);
    float fold=exp(-max(0.,h)*7.7-max(0.,-h)*50.);
    float veil=h-.145-.091*sin(8.*u+.72);
    float echo=exp(-max(0.,veil)*9.-max(0.,-veil)*36.);
    float energy=(.44+.31*sin(6.1*u+.7)+.15*cos(16.*u))*(.58+.105*lights+.57*eventGlow);
    vec3 tint=mix(vec3(.033,.84,.427),vec3(.153,.112,.47),smoothstep(.016,.263,h));
    c+=energy*rays*(tint*fold+vec3(.053,.426,.385)*echo);
    return c;
  }
  float d=length(r-sun);
  vec3 c=mix(vec3(1.27,.604,.265),vec3(.21,.497,.739),smoothstep(.015,.712,y));
  vec2 cloud=vec2(7.*r.x+r.y,r.y*25.+r.z*4.)+now*.011;
  c+=vec3(.52,.435,.292)*smoothstep(.45,.92,noise(cloud)*.63+.37*noise(cloud*2.31));
  c+=vec3(2.4,1.02,.32)*exp(-4.6*d)+vec3(6.,5.8,3.9)*(1.-smoothstep(.021,.023,d));
  return c;
}
`;
const sculpture=`
vec3 finishRoom(vec3 p,vec3 n,vec3 v,vec3 R,float k,float dist){
  if(dot(n,v)<0.)n=-n;
  vec3 c=vec3(.0);
  float nl=sat(dot(n,sun)),up=sat(n.y);
  float rim=pow(1.-sat(dot(n,v)),3.);
  vec2 tc=T;
  if(station>.5){
    if(k>=50.){
      float elevation=sat(-v.y);
      float range=k==51.?abs(p.x):abs(p.z);
      float fog=smoothstep(10.,38.,dist);
      float silver=.46+.78*abs(dot(n,sun))+.36*up;
      vec3 backlight=vec3(.009,.176,.222)*(.16+elevation);
      vec3 body=vec3(.002,.021,.035)*silver+backlight*(.081+.72*fog);
      return mix(body,backlight,smoothstep(34.,41.,range));
    }
    float radius=length(p.xy);
    float rib=abs(mod(p.z+2.7,5.4)-2.7);
    float flow=exp(-sq((abs(p.z-eye.z)-max(.0,eventAge)*13.)*.32))*eventGlow;
    vec2 plane=abs(n.z)>.7?p.xy:vec2(p.z,p.y+.56*p.x);
    vec3 patina=texture2D(mineral,plane*vec2(.27,.59)).rgb;
    vec3 metal=k==31.?vec3(.035,.053,.061):vec3(.245,.276,.283);
    float seam=min(abs(fract(plane.x*.74)-.5),abs(fract(plane.y*.88)-.5));
    float ao=(.61+.39*smoothstep(.0,.4,p.y))*(.66+.34*smoothstep(.03,.56,rib));
    float polish=sat(R.y+.18*(patina.g-.5));
    c=metal*(.138+.62*up+.22*nl)*vec3(.49,.87,1.)*(.54+patina.r);
    c+=vec3(.084,.143,.162)*(.38*rim+.13*polish+.39*pow(polish,18.));
    c*=ao*(.61+.39*smoothstep(.0,.014,seam));
    float strip=exp(-sq((abs(p.x)-6.4)*2.9));
    c+=vec3(.15,.38,.51)*strip+flow*vec3(.0,.38,.84);
    if(radius>7.8){
      float joint=abs(fract(atan(p.x,p.y)*7.64+.5)-.5);
      c*=.54+.46*smoothstep(.012,.044,joint);
      float bolt=length(vec2(joint-.087,radius-8.27));
      c+=vec3(.092,.127,.141)*(1.-smoothstep(.022,.041,bolt));
      c+=vec3(.53,.409,.242)*exp(-2.48*abs(p.y-3.49)-rib*2.);
    }
    if(k==32.)c=vec3(3.7,3.32,2.49)*(.81+flow)+flow*vec3(.2,3.,6.);
    if(k==33.)c=vec3(2.61,.64,.063);
    if(k==30.&&abs(p.z)>26.6&&abs(p.x)<3.3&&p.y<4.27){
      vec2 port=p.xy-vec2(0.,2.21);
      float d=length(port),a=atan(port.y,port.x);
      c*=.74+.21*cos(19.*d);
      if(d<1.36)c=mix(vec3(.002,.026,.046),vec3(.04,.235,.243),.51+.32*port.y);
      if(abs(d-1.45)<.088)c=vec3(.04,.056,.062)*(.8+.65*sin(a));
      if(abs(d-1.64)<.054&&cos(a*20.)>.85)c=vec3(.24,.202,.137);
      c*=.38+.62*smoothstep(.01,.044,abs(p.x));
    }
    return mix(c,vec3(.011,.079,.107),1.-exp(-dist*.009));
  }
  if(lake>.5){
    vec3 frost=vec3(.283,.416,.553),air=vec3(.063,.112,.175);
    vec3 pulse=vec3(.028,.415,.304)*(.31+.21*lights+.43*eventGlow);
    // Recover the island's rest frame, since the swimmer moves around a ring.
    mat2 inv=mat2(cos(orbit),-sin(orbit),sin(orbit),cos(orbit));
    vec3 q=p;
    q.xz=inv*vec2(p.x+15.915494,p.z-eye.z);
    vec3 N=n; N.xz=inv*n.xz;
    float light=sat(dot(N,vec3(.48,.67,-.53)));
    if(k==38.){
      float detail=texture2D(summits,vec2(T.x+.5/3840.,(T.y*384.+.5)/385.)).r;
      float high=smoothstep(3.,19.,p.y);
      detail*=.88;
      vec3 shade=mix(vec3(.009,.018,.05),vec3(.073,.136,.196),detail);
      c=shade+vec3(.39,.51,.65)*detail*detail*(.56+.53*high);
      c+=pulse*detail*.082;
      float mist=.092+.51*exp(-max(.0,p.y)*.18);
      return mix(c,vec3(.083,.124,.202),mist);
    }
    if(k==34.||k==35.){
      vec2 uv=vec2(.5*(T.x+k-34.),T.y);
      vec2 fir=texture2D(firMap,uv).rg;
      if(fir.g<.44)discard;
      float density=clamp(fir.r/max(.14,fir.g),0.,1.);
      float brightness=(.25+.42*(1.-T.y))*(.78+.18*sin(q.x+q.z));
      c=mix(vec3(.002,.013,.019),frost,density*density)*brightness;
      c+=pulse*.038*density;
    }else if(k==36.||k==48.){
      // Steep rock sheds its snow cap.
      vec3 t=q*(k==48.?.12:.45);
      vec3 w=N*N; w*=w; w/=max(.0001,w.x+w.y+w.z);
      vec3 a=texture2D(rockMap,t.zy).rgb,b=texture2D(rockMap,t.xz).rgb,d=texture2D(rockMap,t.xy).rgb;
      float stone=dot(w,vec3(a.r,b.r,d.r));
      vec3 micro=w.x*vec3(0.,a.b-.5,a.g-.5)+w.y*vec3(b.g-.5,0.,b.b-.5)+w.z*vec3(d.gb-.5,0.);
      N=normalize(N+1.46*micro);
      light=sat(dot(N,vec3(.48,.67,-.53)));
      float snow=smoothstep(.47,.86,N.y+(stone-.56)*.43+.09*noise(q.xz*2.63));
      if(k==48.)snow*=smoothstep(.94,10.,q.y)*.64;
      float cavity=.37+.85*stone;
      vec3 rock=vec3(.029,.058,.092)*cavity*cavity;
      c=mix(rock,frost*(.54+.54*stone),snow)*(.26+.25*up+.48*light);
      c+=pulse*(.04+.09*snow)*up+.082*frost*rim*cavity;
      if(k==48.)c*=.42+.24*stone;
      else {
        c+=vec3(.016,.036,.041)*stone*(.42+light);
        c*=.54+.46*smoothstep(7.2,10.2,length(q.xz));
      }
      c*=.34+.66*smoothstep(.014,.49,q.y);
    }else if(k==37.){
      vec2 bed=q.xz*.27;
      float gravel=texture2D(rockMap,bed).r;
      return vec3(.012,.048,.059)*(.31+gravel)*(.64+caustic(bed));
    }
    float fog=1.-exp(-.0031*dist-.006*dist*exp(-max(.0,p.y)*.64));
    return mix(c,air,fog);
  }
  vec2 wall=up>.62?p.xz:vec2(abs(n.x)>.56?p.z:p.x,p.y);
  if(k==47.){
    float fade=smoothstep(37.,106.,abs(p.z));
    vec3 cliff=vec3(.261,.109,.073)*(.48+.51*nl+.47*texture2D(rockMap,p.xy*.072).r);
    return mix(cliff,vec3(1.15,.583,.294),.23+.59*fade+.17*exp(-.21*max(.0,p.y)));
  }
  vec3 toLamp=vec3(abs(p.x)-6.2,p.y-.8,mod(p.z+20.585,3.17)-1.585);
  float lamp=exp(-3.74*length(toLamp))*smoothstep(.13,.32,length(toLamp));
  float sunlit=1.;
  if(k==40.||k==49.){
    // The baked shadow is already subpixel on the distant cliffs.
    vec2 uv=lightUV(p+.05*n);
    if(all(lessThan(abs(uv-.5),vec2(.5)))&&abs(p.z)<19.)
      sunlit=1.-smoothstep(-p.z+.053,-p.z+.24,lightZ(uv));
  }else if(k!=32.&&k!=33.)sunlit=shadow(p+.05*n);
  float ao=1.;
  if(k==40.||k==49.){
    // Weight by the actual face as well as the smoothed normal: a
    // rounded corner must not drag the top projection down the flank.
    vec3 face=normalize(cross(dFdx(p),dFdy(p)));
    vec3 w=mix(n*n,face*face,.48);
    w*=w;w/=max(.0001,w.x+w.y+w.z);
    float h=p.y+.48*sin(p.z*.18+p.x*.12)+.19*sin(p.z*.64+.18*p.y)+.12*sin(p.x*.76);
    vec2 s=k==49.?vec2(.294,.337):vec2(.131,.181);
    vec3 a=texture2D(rockMap,vec2(p.z,h)*s).rgb;
    vec3 b=texture2D(rockMap,p.xz*s.x).rgb;
    vec3 d=texture2D(rockMap,vec2(p.x,h)*s+.29).rgb;
    // A second diagonal projection used to smear along x = -z.
    float detail=dot(w,vec3(a.g,b.g,d.g));
    float grain=dot(w,vec3(a.r,b.r,d.r));
    vec3 bump=w.x*vec3(.0,a.b-.5,a.g-.5)+w.y*vec3(b.g-.5,0.,b.b-.5)+w.z*vec3(d.gb-.5,.0);
    n=normalize(n+1.72*bump);
    nl=sat(dot(n,sun));up=sat(n.y);
    float band=.51+.32*sin(.91*h+.62*grain)+.17*sin(3.14*h+.43*grain);
    float mineral=smoothstep(.38,.92,.41*band+.39*grain+.29*detail+.14*up);
    c=mix(vec3(.367,.083,.044),vec3(.99,.548,.261),mineral);
    float cleft=clamp(.27+1.28*grain+.52*(detail-.45),.18,1.41);
    ao=(.49+.51*smoothstep(.1,6.,p.y))*cleft*cleft;
    if(k==49.){
      float contact=smoothstep(.81,1.32,p.y);
      ao*=.49+.68*contact;
      c+=vec3(.138,.093,.044)*up*grain;
    }
    float high=smoothstep(3.,14.,p.y+2.4*sin(.36*p.z)+1.9*sin(.72*p.x));
    sunlit=mix(sunlit,1.,high*.92);
    c+=vec3(.163,.052,.017)*rim;
  }else if(k==41.||k==42.||k==30.){
    // Unroll curved reveals along the arch; world XY on the flat ends.
    if(p.y>3.95&&abs(n.z)<.5&&abs(p.z)>21.6){
      vec2 radial=vec2(p.x,p.y-3.956);
      wall=vec2(atan(radial.x,radial.y)*length(radial),p.z);
    }
    vec3 vein=texture2D(mineral,wall*.56).rgb;
    c=k==42.?vec3(.942,.63,.31):vec3(.724,.389,.195);
    vec2 uv=wall*vec2(.91,1.89);
    uv.x+=.5*mod(floor(uv.y),2.);
    vec2 joint=.5-abs(fract(uv)-.5);
    float gap=min(joint.x,joint.y*.65);
    c*=(.52+.94*vein.r)*(.73+.27*smoothstep(.0,.015,gap))*(.86+.24*hash(floor(uv)));
    if(p.y<3.2)c+=vec3(.074,.308,.318)*exp(-abs(p.y-.21)*1.27)*caustic(wall);
    nl=sat(nl+.52*(vein.g-.5)+.13*(vein.b-.5));
  }else if(k==44.||k==31.){
    vec3 wood=texture2D(teakMap,wall*vec2(.77,1.48)).rgb;
    c=vec3(.17,.066,.021)*(.43+.93*wood.r)*(.68+.28*smoothstep(.0,.36,fract(9.3*p.y+.97*wood.g)));
  }else if(k==46.){
    c=mix(vec3(.017,.029,.019),vec3(.21,.264,.09),tc.y)*(.54+.63*nl);
    c+=vec3(.146,.124,.036)*pow(sat(dot(-v,sun)),4.)*tc.y;
  }else if(k==45.){
    c=mix(vec3(.018,.049,.012),vec3(.264,.343,.063),.28+.64*nl);
    c*=.57+.56*texture2D(teakMap,p.xz*1.16).r;
    c+=vec3(.38,.254,.051)*pow(sat(dot(-v,sun)),4.);
  }
  vec3 light=vec3(1.81,1.067,.581)*sunlit*(.86*nl+.26*up+.054);
  c*=ao*(vec3(.39,.277,.257)*(.51+.42*nl+.48*up)+light);
  c+=vec3(1.54,.533,.089)*lamp;
  if(k==43.){
    vec2 fall=vec2(2.7*p.x+.04*T.x,.67*T.y-.82*now);
    float streak=texture2D(waveMap,fall).g+.55*noise(fall*vec2(5.,2.));
    if(streak<.24+.23*T.y)discard;
    c=mix(c,vec3(.94,.708,.461),sat(.062+.57*streak*streak));
    c+=vec3(.27,.201,.171)*exp(-3.8*abs(p.y));
  }
  if(k==32.||k==33.){
    c=vec3(2.51,1.055,.274);
    if(abs(toLamp.x)<.12&&abs(toLamp.z)<.12&&abs(toLamp.y)<.12){
      c*=.81+.15*sin(p.y*212.);
      if(abs(toLamp.x)>.068&&abs(toLamp.z)>.068)c=vec3(.191,.084,.032);
    }
  }
  c+=vec3(.45,.152,.038)*eventGlow*exp(-sq((p.z-eye.z+eventAge*4.3)*.38));
  float vapor=exp(-max(.0,p.y)*.77)*(.53+.37*noise(wall*.31-now*.037));
  float haze=1.-exp(-.0026*dist-.0042*vapor*dist);
  vec3 air=mix(vec3(.49,.276,.186),vec3(1.48,.641,.219),pow(sat(dot(-v,sun)),11.));
  return mix(c,air,haze);
}
`;
const band=`
vec3 wristwear(vec3 p,vec3 n,vec3 V,vec3 R,vec2 chart,float k){
  float along=chart.y*1000.,across=chart.x*1000.;
  vec3 c=gear==1.?vec3(.76,.029,.012):gear==2.?vec3(.016,.37,.219):
    gear==3.?vec3(.422,.55,.629):gear==4.?vec3(.91,.431,.076):vec3(.096,.035,.32);
  vec3 trim=gear==5.?vec3(.055,1.4,1.34):gear==3.?vec3(.048,.195,.41):vec3(.942,.54,.132);
  float edge=abs(along+41.5);
  float inlay=0.;
  if(gear==1.)inlay=step(.88,sin(along*.77+sin(across*1.64)));
  if(gear==2.)c*=.92+.28*sin(along*.53+sin(across*.47));
  if(gear==3.)inlay=step(.84,abs(sin((along+sin(across*.69))*.427)));
  if(gear==4.)inlay=step(.71,sin(across*.79+abs(along+41.)*.57));
  if(gear==5.)inlay=1.-smoothstep(.69,1.28,abs(along+41.+sin(across*.42-now*2.)*3.8));
  inlay=max(inlay,smoothstep(7.88,8.52,edge));
  c=mix(c,trim,k==18.?1.:inlay);
  if(k==25.){
    float facet=abs(across)+abs(along+41.);
    c=mix(c*.58+vec3(.006,.048,.08),trim,step(8.,facet));
    c+=trim*pow(sat(dot(R,normalize(vec3(-.31,.8,.45)))),11.)*1.81;
  }
  float glint=pow(sat(dot(R,normalize(vec3(.18,.89,-.45)))),28.);
  vec3 lit=c*(.47+.72*sat(n.y)+.57*sat(dot(n,sun)));
  lit+=vec3(.91,.83,.74)*(glint+.41*pow(1.-sat(abs(dot(n,V))),3.));
  if(gear==5.)lit+=trim*inlay;
  return lit*mix(vec3(.613,.828,.92),vec3(1.),smoothstep(-.18,.05,p.y));
}
`;
module.exports={sky,sculpture,band};
