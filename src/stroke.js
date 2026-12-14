'use strict';
const {sin,cos}=Math;
const {bend}=require('./arm.js');
const {fingers}=require('./digits.js');
const {displacement}=require('./reef-route.js');
const {toPool,gate,pulse:bump}=require('./turn.js');
function curve(nodes,t){
  let j=1;while(j<nodes.length-1&&t>nodes[j][0])j++;
  const a=nodes[j-1],b=nodes[j],m=nodes[Math.max(j-2,0)],n=nodes[Math.min(j+1,nodes.length-1)];
  const u=Math.min(1,Math.max(0,(t-a[0])/(b[0]-a[0]))),q=u*u;
  return a.slice(1).map((x,i)=>{
    const k=i+1,span=b[0]-a[0];
    return x+(3*q-2*u*q)*(b[k]-x)+(q*u-2*q+u)*span*(b[k]-m[k])/(b[0]-m[0])+(q*u-q)*span*(n[k]-x)/(n[0]-a[0]);
  });
}
// Wrist (out, up, forward), palm (in, down, roll) and elbow guide.
// Adapted from 海风健身房's 16-key crawl. Keep the high catch and the
// elbow-led recovery, but enter wider and nearer for the swimmer's view.
// The guide selects the bend plane. It never changes either bone length.
const frames=[
 [0,   .195,-.036, .343, .136,.093,.153, .275,-.144, .088],
 [.092,.209,-.048, .356, .137,.169,.163, .291,-.127, .103],
 [.164,.225,-.079, .334, .144,.284,.172, .327,-.097, .092],
 [.234,.231,-.154, .289, .214,.542,.137, .354,-.081, .056],
 [.302,.217,-.273, .173, .312,1.09,.039, .363,-.087, .048],
 [.365,.191,-.428,-.079, .342,1.68,.024, .391,-.238,-.104],
 [.431,.221,-.398,-.414, .039,2.24,.296, .355,-.262,-.299],
 [.496,.234,-.226,-.668,-.064,2.74,.641, .279,-.124,-.431],
 [.548,.313,-.071,-.625,-.118,2.54,.986, .315, .065,-.404],
 [.593,.427, .056,-.496, .215,2.39,1.13, .347, .169,-.266],
 [.635,.492, .118,-.306, .296,1.97,1.05, .363, .216,-.132],
 [.671,.519, .139,-.128, .079,1.52,1.04, .357, .268,-.138],
 [.709,.473, .147, .059,-.114,1.062,.936,.346, .251,-.095],
 [.749,.358, .137, .206, .202,.694,.764, .357, .213,-.041],
 [.799,.274, .081, .279, .274,.435,.542, .355, .163, .042],
 [.851,.243, .005, .315, .187,.314,.335, .337, .069, .071],
 [.923,.194,-.057, .358, .118,.172,.191, .284,-.072, .112],
 [1,   .195,-.036, .343, .136,.093,.153, .275,-.144, .088]
];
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
const afterKick=[
  [1.915,.012,-.138,.466,.033,-.081,.017,.115,-.186,.166],
  [2.78,.013,-.149,.458,.034,-.073,.029,.113,-.182,.154],
  [3.13,.044,-.134,.437,.138,-.023,.169,.128,-.158,.125],
  [3.53,.116,-.196,.392,.194,.043,.248,.207,-.197,.096],
  [3.84,.121,-.231,.369,.148,-.034,.132,.209,-.22,.084]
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
  ...afterKick
];
function crawl(s,a,brace,d,relax){
  const {side,phase:t}=a,p=curve(frames,t);
  const pull=bump((t-.07)/.51),extension=bump((t-.695)/.296);
  const reach=.023*brace+.009*sin(d*.84)*relax;
  const effort=a.power-.78;
  const wet=1-Math.min(1,Math.max(0,Math.min((t-.43)*6.,(.947-t)*7.65)));
  const dip=s.dive*wet;
  p[0]+=.005*sin(d)*relax+.009*brace+pull*(.036*a.track+.012*effort)+.012*extension*effort;
  p[1]+=(.006*cos(d*1.3)+.002*cos(d*3.2))*relax-dip*(.071-.057*pull)-.012*pull*effort-.016*brace;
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
  const elbow=bank*(.82-.5*bump((t-.51)/.34)),wrist=bank*(.47-.254*pull);
  const ey=p[7]-anchor,wy=p[1]-anchor;
  const right=p[0],outer=p[6];
  p[6]=outer*cos(elbow)-ey*sin(elbow);
  p[7]=anchor+outer*sin(elbow)+ey*cos(elbow);
  p[0]=right*cos(wrist)-wy*sin(wrist);
  p[1]=anchor+right*sin(wrist)+wy*cos(wrist);
  p[2]-=.041*bank;
  p[8]-=.088*bank;
  p[5]+=.49*bank;
  return p;
}
// A hand that is still behind the head comes around the outside of the
// shoulder when a turn or the finish interrupts its stroke.
function guide(p,target,w){
  const around=4*w*(1-w)*gate(.21,-.39,p[2]);
  for(let k=0;k<9;k++)p[k]+=(target[k]-p[k])*w;
  p[0]+=.209*around;p[1]-=.072*around;
  p[6]+=.16*around;p[7]+=.062*around;
}
function pose(s,i){
  const a=s.arms[i],t=a.phase,side=a.side;
  const d=s.time*1.32+side*.71,relax=Math.max(0,1-7.8*Math.min(t,1-t));
  const brace=s.scull?1:bump(s.arms[1-i].phase/.63)*relax;
  const bank=s.bank*side;
  let p,shoulderY=-.121+.164*sin(bank)-.024*s.dive;
  if(s.scull){
    p=curve(sculling,t);
    // Hands glide just below eye level, then lift with the head on the next catch.
    p[1]+=.003*cos(d)*relax-.086*s.dive;
    p[7]-=.069*s.dive;
    p[4]-=.106*s.dive;
    p[2]+=.004*sin(d*.84)*relax-.074*gate(.215,.414,p[2]);
    p[0]+=.012*gate(.235,.388,p[2]);
    if(s.turn&&s.turn<.47&&s.entry.approach)p=s.entry.approach[i].slice();
  }else p=crawl(s,a,brace,d,relax);
  if(s.turn){
    const tt=s.turn;
    // Scull the hands toward the hips, bring them past the ears, and stack
    // one palm over the other for the kick. Positive reach follows the torso.
    const turn=curve(s.entry?.open?pivot:turns,tt),w=gate(.0,.47,tt)*(1-gate(2.86,3.71,tt));
    shoulderY+=(s.y-.114-shoulderY)*w;
    turn[0]+=side*.006*s.streamline;
    turn[1]+=s.y+side*.023*s.streamline;
    turn[7]+=s.y+side*.027*s.streamline;
    guide(p,turn,w);
  }
  if(s.touch){
    // At the end of a timed race the fingertips meet the timing wall. The other arm trails in the water.
    const wall=side===s.touchSide?
      [.142,-.064,.507,.117,-.743,.053,.218,-.114,.184]:
      [.317,-.212,.103,.139,.53,.163,.453,-.092,-.109];
    guide(p,wall,s.touch);
  }
  if(s.depth>0){
    const depth=displacement(s.depth);
    shoulderY-=depth;
    p[1]-=depth+.043*s.depth;p[7]-=depth+.047*s.depth;
    // Sweep around the outside on submerged recovery, below the line of sight.
    if(!s.scull){
      const sweep=s.depth*bump((t-.53)/.45);
      p[0]+=.071*sweep;p[1]-=.293*sweep;
      p[6]+=.057*sweep;p[7]-=.221*sweep;
    }
  }
  fingers(s,i,brace);
  return bend(p,.183*cos(bank),shoulderY,-.191-.048*bank);
}
const turns=[
  [0, .121,-.162,.369,.148,-.034,.132,.209,-.22,.084],
  [.27,.157,-.208,.346,.143,.391,.24,.267,-.138,.115],
  [.51,.288,-.285,.137,.194,.848,.339,.418,-.119,-.046],
  [.78,.409,-.227,-.119,.115,1.32,.841,.469,-.045,-.309],
  [.972,.367,-.193,-.058,.21,.977,.818,.462,-.048,-.260],
  [1.18,.234,-.169,.238,.316,.461,.673,.345,-.055,-.027],
  [1.44,.082,-.121,.382,.198,.128,.221,.18,-.108,.105],
  [1.7,.017,-.143,.441,.045,-.096,.053,.127,-.189,.145],
  ...afterKick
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
