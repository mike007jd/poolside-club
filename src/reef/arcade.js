'use strict';
const {ring,sequence,TAU}=require('./geometry.js');
const {R,ground}=require('./terrain.js');
const {cos,sin,PI}=Math;
// A broken arcade beside the jellyfish. The visible arches, bases and
// colonising corals share the local reef patch and its depth pass.
function arcade({surface,rod},branches,plates){
  const random=sequence(97134);
  const stone=0xc2ae85,shell=0xe0ceb1;
  const radius=R+4.06,step=3.14/R;
  const origin=73.6/R;
  const cap=i=>-2.59-.17*i+.14*cos(i*1.55);
  for(let i=0;i<5;i++){
    const a=origin+i*step,h=ground(radius,a)-.23;
    const crown=cap(i)-(i===4?1.38:0);
    const point=y=>ring(radius,a,y);
    rod(20,stone,point(h),point(crown),.412,.301,18);
    for(const [y,r,s,len] of [[h,.58,.58,.52],[h+.51,.54,.392,.27],
      [crown-.52,.334,.36,.083],[crown-.29,.298,.48,.19],[crown-.14,.53,.51,.214]]){
      rod(21,shell,point(y),point(y+len),r,s,16);
    }
    if(i!==1)plates(point(crown-.17),.71+.33*random());
    if(i===4){branches(point(crown+.01),.73);break;}
    // The voussoirs have front and back faces, inner and outer reveals.
    // The broken last span stops over its own column.
    const span=i===3?.26:1;
    function at(u,r,d){
      const angle=PI*u*span;
      const t=.5-.5*cos(angle),height=cap(i)*(1-t)+cap(i+1)*t;
      const delta=step*.5-(step*.5+(r-.5)*.536/radius)*cos(angle);
      return ring(radius+d,a+delta,height+(.07+(1.49+.53*r)*sin(angle)));
    }
    const n=Math.ceil(26*span);
    for(const side of [-1,1]){
      surface(20,stone,n,1,(u,v)=>at(u,v,.341*side));
      surface(20,shell,n,1,(u,v)=>at(u,(1+side)*.5,(v-.5)*.682));
    }
    if(i===3)surface(20,stone,1,1,(u,v)=>at(1,u,(v-.5)*.682));
    for(let j=0;j<(i===3?1:3);j++){
      const p=at(.18+j*.22,1,-.19);
      branches(p,.22+random()*.23);
    }
  }
  // A second, collapsed row supplies scale and a backdrop in the openings.
  for(let i=0;i<12;i++){
    const a=origin+(i-.28)*.7*step,r=R+9.6+.5*sin(i*1.73);
    const h=-1.98-3.97*random();
    rod(20,stone,ring(r,a,ground(r,a)-.3),ring(r,a,h),.66,.39,8);
    if(i%3)rod(21,shell,ring(r,a,h-.32),ring(r,a,h),.55,.61,8);
  }
}
module.exports={arcade};
