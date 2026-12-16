'use strict';
// Offline parameterized redeem codes: 12 Crockford-like Base32 chars (XXXX-XXXX-XXXX)
// packing 60 bits into three 20-bit blocks: masked dataHi, masked dataLo, and 20-bit MAC.
// One code update supports 1,023 independent batches × up to 65,536 unique codes each,
// with zero backend server and automatic coin refund for already-owned items.
const {obj}=require('./profile.js');
const {CATALOG,ITEMS}=require('./shop.js');

const ALPHA='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const INDEX=Object.create(null);
for(let i=0;i<ALPHA.length;i++)INDEX[ALPHA[i]]=i;

const MAX_BATCH=1023;
const MAX_SALT=0xffff;
const MAX_COINS=10000;
const MAX_TICKETS=50;
const K1=0x6b2f9a3d,K2=0x9e3779b1,K3=0x85ebca6b,K4=0xc2b2ae35;

function mix32(a,b,seed){
  let h=(seed^a)>>>0;
  h=Math.imul(h^(h>>>16),K3)>>>0;
  h=(h^b)>>>0;
  h=Math.imul(h^(h>>>13),K4)>>>0;
  return (h^(h>>>16))>>>0;
}
const digest=(hi,lo)=>mix32(hi,lo,K1)&0xfffff;
const maskHi=mac=>mix32(mac,K2,K3)&0xfffff;
const maskLo=mac=>mix32(mac,K4,K2)&0xfffff;

function encode20(n){
  let s='';
  for(let shift=15;shift>=0;shift-=5)s+=ALPHA[(n>>>shift)&31];
  return s;
}
function decode20(str,offset){
  let n=0;
  for(let i=0;i<4;i++){
    const v=INDEX[str[offset+i]];
    if(v===undefined)return -1;
    n=(n<<5)|v;
  }
  return n;
}

function packReward(spec){
  const coins=Math.floor(Number(spec?.coins)||0);
  const tickets=Math.floor(Number(spec?.tickets)||0);
  const item=spec?.item?String(spec.item):'';
  if(item){
    if(coins||tickets)throw Error('外观兑换码不能同时附带金币或泳券');
    const idx=CATALOG.findIndex(x=>x.id===item);
    if(idx<0||idx>1023)throw Error('未知外观 '+item);
    return {kind:2,payload:idx,reward:{item}};
  }
  if(coins&&tickets){
    if(coins<50||coins>3150||coins%50!==0)throw Error('组合码金币须为 50 的倍数且在 50–3150 之间');
    if(tickets<1||tickets>15)throw Error('组合码泳券须在 1–15 之间');
    return {kind:3,payload:((coins/50)<<4)|tickets,reward:{coins,tickets}};
  }
  if(coins){
    if(coins<10||coins>MAX_COINS||coins%10!==0)throw Error('金币码须为 10 的倍数且在 10–10000 之间');
    return {kind:0,payload:coins/10,reward:{coins}};
  }
  if(tickets){
    if(tickets<1||tickets>MAX_TICKETS)throw Error('泳券码须在 1–50 之间');
    return {kind:1,payload:tickets,reward:{tickets}};
  }
  throw Error('必须指定金币、泳券或外观之一');
}

function unpackReward(kind,payload){
  if(kind===0){
    if(payload<1||payload>1000)return null;
    return {coins:payload*10};
  }
  if(kind===1){
    if(payload<1||payload>MAX_TICKETS)return null;
    return {tickets:payload};
  }
  if(kind===2){
    const entry=CATALOG[payload];
    return entry&&ITEMS[entry.id]?{item:entry.id}:null;
  }
  if(kind===3){
    const c=payload>>>4,t=payload&0xf;
    if(c<1||c>63||t<1||t>15)return null;
    return {coins:c*50,tickets:t};
  }
  return null;
}

function encode(spec){
  const batch=Math.floor(Number(spec?.batch));
  if(!Number.isInteger(batch)||batch<1||batch>MAX_BATCH)throw Error('批次号须在 1–1023 之间');
  const salt=spec?.salt==null?0:Math.floor(Number(spec.salt));
  if(!Number.isInteger(salt)||salt<0||salt>MAX_SALT)throw Error('salt 须在 0–65535 之间');
  const {kind,payload}=packReward(spec);
  const dataHi=((batch&0x3ff)<<8)|((kind&3)<<6)|((payload>>>4)&0x3f);
  const dataLo=((payload&0xf)<<16)|(salt&0xffff);
  const mac=digest(dataHi,dataLo);
  const c0=(dataHi^maskHi(mac))&0xfffff;
  const c1=(dataLo^maskLo(mac))&0xfffff;
  return encode20(c0)+'-'+encode20(c1)+'-'+encode20(mac);
}

function decode(raw){
  const clean=String(raw||'').toUpperCase().replace(/[\s-]+/g,'');
  if(clean.length!==12)return null;
  const c0=decode20(clean,0),c1=decode20(clean,4),mac=decode20(clean,8);
  if(c0<0||c1<0||mac<0)return null;
  const dataHi=(c0^maskHi(mac))&0xfffff;
  const dataLo=(c1^maskLo(mac))&0xfffff;
  if(digest(dataHi,dataLo)!==mac)return null;
  const ver=(dataHi>>>18)&3;
  if(ver!==0)return null;
  const batch=(dataHi>>>8)&0x3ff;
  if(batch<1||batch>MAX_BATCH)return null;
  const kind=(dataHi>>>6)&3;
  const payload=((dataHi&0x3f)<<4)|((dataLo>>>16)&0xf);
  const salt=dataLo&0xffff;
  const reward=unpackReward(kind,payload);
  if(!reward)return null;
  return {batch,kind,salt,reward};
}

// Generate `count` distinct valid codes for a batch using a bijective stride over 16-bit salts.
function generateBatch(spec,count,seed=1){
  const n=Math.floor(Number(count));
  if(!Number.isInteger(n)||n<1||n>MAX_SALT+1)throw Error('数量须在 1–65536 之间');
  packReward(spec);
  const start=mix32(spec.batch|0,seed|0,K2)&MAX_SALT;
  const stride=((mix32(seed|0,spec.batch|0,K4)&0x7fff)*2+1)&MAX_SALT;
  const list=new Array(n);
  for(let i=0;i<n;i++)list[i]=encode({...spec,salt:(start+Math.imul(i,stride))&MAX_SALT});
  return list;
}

function normalize(raw){
  const out={};
  for(const [k,v] of Object.entries(obj(raw))){
    const id=Number(k);
    if(v&&Number.isInteger(id)&&id>=1&&id<=MAX_BATCH&&String(id)===k)out[k]=1;
  }
  return out;
}

module.exports={ALPHA,MAX_BATCH,MAX_SALT,encode,decode,generateBatch,normalize};
