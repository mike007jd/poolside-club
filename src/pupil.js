'use strict';
const {pupilX,pupilZ}=require('./training.js');
// One indexed mesh. Sections run from the front of the board towards the feet.
// Local Z controls shoulder roll, independent knee flexion and ankle follow-through.
function swimmer(T){
  const xyz=[],parts=[],index=[];
  // A single pole closes each tip. Most of the small parts are only a few pixels wide.
  function tube(x,rows,part,n=20){
    let prev=0,tip=false;
    for(const [z,w,h,y] of rows){
      const start=parts.length,point=!w;
      for(let i=0;i<(point?1:n);i++){
        const a=i*Math.PI*2/n;
        xyz.push(x+w*Math.cos(a),y+h*Math.sin(a),z);
        parts.push(part);
      }
      if(start>0)for(let i=0;i<n;i++){
        const k=(i+1)%n;
        if(!tip)index.push(prev+i,prev+k,point?start:start+k);
        if(!point)index.push(tip?prev:prev+i,start+k,start+i);
      }
      prev=start;tip=point;
    }
  }
  function oval(x,y,z,w,h,l,part,n=12,bands=8){
    tube(x,Array.from({length:bands+1},(_,i)=>{
      const a=Math.PI*i/bands,r=i===bands?0:Math.sin(a);
      return [z-l*Math.cos(a),w*r,h*r,y];
    }),part,n);
  }
  // Rounded kickboard with a dipped grip at the near edge.
  tube(0,[[-.65,0,0,.02],[-.63,.125,.021,.02],[-.58,.17,.029,.015],
    [-.46,.17,.029,.014],[-.33,.148,.027,.01],[-.265,.166,.022,.01],[-.26,0,0,.01]],1,24);
  tube(0,[[.045,.063,.065,-.074],[.12,.149,.101,-.083],[.17,.173,.11,-.082],[.26,.147,.102,-.084],
    [.39,.12,.083,-.099],[.47,.126,.087,-.112],[.56,.128,.082,-.128],[.63,.102,.061,-.137],[.66,0,0,-.137]],2);
  oval(0,-.025,.067,.071,.072,.1,0);
  oval(0,.014,-.018,.09,.106,.106,0,20,12);
  oval(0,.02,-.124,.02,.019,.019,0,8,6);
  oval(0,.067,.004,.102,.094,.112,3,28,16);
  for(const sign of [-1,1]){
    oval(sign*.05,.037,-.103,.043,.029,.028,4,16);
    oval(sign*.089,.004,.003,.013,.025,.017,0,8,6);
    tube(.14*sign,[[-.396,.031,.019,.013],[-.285,.026,.024,-.004],[-.13,.038,.032,-.031],
      [-.085,.04,.042,-.046],[.055,.049,.045,-.055],[.145,.057,.053,-.068],[.185,0,0,-.081]],5,16);
    // The joined grip follows the board. Fine finger grooves are shaded on the dorsal patch.
    tube(.137*sign,[[-.482,0,0,.025],[-.472,.023,.012,.029],[-.447,.032,.015,.034],
      [-.408,.036,.02,.035],[-.371,.03,.018,.026],[-.349,0,0,.015]],6,12);
    tube(.066*sign,[[.46,.034,.036,-.113],[.55,.067,.079,-.115],[.64,.064,.067,-.129],
      [.74,.049,.053,-.149],[.84,.041,.043,-.156],[.93,.046,.048,-.159],[1.062,.029,.03,-.151],
      [1.124,.023,.026,-.151],[1.16,.02,.023,-.161],[1.262,.04,.015,-.183],[1.3,0,0,-.191]],7,16);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('part',new T.Float32BufferAttribute(parts,1));
  g.setIndex(index);g.computeVertexNormals();return g;
}
const vertex=`
precision highp float;
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
uniform float pupilBeat,now;
attribute vec3 position,normal;
attribute float part;
varying vec3 P,N,rest;
flat varying int kind;
mat2 hinge(float a){
  return mat2(cos(a),sin(a),-sin(a),cos(a));
}
void main(){
  vec3 p=position,n=normal;
  float z=p.z, side=sign(p.x);
  // Chain in bind space from the toes back towards the hip. The lower
  // leg trails the thigh at the top of the kick, then the ankle releases.
  if(part==7.){
    float drive=side*sin(pupilBeat);
    mat2 ankle=hinge(.126*side*cos(pupilBeat-.91)*smoothstep(1.07,1.17,z));
    mat2 knee=hinge(-.168*(1.+side*cos(pupilBeat-.19))*smoothstep(.77,.91,z));
    mat2 hip=hinge((.197*drive+.036)*smoothstep(.51,.65,z));
    p.yz=vec2(-.151,1.12)+ankle*(p.yz-vec2(-.151,1.12));
    p.yz=vec2(-.156,.84)+knee*(p.yz-vec2(-.156,.84));
    p.yz=vec2(-.124,.55)+hip*(p.yz-vec2(-.124,.55));
    n.yz=hip*knee*ankle*n.yz;
  }
  // Transfer the kick through the pelvis, keeping the board and grip rigid.
  float load=smoothstep(-.31,.46,z);
  mat2 roll=hinge(.067*sin(pupilBeat-.26)*load);
  p.xy=vec2(0.,-.09)+roll*(p.xy-vec2(0.,-.09));
  n.xy=roll*n.xy;
  p.y+=.012*sin(2.8*now+max(z,-.31)*4.)+.018*sin(now*3.1)*(1.-smoothstep(.06,.25,abs(z)));
  P=(modelMatrix*vec4(p,1.)).xyz;N=mat3(modelMatrix)*n;rest=position;kind=int(part);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const fragment=`
precision highp float;
uniform vec3 eye,sun;
uniform float night,now,mirror;
uniform sampler2D waveMap,dermis,pores;
varying vec3 P,N,rest;
flat varying int kind;
void main(){
  if(mirror>.5&&eye.y*P.y>0.)discard;
  vec3 v=normalize(eye-P),n=N*inversesqrt(max(dot(N,N),.00001));
  if(dot(n,v)<0.)n=-n;
  float caustic=texture2D(waveMap,.67*P.xz+now*vec2(.023,.072)).b;
  vec3 light=normalize(sun+vec3(.2,.6,0.));
  float rim=pow(1.-max(dot(n,v),0.),3.);
  // Project in bind space so the compressed skin and grain maps follow the kicks.
  vec2 uv=vec2(abs(rest.x)+.45*rest.y,rest.z+.31*rest.y);
  vec3 grain=texture2D(pores,uv*6.).rgb;
  vec3 skin=texture2D(dermis,vec2(.55+uv.x*1.64,.32+.45*uv.y)).rgb;
  vec3 C=vec3(.79,.403,.205)*(1.+.58*(skin.r-.588)) + vec3(.21,.06,.03)*(skin.g-.47);
  vec3 navy=vec3(.009,.047,.11),aqua=vec3(.015,.4,.59),foam=vec3(.96,.98,.87);
  float gloss=.35;
  float x=abs(rest.x),z=rest.z,y=rest.y;
  float aa=max(fwidth(z),.0004);
  if(kind==1||kind==3){
    bool cap=kind==3;
    float seam=cap?abs(x-.036+.34*(.155-y)):abs(x-.118);
    float stripe=1.-smoothstep(.005,.005+max(aa,fwidth(seam)),seam);
    C=mix(vec3(1.,.195,.02),foam,stripe);
    if(cap){
      // The elastic goggle strap sits around the crown behind the mirrored eyecups.
      float band=abs(y-.04-.082*z);
      C=mix(navy,C,smoothstep(.008,.008+max(fwidth(y),.001),band));
      gloss=.72;
    }
  }else if(kind==4){
    float glass=1.-smoothstep(.80,.94,length(vec2((x-.05)/.043,(y-.037)/.029)));
    C=mix(navy,mix(vec3(.01,.12,.24),aqua,rim),glass);
    gloss=1.65;
  }else if(kind==2||kind==5||kind==7){
    float edge=kind==2?z-.255+.58*x:kind==5?-z-.138:z-.744;
    float stripe=1.-smoothstep(.009,.009+aa,abs(edge+.024));
    vec3 cloth=mix(mix(aqua,navy,smoothstep(-.09,.0,edge)),foam,stripe);
    if(kind!=2)cloth=mix(cloth,C,smoothstep(-.005,.005,edge));
    C=cloth;
  }else if(kind==6){
    float crease=abs(fract((x-.137)/.015+.5)-.5);
    C*=1.-.43*(1.-smoothstep(.04,.18,crease))*(1.-smoothstep(-.44,-.411,z));
  }
  n=normalize(n+vec3(grain.r-.5,0.,grain.g-.5)*.17);
  C*=.95+.1*grain.b;
  float spec=gloss*pow(max(dot(normalize(light+v),n),0.),68.);

  vec3 c=C*(vec3(.28,.34,.42)+vec3(1.5,1.05,.64)*max(0.,dot(n,light)));
  c+=vec3(1.,.89,.65)*(.62*spec+.28*rim);
  c*=mix(vec3(1.),vec3(.49,.87,1.1)*(.77+caustic*caustic),smoothstep(.0,.12,-P.y));
  c*=mix(vec3(1.),vec3(.34,.57,.92),night);
  float d=length(eye-P);
  gl_FragColor=vec4(sqrt(.1*c),P.y<0.? .499-.486*sqrt(min(1.,d/27.)):.504+min(.493,d/90.));
}`;
function pupil(T,mat){
  const layer=new T.Scene(),geo=swimmer(T),guest=new T.Mesh(geo,mat(vertex,fragment));
  guest.frustumCulled=false;layer.add(guest);
  return {layer,update(s,unis){
    const d=s.drill;
    unis.pupilBeat.value=d.beat;
    guest.position.set(pupilX(s),0,pupilZ(s));
    guest.rotation.set(.02*Math.cos(s.time*2),.02*Math.sin(s.time),.038*Math.sin(d.beat*.5));
  },dispose(){geo.dispose();}};
}
module.exports={pupil};
