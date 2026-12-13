'use strict';
// Rest poses point along +X. Sweep the actual cross-sections rather than stretching spheres for fins.
const {builder,plus,TAU,sequence}=require('./geometry.js');
const {sin,cos,sqrt,abs,PI}=Math;
const sides=[-1,1];
function turtle(T){
  const b=builder(T),{surface,oval}=b;
  // Domed carapace with a scalloped rim and a much flatter, light plastron.
  const back=(u,r)=>{
    const a=u*TAU,w=r*(1+.012*sin(24*a)*r**8),q=cos(a);
    return [.676*w*q-.056,.025+.278*(1-r*r)**.64,.492*w*sin(a)*(1+.16*q)];
  };
  surface(1,0xa58b42,52,14,back);
  surface(2,0xebd88c,52,8,(u,v)=>{
    const [x,,z]=back(u,v);
    return [x,.024-.124*sqrt(1-v*v),z];
  });
  oval(3,0x768632,[.528,.011,0],.25,.104,.114,16,9);
  oval(3,0x7f873c,[.747,.054,0],.182,.145,.157,22,14);
  oval(2,0xf8da92,[.809,.008,0],.154,.083,.132,16,9);
  for(const side of sides){
    oval(6,0xe2ba5d,[.802,.093,side*.136],.043,.044,.022,12,7);
    oval(6,0x1b160b,[.806,.093,side*.151],.032,.034,.016,12,7);
    oval(6,0xfffbd9,[.816,.106,side*.164],.008,.008,.004);
    oval(6,0x473217,[.944,.044,side*.032],.008,.011,.009);
    // A broad pulling surface that narrows into a trailing tip; the hind feet act as rudders.
    surface(4,0x8b9044,16,20,(u,v)=>{
      const a=u*TAU;
      const reach=.742*v+.158,span=(.227-.091*v)*sqrt(1-v**4);
      return [.391+span*cos(a)-v*v*.467,.015+.076*sin(a)*(1-v)-.096*v,side*reach];
    });
    surface(5,0x8b9044,12,10,(u,v)=>{
      const a=u*TAU;
      return [-.39-.39*v,-.026+.061*sin(a)*(1-.87*v),side*(.153+.255*v+.147*cos(a)*sqrt(1-v*v))];
    });
  }
  oval(3,0x76903c,[-.67,-.016,0],.109,.036,.048);
  return b.finish();
}
// Each station is [longitudinal position, half-width, centre height, half-height].
const PORPOISE=[
  [-1.26,.008,.012,.014],[-1.16,.057,.023,.061],[-.98,.075,.031,.081],
  [-.72,.119,.042,.135],[-.42,.174,.056,.188],[-.06,.236,.042,.231],
  [.21,.251,.041,.252],[.46,.233,.047,.242],[.65,.209,.061,.217],
  [.772,.17,.073,.175],[.846,.131,.052,.128],[.883,.11,.025,.079],
  [.912,.093,.014,.049],[1.114,.056,.013,.039],[1.174,.027,.019,.025],[1.186,.004,.019,.005]
];
const WHALE=[
  [-1.33,.024,.05,.014],[-1.25,.073,.035,.081],[-1.05,.071,.029,.114],
  [-.82,.11,.026,.164],[-.52,.163,.024,.22],[-.15,.24,.036,.291],
  [.18,.292,.018,.316],[.36,.318,.004,.314],[.56,.316,-.008,.269],
  [.71,.303,-.027,.228],[.846,.27,-.032,.176],[1.02,.207,-.025,.12],
  [1.13,.108,-.024,.072],[1.166,.013,-.021,.01]
];
function cetacean(T,large){
  const b=builder(T),{surface,rod,oval}=b,rand=sequence(88724);
  const stations=large?WHALE:PORPOISE;
  const id=large?20:10,coat=large?0x233f5b:0x5482a1;
  surface(id,coat,32,stations.length-1,(u,v,i,j)=>{
    const [x,w,y,h]=stations[j],a=u*TAU;
    const fold=large&&x>.28&&sin(a)<-.2?.007*(1+cos(51*a)):0;
    return [x,y+sin(a)*(h+fold),cos(a)*(w+fold)];
  });
  // Dorsal fin, rolled backwards at the tip.
  surface(id+1,coat,13,9,(u,v)=>{
    const t=u*TAU;
    return [(large?-.47:-.144)-v*.225+cos(t)*(.222-.105*v)*(1-v),
      (large?.19:.222)+v*(large?.211:.32),sin(t)*.064*(1-v)];
  });
  for(const side of sides){
    // Paired flukes and a deep V notch in the centre.
    surface(id+2,coat,16,14,(u,v)=>{
      const a=u*TAU,w=.163*sqrt(1-v*v),r=(large?.501:.396)*v;
      return [-1.21-.22*v-.065*v*v+cos(a)*w*(.72+.47*sin(v*PI)),.026+.075*v*v+.044*sin(a)*(1-v),side*r];
    });
    surface(id+3,coat,16,large?26:12,(u,v)=>{
      const a=u*TAU,w=(large?.119:.11)*sqrt(1-v**3);
      const nodule=large?.012*sin(v*46.71):0;
      return [(large?.387:.361)-(large?.667:.366)*v+w*cos(a)+nodule,
        -.035-(large?.416:.242)*sin(v*1.73)+.052*sin(a)*(1-v),side*((large?.221:.166)+(large?.658:.381)*v)];
    });
    const face=large?[.626,-.002,.304*side]:[.702,.067,.196*side];
    oval(id+4,0x0c1c28,face,.028,.024,.011,12,7);
    oval(id+4,0xfaffe3,plus(face,.007,.005,.009*side),.006,.006,.004,7,5);
    if(large){
      // Pectoral tubercles, the folds around the mouth and the lower jaw.
      let from;
      for(let i=8;i<stations.length;i++){
        const [x,w,y,h]=stations[i],p=[x,y+h*.017,w*side];
        if(from)rod(id+4,0x0b121c,from,p,.007,.004);
        for(let j=0;j<5;j++){
          const u=rand()*1.29+.14,s=.008+.01*rand();
          oval(id+5,0x435562,[x,y+h*sin(u),side*w*cos(u)],s,s*.82,s,6,4);
        }
        from=p;
      }
    }else{
      rod(id+4,0x1b3442,[.764,.005,.168*side],[.918,.008,.091*side],.009,.005);
      rod(id+4,0x1b3442,[.918,.008,.091*side],[1.154,.011,.038*side],.006,.003);
    }
  }
  return b.finish();
}

function manta(T){
  const b=builder(T),{surface,oval}=b;
  const gray=0x20344e;
  for(const side of sides){
    surface(30,gray,25,28,(u,v)=>{
      const a=u*TAU,x=.065-.65*v**1.7+.92*sqrt(1-v**1.7)*cos(a);
      const h=(.17-.134*v+.051*Math.exp(-v*v*68))*(1-v*v);
      return [x,h*sin(a)-.024-.073*v,side*1.87*v];
    });
    surface(31,gray,10,12,(u,v)=>{
      const a=u*TAU,r=.122-.059*v;
      return [.68+v*.57,.025-.156*sin(v*PI)+r*sin(a),side*(.232+.108*v+r*cos(a))];
    });
    oval(31,gray,[.657,.017,.399*side],.202,.111,.123,18,8);
    oval(32,0x070f18,[.736,.028,.501*side],.046,.044,.038);
    for(let j=0;j<5;j++){
      const x=.228+j*.063;
      b.rod(32,0x282d32,[x,-.183,.148*side],[x-.041,-.127,.381*side],.014,.008);
    }
  }
  surface(32,0x122032,7,23,(u,v)=>{
    const a=u*TAU,h=.034*(1-.92*v);
    return [-.698-1.7*v,h*cos(a)+.158*v*v,h*sin(a)+.128*v*sin(4*v)];
  });
  return b.finish();
}
function jellyfish(T){
  const b=builder(T),{surface}=b;
  surface(40,0xcc98f9,36,12,(u,v)=>{
    const a=u*TAU,t=v*1.63,r=.31*sin(t)*(1+.054*cos(16*a));
    return [cos(a)*r,.238*cos(t)+.022*sin(a*12)*v*v,sin(a)*r];
  });
  for(let i=0;i<12;i++){
    const a=TAU*i/12,r=i%3?.244:.094,w=i%3?.005:.038,span=.57+.27*cos(i*.84);
    surface(i%3?41:42,0x94ddfb,4,10,(u,v)=>{
      const p=TAU*u,radius=w*(1-.67*v),tilt=r+.034*sin(v*7+i);
      return [tilt*cos(a)+cos(p)*radius,.029-v*span,tilt*sin(a)+sin(p)*radius];
    });
  }
  return b.finish();
}
function yellowtail(T){
  const b=builder(T),{surface,oval}=b;
  surface(50,0x89c4da,12,10,(u,v)=>{
    const a=TAU*u,girth=sin(v*PI)**.7*(1.29-.6*v);
    return [.159-v*.332,.07*girth*sin(a),.031*girth*cos(a)];
  });
  for(const side of sides){
    surface(51,0xffc530,2,3,(u,v)=>[-.121-.109*v,.058*side*v*(.28+.81*u),.013*sin(v*PI)]);
    surface(51,0xffbc18,3,3,(u,v)=>[.04-.132*u-.05*v,side*(.048+.056*v*(1-u)),0]);
    oval(52,0x17222a,[.109,.019,.025*side],.011,.011,.009,6,4);
  }
  return b.finish();
}
function seabird({surface,oval,rod},id){
  oval(id,0xecece5,[0,0,0],.243,.087,.084,8,5);
  oval(id,0xfffdee,[.202,.064,0],.085,.081,.079,8,5);
  rod(id,0xd98a27,[.259,.062,0],[.347,.056,0],.029,.004);
  surface(id,0xcfdee0,1,1,(u,v)=>[-.15-.24*v,v*.034,(u-.5)*(.096+.157*v)]);
  for(const side of sides)surface(id+1,0xf0efec,2,12,(u,v)=>{
    const tip=v>.72?[.022,.039,.051]:v>.49?[.49,.54,.56]:[.91,.92,.86];
    const width=.185*(1.-v*v*v);
    const x=.11*sin(PI*v)-.23*v*v+(u-.51)*width;
    return [x,.154*sin(PI*v)+.044*sin(PI*u)*(1.-v),side*.664*v,tip];
  });
}
function gull(T){
  const b=builder(T);
  seabird(b,60);
  return b.finish();
}
module.exports={turtle,cetacean,manta,jellyfish,yellowtail,gull,seabird};
