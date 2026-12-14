'use strict';
// A leaf is a bent and twisted surface, following the midrib in the
// photograph. Nothing in the tree rotates with the viewer.
const {cos,sin,PI}=Math,turn=2*PI;
function palm(grid,[x,y,z],h,angle,seed,date){
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const lean=date?date.lean:h*(.114+.257*rand());
  const trunk=t=>lean*(1.38*t-.38*t*t+.103*sin(PI*t));
  const radius=h*(date?.016:.021)+.029;
  grid(68,11,15,(u,v)=>{
    const a=u*turn,d=trunk(v),r=radius*(1.07-.27*v+.53*(1-v)**7+.33*v**12+.038*sin(4*a+7*v));
    return [x+cos(angle)*d+r*cos(a),y+h*v,z+sin(angle)*d+r*sin(a),u,v];
  });
  const top=[x+cos(angle)*lean,y+h,z+sin(angle)*lean],count=date?date.fronds.length:16;
  const rotation=rand()*turn;
  for(let i=0;i<count;i++){
    const age=i/(count-1),a=rotation+2.39996*i+.29*rand();
    const l=date?date.fronds[i].span:Math.min(h,5.9)*(.32+.176*sin(PI*age)+.128*rand())*1.04;
    const pitch=1.43-age*1.58+.245*(rand()-.5);
    const bend=.63+1.11*age+.5*rand(),twist=.87*(rand()-.5);
    const drift=(rand()-.5)*.21,wide=l*(date?.156:.173)*(.86+.26*rand());
    grid(69,10,4,(u,v)=>{
      const t=date?Math.atan(date.fronds[i].arch-2.26*u):pitch-bend*u;
      const along=date?l*u:l*(sin(pitch)-sin(t))/bend;
      const rise=date?l*u*(date.fronds[i].arch-1.13*u):l*(cos(t)-cos(pitch))/bend;
      const s=2*v-1,fold=wide*s,roll=twist*(.15+.85*u);
      const drop=fold*sin(roll)-.53*wide*s*s;
      const lateral=fold*cos(roll)+drift*l*u*u;
      const axis=along-sin(t)*drop;
      return [top[0]+cos(a)*axis-sin(a)*lateral,top[1]+rise+cos(t)*drop-.19*age,
        top[2]+sin(a)*axis+cos(a)*lateral,u,v];
    });
  }
}
const fronds=`
uniform sampler2D pinnaMap;
vec3 pinnae(vec2 uv,vec3 pos,vec3 n){
  vec4 leaf=texture2D(pinnaMap,uv,-.58);
  if(leaf.a<.455)discard;
  float rib=1.-smoothstep(.0,.014,abs(uv.y-.50));
  float glint=.23*abs(dot(n,sun))+.097*sin(2.6*pos.y+.39*pos.x);
  vec3 paint=leaf.rgb/leaf.a;
  return paint*paint*vec3(.86,1.06,.79)*(.74+glint+.26*uv.x)+vec3(.043,.036,.012)*rib;
}
vec3 bark(vec2 uv,vec3 pos){
  float wrap=fract(uv.x*14.+.12*sin(19.*pos.y));
  float g=texture2D(mineral,vec2(6.*uv.x,.86*pos.y)).r;
  float node=fract(uv.y*34.+.07*sin(18.85*uv.x)+.18*g+.08*wrap);
  return mix(vec3(.055,.028,.014),vec3(.342,.228,.143),g)*(.54+.63*g+.32*node)*
    (.54+.46*smoothstep(.025,.21,node))*(.78+.24*smoothstep(.0,.12,wrap));
}
`;
const breeze=`
  vec3 windBend(vec3 p,vec2 uv,float now){
    float swing=now*1.14+.27*p.x+.78*p.z;
    return p+vec3(.061*sin(swing),.037*cos(swing*1.42+3.*uv.x),.032*cos(swing))*uv.x*uv.x;
  }
`;
module.exports={palm,fronds,breeze};
