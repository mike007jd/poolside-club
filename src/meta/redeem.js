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
const MAX_COINS=500;
const MAX_TICKETS=10;
// Explicit whitelist of active campaign batches allowed on clients (blocks arbitrary forged batches/giant packs).
const ACTIVE_CAMPAIGNS=Object.freeze(new Set([1,2,3,4,5,6,7,8,9,10,11,12,21,31]));
// Optional SHA-256 hex -> { id, batch, reward } map for public promo codes (no plaintext codes in client bundle).
// Each reserved batch accepts one exact community code. Never add these batches to ACTIVE_CAMPAIGNS.
const PUBLIC_PROMOS=Object.freeze({
  'd375ea8bd1558f3dd3efcd56e1c4e7a2c20b798c0e1af982cf6b0eac9366063a':{id:'reserve-01',batch:200,reward:{coins:100}},
  'c0c3221ee1d0d8b350af5dfd946e10655f8af3cb8b57244bf129a2162d5727c8':{id:'reserve-02',batch:201,reward:{tickets:2}},
  'bcbf27a8fe6bacece19d208784372fead0e413fd3c1d29babd68a869f34e96ae':{id:'reserve-03',batch:202,reward:{coins:200,tickets:2}},
  'f638cd281ba576dff306bc1abc30a843035f61d6b8c8dca766345ac9b5fd1902':{id:'reserve-04',batch:203,reward:{coins:100}},
  '26137d729421f18de70aecb090583d05fc38f44f126d6dd3fda6acc4fa8415d5':{id:'reserve-05',batch:204,reward:{tickets:2}},
  '174b3fdd5e2d773859d555520db5f5dbb9e88f3c53a0d34d21147fc3e5c393f6':{id:'reserve-06',batch:205,reward:{coins:200,tickets:2}},
  'd9f5e0fb8195af8ff51242839497432c11f7400c7d527912f894ed5346b4ff23':{id:'reserve-07',batch:206,reward:{coins:100}},
  '99607506916454988e6be14fb5b43fc74553c2f5f1856800de863a30990c7e2d':{id:'reserve-08',batch:207,reward:{tickets:2}},
  '19c1d7873e66900d50125b1495d2a0c79944abc6b87d0aebc36aa5fdde0c565e':{id:'reserve-09',batch:208,reward:{coins:200,tickets:2}},
  '861d7b72c8f444dd026d1042aefa0226d1e977d31e4036549c19fd0abd0d728e':{id:'reserve-10',batch:209,reward:{coins:100}},
  '201dc00bf98e16e70e182844d3892fb9603e103e14fd79de65b34c40c8de176f':{id:'reserve-11',batch:210,reward:{tickets:2}},
  'd77b399c6fd33023812280f207c97e0d3e034799f7ce9b7ac208b2fee568b7f9':{id:'reserve-12',batch:211,reward:{coins:200,tickets:2}},
  '948745dcabddecb897cef1642c558b2d956b06b76c863a89f8cfb653fb8e05b6':{id:'reserve-13',batch:212,reward:{coins:100}},
  '8cfd23c1744cd21ee2d91acca6cd7c20427f49948b4b79b8abfecf9eb58eabee':{id:'reserve-14',batch:213,reward:{tickets:2}},
  'f8123a61ffbd392d77186a75abd4cf11a72bb3eb8755b9b3552a0f2505ebdf8f':{id:'reserve-15',batch:214,reward:{coins:200,tickets:2}},
  'ed0360db01b62a7e13f05edab42ed57451789b09a2b7444971775d9fff2c12b5':{id:'reserve-16',batch:215,reward:{coins:100}},
  'c1ebea003ef174844bc9b148d338e095c916035aab9c2d1c9a2a635b7a869bea':{id:'reserve-17',batch:216,reward:{tickets:2}},
  '4de7ecf7499937b81172a5fb39045bb77f6b651304b5e1fa55557f3bf8844981':{id:'reserve-18',batch:217,reward:{coins:200,tickets:2}},
  '26646de62bdb62e7cd743e0fbc14a8ace3c1d5e45c9ec31ddaf0cf0d28198840':{id:'reserve-19',batch:218,reward:{coins:100}},
  '64d16c23f8521e30efdbde2025846e54a841c048bc9c06f03266ae6bbafa07e8':{id:'reserve-20',batch:219,reward:{tickets:2}},
  '6071e08fcae9b75395ef654bd77ea1dbc860b7ab481a906e59c422fe18183d29':{id:'reserve-21',batch:220,reward:{coins:200,tickets:2}},
  'ac55fdee6bc8e64d298e8bed147e3cc8dd9494ed7f3f64854adcb70e998a6d19':{id:'reserve-22',batch:221,reward:{coins:100}},
  '3b8b865a4f7d6238deaf99130cd4b0151cb2fa81bf0795f0ebf3ca8248ec846a':{id:'reserve-23',batch:222,reward:{tickets:2}},
  'efc9a70812203c1dcb72bcd4ee6b50d13cccf65bb0c556cfd955d3701cf2a212':{id:'reserve-24',batch:223,reward:{coins:200,tickets:2}},
});
const K1=0x6b2f9a3d,K2=0x9e3779b1,K3=0x85ebca6b,K4=0xc2b2ae35;

// Minimal pure-JS SHA-256 (UTF-8 ASCII/Latin safe for normalized promo codes) usable synchronously in browsers & Node.
const SHA_K=new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
]);
const SHA_W=new Uint32Array(64);
function sha256Hex(text){
  const bytes=typeof TextEncoder==='function'?new TextEncoder().encode(text):Buffer.from(text,'utf8');
  const len=bytes.length,bits=len*8,padLen=Math.ceil((len+9)/64)*64;
  const buf=new Uint8Array(padLen),view=new DataView(buf.buffer);
  buf.set(bytes);buf[len]=0x80;
  view.setUint32(padLen-8,Math.floor(bits/4294967296),false);
  view.setUint32(padLen-4,bits>>>0,false);
  let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a,h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19;
  const w=SHA_W,rotr=(x,n)=>(x>>>n)|(x<<(32-n));
  for(let off=0;off<padLen;off+=64){
    for(let i=0;i<16;i++)w[i]=view.getUint32(off+i*4,false);
    for(let i=16;i<64;i++){
      const s0=rotr(w[i-15],7)^rotr(w[i-15],18)^(w[i-15]>>>3);
      const s1=rotr(w[i-2],17)^rotr(w[i-2],19)^(w[i-2]>>>10);
      w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;
    }
    let a=h0,b=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7;
    for(let i=0;i<64;i++){
      const S1=rotr(e,6)^rotr(e,11)^rotr(e,25),ch=(e&f)^(~e&g),t1=(h+S1+ch+SHA_K[i]+w[i])>>>0;
      const S0=rotr(a,2)^rotr(a,13)^rotr(a,22),maj=(a&b)^(a&c)^(b&c),t2=(S0+maj)>>>0;
      h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
    }
    h0=(h0+a)>>>0;h1=(h1+b)>>>0;h2=(h2+c)>>>0;h3=(h3+d)>>>0;
    h4=(h4+e)>>>0;h5=(h5+f)>>>0;h6=(h6+g)>>>0;h7=(h7+h)>>>0;
  }
  return [h0,h1,h2,h3,h4,h5,h6,h7].map(x=>x.toString(16).padStart(8,'0')).join('');
}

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
    if(coins<10||coins>MAX_COINS||coins%10!==0)throw Error('金币码须为 10 的倍数且在 10–'+MAX_COINS+' 之间');
    return {kind:0,payload:coins/10,reward:{coins}};
  }
  if(tickets){
    if(tickets<1||tickets>MAX_TICKETS)throw Error('泳券码须在 1–'+MAX_TICKETS+' 之间');
    return {kind:1,payload:tickets,reward:{tickets}};
  }
  throw Error('必须指定金币、泳券或外观之一');
}

function unpackReward(kind,payload){
  if(kind===0){
    const coins=payload*10;
    if(payload<1||coins>MAX_COINS)return null;
    return {coins};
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
    if(c<1||c>63||t<1||t>15||c*50>MAX_COINS||t>MAX_TICKETS)return null;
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

function decode(raw,{allowInactive=false,promos=PUBLIC_PROMOS}={}){
  const clean=String(raw||'').normalize('NFKC').toUpperCase().replace(/[\s\-_]+/g,'');
  if(!clean)return null;
  if(promos){
    let hasPromo=false;
    for(const _ in promos){hasPromo=true;break;}
    const promo=hasPromo?promos[sha256Hex(clean)]:null;
    if(promo&&Number.isInteger(promo.batch)&&promo.batch>=1&&promo.batch<=MAX_BATCH&&promo.reward){
      return {batch:promo.batch,kind:-1,salt:0,reward:{...promo.reward},public:true};
    }
  }
  if(clean.length!==12)return null;
  const c0=decode20(clean,0),c1=decode20(clean,4),mac=decode20(clean,8);
  if(c0<0||c1<0||mac<0)return null;
  const dataHi=(c0^maskHi(mac))&0xfffff;
  const dataLo=(c1^maskLo(mac))&0xfffff;
  if(digest(dataHi,dataLo)!==mac)return null;
  const ver=(dataHi>>>18)&3;
  if(ver!==0)return null;
  const batch=(dataHi>>>8)&0x3ff;
  if(batch<1||batch>MAX_BATCH||(!allowInactive&&!ACTIVE_CAMPAIGNS.has(batch)))return null;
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

module.exports={ALPHA,MAX_BATCH,MAX_SALT,MAX_COINS,MAX_TICKETS,ACTIVE_CAMPAIGNS,PUBLIC_PROMOS,sha256Hex,encode,decode,generateBatch,normalize};
