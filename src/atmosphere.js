'use strict';
const sky=`
vec3 openSky(vec3 r){
  float y=max(0.,r.y);
  if(station>.5){
    // Intersect the barrel once. The reflected light and dark ribs stay
    // locked to the panes even as the swimmer passes underneath.
    // Reproject onto the canyon wall, so the distant shelf has parallax.
    float endZ=sign(r.z)*27.34;
    float toWall=abs(endZ-eye.z)/max(.001,abs(r.z));
    vec2 port=eye.xy+toWall*r.xy-vec2(0.,3.41);
    if(dot(port,port)<8.24){
      vec2 wall=eye.xy+r.xy*(toWall+16.);
      float x=wall.x+.29*wall.y;
      float shaft=texture2D(waveMap,vec2(.099*x-.012*now,.32+.006*now+.006*wall.y)).g;
      float stripe=.46+.54*sin(1.65*x+.5*sin(x*3.23)+.26*now);
      float light=smoothstep(-2.,13.,wall.y);
      vec3 ocean=mix(vec3(.001,.047,.113),vec3(.071,.739,.842),light);
      ocean+=vec3(.048,.25,.225)*(.21+light)*(2.1*shaft*shaft+.24*stripe);
      float cliff=abs(.53*wall.x)+2.4*noise(vec2(.45*wall.x,1.))+.82*noise(wall*1.28);
      float shelf=.76*cliff+1.6*noise(wall*vec2(.61,.22))+.35*noise(wall*3.);
      ocean*=.71+.29*smoothstep(.0,.21,wall.y-cliff-1.1);
      ocean*=.53+.47*smoothstep(.0,.13,wall.y-shelf-.13);
      vec2 dust=texture2D(waveMap,.24*port-.027*now).rg;
      ocean+=vec3(.91,.97,.86)*pow(sat(dust.g*.84+.43*dust.r),16.);
      float glass=smoothstep(1.85,2.7,length(port));
      return ocean*(1.-.47*glass)+vec3(.184,.267,.295)*glass*(.83+.34*sin(port.x*4.));
    }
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
    // A low, distant shelf behind the existing moving shoals. Keep the
    // upper water column and the direction of the caustics unobstructed.
    vec2 shelf=eye.zy+r.zy*((18.5-sign(r.x)*eye.x)/max(.026,abs(r.x)));
    vec2 coast=vec2(.51+.0094*shelf.x,.928-.032*shelf.y)+swell*.003;
    vec3 coral=texture2D(outlook,coast).rgb;
    float depth=(1.-smoothstep(4.,13.,shelf.y))*(1.-smoothstep(.405,.52,abs(coast.x-.5)));
    vec3 blue=coral*coral*vec3(.13,.28,.284)+vec3(.002,.011,.02);
    c=mix(c,blue,.57*depth);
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
    float detail=texture2D(waveMap,vec2(u*6.1-.032*y,now*.005+y*.023)).r;
    float rays=.19+.61*wave.x+.38*wave.y+.22*detail+.11*sin(174.*u+wave.x*4.);
    h+=.011*sin(u*55.+now*.24)+.027*(wave.x-.5);
    float fold=exp(-max(0.,h)*7.7-max(0.,-h)*50.);
    float veil=h-.145-.091*sin(8.*u+.72);
    float echo=exp(-max(0.,veil)*9.-max(0.,-veil)*36.);
    float energy=(.44+.31*sin(6.1*u+.7)+.15*cos(16.*u))*(.58+.105*lights+.57*eventGlow);
    vec3 tint=mix(vec3(.033,.84,.427),vec3(.153,.112,.47),smoothstep(.016,.263,h));
    vec3 lower=vec3(.073,1.06,.539)*exp(-abs(h)*109.);
    float violet=exp(-abs(h-.13)*6.4)*(.51+.38*wave.y);
    c+=energy*(rays*(tint*fold+vec3(.073,.394,.533)*echo)+.198*lower);
    c+=vec3(.156,.021,.287)*violet*energy+vec3(.021,.037,.053)*echo;
    c+=vec3(.12,.05,.08)*exp(-9.3*y)*smoothstep(-.23,.83,dir.x);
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
const header=`
vec3 finishRoom(vec3 p,vec3 n,vec3 v,vec3 R,float k,float dist){
  if(dot(n,v)<0.)n=-n;
  vec3 c=vec3(.0);
  float nl=sat(dot(n,sun)),up=sat(n.y);
  float rim=pow(1.-sat(dot(n,v)),3.);
  vec2 tc=T;
`;
const steel=`
    if(k==54.||k==55.){
      float glint=sq(sat(dot(n,normalize(sun+v))));
      vec3 sea=vec3(.003,.173,.243)*(.14+.86*smoothstep(4.,21.,dist));
      float gleam=k==54.?.13:1.07;
      return sea+vec3(.092,.246,.23)*gleam*(glint+.54*rim);
    }
    if(k==50.||k==51.){
      float elevation=sat(-v.y);
      float range=k==51.?abs(p.x):abs(p.z);
      float fog=smoothstep(10.,38.,dist);
      float silver=.46+.78*abs(dot(n,sun))+.36*up;
      vec3 backlight=vec3(.009,.176,.222)*(.16+elevation);
      vec3 body=vec3(.002,.021,.035)*silver+backlight*(.081+.72*fog);
      float flash=pow(sat(dot(reflect(-v,n),sun)),24.);
      body+=vec3(.19,.34,.36)*flash*(1.-fog);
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
    float strip=exp(-sq((abs(p.x)-6.4)*2.9))*(1.-smoothstep(25.,26.9,abs(p.z)));
    c+=vec3(.15,.38,.51)*strip+flow*vec3(.0,.38,.84);
    if(radius>7.8){
      float joint=abs(fract(atan(p.x,p.y)*7.64+.5)-.5);
      c*=.54+.46*smoothstep(.012,.044,joint);
      float bolt=length(vec2(joint-.087,radius-8.27));
      c+=vec3(.092,.127,.141)*(1.-smoothstep(.022,.041,bolt));
      c+=vec3(.53,.409,.242)*exp(-2.48*abs(p.y-3.49)-rib*2.);
      // Two inset rubber seals, a brushed rim and light raking across
      // the steel. All three follow the same physical joint in the rib.
      float gasket=abs(rib-.273);
      float edge=1.-smoothstep(.012,.033,abs(radius-8.116));
      float brushing=texture2D(mineral,vec2(atan(p.x,p.y)*2.41,p.z*9.)).r;
      c*=.9+.18*brushing;
      c*=.54+.46*smoothstep(.009,.022,gasket);
      c+=vec3(.072,.107,.124)*edge*(.34+.66*polish);
      c+=vec3(.031,.067,.076)*pow(sat(dot(R,sun)),5.);
    }
    if(k==32.)c=vec3(3.85,3.13,2.15)*(.81+flow)+flow*vec3(.2,3.,6.);
    if(k==33.)c=vec3(2.61,.64,.063);
    if(k==52.||k==53.){
      vec2 port=p.xy-vec2(0.,3.41);
      float d=length(port),a=atan(port.y,port.x);
      float plate=abs(fract(a*3.819719+.5)-.5);
      float groove=smoothstep(.0,.012,plate);
      c=mix(vec3(.015,.038,.057),vec3(.097,.174,.193),sat(.21+patina.g*.56+.26*patina.b));
      c*=.41+.59*groove;
      c*=.39+.61*smoothstep(3.15,3.84,d);
      c+=vec3(.051,.303,.356)*exp(-sq(4.*(d-3.63)));
      if(k==53.){
        float stud=length(vec2(plate*.776,d-2.995));
        c=vec3(.055,.096,.107)*(.61+.58*patina.r)+vec3(.053,.153,.186)*rim;
        c+=vec3(.061,.093,.125)*sat(sin(a*3.+.7));
        c+=vec3(.135,.309,.321)*exp(-sq(17.*(d-2.85)));
        c+=vec3(.56,.37,.16)*smoothstep(.035,.047,stud)*(1.-smoothstep(.05,.067,stud));
        c+=vec3(.31,.37,.41)*(1.-smoothstep(.019,.033,stud));
        c+=vec3(.38,.183,.036)*(1.-smoothstep(.015,.029,abs(d-3.107)));
      }
    }
    if(L.x>0.)c*=clamp(1.34*texture2D(indirectMap,L).r-.10,.26,1.1);
    return mix(c,vec3(.011,.079,.107),1.-exp(-dist*.009));
`;
const ice=`
    vec3 frost=vec3(.283,.416,.553),air=vec3(.063,.112,.175);
    vec3 pulse=vec3(.028,.415,.304)*(.31+.21*lights+.43*eventGlow);
    // Recover the island's rest frame, since the swimmer moves around a ring.
    mat2 inv=mat2(cos(orbit),-sin(orbit),sin(orbit),cos(orbit));
    vec3 q=p;
    q.xz=inv*vec2(p.x+15.915494,p.z-eye.z);
    vec3 N=n; N.xz=inv*n.xz;
    float light=sat(dot(N,vec3(.48,.67,-.53)));
    if(k==38.){
      float detail=texture2D(summits,T+vec2(.5/3840.,0.)).r;
      float high=smoothstep(3.,19.,p.y);
      detail*=.88;
      vec3 shade=mix(vec3(.009,.018,.05),vec3(.073,.136,.196),detail);
      c=shade+vec3(.39,.51,.65)*detail*detail*(.56+.53*high);
      c+=pulse*detail*.14;
      c+=vec3(.023,.009,.042)*smoothstep(.62,.83,T.y)*high;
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
    }else if(k==71.){
      float wood=texture2D(teakMap,q.xy*vec2(2.,.43)).r;
      c=vec3(.009,.012,.019)*(.81+.39*wood+light);
    }else if(k==72.){
      vec4 leaves=texture2D(plantMap,T,-.4);
      if(leaves.a<.31)discard;
      vec3 albedo=leaves.rgb/leaves.a;
      float snow=smoothstep(.42,.94,albedo.b);
      float open=.23+.38*abs(N.y)+.28*light;
      float edge=smoothstep(.14,.93,1.-T.y);
      c=mix(vec3(.002,.013,.022)+.16*albedo*albedo*frost,.46*frost,snow);
      c*=open*(.49+.51*edge);
      c+=pulse*(.005+.033*snow)*edge;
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
    }else if(k==37.||k==61.||k==62.){
      vec2 bed=q.xz+q.y*vec2(.18,.44);
      vec3 gravel=texture2D(rockMap,bed*.42).rgb;
      float strata=texture2D(rockMap,bed*1.34).r;
      float streak=texture2D(waveMap,bed*vec2(.12,.09)+vec2(.009*now,0.)).r;
      float web=caustic(bed*.62+gravel.gb*.046);
      float light=.58+.34*gravel.r+.24*web;
      float crest=exp(-sq((dist-4.7*eventAge)*.84))*eventGlow;
      c=vec3(.018,.076,.116)*sq(.36+strata*.56+.68*gravel.r);
      if(k==61.)c*=.33+.78*up+.25*rim;
      if(k==62.)c=vec3(.022,.174,.16)*(.19+T.y*T.y)*(.69+.56*abs(n.x));
      c+=pulse*(.059+.64*sq(streak))*web*(.18+.64*up);
      c+=vec3(.0,.48,.41)*crest*(.091+.22*web);
      if(k==62.)c+=pulse*pow(sat(T.y),4.)*(.35+.75*streak);
      return c*light;
    }else if(k==56.){
      vec3 timber=texture2D(cabins,T).rgb;
      // Restore light behind the panes before tone mapping and bloom.
      float pane=smoothstep(.39,.79,timber.r)*smoothstep(.055,.22,timber.r-timber.b);
      c=timber*timber*vec3(1.03,1.14,1.42)*(.79+.43*light);
      c+=vec3(3.7,1.37,.29)*pane*(.27+.96*timber.g);
      c+=vec3(.084,.037,.012)*exp(-2.4*abs(p.y-1.48));
    }else if(k==60.){
      c=vec3(4.41,2.13,.586)*(.81+.17*abs(n.y)+.16*sin(55.*p.y));
    }else if(k==73.){
      vec2 brick=vec2((q.x+q.z)*3.15,p.y*6.84);
      brick.x+=.5*mod(floor(brick.y),2.);
      vec2 gap=.5-abs(fract(brick)-.5);
      float rough=texture2D(rockMap,brick*.166).r;
      c=mix(vec3(.085,.087,.091),vec3(.049,.032,.027),smoothstep(.0,.094,min(gap.x,gap.y)));
      c*=.27+.56*rough+.37*light;
    }
    else if(k==57.){
      vec2 drift=q.xz+vec2(.33,.09)*q.y;
      float snow=texture2D(rockMap,drift*.54).r;
      float lip=.42+.58*smoothstep(.0,.37,up);
      c=frost*(.28+.37*up+.21*light)*(.39+.69*snow)*lip;
      c+=pulse*.077*lip;
    }else{
      vec2 board=abs(n.y)>.61?q.xz:vec2(q.y,q.x+q.z);
      float grain=texture2D(teakMap,board*vec2(.59,2.58)).r;
      float timber=pow(.35+1.23*grain,2.);
      c=vec3(.054,.036,.028)*(.14+.66*light+.63*up)*timber;
      c+=vec3(.021,.043,.052)*rim;
      c+=vec3(.041,.016,.003)*exp(-2.31*abs(p.y-1.65))*timber;
      c+=vec3(.015,.028,.048)*up;
    }
    if(L.x>0.)c*=clamp(1.33*texture2D(indirectMap,L).r-.09,.32,1.08);
    float fog=1.-exp(-.0031*dist-.006*dist*exp(-max(.0,p.y)*.64));
    return mix(c,air,fog);
`;
const sandstone=`
  vec2 wall=up>.62?p.xz:vec2(abs(n.x)>.56?p.z:p.x,p.y);
  if(k==47.){
    float fade=smoothstep(31.,96.,abs(p.z));
    vec3 cliff=vec3(.261,.109,.073)*(.48+.51*nl+.47*texture2D(rockMap,p.xy*.072).r);
    float fold=.38+.38*noise(p.xy*vec2(.67,.19))+.16*noise(p.xy*1.46);
    return mix(cliff*(.61+fold),vec3(1.15,.583,.294),.19+.59*fade+.21*exp(-.21*max(.0,p.y)));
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
    vec3 f0=cross(dFdx(p),dFdy(p));
    vec3 face=dot(f0,f0)>1.e-12?normalize(f0):n;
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
  }else if(k==63.||k==64.){
    vec2 radial=vec2(p.x,max(0.,p.y-3.956));
    float along=p.y<3.956?p.y-3.956:atan(radial.y,abs(radial.x))*4.91;
    float across=length(radial)-(p.y<3.956?4.61:4.91);
    float edge=abs(across)/(p.y<3.956?.155:.40);
    float chevron=abs(fract(1.39*along+.5)-.5)*2.;
    float cut=abs(edge+chevron-.842);
    float glint=smoothstep(.73,.96,edge)+1.-smoothstep(.057,.145,cut);
    if(k==64.){
      glint=mix(.28,1.,step(.63,T.y));
      glint+=smoothstep(.12,.83,cos(T.x*75.398))*.48;
      glint*=.74+.26*cos(150.796*T.x+3.2*T.y);
    }
    if(abs(p.z)>23.)glint=.42;
    vec3 gold=vec3(.94,.503,.091)*(.58+.83*abs(R.y));
    vec3 enamel=vec3(.009,.097,.088)*(.42+.54*nl);
    c=mix(enamel,gold,sat(glint+.07*rim));
    c*=.72+.54*texture2D(mineral,wall*.92).r;
    c+=vec3(.35,.24,.11)*glint*pow(sat(dot(R,sun)),19.);
    c*=.86+.14*smoothstep(.0,.036,fract(5.42*along));
    return c+vec3(.56,.256,.043)*(.09+eventGlow*.73)*glint+rim*vec3(.19,.09,.041);
  }else if(k==41.||k==42.||k==30.){
    // Unroll curved reveals along the arch; world XY on the flat ends.
    if(p.y>3.95&&abs(n.z)<.5&&abs(p.z)>21.6){
      vec2 radial=vec2(p.x,p.y-3.956);
      wall=vec2(atan(radial.x,radial.y)*length(radial),p.z);
    }
    vec3 vein=texture2D(mineral,wall*.56).rgb;
    c=k==42.?vec3(.942,.63,.31):vec3(.724,.389,.195);
    vec3 limestone=blockFace(wall*vec2(.49,.65),vec2(0.));
    c*=mix(vec3(1.),limestone*vec3(1.16,1.28,1.34),.68);
    vec2 uv=wall*vec2(.91,1.89);
    uv.x+=.5*mod(floor(uv.y),2.);
    vec2 joint=.5-abs(fract(uv)-.5);
    float gap=min(joint.x,joint.y*.65);
    c*=(.52+.94*vein.r)*(.73+.27*smoothstep(.0,.015,gap))*(.86+.24*hash(floor(uv)));
    if(p.y>3.954&&abs(n.z)>.64&&abs(p.z)>21.45){
      float wedge=abs(fract(atan(p.x,p.y-3.956)*8.913+.5)-.5);
      c*=.47+.53*smoothstep(.009,.038,wedge);
      c*=.91+.09*step(.078,wedge);
    }
    if(p.y<3.2)c+=vec3(.074,.308,.318)*exp(-abs(p.y-.21)*1.27)*caustic(wall);
    nl=sat(nl+.52*(vein.g-.5)+.13*(vein.b-.5));
  }else if(k==44.||k==31.){
    vec3 wood=texture2D(teakMap,wall*vec2(.77,1.48)).rgb;
    c=vec3(.17,.066,.021)*(.43+.93*wood.r)*(.68+.28*smoothstep(.0,.36,fract(9.3*p.y+.97*wood.g)));
  }else if(k==46.){
    c=mix(vec3(.017,.029,.019),vec3(.21,.264,.09),tc.y)*(.54+.63*nl);
    c+=vec3(.146,.124,.036)*pow(sat(dot(-v,sun)),4.)*tc.y;
    c+=vec3(.052,.061,.021)*smoothstep(.38,.5,abs(tc.x-.5));
  }else if(k==68.){
    c=bark(tc,p)*vec3(1.12,.96,.79);
  }else if(k==69.){
    c=pinnae(tc,p,n)*vec3(.57,.68,.64);
    nl=.22+.64*abs(dot(n,sun));
    c+=vec3(.119,.094,.028)*pow(sat(dot(-v,sun)),4.)*(.4+.6*tc.x);
  }
  vec3 light=vec3(1.81,1.067,.581)*sunlit*(.86*nl+.26*up+.054);
  if(L.x>0.)ao*=clamp(1.29*texture2D(indirectMap,L).r-.06,.3,1.07);
  c*=ao*(vec3(.39,.277,.257)*(.51+.42*nl+.48*up)+light);
  c+=vec3(1.54,.533,.089)*lamp;
  if(k==43.||k==65.){
    vec2 fall=vec2(p.x*2.18+.047*T.x,1.23*T.y-now*1.83);
    vec3 veil=texture2D(waveMap,fall).rgb;
    float streak=noise(fall*vec2(15.,2.7)+vec2(.7*veil.g,0.));
    float stripe=.47*veil.r+.34*streak+.28*veil.g;
    float border=smoothstep(.34,.5,abs(T.x-.5));
    if(k==65.){
      if(stripe<.25+border*.23)discard;
      c=vec3(1.44,1.31,.99)*(.26+stripe+.53*veil.b);
    }else{
      // A thin layer still shows the darker amber of the wet stone.
      if(stripe<.037+.29*border+.16*T.y)discard;
      float frost=smoothstep(.32,.82,stripe)*(.56+.44*T.y);
      vec3 behind=vec3(.28,.131,.069)*(.62+.71*veil.b);
      c=mix(behind,vec3(.86,1.15,1.12),frost);
      c+=vec3(1.43,1.19,.73)*sq(veil.b)*(.32+streak);
      c+=vec3(.37,.42,.32)*smoothstep(.73,1.,T.y)*streak;
    }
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
  float gorge=smoothstep(27.,63.,abs(p.z));
  float haze=1.-exp(-.0026*dist-.0042*vapor*dist-.82*gorge);
  if(k==41.&&p.z>22.2&&p.y<2.6)c*=.66+.29*caustic(wall);
  vec3 air=mix(vec3(.49,.276,.186),vec3(1.48,.641,.219),pow(sat(dot(-v,sun)),11.));
  return mix(c,air,haze);
`;
// Compile only the active venue's material. Skin, gear and the three
// baked pools never need the procedural scenery program.
function sculpture(venue){
  const code=venue&&({station:steel,aurora:ice,canyon:sandstone})[venue.id];
  return code?header+code+'}\n':'';
}
// The procedural coral cord (gear 1); the deep weave (gear 0) is drawn in shaders.js. Every other band is a model.
const band=`
vec3 wristwear(vec3 p,vec3 n,vec3 V,vec3 R,vec2 chart,float k){
  float along=chart.y*1000.,across=chart.x*1000.;
  vec3 c=vec3(.76,.029,.012),trim=vec3(.942,.54,.132);
  float inlay=max(step(.88,sin(along*.77+sin(across*1.64))),smoothstep(7.88,8.52,abs(along+41.5)));
  c=mix(c,trim,k==18.?1.:inlay);
  if(k==25.){
    float facet=abs(across)+abs(along+41.);
    c=mix(c*.58+vec3(.006,.048,.08),trim,step(8.,facet));
    c+=trim*pow(sat(dot(R,normalize(vec3(-.31,.8,.45)))),11.)*1.81;
  }
  float glint=pow(sat(dot(R,normalize(vec3(.18,.89,-.45)))),28.);
  vec3 lit=c*(.47+.72*sat(n.y)+.57*sat(dot(n,sun)));
  lit+=vec3(.91,.83,.74)*(glint+.41*pow(1.-sat(abs(dot(n,V))),3.));
  return lit*mix(vec3(.613,.828,.92),vec3(1.),smoothstep(-.18,.05,p.y));
}
`;
module.exports={sky,sculpture,band};
