'use strict';
const {cos,sin,PI}=Math;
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
  crate(56,0,1.45,.53,4.82,2.27,4.48);
  for(const f of [-1.711,2.772]){
    grid(56,2,1,(u,v)=>point((u-.5)*4.82,2.576+v*2.1*(1-Math.abs(2*u-1)),f));
  }
  for(const side of [-1,1]){
    // Ridge cap, snow overhang and bargeboard.
    const roof=(u,v,dy)=>point(2.86*side*u,4.68-2.44*u+dy,v*5.77-2.57);
    for(const dy of [0,.19])grid(dy?57:58,1,1,(u,v)=>roof(u,v,dy));
    grid(57,1,1,(u,v)=>roof(1,u,.21*v));
    grid(58,1,1,(u,v)=>roof(u,0,.28*v-.11));
    crate(58,2.22*side,1.54,-2.36,.17,2.28,.18);
    if(!boathouse)grid(59,1,1,(u,v)=>point(1.416*side+(u-.5)*1.24,1.06+1.23*v,-1.724));
    for(let i=0;i<2;i++)grid(59,1,1,(u,v)=>point(2.42*side,1.06+1.19*v,u*1.07+i*1.91-1.11));
    for(const z of [-2.41,.45,2.94])crate(58,side*2.41,-.68,z,.31,2.03,.29);
  }
  if(boathouse){
    crate(58,0,1.36,-1.74,3.7,2.17,.12);
    for(const x of [-1,1])grid(59,1,1,(u,v)=>point(x+(u-.5)*1.34,1.81+.47*v,-1.812));
  }else crate(58,0,1.36,-1.74,.98,1.97,.082);
  grid(59,1,1,(u,v)=>point((u-.5)*.72,2.96+.86*v,-1.72));
  if(boathouse)return;
  crate(58,1.18,4.35,1.22,.48,2.12,.51);
  crate(57,1.18,5.42,1.22,.59,.11,.62);
  crate(58,0,.174,-5.33,1.63,.17,5.74);
  for(const side of [-1,1])for(const z of [-3.32,-5.61,-7.97]){
    crate(58,side*.77,-.39,z,.174,2.72,.174);
    crate(60,side*.77,1.01,z,.24,.24,.24);
    crate(58,side*.77,1.158,z,.29,.065,.29);
  }
}

function lakeshore(grid,rand,orbit,radius){
  lodge(grid,1.17,34.7,1.04);
  lodge(grid,1.46,37.3,.64,true);
  lodge(grid,3.49,33.8,.91,true);
  lodge(grid,5.23,34,.79);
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
    if(i%3===0)continue;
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
}
module.exports={lakeshore};
