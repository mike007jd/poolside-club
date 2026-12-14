'use strict';
// Only metres earned in the water bring in customers. A sponsor can add coins
// to the wallet, never customers, credited sales or votes on either board.
const {obj,int,whole}=require('./profile.js');
const {hash}=require('./calendar.js');
const {MAX_VISIT_PAY}=require('./clubhouse.js');
const METRES=25,SPECIAL=3;
const ORDERS=[
  {id:'lane',name:'散客入场',face:'goggles',size:1,price:15,likes:1,bonus:65},
  {id:'class',name:'亲子团课',face:'beam',size:3,price:39,likes:6,bonus:110},
  {id:'party',name:'泳道包场',face:'racer',size:6,price:120,likes:6,bonus:180}
];
// The fourth gift is a real shop item. Missing a date does not reset the collection.
const GIFTS=['coral_cord','dive_basic','jade_ring','aurora_trail'];
const TARGETS=[1,3,6,10,16,24,36,54].map((goal,i)=>({goal,coins:20+i*10,bonus:80+i*15}));

function normalize(raw){
  const o=obj(raw);
  return {
    served:int(o.served),sales:int(o.sales),likes:int(o.likes),level:Math.min(TARGETS.length,int(o.level)),
    stamps:Math.min(GIFTS.length,int(o.stamps)),gift:!!o.gift,seen:!!o.seen,quiet:!!o.quiet
  };
}
function openCounter(s,read,visits){
  const earned=period=>Math.floor((read(period+'.meters')+1e-7)/METRES);
  // A damaged save must not upload an impossible total. A named visitor
  // can pay at most 130 for a visit plus 45 for a drink, and up to 3 likes.
  const maxRate=Math.max(...ORDERS.map(o=>o.price/o.size))+SPECIAL;
  const maxLikes=Math.max(...ORDERS.map(o=>o.likes/o.size));
  if(!Number.isSafeInteger(s.served)||s.served>earned('day'))s.served=0;
  if(!Number.isSafeInteger(s.sales)||s.sales>s.served*maxRate+visits*MAX_VISIT_PAY)s.sales=0;
  if(!Number.isSafeInteger(s.likes)||s.likes>earned('week')*maxLikes+7*3*3)s.likes=0;
  const guests=()=>Math.max(0,earned('day')-s.served);
  const featured=day=>hash(day,'party')%ORDERS.length;
  function quote(row,day){
    const hot=ORDERS[featured(day)]===row;
    return {...row,hot,coins:row.price+(hot?row.size*SPECIAL:0)};
  }
  function order(arg,day){
    if(arg?.day!==day||arg.served!==s.served)return null;
    const row=ORDERS.find(x=>x.id===arg.id);
    return row&&guests()>=row.size?quote(row,day):null;
  }
  function sale(coins,likes){
    s.sales+=coins;s.likes+=likes;
  }
  function seat(arg,day){
    const row=order(arg,day);
    if(!row)return null;
    s.served+=row.size;
    sale(row.coins,row.likes);
    return row;
  }
  function milestone(){
    const t=TARGETS[s.level];
    return t?{...t,ready:s.served>=t.goal}:null;
  }
  function prize(kind,arg,day,take=false){
    if(arg?.day!==day)return null;
    if(kind==='opening'){
      if(s.gift||!s.sales)return null;
      const item=GIFTS[s.stamps];
      if(take){
        s.gift=true;
        if(item)s.stamps++;
      }
      return {coins:item?30:80,item,bonus:120};
    }
    const target=milestone();
    if(kind!=='goal'||!target?.ready||arg.goal!==target.goal)return null;
    if(take)s.level++;
    return target;
  }
  function info(day){
    const metres=whole(read('day.meters')),available=guests();
    return {day,metres,available,unit:METRES,served:s.served,sales:s.sales,likes:s.likes,
      until:(s.served+available+1)*METRES-metres,orders:ORDERS.map(x=>quote(x,day)),
      stamps:s.stamps,gift:s.gift,ready:!!s.sales&&!s.gift,quiet:s.quiet,target:milestone()};
  }
  return {
    info,order,seat,prize,sale,
    get sales(){return s.sales;},get likes(){return s.likes;},
    get announce(){return !s.seen&&!s.quiet&&(guests()>0||s.sales>0||read('all.meters')>=METRES);},
    seen(){s.seen=true;},
    mute(value){s.quiet=value;},
    nextDay(){s.served=s.sales=s.level=0;s.gift=s.seen=false;},
    nextWeek(){s.likes=0;}
  };
}
module.exports={normalize,openCounter,ORDERS,TARGETS,METRES,GIFTS};
