'use strict';
const {TAU,ring,plus,tone,times}=require('./geometry.js');
const {sin,cos,PI}=Math;
const white=0xfff6db,blue=0x246372,trim=0x214857,red=0xc63b26,sand=0xc69964;
// A point at t along a line from a to b that sags by `sag` metres at the middle.
const hang=(a,b,sag,t)=>a.map((x,j)=>x+(b[j]-x)*t-(j===1?sag*sin(PI*t):0));

function boathouse({box,rod,surface,oval}){
  const angle=5.65;
  const at=(r,d,y)=>plus(ring(r,angle,y),d*sin(angle),0,d*cos(angle));
  function board(c,r,d,y,w,h,b,k=6){
    box(k,c,at(r,d,y),w,h,b,angle);
  }
  function rope(a,b,sag,size,color){
    let last=a;
    for(let i=1;i<=7;i++){
      const p=hang(a,b,sag,i/7);
      rod(6,color,last,p,size,size,4);last=p;
    }
  }
  function float(r,d,y,side){
    // A striped life ring and line on the gable or hanging on a railing.
    const radius=.32;
    for(let i=0;i<8;i++){
      surface(6,i%2?white:0xef4522,6,5,(u,v)=>{
        const t=(i+v)*PI*.25,s=u*TAU;
        const w=sin(t)*(radius+cos(s)*.076),z=.076*sin(s);
        return at(r+(side?w:z),d+(side?z:w),y+cos(t)*(radius+.076*cos(s)));
      });
    }
  }
  board(0x895b41,16.2,0,.49,8,.17,2.42,5);
  for(let n=0;n<35;n++)board(times(tone(sand),.77+.18*cos(n*4.7)),18.21,(n-17)*.221,.61,3.84,.11,.214,5);
  for(const side of [-1,1]){
    const r=18.25+side*1.88;
    board(0x715244,r,0,.43,.22,.24,7.82,5);
    for(let j=-3;j<=3;j++){
      const d=j*1.25,post=(y,h,w,c,k=5)=>rod(k,c,at(r,d,y),at(r,d,y+h),w,w,8);
      post(-4.82,4.95,.114,0x4b3524);
      post(.11,1.15,.104,0xab7950);
      post(1.23,.08,.11,white,6);
      post(1.09,.09,.108,blue,6);
      if(j<3&&!(side===1&&(j===-1||j===0)))rope(at(r,d,1.13),at(r,d+1.25,1.13),.168,.019,white);
    }
    for(const d of [-3.36,3.36])rod(5,trim,at(r,d*.8,-.68),at(18.26,d,.5),.079);
  }
  // Stainless swim ladder with two rounded rails.
  for(const side of [-1,1]){
    const d=.32*side;
    let last=at(19.86,d,.62);
    for(let k=0;k<=10;k++){
      const a=k*PI/10,p=at(20.19-.33*cos(a),d,.82+.33*sin(a));
      rod(6,white,last,p,.032);last=p;
    }
    rod(6,white,last,at(20.52,d,-1.32),.032);
  }
  for(let y=-1.19;y<.62;y+=.26)rod(6,white,at(20.52,-.32,y),at(20.52,.32,y),.036);
  board(white,15.95,0,1.66,3.85,2.1,4.45,15);
  board(blue,15.95,0,.77,3.95,.25,4.55);
  for(const j of [-1,1]){
    const d=j*2.28;
    // Painted clapboards, divided glass, shutters, sill and structural posts.
    for(const x of [14.11,17.83])board(blue,x,d,1.69,.14,2.24,.13);
    board(trim,15.94,d,1.79,1.94,1.17,.11);
    board(0x346479,15.94,d*1.026,1.79,1.82,1.06,.026,16);
    board(blue,15.94,d*1.032,1.19,2.18,.1,.28);
    for(const x of [-1,0,1])board(white,15.94+x*.47,d*1.04,1.79,.044,1.07,.033);
    board(white,15.94,d*1.04,1.8,1.83,.047,.033);
    for(const k of [-1,1]){
      const x=15.94+1.236*k;
      board(blue,x,d,1.79,.49,1.18,.09);
      for(let i=0;i<8;i++)board(0x419a91,x,d*1.022,1.31+i*.138,.46,.058,.067);
    }
    board(trim,17.92,j*1.31,1.8,.09,1.06,1.14);
    board(0x3f6378,17.98,j*1.31,1.8,.04,.94,1.06,16);
    board(white,18.013,j*1.31,1.8,.027,.99,.038);
    board(white,18.014,j*1.31,1.79,.027,.043,1.06);
    board(blue,18.014,j*1.31,1.24,.26,.08,1.25);
    // Tiled eaves and triangular gables with a round vent below the ridge.
    surface(17,0xc24d29,1,1,(u,v)=>at(13.45+5.24*u,2.63*(1-v)*j,2.65+v*1.32));
    surface(15,white,1,1,(u,v)=>at(15.95+j*1.933,(u-.5)*4.45*(1-v),2.69+v*1.26));
    board(blue,16.07,j*2.62,2.61,5.29,.13,.13);
    rod(6,white,at(18.67,j*2.65,2.6),at(18.67,0,3.95),.09,.095);
    const x=15.95+j*1.932;
    board(blue,x,0,2.68,.14,.138,4.71);
    rod(6,trim,at(x,0,3.18),at(x+j*.12,0,3.18),.27,.27,20);
    for(let i=-2;i<=2;i++)board(0x204350,x+j*.079,0,3.18+i*.088,.06,.05,.47-.04*i*i);
  }
  board(0x9f3e24,16.07,0,3.97,5.31,.12,.15);
  board(trim,17.93,0,1.6,.12,1.93,1.02);
  board(blue,18.02,0,1.58,.06,1.82,.9);
  for(let k=0;k<7;k++)board(0x3e837e,18.061,.121*(k-3),1.29,.024,1.15,.105);
  board(0x345e71,18.062,0,2.14,.029,.53,.76,16);
  oval(6,sand,at(18.092,.318,1.48),.056,.056,.056);
  float(20.25,2.5,.88,false);
  float(16.46,3.84,.92,true);
  // The signal flag and a line of pennants move in the same wind as the palms.
  rod(6,white,at(19.26,3.41,.51),at(19.26,3.41,5.13),.044,.024);
  for(const side of [-1,1])surface(18,side<0?0xffb022:0xe83d1c,9,1,(u,v)=>at(19.26-.88*u,3.41+.54*u,4.61+side*.34*v-.12*u));
  const a=at(19.26,3.41,4.09),b=at(18.51,-3.51,.9);
  rope(a,b,.67,.009,white);
  for(let i=0;i<13;i++){
    const t=(i+1)/14;
    const p=hang(a,b,.67,t);
    surface(18,[red,white,0xf9bf32,0x299baa][i%4],2,1,(u,v)=>{
      const x=.36*(v-.5)*(1-u);
      return plus(p,-.136*u,x*.48-.31*u,x-.08*u);
    });
  }
}

function sailboat({rod,surface,box},id,local,sailColor,scale=1,yaw=0){
  surface(id,0x36281e,24,5,(u,v)=>{
    const t=u*TAU,x=cos(t),z=sin(t)*(.63-.11*x);
    return local(x*(1.52+.34*v),-.41+v*.65+x*x*.13,z*(.81+.19*v));
  });
  for(let j=0;j<=2;j++)surface(id,j===0?blue:white,24,1,(u,v)=>{
    const x=cos(u*TAU),z=sin(u*TAU)*(.63-.11*x);
    const width=1.-(j===2?v:0);
    return local(x*1.861*width,.24+.049*(j+v)+x*x*.13*width,z*width);
  });
  box(id,white,local(-.38,.53,0),.86*scale,.31*scale,.65*scale,yaw);
  for(const j of [-1,1])box(id,0x143751,local(-.36,.55,j*.33),.56*scale,.16*scale,.021*scale,yaw);
  rod(id,trim,local(0,0,0),local(0,4.4,0),.032,.019);
  for(const side of [-1,1]){
    rod(id,trim,local(0,4.35,0),local(side*1.8,.42,0),.012);
    for(let j=0;j<4;j++)surface(id,side<0||j===2?white:sailColor,6,3,(u,t)=>{
      const v=(j+t)/4;
      return local(side*(.078+u*(1-v)*(side<0?1.33:1.66)),.67+v*3.58*(side<0?1:.82),.63*sin(PI*u)*(1-v));
    });
  }
}
function boats(batch){
  for(const [theta,r,scale,yaw] of [[.65,36,1,.02],[1.5,45,.85,.46],[3.47,41,1.42,0],[5.71,38,.97,.93]]){
    const center=ring(r,theta,.1);
    const local=(x,y,z)=>plus(center,scale*(x*cos(yaw)+z*sin(yaw)),scale*y,scale*(z*cos(yaw)-x*sin(yaw)));
    sailboat(batch,19,local,theta>.7?0xf5a347:0xee5f38,scale,yaw);
    batch.oval(23,white,local(0,4.44,0),.067,.086,.067,6,4);
  }
}
module.exports={boathouse,boats,sailboat};
