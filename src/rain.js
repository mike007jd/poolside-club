'use strict';
// The rain and the water use a single clock. Each 46 cm cell has two
// independent drops. The end of the streak and start of the ring coincide.
const weather=`
vec3 fall(vec2 cell,float layer){
  vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.11369,.13787)+layer*.311);
  seed+=dot(seed,seed.yzx+19.19);
  vec3 h=fract((seed.xxy+seed.yzz)*seed.zyx);
  return vec3((cell+.155+.69*h.xy)*.46,fract(now*(1.07+layer*.31)+h.z));
}
`;
const rainVert=`
precision highp float;
uniform mat4 projectionMatrix,viewMatrix;
uniform vec2 px;
uniform vec3 eye;
uniform float now;
attribute vec3 position;
varying float weight,rangeToEye;
`+weather+`
void main(){
  float layer=floor(position.z*.25);
  vec3 drop=fall(position.xy,layer);
  float corner=mod(position.z,4.);
  float side=mod(corner,2.)*2.-1.,tail=step(2.,corner);
  float alt=(1.-drop.z)*5.2+tail*(.063+.046*layer);
  vec3 p=vec3(drop.x-.048*alt,alt,drop.y+.017*alt);
  vec4 proj=projectionMatrix*viewMatrix*vec4(p,1.);
  rangeToEye=length(p-eye);
  weight=(.28-.21*tail)*smoothstep(.14,.82,rangeToEye)*(1.-smoothstep(7.,17.,rangeToEye));
  weight*=1.+.49*(1.-smoothstep(1.1,2.5,abs(p.z)));
  proj.x+=side*px.x*proj.w*(.68+.37/(.65+rangeToEye));
  gl_Position=proj;
}
`;
const rainFrag=`
precision highp float;
uniform vec2 px;
uniform sampler2D baseMap;
varying float weight,rangeToEye;
void main(){
  float depth=texture2D(baseMap,gl_FragCoord.xy*px).a;
  if(depth>.5&&rangeToEye>(depth-.504)*90.+.09)discard;
  gl_FragColor=vec4(.392,.421,.427,weight);
}
`;
const rings=weather+`
vec2 impacts(vec2 p,float layer){
  vec3 hit=fall(floor(p/.46),layer);
  vec2 dp=p-hit.xy;
  float d=length(dp);
  float spread=.009+hit.z*.129;
  float band=d-spread;
  float scale=max(.007,.54*length(fwidth(p)));
  float filterWidth=min(1.,.012/scale);
  float crest=exp(-sq(band/scale))-.83*exp(-sq((band-.016)/scale))+.4*exp(-sq((band+.023)/scale));
  return (dp/max(d,.001))*crest*filterWidth*(1.-smoothstep(.06,.88,hit.z));
}
`;
module.exports={rings,rainVert,rainFrag};
