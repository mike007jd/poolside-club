'use strict';
// One indexed mesh. Sections run from the front of the board towards the feet.
// Local Z controls shoulder roll, independent knee flexion and ankle follow-through.
function swimmer(T){
  const xyz=[],colour=[],index=[];
  const suit=[.016,.087,.18],blue=[.025,.48,.64],white=[.88,.94,.85],orange=[1,.242,.029];
  const skin=[.79,.403,.205],black=[.007,.016,.03];
  function tube(x,rows,material,n=20){
    for(let j=0;j<rows.length;j++){
      const [z,w,h,y,dx=0]=rows[j];
      for(let i=0;i<n;i++){
        const a=i*Math.PI*2/n,k=xyz.length/3,next=i===n-1?k-n+1:k+1;
        xyz.push(x+dx+w*Math.cos(a),y+h*Math.sin(a),z);
        colour.push(...(typeof material==='function'?material(j,i):material));
        if(j)index.push(k-n,next-n,k,k,next-n,next);
      }
    }
  }
  function oval(x,y,z,w,h,l,c,n=16){
    tube(x,Array.from({length:13},(_,i)=>{
      const a=Math.PI*i/12;
      return [z-l*Math.cos(a),w*Math.sin(a),h*Math.sin(a),y];
    }),c,n);
  }
  // Rounded kickboard with a dipped grip at the near edge.
  tube(0,[[-.65,.003,.001,.02],[-.63,.125,.021,.02],[-.58,.17,.029,.015],
    [-.46,.17,.029,.014],[-.33,.148,.027,.01],[-.265,.166,.022,.01],[-.26,.001,.001,.01]],
    (_,i)=>i===0||i===12?white:orange,24);
  tube(0,[[.045,.063,.065,-.074],[.12,.149,.101,-.083],[.17,.173,.11,-.082],[.26,.147,.102,-.084],
    [.39,.12,.083,-.099],[.47,.126,.087,-.112],[.56,.128,.082,-.128],[.63,.102,.061,-.137],[.66,.005,.008,-.137]],
    (j,i)=>i===3||i===7?white:j<3?blue:suit);
  oval(0,-.025,.067,.071,.072,.1,skin);
  oval(0,.014,-.018,.09,.106,.106,skin,28);
  oval(0,.02,-.124,.02,.019,.019,skin);
  oval(0,.067,.004,.102,.094,.112,(j,i)=>i===6||i===9?white:orange,30);
  oval(0,.037,-.003,.103,.015,.118,suit,30);
  for(const sign of [-1,1]){
    oval(sign*.05,.037,-.103,.043,.029,.028,black);
    oval(sign*.05,.039,-.116,.036,.022,.022,blue);
    oval(sign*.089,.004,.003,.013,.025,.017,skin);
    tube(.14*sign,[[-.396,.031,.019,.013],[-.285,.026,.024,-.004],[-.13,.038,.032,-.031],
      [-.085,.04,.042,-.046],[.055,.049,.045,-.055],[.145,.057,.053,-.068],[.185,.014,.019,-.081]],
      j=>j<2?skin:j===2?white:blue,16);
    oval(.137*sign,.033,-.391,.034,.019,.052,skin);
    for(let k=0;k<4;k++)oval(sign*(.116+k*.014),.034,-.443,.008,.01,.031-.003*Math.abs(k-1),skin,8);
    tube(.066*sign,[[.46,.034,.036,-.113],[.55,.067,.079,-.115],[.64,.064,.067,-.129],
      [.74,.049,.053,-.149],[.84,.041,.043,-.156],[.93,.046,.048,-.159],[1.062,.029,.03,-.151],
      [1.124,.023,.026,-.151],[1.16,.02,.023,-.161],[1.262,.04,.015,-.183],[1.3,.001,.001,-.191]],
      j=>j<4?suit:j===4?blue:skin,16);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('shade',new T.Float32BufferAttribute(colour,3));
  g.setIndex(index);g.computeVertexNormals();return g;
}
const vertex=`
precision highp float;
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
uniform float pupilBeat,now;
attribute vec3 position,normal,shade;
varying vec3 P,N,C;
void main(){
  vec3 p=position,n=normal;
  float z=p.z, side=sign(p.x);
  float a=.194*side*sin(pupilBeat)-.095*(1.+side*cos(pupilBeat-.54))*smoothstep(.78,1.06,z);
  a*=smoothstep(.51,.88,z);
  mat2 kick=mat2(cos(a),sin(a),-sin(a),cos(a));
  p.yz=vec2(-.14,.55)+kick*(p.yz-vec2(-.14,.55));
  n.yz=kick*n.yz;
  p.y+=.012*sin(2.8*now+z*4.)+.018*sin(now*3.1)*(1.-smoothstep(.06,.25,abs(z)));
  P=(modelMatrix*vec4(p,1.)).xyz;N=mat3(modelMatrix)*n;C=shade;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const fragment=`
precision highp float;
uniform vec3 eye,sun;
uniform float night,now,mirror;
uniform sampler2D waveMap;
varying vec3 P,N,C;
void main(){
  if(mirror>.5&&eye.y*P.y>0.)discard;
  vec3 v=normalize(eye-P),n=N*inversesqrt(max(dot(N,N),.00001));
  if(dot(n,v)<0.)n=-n;
  float caustic=texture2D(waveMap,.67*P.xz+now*vec2(.023,.072)).b;
  vec3 light=normalize(sun+vec3(.2,.6,0.));
  float spec=pow(max(dot(normalize(light+v),n),0.),68.);
  float rim=pow(1.-max(dot(n,v),0.),3.);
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
    guest.position.set(1.15+.045*Math.sin(s.time*1.4),0,10-d.partner*.87);
    guest.rotation.set(.02*Math.cos(s.time*2),.02*Math.sin(s.time),.038*Math.sin(d.beat*.5));
  },dispose(){geo.dispose();}};
}
module.exports={pupil};
