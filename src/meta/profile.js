'use strict';
// One JSON document per player. Loads through host.load, saves through host.save,
// at most once per `interval` ms unless flushed. Unknown versions start fresh.
// 4: swims carry their own ledger and event, with a shared UTC+8 calendar for the club.
const VERSION=4;
const SWIM_SAVE_INTERVAL=15000;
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
  let dirty=false,failed=false,last=-Infinity,revision=0;
  function flush(){
    if(preview||!host.save){dirty=false;return true;}
    last=now();revision++;
    try{failed=host.save(host.serializes?data:clone(data))===false;}catch(_){failed=true;}
    dirty=failed;
    return !failed;
  }
  async function confirm(){
    const rev=revision;
    try{
      if(failed&&await host.confirmSave?.()&&rev===revision)failed=dirty=false;
    }catch(_){/* Keep the pending snapshot. */}
    return !failed;
  }
  function touch(){
    revision++;dirty=true;
    const t=now();
    if(t<last||t-last>=interval)flush();
  }
  return {data,touch,flush,confirm,get failed(){return failed;},get dirty(){return dirty;}};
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
module.exports={createProfile,VERSION,SWIM_SAVE_INTERVAL,storageKey,num,int,whole,obj,counters};
