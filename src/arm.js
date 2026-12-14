'use strict';
// The scan and the moving joint share the same dimensions in metres.
// Matrices 0–23 blend the wrist, 24–31 bend the elbow and 32 holds the band.
const LOWER=.268,UPPER=.305,FOREARM=32,WRIST=24;

// Work back from the palm so entry and both kinds of wall contact stay
// pinned. The elbow follows the guide at a fixed distance from the wrist.
// The clavicle is free to slide with the stroke, even as the hand passes
// the hip, where a shoulder-pinned solver can flip the elbow inside out.
function bend(p,x,y,z){
  const ex=p[6]-p[0],ey=p[7]-p[1],ez=p[8]-p[2];
  const a=LOWER/Math.hypot(ex,ey,ez);
  p[6]=p[0]+ex*a;p[7]=p[1]+ey*a;p[8]=p[2]+ez*a;
  const ax=x-p[6],ay=y-p[7],az=z-p[8];
  const b=UPPER/Math.hypot(ax,ay,az);
  p[9]=p[6]+ax*b;p[10]=p[7]+ay*b;p[11]=p[8]+az*b;
  return p;
}
module.exports={LOWER,UPPER,FOREARM,WRIST,bend};
