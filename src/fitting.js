'use strict';
// A live view of the same swimmer, skin, water and fitted mesh used in a swim.
// Keep its pose and camera separate from the gallery so closing restores the room.
const SPREAD=[.066,.013,-.056,-.114];
function fittingView(pool){
  const f=pool.fitting,side=f.slot==='watch'?1:-1,nails=f.slot==='nail';
  if(!f.view){
    f.view=Object.assign(Object.create(pool),{
      stage:'fitting',x:.74,y:.61,roll:0,photo:{zoom:1},
      arms:[-1,1].map(side=>({side,phase:.5,bones:new Float32Array(25),pose:[]}))
    });
  }
  const s=f.view,t=pool.time-f.at;
  const active=side>0?1:0,arm=s.arms[active],b=arm.bones;
  s.arms[1-active].pose.length=0;
  const feather=Math.sin(1.42*t),lift=.008*Math.sin(1.09*t+.4);
  const pronation=f.angle+.09*feather+.13*Math.sin(.82*t);
  const roll=(nails?1.03:.82)+pronation;
  // Relax the last two knuckles as the wrist turns towards the light.
  for(let i=0;i<4;i++){
    const k=5*i,fold=.018*Math.sin(1.94*t-.33*i)+.13*Math.max(0,pronation);
    b[k]=.046+.021*i+fold;
    b[k+1]=.081+.031*i+1.21*fold;
    b[k+2]=.041+.016*i+.62*fold;
    b[k+3]=side*SPREAD[i];
    b[k+4]=side*(i-1.5)*.018;
  }
  b[20]=.133;b[21]=.109;b[22]=.074;b[23]=side*.052;b[24]=side*.131;
  const flare=(nails?1.09:1.26)+.035*feather,down=-.188+.04*Math.sin(1.81*t);
  const x=nails?.102:-.036,y=.367+lift,z=.371;
  const P=arm.pose;
  P[0]=x;P[1]=y;P[2]=z;P[3]=flare;P[4]=down;P[5]=roll;P[6]=nails?.32:.254;P[7]=.254+lift*.55;P[8]=nails?.18:.251;
  // Keep the focus on the dial or on the polished fingertips at both magnifications.
  const ahead=nails?.106:f.slot==='watch'?-.026:-.036;
  const dx=side*(x-ahead*Math.sin(flare)*Math.cos(down));
  const dy=y-s.y-ahead*Math.sin(down);
  const dz=z+ahead*Math.cos(flare)*Math.cos(down);
  s.pitch=Math.atan2(dy,Math.hypot(dx,dz))+.014;
  s.yaw=Math.atan2(dx,dz);
  s.photo.zoom=nails?(f.zoom===2?3.98:2.52):f.zoom*2.24;
  return s;
}
module.exports={fittingView};
