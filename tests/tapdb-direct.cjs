'use strict';
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const {createAnalytics}=require('../src/platform/analytics.js');
const {directFields:fields}=require('../tools/tap-events.cjs');
const {directSender}=require('../src/platform/tapdb-direct.js');
const loadDirect=async()=>opts=>directSender({...opts,fields});
const next=()=>new Promise(resolve=>setImmediate(resolve));
function session({tap={},ua='iPhone',fetch,storage,playtest=false,enabled=true}={}){
  const sent=[],timers=new Map();
  let clock=1797734000000;
  const win={tap,navigator:{userAgent:ua},crypto:webcrypto,AbortController,
    setTimeout(fn,ms){timers.set(fn,ms);return fn;},clearTimeout(fn){timers.delete(fn);},
    async fetch(url,opts){
      assert.equal(url,'https://e.tapdb.net/v2/event');
      const body=JSON.parse(decodeURIComponent(opts.body));
      sent.push({...body,opts});
      return fetch?fetch(opts):{status:200,text:async()=>'1\n'};
    }};
  const a=createAnalytics({win,tap,playtest,enabled,storage,version:'1.0.3',loadDirect,now:()=>clock});
  function step(){
    const [fn,ms]=timers.entries().next().value;
    timers.delete(fn);clock+=ms;fn();
  }
  function retry(){for(let i=0;i<5&&!a.status.direct&&timers.size;i++)step();}
  return {a,win,sent,step,retry};
}
module.exports=async function(){
  const raw=new Map(),storage={getItem:k=>raw.get(k),setItem:(k,v)=>raw.set(k,v)};
  const {a,sent,retry}=session({storage});
  a.event('game_cover',{screen:'new',returning:false,cover_ms:99,video:true,user_id:'private'});
  a.event('game_error',{source:'boot',err_msg:'raw text'});
  a.event('play_game',{duration:99});
  assert.equal(sent.length,0);
  retry();await next();
  assert.deepEqual(sent.map(e=>e.name),['game_day','game_cover','game_error']);
  assert.equal(a.status.direct,true);
  const {properties:p,opts,device_id}=sent[1];
  assert.equal(p.timestamp,1797734000000);
  assert.equal(p.channel,'taptap_h5_direct');assert.equal(p.os,'iOS');
  assert.equal(p.app_version,'1.0.3');assert.equal(p.cover_ms,99);assert.equal(p.returning,false);
  assert.ok(!('user_id' in p)&&!('err_msg' in sent[2].properties));
  assert.equal(new Set(sent.map(e=>e.properties.event_uuid)).size,3);
  assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
  assert.equal(opts.headers['Content-Type'],'text/plain;charset=UTF-8');
  assert.equal(opts.method,'POST');
  a.close();
  const b=session({storage,ua:'Android',fetch:async()=>({status:200,text:async()=>'0'})});
  b.a.event('load',{stage:'hydrate',ms:20});b.retry();await next();
  assert.equal(b.sent[0].device_id,device_id);
  assert.equal(b.sent[0].properties.os,'Android');assert.equal(b.a.status.last.stage,'direct');
  b.a.close();
  for(const cfg of [{ua:'Windows'},{playtest:true},{enabled:false},{tap:null},{tap:{getTapDBDataAnalysisManager:()=>({
    initialize({fail}){fail({errno:1001});},logEvent(){}})}}]){
    const s=session(cfg);s.a.event('game_cover');s.retry();await next();assert.equal(s.sent.length,0);s.a.close();
  }
  const c=session({storage,fetch:opts=>new Promise((_,reject)=>opts.signal.addEventListener('abort',reject))});
  for(let i=0;i<12;i++)c.a.event('load',{stage:'hydrate',ms:i});
  c.retry();await next();assert.equal(c.sent.length,3);
  c.a.setEnabled(false);await next();
  assert.equal(c.sent.length,3);assert(c.sent.every(x=>x.opts.signal.aborted));
  assert(!raw.get('poolside.tapdb.install.v1')&&!raw.get('poolside.analytics.v1'));
  assert.equal(c.a.status.direct,false);
  assert.equal(c.a.status.failures,0,'aborted requests do not revive diagnostics');
  c.a.setEnabled(true);c.retry();await next();
  assert.equal(c.sent.length,4);
  assert.equal(c.sent[3].name,'game_day');
  assert.notEqual(c.sent[3].device_id,device_id);
  c.a.close();
  const loading=session({storage});
  loading.retry();loading.a.setEnabled(false);await next();
  assert.equal(loading.sent.length,0);
  assert(!raw.get('poolside.tapdb.install.v1')&&!raw.get('poolside.analytics.v1'));
  loading.a.close();
  let late;
  const d=session({tap:{getTapDBDataAnalysisManager:()=>({
    initialize({success}){success();},
    logEvent({eventName,success,fail}){
      if(eventName==='game_day'){success();fail({errno:1003});}
      if(eventName==='game_cover'){late=fail;return;}
      if(eventName==='pool_start'){fail({errno:1003});fail({errno:1003});}
    }
  })}});
  d.a.event('game_cover');d.a.event('game_live');d.a.event('start');
  await next();d.a.setEnabled(false);d.a.setEnabled(true);late({errno:1003});await next();
  assert.deepEqual(d.sent.map(e=>e.name),['pool_start']);
  d.a.close();
  console.log('Verified mobile TapDB fallback, opt-out, consent epochs, registered fields, timestamps and host deduplication');
};
