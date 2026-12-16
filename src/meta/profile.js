'use strict';
// One JSON document per player. Loads through host.load, saves through host.save,
// at most once per `interval` ms unless flushed. Unknown versions start fresh.
// 4: swims carry their own ledger and event, with a shared UTC+8 calendar for the club.
const VERSION=4;
const storageKey=playtest=>playtest?'poolside.playtest.v1':'poolside.club.v1';
const clone=typeof structuredClone==='function'?structuredClone:x=>JSON.parse(JSON.stringify(x));
function createProfile(host,{preview=false,normalize=x=>x,interval=2000}={}){
  const now=()=>host.now?host.now():Date.now();
  let raw=null;
  if(!preview&&host.load){
    try{raw=host.load();}catch(_){raw=null;}
  }
  const data=normalize(raw&&typeof raw==='object'&&raw.v===VERSION?raw:{});
  data.v=VERSION;
  let dirty=false,last=-Infinity;
  function flush(){
    if(preview||!host.save){dirty=false;return;}
    dirty=false;last=now();
    try{host.save(host.serializes?data:clone(data));}catch(_){/* Storage may be unavailable. */}
  }
  function touch(){
    dirty=true;
    const t=now();
    if(t<last||t-last>=interval)flush();
  }
  return {data,touch,flush,get dirty(){return dirty;}};
}
// Shared sanitizers for module normalizers.
const MAX_NUM=Number.MAX_SAFE_INTEGER;
const num=n=>Number.isFinite(n)?Math.min(MAX_NUM,Math.max(0,n)):0;
const int=n=>Math.floor(num(n));
// A counted total in whole units: summed decimals must not fall just short of a goal.
const whole=n=>int(n+1e-7);
const obj=o=>o&&typeof o==='object'&&!Array.isArray(o)?o:{};
function counters(o){
  const out={};
  for(const [k,v] of Object.entries(obj(o)))if(Number.isFinite(v)&&v>=0&&v<=MAX_NUM)out[k]=v;
  return out;
}
module.exports={createProfile,VERSION,storageKey,num,int,whole,obj,counters};
