'use strict';
const {cos,sin,PI}=Math;
// Fold a small botanical spray around its stem. The middle vertex of
// the bottom edge is the cut end, fixed on a real branch in world space.
function twig(root,base,length,angle,pitch,roll,aspect=1){
  const ca=cos(angle),sa=sin(angle),cp=cos(pitch),sp=sin(pitch);
  const cr=cos(roll),sr=sin(roll);
  return (u,v)=>{
    const x=u===.5?base:u;
    const across=(x-base)*aspect;
    const curve=.083*sin(v*PI)-.34*across*across;
    const w=length*(across*cr-curve*sr);
    const h=length*(across*sr+curve*cr);
    const d=length*v*cp-h*sp;
    return [root[0]+ca*d-sa*w,root[1]+length*v*sp+h*cp,root[2]+sa*d+ca*w,x,.985*(1-v)];
  };
}
module.exports={twig};
