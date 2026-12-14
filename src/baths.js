'use strict';
// Direct beams through six bays along the right wall, projected onto water
// and stone. Static diffuse illumination comes from the Cycles atlas.
const windows=`
// Parallel projection of the barrel ribs and bronze grid. Penumbra
// broadens down the shafts. The light has a slight westward rake.
float skylight(vec3 p){
  vec2 q=p.xz+vec2(.245,-.137)*(18.6-p.y);
  float bay=abs(mod(q.y+3.,7.)-3.5);
  float border=(1.-smoothstep(9.4,10.45,abs(q.x)))*smoothstep(.39,.86,bay);
  vec2 grid=abs(fract((q-vec2(.642,.5))/vec2(1.284,2.)+.5)-.5);
  float penumbra=.065+.006*max(0.,18.-p.y);
  return border*(.43+.57*smoothstep(.0,penumbra,min(grid.x,grid.y)));
}
float eastWindow(vec3 p){
  float dx=13.65-p.x;
  float z=p.z-.143*dx;
  float y=p.y+.218*dx;
  float gap=abs(mod(z-1.,7.)-3.5);
  float mullion=abs(fract((z-21.5)/1.15+.5)-.5);
  return smoothstep(.77,.96,y)*(1.-smoothstep(7.21,7.56,y))
    *smoothstep(.84,1.09,gap)*smoothstep(.012,.12,mullion)
    *(1.-smoothstep(20.3,21.4,abs(z-.5)));
}
`;
// The same lake in the clerestory, the low panes and their reflections.
// Project onto a distant cylinder so the shoreline stays level at a turn.
const exterior=`
vec3 lakeside(vec3 r){
  vec2 flatRay=normalize(r.xz+vec2(0.,.000001));
  float a=dot(flatRay,eye.xz);
  float t=sqrt(420.*420.-dot(eye.xz,eye.xz)+a*a)-a;
  vec2 bank=eye.xz+t*flatRay;
  float azimuth=.702+atan(bank.x,-bank.y)*.31831;
  vec2 q=vec2(1.-abs(mod(azimuth,2.)-1.),.861-.964*atan(r.y,length(r.xz)));
  q.y-=eye.y*.0023;
  vec3 shore=texture2D(outlook,q).rgb;
  float mist=.11+.095*smoothstep(.32,.91,abs(r.x));
  return radiance(mix(shore,vec3(.79,.842,.898),mist));
}
`;
const mosaic=`

vec3 tesserae(vec3 p,vec3 N,float seed,float seam){
  vec2 q=vec2(p.x,abs(N.y)>.95?p.z:p.y);
  q=(floor(q/.042)+.5)*.042;
  float x=abs(q.x);
  float z=mod(q.y+1.75,3.5)-1.75;
  float blue=abs(x-1.34);
  vec3 stone=mix(vec3(.253,.541,.615),vec3(.87,.889,.72),.38*seed+.48);
  vec3 cobalt=vec3(.011,.064,.139)*(.74+.53*seed);
  vec3 gold=vec3(1.31,.535,.082)*(.74+.53*seed);
  if(abs(N.y)<.95){
    float rim=abs(q.y+.286);
    stone=mix(stone,cobalt,1.-smoothstep(.074,.114,rim));
    if(rim<.026||abs(rim-.17)<.024)stone=gold;
  }else{
    float ring=length(vec2(q.x,z));
    float angle=atan(z,q.x);
    float petal=.83+.095*cos(angle*16.);
    float gilded=0.;
    if(blue<.21||abs(x-8.46)<.17||abs(ring-.824)<.221)stone=cobalt;
    if(abs(blue-.17)<.023||abs(ring-1.074)<.027||abs(ring-.571)<.023)gilded=1.;
    if(blue<.116&&abs(blue+.099*abs(fract(z*1.713)-.5)*2.-.113)<.031)gilded=1.;
    if(abs(ring-petal)<.027||abs(ring-.824)<.038&&cos(angle*16.)>.83)gilded=1.;
    if(ring<.55){
      float petal=.303+.18*cos(angle*8.);
      stone=cobalt;
      if(abs(ring-petal)<.038||ring<.105||abs(ring-.51)<.021)gilded=1.;
    }
    float pulse=eventGlow*exp(-sq(p.z*.13));
    stone=mix(stone,gold*(1.+pulse*5.),gilded);
    stone+=vec3(1.45,.51,.022)*pulse*seed;
  }
  return stone*(.87+.2*seed)*(1.-.46*seam);
}
`;
module.exports={windows,mosaic,exterior};
