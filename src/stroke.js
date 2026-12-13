'use strict';
const {sin,cos,PI}=Math;
const {fingers}=require('./digits.js');
const {displacement}=require('./reef-route.js');
const {toPool,gate}=require('./turn.js');
function curve(nodes,t){
  let j=1;while(j<nodes.length-1&&t>nodes[j][0])j++;
  const a=nodes[j-1],b=nodes[j],m=nodes[Math.max(j-2,0)],n=nodes[Math.min(j+1,nodes.length-1)];
  const u=Math.min(1,Math.max(0,(t-a[0])/(b[0]-a[0]))),q=u*u;
  return a.slice(1).map((x,i)=>{
    const k=i+1,span=b[0]-a[0];
    return x+(3*q-2*u*q)*(b[k]-x)+(q*u-2*q+u)*span*(b[k]-m[k])/(b[0]-m[0])+(q*u-q)*span*(n[k]-x)/(n[0]-a[0]);
  });
}
// Side, height, reach (metres), adduction, flexion, pronation, elbow.
// The hand sculls outward at the catch, folds in under the shoulder, then feathers back in.
const frames=[
 [0,   .165,-.041,.405,.052,.028,.14,.237,-.058,.108],
 [.103,.166,-.039,.435,.049,.086,.147,.242,-.069,.128],
 [.188,.171,-.061,.417,.025,.22,.124,.275,-.046,.116],
 [.265,.154,-.119,.367,.072,.503,.082,.283,-.038,.104],
 [.343,.134,-.186,.256,.114,1.19,-.056,.282,-.061,.048],
 [.419,.144,-.234,.042,.099,1.52,-.08,.302,-.047,-.143],
 [.5,  .241,-.196,-.235,.101,1.76,.42,.35,.024,-.346],
 [.562,.344,-.03,-.218,.193,1.47,.809,.447,.193,-.324],
 [.626,.375,.127,.008,.33,1.16,1.05,.472,.324,-.176],
 [.69, .308,.162,.204,.421,.672,.876,.404,.341,.003],
 [.748,.239,.139,.341,.304,.386,.686,.352,.274,.1],
 [.794,.196,.101,.406,.214,.312,.486,.294,.2,.138],
 [.846,.164,.013,.447,.114,.229,.298,.249,.079,.154],
 [.894,.153,-.05,.455,.062,.151,.181,.214,-.013,.151],
 [.949,.158,-.052,.428,.056,.056,.147,.224,-.049,.123],
 [1,   .165,-.041,.405,.052,.028,.14,.237,-.058,.108]
];
const bump=u=>u>0&&u<1?sin(PI*u)**2:0;
// Symmetrical catch. The wrists turn out first. Elbows stay high until the
// palms sweep towards each other, then follow the wrists into a long glide.
const sculling=[
  [0,   .089,-.09, .456, .018,.035, .089,.177,-.112,.15],
  [.08, .137,-.082,.447,-.211,.062, .39, .209,-.102,.15],
  [.18, .318,-.104,.371,-.331,.218, .66, .331,-.087,.072],
  [.24, .377,-.162,.277,-.049,.506, .57, .398,-.067,-.033],
  [.31, .293,-.197,.172, .34, .692, .13, .376,-.068,-.109],
  [.39, .141,-.111,.167, .284,.076,-.62, .311,-.111,-.109],
  [.44, .079,-.049,.247, .041,-.15,-.97, .256,-.137,-.007],
  [.51, .080,-.035,.386, .012,.03, -.59, .195,-.119,.106],
  [.6,  .088,-.096,.464, .017,.141,-.05, .171,-.122,.157],
  [.72, .085,-.149,.467, .03, .019, .03, .168,-.17, .155],
  [.81, .087,-.094,.463, .03, .034, .065,.169,-.117,.153],
  [1,   .089,-.09, .456, .018,.035, .089,.177,-.112,.15]
];
const pivot=[
  [0,    .1,-.091,.45,.04,.07,.09,.21,-.104,.16],
  [.37, .139,-.068,.497,.035,-.202,.074,.209,-.117,.183],
  [.55, .16,-.061,.521,.025,-.288,.008,.22,-.105,.203],
  [.7,  .195,-.125,.436,.096,-.117,.14,.294,-.131,.143],
  [.95, .29,-.208,.165,.163,.598,.49,.375,-.113,-.107],
  [1.2, .167,-.171,.282,.112,.384,-.511,.298,-.136,-.024],
  [1.47,.061,-.117,.42,.047,.057,-.156,.181,-.151,.127],
  [1.71,.013,-.138,.461,.033,-.081,.017,.115,-.186,.166],
  ...turnsAfterKick()
];
function turnsAfterKick(){
  return [
    [1.915,.012,-.138,.466,.033,-.081,.017,.115,-.186,.166],
    [2.78,.013,-.149,.458,.034,-.073,.029,.113,-.182,.154],
    [3.13,.044,-.134,.437,.138,-.023,.169,.128,-.158,.125],
    [3.53,.116,-.196,.392,.194,.043,.248,.207,-.197,.096],
    [3.84,.121,-.231,.369,.148,-.034,.132,.209,-.22,.084]
  ];
}
function crawl(s,a,brace,d,relax){
  const {side,phase:t}=a,p=curve(frames,t);
  const pull=bump((t-.07)/.51),extension=bump((t-.695)/.296);
  const reach=.052*brace+.012*sin(d*.84)*relax;
  const effort=a.power-.78;
  const wet=1-Math.min(1,Math.max(0,Math.min((t-.43)*6.,(.947-t)*7.65)));
  const dip=s.dive*wet;
  p[0]+=.005*sin(d)*relax-.011*brace+pull*(.036*a.track+.012*effort)+.012*extension*effort;
  p[1]+=(.006*cos(d*1.3)+.002*cos(d*3.2))*relax-dip*(.026-.018*pull)-.012*pull*effort-.009*brace;
  p[2]+=reach+.031*extension*effort-.023*pull*effort;
  p[3]+=.064*dip+.038*cos(d*.72)*relax-.066*pull*a.track;
  p[4]-=.133*dip*relax+.105*pull*effort;
  p[5]+=.053*sin(d)*relax-.086*pull*a.track;
  p[7]-=(.044-.036*pull)*dip;
  p[8]+=reach;
  // A longer drag leads the forearm and cups the palm under load.
  p[2]-=a.draw*pull*.033;
  p[1]-=a.draw*pull*.014;
  p[5]+=a.draw*pull*.034;
  // Rotate around the body's long axis. The elbows follow the shoulders;
  // the loaded wrist remains relatively anchored in the water.
  const bank=s.bank*side;
  const anchor=-.08-.026*s.dive;
  const elbow=bank*.82,wrist=bank*(.47-.254*pull);
  const ey=p[7]-anchor,wy=p[1]-anchor;
  const right=p[0],outer=p[6];
  p[6]=outer*cos(elbow)-ey*sin(elbow);
  p[7]=anchor+outer*sin(elbow)+ey*cos(elbow);
  p[0]=right*cos(wrist)-wy*sin(wrist);
  p[1]=anchor+right*sin(wrist)+wy*cos(wrist);
  p[2]-=.074*bank;
  p[8]-=.13*bank;
  p[5]+=.49*bank;
  return p;
}
function pose(s,i){
  const a=s.arms[i],t=a.phase,side=a.side;
  const d=s.time*1.32+side*.71,relax=Math.max(0,1-7.8*Math.min(t,1-t));
  const brace=s.scull?1:bump(s.arms[1-i].phase/.63)*relax;
  let p;
  if(s.scull){
    p=curve(sculling,t);
    // Hands glide just below eye level, then lift with the head on the next catch.
    p[1]+=.003*cos(d)*relax-.086*s.dive;
    p[7]-=.069*s.dive;
    p[4]-=.106*s.dive;
    p[2]+=.004*sin(d*.84)*relax;
    if(s.turn&&s.turn<.47&&s.entry.approach)p=s.entry.approach[i].slice();
  }else p=crawl(s,a,brace,d,relax);
  if(s.turn){
    const tt=s.turn;
    // Scull the hands toward the hips, bring them past the ears, and stack
    // one palm over the other for the kick. Positive reach follows the torso.
    const turn=curve(s.entry?.open?pivot:turns,tt),w=gate(.0,.47,tt)*(1-gate(2.86,3.71,tt));
    turn[0]+=side*.006*s.streamline;
    turn[1]+=s.y+side*.023*s.streamline;
    turn[7]+=s.y+side*.027*s.streamline;
    for(let k=0;k<9;k++)p[k]+=(turn[k]-p[k])*w;
  }
  if(s.touch){
    // At the end of a timed race the fingertips meet the timing wall. The other arm trails in the water.
    const wall=side===s.touchSide?
      [.142,-.064,.507,.117,-.743,.053,.218,-.114,.184]:
      [.317,-.212,.103,.087,.53,.163,.379,-.143,-.19];
    for(let k=0;k<9;k++)p[k]+=(wall[k]-p[k])*s.touch;
  }
  if(s.depth>0){
    const depth=displacement(s.depth);
    p[1]-=depth-.042*s.depth;p[7]-=depth-.027*s.depth;
    // Lower the recovery and keep the forearms in front of the face when gliding beneath the shoal.
    if(!s.scull){p[1]-=.2*s.depth*bump((t-.49)/.45);p[7]-=.18*s.depth*bump((t-.48)/.44);}
  }
  fingers(s,i,brace);
  return p;
}
const turns=[
  [0, .121,-.162,.369,.148,-.034,.132,.209,-.22,.084],
  [.27,.157,-.208,.346,.143,.391,.24,.267,-.138,.115],
  [.51,.239,-.261,.137,.138,.848,.339,.282,-.109,-.151],
  [.78,.325,-.227,-.119,.115,1.32,.841,.359,-.074,-.374],
  [.972,.316,-.193,-.058,.21,.977,.818,.394,-.048,-.297],
  [1.18,.234,-.169,.238,.316,.461,.673,.345,-.055,-.027],
  [1.44,.082,-.121,.382,.198,.128,.221,.18,-.108,.105],
  [1.7,.017,-.143,.441,.045,-.096,.053,.127,-.189,.145],
  ...turnsAfterKick()
];
function probe(s,i,p,t){
  const arm=s.arms[i],a=arm.side;
  const curl=arm.bones[5]+.51*arm.bones[6],extra=Math.max(0,t-.09);
  const d=(t-extra)*cos(p[4])+extra*cos(p[4]+curl);
  const x=a*(p[0]-sin(p[3])*d);
  const z=p[2]+cos(p[3])*d;
  const y=p[1]-(t-extra)*sin(p[4])-extra*sin(p[4]+curl);
  return toPool(s,x,y,z);
}
module.exports={pose,probe,curve};
