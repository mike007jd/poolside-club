'use strict';
const sky=`
vec3 openSky(vec3 r){
  float y=max(0.,r.y);
  float a=atan(r.x,-r.z)-orbit;
  if(station>.5){
    // Sunlight scattered in the ocean outside the glazed pressure hull.
    vec2 q=(eye.xz+r.xz*(18.-eye.y)/max(.047,y))*.039;
    float folds=texture2D(waveMap,q*.61+vec2(.006,-.004)*now).r;
    float rip=texture2D(waveMap,q*1.22+folds*.26-now*.009).b;
    float top=smoothstep(.054,.86,y);
    vec3 c=mix(vec3(.003,.025,.062),vec3(.009,.202,.333),top);
    c+=vec3(.117,.42,.51)*pow(sat(folds+.43*rip),3.)*top;
    vec2 shafts=vec2(r.x/(.16+y),r.z/(.16+y))*.97;
    float shaft=noise(shafts+now*.025)*noise(shafts*3.2-now*.012);
    c+=vec3(.022,.29,.38)*shaft*(.28+.72*top);
    float rays=noise(vec2((a+.095*r.y)*52.+now*.24,2.));
    c+=vec3(.033,.174,.26)*pow(rays,3.)*top*.53;
    float disc=pow(sat(dot(r,sun)),9.);
    c+=vec3(.62,.97,1.06)*disc*(.073+.61*rip+.41*folds);
    return c;
  }
  if(lake>.5){
    vec3 c=mix(vec3(.16,.166,.313),vec3(.002,.006,.037),smoothstep(.02,.7,y));
    vec2 px=vec2(a*201.,y*258.);
    float star=hash(floor(px));
    c+=vec3(.58,.74,.96)*step(.983,star)*(1.-smoothstep(.035,.206,length(fract(px)-.5)))*(.45+.52*star);
    for(int i=0;i<3;i++){
      float b=float(i),u=a+.43*b+y*.24+.025*now;
      float height=.325+.097*b+.094*sin(5.*u)+.061*sin(9.*u)+.025*sin(23.*u);
      float h=y-height;
      float w=exp(-max(0.,h)*8.-max(0.,-h)*43.);
      float stream=.71+.17*sin(74.*u)+.09*sin(176.*u)+.076*sin(399.*u);
      stream*=.53+.26*sin(6.*u)+.18*cos(17.*u);
      vec3 tint=i==0?vec3(.052,1.,.536):i==1?vec3(.039,.64,.75):vec3(.267,.149,.65);
      c+=tint*w*stream*(.41+.12*lights+.62*eventGlow);
    }
    c+=vec3(.81,.389,.18)*eventGlow*exp(-sq((y-.145)*5.));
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
  float grain=texture2D(stoneMap,tc*.52).g;
  if(station>.5){
    float slats=abs(fract((p.z+.5)*.5)-.5);
    float height=length(p.xy-vec2(0.,.02));
    float rails=exp(-3.*abs(abs(p.x)-6.39));
    vec3 sky=vec3(.019,.144,.213)*(.45+.55*R.y);
    float flow=exp(-sq((abs(p.z-eye.z)-max(.0,eventAge)*13.)*.32))*eventGlow;
    float phase=.5+.5*cos(p.z*.72+now*.73);
    vec3 metal=k==31.?vec3(.012,.026,.044):vec3(.068,.123,.175);
    c=metal*(.38+.52*up+.33*nl+.09*grain)+sky*(.147+.24*rim+.12*phase);
    c+=vec3(.084,.54,.83)*(.32*rails+.067*exp(-2.*abs(height-8.14))+flow*.72);
    c+=vec3(.016,.132,.174)*caustic(vec2(p.x+p.y,p.z)*.51)*(.24+.76*up);
    if(p.y<.126)c*=.71+.29*smoothstep(.0,.018,slats);
    if(k==32.)c=vec3(1.25,3.22,4.15)*(.86+flow)+flow*vec3(2.2);
    if(k==33.)c=vec3(4.61,1.48,.091);
    if(k==31.&&height>7.8){
      float rib=abs(fract(atan(p.x,p.y)*12.)-.5);
      c*=.78+.21*smoothstep(.0,.04,rib);
      c+=vec3(.019,.11,.16)*pow(sat(R.y),5.);
    }
    if(k==30.&&abs(p.z)>26.6&&abs(p.x)<3.3&&p.y<4.27){
      vec2 port=p.xy-vec2(0.,2.21);
      float d=length(port),a=atan(port.y,port.x);
      c*=.67+.17*cos(19.*d);
      if(d<1.36)c=mix(vec3(.002,.066,.127),vec3(.073,.411,.586),.51+.32*port.y);
      c+=vec3(.09,1.66,2.33)*exp(-sq(24.*(d-1.37)));
      if(abs(d-1.68)<.047&&cos(a*14.)>-.19)c=vec3(1.9,1.21,.54);
      if(abs(d-1.57)<.063)c=vec3(.01,.024,.037);
    }
    return mix(c,vec3(.003,.064,.12),1.-exp(-dist*.013));
  }
  if(lake>.5){
    float fog=1.-exp(-.008*dist);
    vec3 frost=vec3(.413,.552,.704);
    float moon=.24+.55*up+.47*nl;
    vec3 pulse=vec3(.028,.415,.304)*(.31+.21*lights+.43*eventGlow);
    c=vec3(.024,.046,.073)*moon;
    if(k==32.)c=vec3(1.69,2.39,3.08)+pulse;
    else if(k==33.)c=vec3(3.87,1.6,.56);
    else if(k==34.)c=vec3(.005,.033,.029)*moon;
    else if(k==35.)c=frost*(.19+.31*nl+.13*up);
    else if(k==36.||k==38.){
      vec2 q=vec2(T.x*410.,T.y*24.);
      float cracks=texture2D(stoneMap,tc*vec2(31.,4.8)).g;
      float snow=smoothstep(.53,.82,up+.43*(cracks-.52)+.18*noise(q));
      if(k==38.)snow*=smoothstep(.21,.82,T.y);
      c=mix(vec3(.012,.023,.042),frost*.45,snow)*moon;
      c*=.76+.24*noise(q*2.1)+.22*cracks;
      c+=pulse*.084*up;
      if(k==38.)return mix(c,vec3(.151,.164,.284),.58*fog+.42*exp(-max(.0,p.y)*.21));
    }else if(k==39.){
      float fall=texture2D(waveMap,vec2(T.x*.38,T.y*2.2-now*.79)).r;
      c=vec3(.132,.262,.329)*(.71+fall);
    }
    return mix(c,vec3(.067,.104,.16),fog);
  }
  vec2 wall=vec2(abs(n.x)>.56?p.z:p.x,up>.62?p.z:p.y);
  float warmth=.41+.38*nl+.18*up;
  float lamp=exp(-1.81*length(vec3(abs(p.x)-6.2,p.y-.8,mod(p.z+20.585,3.17)-1.585)));
  float sunlit=shadow(p+.05*n);
  float fleck=texture2D(stoneMap,wall*.138).r;
  vec3 light=vec3(1.35,.862,.578)*sunlit*(.58*nl+.31*up+.15);
  c=vec3(.68,.201,.074);
  if(k==40.){
    float w=p.y+.43*sin(wall.x*.23)+.26*sin(wall.x*.61+.46*p.y)+.274*fleck;
    float line=noise(vec2(.034*wall.x,w*7.));
    float band=sin(w*3.4)+.61*sin(11.*w)+.29*sin(w*39.);
    c=mix(vec3(.416,.096,.044),vec3(.914,.421,.164),sat(.41+.19*band+.48*(line-.39)));
    c*=.54+.49*fleck+.22*noise(wall*.86);
    c*=.52+.48*smoothstep(.1,7.,p.y);
  }else if(k==41.||k==42.||k==30.){
    c=k==42.?vec3(.942,.63,.31):vec3(.724,.389,.195);
    vec2 joint=fract(wall*vec2(.91,1.89));
    c*=(.64+.57*fleck)*(.78+.22*smoothstep(.0,.013,min(joint.x,joint.y)));
    c+=vec3(.074,.308,.318)*exp(-abs(p.y-.21)*1.27)*caustic(wall);
  }else if(k==44.||k==31.)c=vec3(.076,.029,.018);
  else if(k==45.)c=mix(vec3(.032,.057,.018),vec3(.262,.353,.077),.31+.58*nl);
  c*=vec3(.51,.379,.327)*warmth+light;
  c+=vec3(1.54,.533,.089)*lamp;
  if(k==43.)c=vec3(.34,.61,.67)*(.61+.53*texture2D(waveMap,vec2(T.x,T.y*2.-now)).g);
  if(k==32.||k==33.)c=vec3(3.6,1.43,.304);
  c+=vec3(.45,.152,.038)*eventGlow*exp(-sq((p.z-eye.z+eventAge*4.3)*.38));
  float vapor=exp(-max(.0,p.y)*.77)*(.53+.37*noise(wall*.31-now*.037));
  return mix(c,vec3(.943,.448,.24),1.-exp(-.0037*dist-.0062*vapor*dist));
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
