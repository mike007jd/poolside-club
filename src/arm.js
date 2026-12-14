'use strict';
// The scan and the moving joint share the same dimensions in metres.
// Matrices 0–23 blend the wrist, 24–31 bend the elbow and 32 holds the band.
const LOWER=.268,UPPER=.305,FOREARM=32,WRIST=24;

// In a free stroke the two directions travel with the shoulder. Normalise
// after interpolation so neither bone telescopes when the elbow folds.
function sweep(p,x,y,z){
  const a=UPPER/(Math.hypot(p[0],p[1],p[2])||1);
  const b=LOWER/(Math.hypot(p[6],p[7],p[8])||1);
  p[9]=x;p[10]=y;p[11]=z;
  for(let j=0;j<3;j++){
    const elbow=p[9+j]+a*p[j];
    p[j]=elbow+b*p[6+j];
    p[6+j]=elbow;
  }
  return p;
}
// Wall contact, stacked hands and breaststroke work back from the palm.
function bend(p,x,y,z){
  const ex=p[6]-p[0],ey=p[7]-p[1],ez=p[8]-p[2];
  const a=LOWER/(Math.hypot(ex,ey,ez)||1);
  p[6]=p[0]+ex*a;p[7]=p[1]+ey*a;p[8]=p[2]+ez*a;
  const ax=x-p[6],ay=y-p[7],az=z-p[8];
  const b=UPPER/(Math.hypot(ax,ay,az)||1);
  p[9]=p[6]+ax*b;p[10]=p[7]+ay*b;p[11]=p[8]+az*b;
  return p;
}
module.exports={LOWER,UPPER,FOREARM,WRIST,bend,sweep};
