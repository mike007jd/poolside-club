'use strict';
const {sin,cos}=Math;
const {bend,sweep}=require('./arm.js');
const {fingers}=require('./digits.js');
const {displacement}=require('./reef-route.js');
const {toPool,gate,pulse:bump}=require('./turn.js');
function curve(nodes,t,out,settle=false){
  let j=1;while(j<nodes.length-1&&t>nodes[j][0])j++;
  const a=nodes[j-1],b=nodes[j],m=nodes[Math.max(j-2,0)],n=nodes[Math.min(j+1,nodes.length-1)];
  const u=Math.min(1,Math.max(0,(t-a[0])/(b[0]-a[0]))),q=u*u;
  // A pull can end in an arbitrarily long glide or restart immediately.
  // Match the velocity of both end keys to that stationary pose.
  const span=b[0]-a[0],lead=settle&&m===a?0:(q*u-2*q+u)*span/(b[0]-m[0]);
  const tail=settle&&n===b?0:(q*u-q)*span/(n[0]-a[0]);
  const c=3*q-2*u*q,p=out||new Array(a.length-1);
  for(let k=1;k<a.length;k++)p[k-1]=a[k]+c*(b[k]-a[k])+lead*(b[k]-m[k])+tail*(n[k]-a[k]);
  return p;
}
const underWork=new Array(9),turnWork=new Array(9);
const WALL_FEMALE=[.142,-.064,.514,.117,-.743,.053,.218,-.114,.184];
const WALL_MALE=[.142,-.064,.502,.117,-.743,.053,.218,-.114,.184];
const WALL_TRAIL=[.317,-.212,.103,.139,.53,.163,.453,-.092,-.109];
// Shoulder to elbow and elbow to wrist are directions (out, up, ahead).
// Between them are the palm's inward angle, pitch through the pull, and roll.
// The fingers slice in before extension. The elbow leads on both sides of the
// surface, with the hand still by the hip when the shoulder begins to lift.
const hip=[.461, .27,-.12,-.95, -.04,2.97,.60, .04,-.235,-.97];
const glide=[.894, .283,.213,.919, .184,.19,.167, -.287,-.171,.938];
const frames=[
 //       upper arm         palm              forearm
 [0,    .189,.134,.97,    .143,.131,.17,  -.224,-.014,.974],
 [.076, .247,.176,.954,   .194,.21, .17,  -.27, -.081,.96],
 [.149, .36, .233,.9,     .25,.439,.148,  -.341,-.263,.906],
 [.201, .534,.207,.817,   .32,.753,.131,  -.501,-.503,.716],
 [.247, .692,.054,.703,   .42,1.08,.118,  -.56,-.731, .389],
 [.292, .79,-.27, .52,    .48,1.53,.055,  -.62,-.79,  .06],
 [.334, .76,-.61, .21,    .43,1.91,.04,   -.58,-.75, -.32],
 [.376, .62,-.75,-.25,    .28,2.31,.143,  -.47,-.59, -.65],
 [.418, .41,-.54,-.74,    .11,2.73,.34,   -.25,-.37, -.89],
 hip,
 [.501, .31, .34,-.89,   -.24,2.86,.88,    .19,-.265,-.94],
 [.54,  .39, .69,-.60,   -.37,2.65,1.06,   .345,-.323,-.89],
 [.574, .44, .83,-.34,   -.5, 2.39,1.18,   .55,-.36, -.75],
 [.612, .46, .89,-.03,   -.61,2.08,1.29,   .786,-.381,-.489],
 [.651, .48, .847,.22,   -.687,1.55,1.21, .902,-.361,-.053],
 [.687, .48, .765,.439,  -.589,1.01,1.04, .806,-.309,.399],
 [.72,  .465,.68, .58,   -.29,.688,.82,   .49,-.263, .777],
 [.754, .453,.621,.619,   .139,.521,.52,  -.075,-.286,.93],
 [.788, .439,.516,.695,   .296,.419,.292, -.327,-.361,.889],
 [.833, .411,.366,.823,   .245,.289,.215, -.384,-.291,.9],
 glide,
 [.965, .183,.132,.97,    .133,.106,.152, -.224,-.038,.974],
 [1,    .189,.134,.97,    .143,.131,.17,  -.224,-.014,.974]
];
// At depth there is no air to recover through. Turn the palms edge-on,
// draw in the elbows and thread the forearms past the ribs underwater.
const under=[
 hip,
 [.53,  .26,-.01,-.96,   -.23,2.73,.99,    .23,-.34,-.91],
 [.599, .46, .16,-.87,   -.46,1.94,1.28,   .59,-.77,-.22],
 [.66,  .74, .09,-.66,    .03,.876,1.41,   .24,-.78, .6],
 [.731, .83, .018,-.269,  .321,.297,1.19, -.421,-.449,.781],
 [.805, .85, .10, .45,    .38,.061,.78,   -.56,-.15, .81],
 [.864, .55, .16, .82,    .26,.08, .46,   -.48,-.13, .87],
 glide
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
  [1.915,.012,-.139,.407,.033,-.057,.017,.107,-.169,.145],
  [2.78,.013,-.14,.404,.034,-.048,.029,.107,-.165,.141],
  [3.13,.04,-.126,.395,.138,-.013,.169,.126,-.148,.129],
  [3.53,.116,-.196,.392,.194,.043,.248,.207,-.197,.096],
  [3.84,.121,-.231,.369,.148,-.034,.132,.209,-.22,.084]
];
const pivot=[
  [0,    .1,-.091,.45,.04,.07,.09,.21,-.104,.16],
  [.37, .139,-.068,.497,.035,-.202,.074,.209,-.117,.183],
  [.55, .16,-.061,.528,.025,-.288,.008,.22,-.105,.203],
  [.7,  .195,-.125,.436,.096,-.117,.14,.294,-.131,.143],
  [.95, .29,-.208,.165,.163,.598,.49,.375,-.113,-.107],
  [1.2, .167,-.171,.282,.112,.384,-.511,.298,-.136,-.024],
  [1.47,.061,-.117,.42,.047,.057,-.156,.181,-.151,.127],
  [1.71,.013,-.139,.402,.033,-.06,.017,.107,-.169,.145],
  ...afterKick
];
// The free hand is already heading down the lane while the lead hand
// supports the pivot. Both hands meet above the head before the feet push.
const freeHand=[
  [0,.287,-.205,.101,.22,.693,.43,.397,-.112,-.115],
  [.29,.262,-.247,-.387,.204,2.07,.55,.397,-.117,-.219],
  [.51,.258,-.188,-.613,-.014,2.67,.82,.291,-.063,-.383],
  [.76,.331,-.267,-.385,-.108,2.26,1.07,.356,-.068,-.243],
  [.952,.293,-.308,-.033,.263,1.17,.64,.413,-.124,-.147],
  ...pivot.slice(5)
];
// Tumble. The trailing hand stays by the thigh through the last pull.
// As the torso rolls over, the elbows fold and the hands pass the ears.
const turns=[
  [0,.161,-.094,.35,.144,.162,.088,.257,-.117,.104],
  [.195,.221,-.264,.17,.396,.973,.131,.354,-.083,.023],
  [.347,.231,-.411,-.24,.348,1.94,.182,.37,-.228,-.147],
  [.496,.243,-.241,-.604,.038,2.67,.586,.281,-.138,-.386],
  [.631,.263,-.165,-.624,-.109,2.76,.756,.277,-.039,-.413],
  [.79,.269,-.234,-.407,-.013,2.31,.924,.321,-.067,-.265],
  [.951,.236,-.298,-.053,.182,1.43,.84,.345,-.082,-.155],
  [1.118,.198,-.224,.173,.327,.61,.575,.33,-.108,-.039],
  [1.298,.136,-.14,.328,.181,.217,.231,.251,-.098,.068],
  [1.499,.028,-.126,.387,.097,.037,.092,.131,-.143,.126],
  [1.69,.013,-.138,.404,.04,-.06,.035,.107,-.169,.145],
  ...afterKick
];
function crawl(s,a,other,brace,d,relax,out){
  // Leave the lead hand forward until the recovering fingers are visible.
  // A lone tap still begins its catch immediately and the impulse is unchanged.
  const overlap=gate(.35,.59,other)*(1-gate(.864,.988,other));
  const t=a.phase-.046*bump(a.phase/.31)*overlap,bank=s.bank*a.side,deep=s.depth;
  const p=curve(frames,t,out,true);
  if(deep&&t>hip[0]&&t<glide[0]){
    const q=curve(under,t,underWork);
    const blend=deep*gate(hip[0],.515,t)*gate(glide[0],.862,t);
    for(let j=0;j<9;j++)p[j]+=blend*(q[j]-p[j]);
  }
  const load=bump((t-.026)/.443),lift=gate(.421,.596,t)*(1-gate(.756,.94,t))*(1-deep);
  const reach=gate(.802,.978,t)+gate(.22,0,t);
  const effort=a.power-.78,lead=.04*a.track*load;
  // A strong pull digs in with the forearm. The lifted shoulder clears a
  // path for the elbow; the wrist follows in a lower, softer arc.
  p[0]+=lead+.049*effort*load;
  p[1]-=.083*load*a.draw;
  p[6]+=lead+.014*relax*sin(d);
  p[7]-=.061*effort*load+.046*a.draw*load;
  // The upper arm loads first. The wrist gives under pressure, then
  // unrolls after the elbow has started its recovery.
  const pressure=bump((t-.105)/.32)*(.63+.37*a.draw);
  const release=bump((t-.497)/.251)*(1-deep);
  p[3]+=.024*cos(d*.72)*relax-lead-.057*pressure;
  p[4]+=.075*a.draw*load+.019*sin(d*1.26)*relax+.084*release;
  p[5]+=.26*bank+.036*sin(d)*relax-.095*pressure+.092*release;
  const x=.182*cos(bank)+.004*relax*sin(d);
  const chest=-.115+.146*sin(bank)-.018*s.dive-.028*deep;
  const y=chest+(.024-chest)*lift+(.023*(1-s.dive)+.005*cos(d*1.3))*relax+.012*release;
  const z=-.237-.025*bank+.028*reach+.011*brace+.012*lift+.004*relax*sin(d*.84)-.017*bump((t-.235)/.318);
  return sweep(p,x,y,z);
}
// A hand that is still behind the head comes around the outside of the
// shoulder when a turn or the finish interrupts its stroke.
function guide(p,target,w){
  const mid=4*w*(1-w);
  const around=mid*gate(.21,-.39,p[2])*gate(-.21,.28,target[2]);
  // A forward hand cannot go to the thigh in a straight line through the
  // shoulder. Scoop it below the chest with the elbow outside the wrist.
  const scoop=mid*gate(.21,.804,p[2]-target[2]);
  for(let k=0;k<9;k++)p[k]+=(target[k]-p[k])*w;
  p[0]+=.209*around+.046*scoop;p[1]-=.072*around+.285*scoop;
  p[6]+=.16*around+.128*scoop;p[7]+=.062*around-.069*scoop;
}
function pose(s,i){
  const a=s.arms[i],t=a.phase,side=a.side;
  const d=s.time*1.32+side*.71,relax=gate(.128,0,Math.min(t,1-t));
  const other=s.arms[1-i].phase,brace=s.scull?1:bump(other/.63)*relax;
  const bank=s.bank*side;
  const p=Array.isArray(a.pose)&&a.pose.length===12?a.pose:new Array(12);
  const tt=s.turn,start=tt?s.entry.pullAt:null;
  const release=start==null?0:gate(start,start+.24,tt);
  const mix=tt?gate(0,.4,tt)*(1-gate(2.86,3.71,tt))*(1-release):s.touch;
  if(!(tt&&mix===1)){
    if(tt&&tt<.4){
      const src=s.entry.approach[i];
      for(let k=0;k<12;k++)p[k]=src[k];
    }else if(!s.scull)crawl(s,a,other,brace,d,relax,p);
    else{
      curve(sculling,t,p,true);
      // The elbows lead the in-sweep. The wrists follow, then turn
      // edge-on with the fingers for the forward glide.
      p[6]+=.017*bump((t-.17)/.226);
      p[7]+=.014*bump((t-.109)/.227);
      p[5]+=.084*bump((t-.223)/.154)-.062*bump((t-.419)/.14);
      // Hands glide just below eye level, then lift with the head on the next catch.
      p[1]+=.003*cos(d)*relax-.086*s.dive;
      p[7]-=.069*s.dive;
      p[4]-=.106*s.dive;
      p[2]+=.004*sin(d*.84)*relax-.074*gate(.215,.414,p[2]);
      p[0]+=.012*gate(.235,.388,p[2]);
    }
  }
  let x=.183*cos(bank),y=-.121+.164*sin(bank)-.024*s.dive,z=-.191-.048*bank;
  let contact=0;
  if(tt){
    const rear=!s.scull&&s.entry.front!==side;
    const lead=rear?.415*(1-gate(.03,.81,tt)):0;
    const turn=s.entry.open?curve(rear?freeHand:pivot,tt,turnWork):curve(turns,tt+lead,turnWork);
    y+=(s.y-.114-y)*mix;
    // Keep the contact hand at the waterline while the head clears it.
    if(s.entry.open&&!rear)contact=s.entry.contact;
    turn[0]+=side*.006*s.streamline;
    turn[1]+=s.y*(1-contact)+side*.023*s.streamline;
    // Fingertip contact is shared by the two scans, 181 and 193 mm long.
    if(s.club.ledger.hand==='female')turn[2]+=.012*contact;
    turn[7]+=s.y*(1-.59*contact)+side*.027*s.streamline;
    if(contact){
      // Hold the scanned fingertips at a fixed point on the wall while
      // the head closes the gap. Keep the elbow free to absorb the load.
      const lock=gate(.441,.504,tt)*gate(.68,.594,tt);
      const hold=pivot[2];
      const reach=s.venue.length/2+s.heading*s.z-.712;
      turn[0]+=lock*(hold[1]+side*s.heading*(s.entry.x-s.x)-turn[0]);
      turn[1]+=lock*(hold[2]-turn[1]);
      turn[2]+=lock*(hold[3]+reach+(s.club.ledger.hand==='female'?.012:0)-turn[2]);
      for(let j=3;j<6;j++)turn[j]+=lock*(hold[j+1]-turn[j]);
    }
    if(mix===1){for(let k=0;k<9;k++)p[k]=turn[k];}
    else guide(p,turn,mix);
  }
  if(s.touch){
    // At the end of a timed race the fingertips meet the timing wall. The other arm trails in the water.
    const wall=side===s.touchSide?(s.club.ledger.hand==='female'?WALL_FEMALE:WALL_MALE):WALL_TRAIL;
    guide(p,wall,s.touch);
  }
  if(s.depth>0){
    const depth=displacement(s.depth);
    y-=depth;
    p[1]-=depth+.043*s.depth;p[7]-=depth+(s.scull?.047:.043)*s.depth;
    if(!s.scull)p[10]-=depth+.043*s.depth;
  }
  if(s.drill?.reach){
    // Shoulder and wrist move in the same vertical frame as the airborne eye.
    const w=s.drill.reach,drop=s.drill.air?-.27:-.41;
    for(const j of [1,7,10])p[j]+=s.y-.186;
    guide(p,[.021,s.y+drop*.32+side*.02,.365,.04,-drop,.08,.101,s.y-.09,.121],w);
    bend(p,p[9],p[10],p[11]);
  }
  fingers(s,i,brace,contact);
  if(!s.scull&&!tt&&!s.touch)return p;
  if(!s.scull&&mix<1){
    x=p[9]+(x-p[9])*mix;y=p[10]+(y-p[10])*mix;z=p[11]+(z-p[11])*mix;
  }
  return bend(p,x,y,z);
}
function probe(s,i,p,t,out){
  const arm=s.arms[i],a=arm.side;
  const curl=arm.bones[5]+.51*arm.bones[6],extra=Math.max(0,t-.09);
  const length=t-extra+extra*cos(curl),fold=extra*sin(curl);
  const across=sin(p[5])*fold,height=cos(p[5])*fold;
  const x=a*(p[0]+across*cos(p[3])-length*sin(p[3]));
  const ahead=length*cos(p[3])+across*sin(p[3]);
  const y=p[1]-ahead*sin(p[4])-height*cos(p[4]);
  const z=p[2]+ahead*cos(p[4])-height*sin(p[4]);
  return toPool(s,x,y,z,out);
}
module.exports={pose,probe,curve};
