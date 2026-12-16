'use strict';
const {cos,sin,PI}=Math;
const {twig}=require('./twig.js');
const sites=[
  [1.17,34.7,1.04],[1.46,37.3,.64,true],[3.49,33.8,.91,true],[5.23,34,.79]
];
// Cut a small cove under each pier. The coarse outer bank extends
// in front of the boat shed on the north shore without this clearance.
function waterfront(x,y,z){
  for(const [a,distance,size] of sites){
    const depth=x*cos(a)-z*sin(a)-distance;
    if(depth< -14||depth>4.6*size+3)continue;
    const side=Math.abs(x*sin(a)+z*cos(a));
    const margin=Math.max(side-3.1*size-.83,depth-3.4*size-1.2);
    if(margin<3)y=Math.min(y,-.54+Math.max(0,margin)*.89);
  }
  return y;
}
// At the near bank each bough is locked to its own place on the trunk.
// Use the same heights and lean as the original distant tree line.
function spruceTree(grid,x,y,z,h,width,yaw){
  const centre=t=>[x+.034*h*t*cos(yaw),y+h*t,z];
  grid(71,7,1,(u,v)=>{
    const [cx,cy,cz]=centre(v*.96),r=h*(.017-.016*v);
    return [cx+r*cos(2*PI*u),cy,cz+r*sin(2*PI*u)];
  });
  const count=Math.floor(57+h*4);
  for(let j=0;j<count;j++){
    const t=.157+.79*j/count,angle=yaw+j*2.4+.12*sin(46*t+yaw);
    const pitch=-.47+1.14*t*t+.23*cos(j*47+yaw);
    const r=width*(.49+.094*cos(3.5*j+yaw))*Math.pow(1.085-t,.7);
    grid(72,2,2,twig(centre(t),.48,r,angle,pitch,.61*sin(5*angle),.74));
  }
  grid(72,2,2,twig(centre(.91),.48,.109*h,yaw,1.48,.11,.55));
}
// The front of each timber hut faces the lake. Tangent x runs along
// shore, z runs up the beach. The roof is a real silhouette; the small
// panes and log joints are shaded on the facade.
function lodge(grid,angle,distance,size,boathouse=false){
  const c=cos(angle),s=sin(angle);
  const point=(x,y,z)=>[distance*c+size*(x*s+z*c),size*y,-distance*s+size*(x*c-z*s)];
  function crate(k,x,y,z,w,h,d){
    const at=(i,j,l)=>point(x+w*i,y+h*j,z+d*l);
    for(const f of [-.5,.5]){
      grid(k,1,1,(u,v)=>at(u-.5,v-.5,f),w,h);
      grid(k,1,1,(u,v)=>at(f,v-.5,u-.5),d,h);
      grid(k,1,1,(u,v)=>at(u-.5,f,v-.5),w,d);
    }
  }
  crate(58,0,.19,.21,5.65,.37,5.91);
  crate(57,0,.384,.21,5.68,.053,5.94);
  crate(58,0,.31,-2.77,5.68,.081,.102);
  // Project the front all the way to the ridge. Map height in metres,
  // keeping the planks level through the two sloping gable triangles.
  for(const f of [-1.711,2.772]){
    grid(56,2,1,(u,v)=>{
      const h=v*(4.29-2.045*Math.abs(2*u-1));
      return [...point((u-.5)*4.82,.396+h,f),(boathouse?.504:.004)+u*.492,.66-h*.152];
    });
  }
  for(const side of [-1,1]){
    // Ridge cap, snow overhang and bargeboard.
    const roof=(u,v,dy)=>point(2.86*side*u,4.68-2.44*u+dy,v*5.77-2.57);
    const snow=(u,v)=>.16+.076*u+.041*sin(12*u+8*v)+.036*cos(21*v-6*u*side);
    grid(58,1,1,(u,v)=>roof(u,v,0));
    grid(57,10,13,(u,v)=>roof(u,v,snow(u,v)));
    grid(57,13,1,(u,v)=>roof(1,u,snow(1,u)*v));
    for(const edge of [0,1]){
      grid(57,10,1,(u,v)=>roof(u,edge,snow(u,edge)*v));
      grid(58,1,1,(u,v)=>roof(u,edge,.15*v-.145));
    }
    grid(58,1,1,(u,v)=>roof(1,u,.144*(v-1)));
    // Ridge beam and smaller exposed purlins beneath the snow lip.
    for(const a of [.35,.713,.95])crate(58,side*2.86*a,4.59-2.44*a,.293,.134,.214,5.922);
    crate(58,2.22*side,1.54,-2.36,.17,2.28,.18);
    for(const y of [.47,2.316])crate(58,side*2.22,y,-2.36,.233,.122,.257);
    grid(56,1,1,(u,v)=>[...point(2.41*side,.396+2.245*v,4.483*u-1.711),.01+.98*u,.994-.318*v]);
    for(const z of [-2.41,.45,2.94])crate(58,side*2.41,-.68,z,.31,2.03,.29);
  }
  crate(58,0,4.55,.32,.18,.25,6.028);
  crate(58,0,2.418,-2.34,4.65,.118,.134);
  // Projecting sills, including the thin layer of snow caught on top.
  function sill(x,y,w){
    crate(58,x,y,-1.791,w,.073,.203);
    crate(57,x,y+.054,-1.794,w+.016,.041,.219);
  }
  sill(0,2.507,boathouse?1.43:1.04);
  if(boathouse)return;
  for(const s of [-1,1]){
    sill(1.5*s,.913,1.38);
    sill(1.303*s,2.74,.49);
    crate(58,s*.478,1.326,-1.801,.074,1.892,.132);
    crate(58,s*.683,.281,-2.452,.19,.29,.59);
    crate(58,s*1.524,1.109,-2.41,1.31,.068,.076);
    for(let j=0;j<6;j++)crate(58,s*(.971+.21*j),.761,-2.41,.046,.661,.046);
  }
  for(let i=-3;i<=3;i++)crate(58,.122*i,1.31,-1.74,.117,1.84,.082);
  crate(60,0,1.702,-1.795,.427,.47,.026);
  crate(58,0,1.702,-1.82,.034,.491,.044);
  crate(58,0,1.702,-1.82,.454,.032,.044);
  crate(58,.317,1.271,-1.852,.071,.14,.109);
  crate(58,0,2.24,-1.83,.87,.083,.31);
  crate(73,1.18,4.35,1.22,.48,2.12,.51);
  crate(73,1.18,5.272,1.22,.592,.165,.625);
  crate(57,1.18,5.42,1.22,.59,.11,.62);
  for(let i=0;i<2;i++)crate(58,0,.243+.091*i,-3.07+.18*i,1.32,.09,.208);
  crate(58,0,.174,-5.33,1.63,.17,5.74);
  for(const side of [-1,1])for(const z of [-3.32,-5.61,-7.97]){
    crate(58,side*.77,-.39,z,.174,2.72,.174);
    crate(60,side*.77,1.01,z,.165,.235,.165);
    for(const dx of [-.082,.082])for(const dz of [-.082,.082])
      crate(58,side*.77+dx,1.01,z+dz,.021,.24,.021);
    for(const y of [.898,1.153])crate(58,side*.77,y,z,.256,.058,.256);
    crate(57,side*.77,1.204,z,.277,.047,.276);
  }
}

function* lakeshoreSteps(grid,rand,orbit,radius){
  for(const site of sites){lodge(grid,...site);yield;}
  // The lake floor passes just below the swimmer. Rounded stones break
  // the silhouettes of both shallow shelves. Keep the middle open.
  for(let i=0;i<85;i++){
    const a=(i+rand())*2*PI/85;
    const r=radius+(i%2?1:-1)*(1.86+1.98*rand());
    const [x,,z]=orbit(a,r,0);
    const scale=.23+.85*rand(),y=.27+.56*rand();
    grid(61,7,3,(u,v)=>{
      const b=2*PI*u,rad=scale*(1.-v*v)*(.88+.13*sin(3*b+a*35.));
      return [x+cos(b)*rad,-1.75+v*y+.051*sin(a+b*3.),z+sin(b)*rad*.9];
    });
    if(i%3!==0){
      const h=.41+.65*rand();
      for(let blade=0;blade<9;blade++){
        const th=blade*2.4,len=h*(.34+.62*rand()),dx=sin(th),dz=cos(th);
        grid(62,1,3,(u,v)=>{
          const w=len*.052*(u-.5)*(1-v*v);
          const d=(.16+.31*v*v)*len;
          return [x+dx*d-dz*w-.51,-1.672+len*v,z+dz*d+dx*w-.46];
        });
      }
    }
    if((i&7)===7)yield;
  }
}
function lakeshore(grid,rand,orbit,radius){
  for(const _ of lakeshoreSteps(grid,rand,orbit,radius));
}
module.exports={lakeshore,lakeshoreSteps,spruceTree,waterfront};
