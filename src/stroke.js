'use strict';
const {sin,cos,PI}=Math;
const {fingers}=require('./digits.js');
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
 [0,   .121,-.046,.369,.148,-.034,.132,.209,-.098,.084],
 [.105,.13,-.031,.42,.078,.03,.195,.236,-.084,.118],
 [.187,.137,-.048,.411,.051,.121,.206,.262,-.058,.119],
 [.254,.121,-.067,.382,.066,.283,.229,.257,-.035,.110],
 [.331,.103,-.097,.367,.057,.604,.084,.258,-.026,.116],
 [.401,.087,-.152,.31,.067,1.218,-.081,.255,-.031,.122],
 [.48,.141,-.226,.078,.149,1.517,-.066,.281,-.023,-.045],
 [.543,.278,-.168,-.231,.121,1.756,.453,.376,.048,-.216],
 [.603,.36,.052,-.106,.217,1.27,.758,.467,.231,-.279],
 [.658,.306,.127,.127,.375,.776,.832,.438,.274,-.106],
 [.709,.218,.126,.256,.349,.521,.753,.364,.235,.011],
 [.769,.158,.109,.345,.253,.369,.575,.296,.182,.075],
 [.831,.121,.053,.402,.137,.284,.338,.216,.115,.134],
 [.89, .11,-.017,.439,.095,.171,.239,.173,.018,.142],
 [.944,.112,-.042,.416,.097,.032,.186,.186,-.056,.132],
 [1,   .121,-.046,.369,.148,-.034,.132,.209,-.098,.084]
];
const bump=u=>u>0&&u<1?sin(PI*u)**2:0;
function pose(s,i){
  const a=s.arms[i],b=s.arms[1-i],t=a.phase,side=a.side;
  const p=curve(frames,t);
  const d=s.time*1.32+side*.71,relax=Math.max(0,1-7.8*Math.min(t,1-t));
  const brace=bump(b.phase/.63)*relax;
  const pull=bump((t-.07)/.51),extension=bump((t-.695)/.296);
  const reach=.052*brace+.012*sin(d*.84)*relax;
  const effort=a.power-.78;
  const wet=1-Math.min(1,Math.max(0,Math.min((t-.43)*6.,(.947-t)*7.65)));
  const dip=s.dive*wet;
  p[0]+=.005*sin(d)*relax-.011*brace+pull*(.036*a.track+.012*effort)+.012*extension*effort;
  p[1]+=(.006*cos(d*1.3)+.002*cos(d*3.2))*relax-dip*(.239-.112*pull)-.012*pull*effort-.009*brace;
  p[2]+=reach+.031*extension*effort-.023*pull*effort;
  p[3]+=.064*dip+.038*cos(d*.72)*relax-.066*pull*a.track;
  p[4]-=.133*dip*relax+.105*pull*effort;
  p[5]+=.053*sin(d)*relax-.086*pull*a.track;
  p[7]-=(.237-.213*pull)*dip;
  p[8]+=reach;
  // A longer drag leads the forearm and cups the palm under load.
  p[2]-=a.draw*pull*.033;
  p[1]-=a.draw*pull*.014;
  p[5]+=a.draw*pull*.034;
  // Rotate around the body's long axis. The elbows follow the shoulders;
  // the loaded wrist remains relatively anchored in the water.
  const bank=s.bank*side;
  const anchor=-.108-.094*s.dive;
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
  if(s.turn){
    const tt=s.turn;
    // Scull the hands toward the hips, bring them past the ears, and stack
    // one palm over the other for the kick. Positive reach follows the torso.
    const turn=curve(turns,tt),w=gate(.0,.47,tt)*(1-gate(2.86,3.71,tt));
    turn[0]+=side*.006*s.streamline;
    turn[1]+=s.y+side*.023*s.streamline;
    turn[7]+=s.y+side*.027*s.streamline;
    for(let k=0;k<9;k++)p[k]+=(turn[k]-p[k])*w;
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
  [1.915,.012,-.138,.466,.033,-.081,.017,.115,-.186,.166],
  [2.78,.013,-.149,.458,.034,-.073,.029,.113,-.182,.154],
  [3.13,.044,-.134,.437,.138,-.023,.169,.128,-.158,.125],
  [3.53,.116,-.196,.392,.194,.043,.248,.207,-.197,.096],
  [3.84,.121,-.231,.369,.148,-.034,.132,.209,-.22,.084]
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
