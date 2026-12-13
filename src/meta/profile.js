'use strict';
// One JSON document per player. Loads through host.load, saves through host.save,
// at most once per `interval` ms unless flushed. Unknown versions start fresh.
// 2: the hand type is part of the save and the achievement ladders were re-laid (a save counts tiers
// reached, which meant other goals before); saves from before either start over.
const VERSION=2;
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
    try{host.save(JSON.parse(JSON.stringify(data)));}catch(_){/* Storage may be unavailable. */}
  }
  function touch(){
    dirty=true;
    if(now()-last>=interval)flush();
  }
  return {data,touch,flush,get dirty(){return dirty;},version:VERSION};
}
// Shared sanitizers for module normalizers.
const num=n=>Number.isFinite(n)?Math.max(0,n):0;
const int=n=>Math.floor(num(n));
const obj=o=>o&&typeof o==='object'&&!Array.isArray(o)?o:{};
function counters(o){
  const out={};
  for(const [k,v] of Object.entries(obj(o)))if(Number.isFinite(v))out[k]=v;
  return out;
}
module.exports={createProfile,VERSION,num,int,obj,counters};
