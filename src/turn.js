'use strict';
const {PI,sin,cos}=Math;
const gate=(a,b,t)=>{
  const q=Math.min(1,Math.max(0,(t-a)/(b-a)));
  return q*q*(3-2*q);
};
// A smooth hump over 0..1, zero outside it.
const pulse=u=>u>0&&u<1?sin(PI*u)**2:0;
// Too close to a straight pool's wall to begin another stroke.
const atWall=s=>!s.venue.loop&&s.advance>s.venue.length-1.04;
const {dock,kick}=require('./swim-state.js');
const finish=3.84;
// Arms can catch water as soon as the legs extend. The camera finishes rolling independently.
const canPull=s=>s.mode==='swim'||s.mode==='turn'&&s.turn>=kick+.30;
function enter(s){
  // In calm mode the swimmer turns at the wall without rolling upside down.
  // Sample once so a settings change during a pause cannot flip a half-finished turn.
  const h=s.heading,calm=!!s.club.ledger.calm;
  s.mode='turn';s.turn=0;
  s.entry={x:s.x,z:s.z*h,advance:s.advance,speed:s.speed,number:s.lengths+1,calm,open:!!s.scull||calm};
  s.entry.approach=s.arms.map(a=>a.pose.slice());
  s.entry.fingers=s.arms.map(a=>a.bones.slice());
  if(!s.scull&&s.arms.length){
    // The more extended arm takes the final pull or touches on an open turn.
    s.entry.front=s.arms[0].pose[2]>s.arms[1].pose[2]?-1:1;
  }
  for(const a of s.arms)a.queued=0;
}
// Body and head share the somersault, with the chin leading into the tuck.
// The swimmer lands supine, then rolls into prone during the underwater glide.
function stepTurn(s,dt,emit,drive=0){
  const wall=s.venue.length/2;
  const old=s.turn,t=s.turn+=dt,h=s.heading,e=s.entry;
  s.burst=gate(kick,kick+.262,t)*(1-gate(kick+.262,kick+1.19,t));
  if(e.open){
    // Touch, draw the knees up and pivot around the vertical axis.
    e.contact=gate(.162,.493,t)*(1-gate(.595,.932,t));
    s.body=(h>0?0:PI)+h*PI*gate(.61,1.76,t);
    s.yaw=s.body;
  }else{
    s.somersault=gate(.21,1.69,t);
    s.twist=h*PI*gate(1.34,2.89,t);
  }
  const release=e.pullAt==null?0:gate(e.pullAt,e.pullAt+.24,t);
  s.streamline=gate(1.06,1.68,t)*(1-gate(2.85,3.72,t))*(1-release);
  s.tuck=gate(.08,.71,t)*(1-gate(1.02,1.71,t));
  if(old<.54&&t>=.54)emit(e.open?'dip':'tumble',.83);
  if(old<dock&&t>=dock){
    s.lengths=e.number;s.advance=0;
    e.plantX=s.x;
    emit('plant',.96);
  }
  if(t<dock){
    const f=gate(0,dock,t);
    s.advance=e.advance+(s.venue.length-e.advance)*f;
    const u=Math.min(1,t/.79);
    s.z=h*(e.open?e.z+(.712-wall-e.z)*gate(0,.55,t)+.452*gate(.58,dock,t)
      :e.z+(.958-wall-e.z)*(1-(1-u)*(1-u))+.206*gate(.83,1.52,t));
    s.speed=e.speed*(1.-gate(.04,.89,t));
  }else{
    const elapsed=Math.max(0,t-kick);
    if(old<kick&&t>=kick){
      emit('surge',1.);
      s.water.impulse(0,(.11-wall)*h,.321,.033,.54,0,h);
      for(const side of [-1,1])s.water.impulse(.15*side,(.16-wall)*h,.23,.028,.71,side*.48,h);
    }
    // A quarter second of leg extension followed by quadratic drag.
    const grade=(e.tap?.grade||0)+(e.manual ? .45*e.accuracy : 0);
    const lock=.264+.035*grade,peak=2.86+.22*grade,drag=.73-.075*grade;
    if(elapsed<lock){
      const r=elapsed/lock;
      s.speed=peak*r*(2-r);
      s.advance=peak*lock*r*r*(1-r/3);
    }else{
      const u=elapsed-lock;
      s.speed=peak/(1+drag*peak*u);
      s.advance=peak*lock*2/3+Math.log(1+drag*peak*u)/drag;
    }

    // Keep the exact passive glide. Integrate just the extra speed and drag from arm pulls.
    if(e.pullAt!=null){
      const v=e.extraSpeed||0;
      e.extraSpeed=Math.max(0,Math.min(s.pace.max-s.speed,v+dt*(drive-v*(.365+.34*(2*s.speed+v)))));
      e.extraDistance=(e.extraDistance||0)+dt*e.extraSpeed;
      s.speed+=e.extraSpeed;s.advance+=e.extraDistance;
    }
    // Restore the head-to-wall offset in the distance counter as the body extends.
    const extend=.344*gate(.052,.92,elapsed);
    s.advance+=extend;
    s.z=h*(1.164-wall+s.advance*(1.-.82/wall)-extend);
  }
  s.distance=s.lengths*s.venue.length+s.advance;
  if(t>=finish){
    s.heading=-h;s.body=s.heading<0?PI:0;
    if(!e.open)s.yaw+=PI*h;
    s.turn=0;s.mode='swim';s.twist=s.somersault=s.tuck=s.streamline=0;
  }
}
function head(s){
  const t=s.turn;
  if(s.mode!=='turn')return;
  const depth=s.entry?.open?.34*gate(.68,1.48,t)+.11*gate(kick,2.12,t):
    .352*gate(.01,.75,t)+.165*gate(.36,1.11,t)-.106*gate(1.21,1.59,t)+.097*gate(kick,2.12,t);
  s.y-=depth*(1-gate(2.27,3.46,t));
  s.y+=.011*sin(PI*gate(dock,dock+.12,t))-.024*sin(PI*gate(kick,2.08,t));
}
// The torso pivots continuously. Change the gaze only behind the passing water,
// leaving both the wall approach and the timed push visible at full speed.
function cameraYaw(s){
  if(!s.turn||!s.entry?.calm)return s.yaw;
  const h=s.heading;
  return s.yaw-s.body+(h>0?0:PI)+h*PI*gate(.98,1.23,s.turn);
}
function wash(s){
  if(!s.turn||!s.entry?.calm)return 0;
  return gate(.61,.96,s.turn)*(1-gate(1.25,dock,s.turn));
}
function cameraPitch(s){
  const t=s.turn;
  if(!t||s.entry?.open)return s.pitch;
  const fold=.827*gate(.11,1.08,t)+.173*gate(.29,1.57,t);
  const lookBack=gate(1.52,2.75,t);
  return s.pitch*(1-fold)-PI*fold-.197*(gate(.51,.943,t)-gate(.97,1.35,t))-.104*fold*(1-lookBack)-s.pitch*lookBack;
}
// Convert a point in the rolling swimmer's frame into pool coordinates.
function toPool(s,x,y,z,out){
  if(s.turn){
    const a=cos(s.twist),b=sin(s.twist),k=cos(PI*s.somersault),l=sin(PI*s.somersault);
    const Y=(y-s.y)*a+x*b;
    x=x*a-(y-s.y)*b;
    y=s.y+k*Y-l*z;z=z*k+Y*l;
  }
  const c=cos(s.body),v=sin(s.body);
  const px=s.x+c*x+v*z,pz=s.z+v*x-c*z;
  if(out){out.x=px;out.y=y;out.z=pz;return out;}
  return {x:px,y,z:pz};
}
module.exports={gate,pulse,atWall,canPull,dock,kick,enter,stepTurn,head,cameraPitch,cameraYaw,wash,toPool};
