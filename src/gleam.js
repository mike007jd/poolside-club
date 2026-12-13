'use strict';
// 向玩家飘来的水面星光。两组点共用一个绘制调用，一组引路，一组在命中后散开。
// 在反射、折射之前画，深度测试保留手臂遮挡，不改颜色缓冲 alpha 里存的水面距离。
const vertex=`
precision highp float;
attribute vec3 position;
uniform mat4 viewMatrix,projectionMatrix;
uniform vec4 markPos,splashPos,pace;
uniform float now,mirror;
varying vec2 uv;
varying vec3 glow;
float seed(float n){return fract(sin(n*47.123+17.41)*17423.42);}
void main(){
  uv=position.xy;
  float i=position.z;
  float x=seed(i),y=seed(i+44.5),z=seed(i+321.);
  if(pace.w>=0.){
    // A narrow light under the surface. Its wake points down the current
    // lane tangent, including on the far side of the lake.
    float p=i/112.,a=p*6.+now*2.7;
    vec3 across=vec3(-pace.z,0.,pace.x);
    vec3 point=markPos.xyz-pace.xyz*(1.72*p);
    point+=across*(.035*sin(a)+.17*(y-.5)*p);
    point.y+=.021*sin(a*.72)+mix(.018,.12,p)*(x-.5);
    if(i>0.&&mod(i,2.)<1.)point.y-=.196+.057*sin(a);
    if(i<2.)point=markPos.xyz-vec3(0.,.185*i,0.);
    vec4 v=viewMatrix*vec4(point,1.);
    gl_Position=vec4(2.,2.,2.,1.);
    if(v.z>-.28||mirror>.5&&point.y<0.)return;
    float size=(i<2.?.196:.047+x*.019)*clamp(-v.z*.48,.62,1.96);
    v.xy+=uv*size;
    gl_Position=projectionMatrix*v;
    vec3 hue=mix(vec3(1.,.19,.008),vec3(1.,.55,.045),z);
    glow=hue*pace.w*(1.-p)*(i<2.?1.49:.39)*(1.-.49*mirror);
    return;
  }
  bool burst=i>=55.;
  vec4 m=burst?splashPos:markPos;
  gl_Position=vec4(2.,2.,2.,1.);
  if(m.w<0.)return;
  vec3 p=m.xyz;
  float strength=1.,size=.02;
  if(burst){
    float t=m.w;
    vec3 vel=vec3(cos(x*6.283)*(.4+z),.6+2.5*y,sin(x*6.283)*.8);
    p+=t*vel;
    p.y-=4.905*t*t;
    size=.023+.045*z;
    strength=(1.-smoothstep(.24,.81,t))*smoothstep(-.22,.05,p.y);
  }else{
    float theta=6.283*(x+.12*now);
    float rad=.145+.075*y;
    float phase=now*(2.+x*2.)+17.*i;
    p+=vec3(cos(theta)*rad,.028+.032*sin(phase)+.26*pow(z,4.),sin(theta)*rad);
    size=.023+.028*y;
    strength=(.64+.36*sin(phase))*m.w;
    if(i<1.){
      p=m.xyz;p.y+=.09+.02*sin(4.*now);size=.18;
      strength=m.w;
    }
  }
  if(strength<.02||mirror>.5&&p.y<0.)return;
  vec4 eye=viewMatrix*vec4(p,1.);
  if(eye.z>-.24)return;
  eye.xy+=uv*size;
  gl_Position=projectionMatrix*eye;
  glow=mix(vec3(1.,.44,.08),vec3(1.,.88,.5),z)*strength*(1.-.51*mirror);
}
`;
const fragment=`
precision highp float;
varying vec2 uv;
varying vec3 glow;
void main(){
  float r=dot(uv,uv);
  float light=.85*exp(-35.*r)+.19*exp(-4.*r);
  light+=.28*exp(-100.*abs(uv.x*uv.y))*max(0.,1.-r);
  gl_FragColor=vec4(glow*light,0.);
}
`;
function makeGleam(T,mat){
  const pos=[],index=[];
  for(let i=0;i<113;i++){
    const at=i*4;
    pos.push(-1,-1,i,1,-1,i,-1,1,i,1,1,i);
    index.push(at,at+1,at+2,at+2,at+1,at+3);
  }
  const geometry=new T.BufferGeometry(),layer=new T.Scene();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));geometry.setIndex(index);
  const material=mat(vertex,fragment);
  // The project's trimmed Three.js build does not export the AdditiveBlending constant.
  Object.assign(material,{blending:2,premultipliedAlpha:true,transparent:true,depthWrite:false});
  const mark=new T.Vector4(),splash=new T.Vector4(),pace=new T.Vector4();
  material.uniforms={...material.uniforms,markPos:{value:mark},splashPos:{value:splash},pace:{value:pace}};
  const points=new T.Mesh(geometry,material);points.frustumCulled=false;layer.add(points);
  function place(out,s,side,distance,strength){
    const x=side*.56,forward=distance+.88;
    if(s.venue.loop){
      const radius=s.venue.length/(2*Math.PI),a=forward/radius;
      out.set((radius+x)*Math.cos(a)-radius,.012,s.z-(radius+x)*Math.sin(a),strength);
    }else out.set(s.heading*x,.012,s.z-forward*s.heading*(1-1.64/s.venue.length),strength);
  }
  function update(s){
    const r=s.race;
    pace.w=mark.w=splash.w=-1;
    if(!r||s.mode==='turn'||r.done)return false;
    if(r.meters){
      if(!r.target&&!r.ghost.length)return false;
      const gap=(r.ghostMeters||0)-s.distance;
      if(gap<=-.55||gap>=12)return false;
      if(!s.venue.loop&&s.advance+gap>s.venue.length-.54)return false;
      const a=s.venue.loop?(gap+.88)*2*Math.PI/s.venue.length:0;
      place(mark,s,-.82,gap,1);
      mark.y=.079;
      pace.set(-Math.sin(a),0,-s.heading*Math.cos(a),Math.min(1,(gap+.55)*2,(12-gap)*.3));
      return true;
    }
    const next=r.marks[r.next];
    if(next){
      const gap=next.at-s.distance;
      if(gap<6&&gap>-.54)place(mark,s,next.side,gap,Math.min(1,(6-gap)*.8));
    }
    const c=r.cue;
    if(c?.kind==='hit'&&s.time-c.at<.81)place(splash,s,c.side,Math.max(.02,c.position-s.distance),s.time-c.at);
    return mark.w>=0||splash.w>=0;
  }
  return {layer,update,dispose:()=>geometry.dispose()};
}
module.exports={makeGleam};
