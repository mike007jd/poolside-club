'use strict';
// TapTap H5 TapDB analytics. Flat primitives only; no PII or custom network requests.
// Missing, blocked, PC H5 or failed analytics degrade silently and never hold up gameplay.
const {DAY,dayOf}=require('../meta/calendar.js');
const ignore=()=>{};
const MAX_PENDING=64;
const ACTIVE_WINDOW_MS=20000;
const THRESHOLDS=[30,90,180,300,600,900,1800];
const RESERVED='tapdb_taptap_id';
const KEY_RE=/^[a-z][a-z0-9_]{0,63}$/;
const CRITICAL=/^(?:game_(?:day|error|hide|start|cover|menu|live)|webgl_context_|ad_(?:finished|failed|skipped)|milestone)/;
const LEGACY=new Set([
  'load','wait','enter','start','leave','business','voyage','invited','share_panel',
  'board','rival','goal','checkin','island','letter','club','logbook','discover',
  'task_goal','style','nature','fitting','wish','gear'
]);

const validDay=n=>Number.isSafeInteger(n)&&Math.abs(n)<1e8;
function dateInt(day){
  const iso=new Date(day*DAY).toISOString().slice(0,10);
  return Number(iso.slice(0,4))*10000+Number(iso.slice(5,7))*100+Number(iso.slice(8,10));
}
function readJSON(storage,key){
  try{const raw=storage.getItem(key);return raw?JSON.parse(raw):null;}catch(_){return null;}
}
function writeJSON(storage,key,value){
  try{storage.setItem(key,JSON.stringify(value));}catch(_){}
}
function readTapJSON(tap,key){
  if(typeof tap?.getStorageSync!=='function')return null;
  try{
    const raw=tap.getStorageSync(key);
    if(!raw)return null;
    const parsed=typeof raw==='string'?JSON.parse(raw):raw;
    return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:null;
  }catch(_){return null;}
}
function writeTapJSON(tap,key,value){
  if(typeof tap?.setStorageSync!=='function')return;
  try{tap.setStorageSync(key,JSON.stringify(value));}catch(_){}
}
function mergePersisted(a,b){
  if(!a)return b||null;
  if(!b)return a;
  const firsts=[a.firstDay,b.firstDay].filter(validDay);
  const lastDays=[a.lastGameDay,b.lastGameDay].filter(validDay);
  const sessions=[a.sessionIndex,b.sessionIndex].filter(n=>Number.isSafeInteger(n)&&n>=0);
  return {
    firstDay:firsts.length?Math.min(...firsts):null,
    sessionIndex:sessions.length?Math.max(...sessions):0,
    lastGameDay:lastDays.length?Math.max(...lastDays):null,
    dayOneSent:!!a.dayOneSent||!!b.dayOneSent
  };
}
function safeStorage(win){
  try{return win?.localStorage||null;}catch(_){return null;}
}
const wireName=name=>LEGACY.has(name)?'pool_'+name:name;

function createAnalytics({tap,enabled=true,version='',channel='taptap_h5',playtest=false,storage,win,now=Date.now,seedFirstDay=null}={}){
  const useTapStore=storage===undefined&&tap;
  const st=storage!==undefined?storage:safeStorage(win);
  const clubKey=playtest?'poolside.playtest.v1':'poolside.club.v1';
  const storeKey=playtest?'poolside.playtest.analytics.v1':'poolside.analytics.v1';
  const savedLS=st?readJSON(st,clubKey):null;
  const savedTap=useTapStore?readTapJSON(tap,clubKey):null;
  const saved=savedLS?.v===4?savedLS:savedTap?.v===4?savedTap:(savedLS||savedTap);
  const persistedLS=st?readJSON(st,storeKey):null;
  const persistedTap=useTapStore?readTapJSON(tap,storeKey):null;
  const persisted=mergePersisted(persistedLS,persistedTap);
  const savedAllowed=saved?.settings?.analytics!==false;
  const sessionStart=now();
  const initialDay=dayOf(sessionStart);
  const firstDay=validDay(persisted?.firstDay)?persisted.firstDay
    :validDay(seedFirstDay)?seedFirstDay
    :validDay(saved?.house?.firstDay)?saved.house.firstDay
    :Number.isFinite(saved?.openedAt)&&saved.openedAt>0?dayOf(saved.openedAt)
    :initialDay;
  const sessionIndex=(Number.isSafeInteger(persisted?.sessionIndex)&&persisted.sessionIndex>=0?persisted.sessionIndex:0)+1;
  let lastGameDay=validDay(persisted?.lastGameDay)?persisted.lastGameDay:null;
  let dayOneSent=!!persisted?.dayOneSent;
  let allow=!!enabled&&savedAllowed;
  let persistedOnce=false;
  function persist(){
    persistedOnce=true;
    const payload={firstDay,sessionIndex,lastGameDay,dayOneSent};
    if(st)writeJSON(st,storeKey,payload);
    if(useTapStore)writeTapJSON(tap,storeKey,payload);
  }
  if(allow)persist();

  let state='idle',manager=null,launchChecked=false;
  let lastActiveAt=-Infinity,engagedSec=0,nextThreshold=0;
  const pending=[];

  function cleanProps(props){
    const out={};
    if(props&&typeof props==='object'&&!Array.isArray(props)){
      for(const [k,v] of Object.entries(props)){
        if(k===RESERVED||!KEY_RE.test(k))continue;
        const t=typeof v;
        if(t==='boolean')out[k]=v;
        else if(t==='string')out[k]=v.slice(0,256);
        else if(t==='number'&&Number.isFinite(v))out[k]=Object.is(v,-0)?0:v;
      }
    }
    const t=now();
    out.cohort_day=dateInt(firstDay);
    out.return_day=Math.max(0,dayOf(t)-firstDay);
    out.session_index=sessionIndex;
    out.seconds_in_session=Math.max(0,Math.floor((t-sessionStart)/1000));
    return out;
  }
  function send(item){
    try{manager.logEvent({...item,success:ignore,fail:ignore})?.catch?.(ignore);}catch(_){}
  }
  function event(name,properties={}){
    if(!allow||state==='unavailable'||state==='closed'||!name||typeof name!=='string')return;
    const w=wireName(name),item={eventName:w,properties:cleanProps(properties)};
    if(state==='ready')send(item);
    else if(pending.length<MAX_PENDING)pending.push(item);
    else if(CRITICAL.test(w)){const i=pending.findIndex(x=>!CRITICAL.test(x.eventName));if(i>=0){pending.splice(i,1);pending.push(item);}}
  }
  function checkDay(source='continuous'){
    if(!allow||state!=='ready')return;
    const today=dayOf(now());
    const returnDay=Math.max(0,today-firstDay);
    let dirty=false;
    if(lastGameDay==null||today>lastGameDay){
      lastGameDay=today;dirty=true;
      event('game_day',{source,is_first_day:returnDay===0});
    }
    if(returnDay===1&&!dayOneSent){
      dayOneSent=true;dirty=true;
      event('game_day_one',{source});
    }
    if(dirty)persist();
  }
  function init(){
    if(!allow||state!=='idle')return;
    if(typeof tap?.getTapDBDataAnalysisManager!=='function'){
      state='unavailable';pending.length=0;return;
    }
    state='starting';
    let settled=false;
    const onSuccess=()=>{
      if(settled||state!=='starting')return;
      settled=true;state='ready';
      if(!allow){pending.length=0;return;}
      if(!launchChecked){launchChecked=true;checkDay('launch');}
      for(const item of pending.splice(0))send(item);
    };
    const onFail=()=>{
      if(settled||state!=='starting')return;
      settled=true;state='unavailable';pending.length=0;
    };
    try{
      manager=tap.getTapDBDataAnalysisManager();
      if(!manager||typeof manager.initialize!=='function'||typeof manager.logEvent!=='function'){onFail();return;}
      const params={channel,success:onSuccess,fail:onFail};
      if(version)params.gameVersion=String(version);
      const ret=manager.initialize(params);
      if(ret&&typeof ret.then==='function')ret.then(onSuccess,onFail);
    }catch(_){onFail();}
  }
  function setEnabled(next){
    if(state==='closed')return;
    allow=!!next;
    if(!allow){pending.length=0;return;}
    if(!persistedOnce)persist();
    if(state==='idle')init();
    else if(!launchChecked&&state==='ready'){
      launchChecked=true;
      checkDay('launch');
    }
  }
  function markActive(){
    lastActiveAt=now();
  }
  function tick(dt,swimming){
    if(!allow||state==='unavailable'||state==='closed'||dt<=0||dt>1)return;
    if(now()-lastActiveAt>ACTIVE_WINDOW_MS)return;
    engagedSec+=dt;
    while(nextThreshold<THRESHOLDS.length&&engagedSec>=THRESHOLDS[nextThreshold]){
      const threshold_s=THRESHOLDS[nextThreshold++];
      event('game_engaged',{threshold_s,engaged_seconds:Math.floor(engagedSec),swimming:!!swimming});
    }
  }
  function close(){
    state='closed';allow=false;pending.length=0;
  }
  // A tap proves the offer was visible even before the transition timer fires.
  // Keep offer identity local so internal args never leave the client.
  function offers(root,suspended,getScreen=()=>''){
    let observer,timer;
    const seen=new Map();
    const buttons=()=>root.querySelectorAll('[data-layer]:not([inert]) [data-placement]:not(:disabled)');
    const key=(placement,arg='')=>placement+'|'+arg;
    const identity=button=>key(button.dataset.placement,button.dataset.arg);
    function retain(ids){
      for(const token of seen.keys())if(!ids.has(token))seen.delete(token);
    }
    function expose(placement,token){
      if(seen.has(token))return;
      seen.set(token,false);
      const screen=typeof getScreen==='function'?getScreen():'';
      event('ad_offer',screen?{placement,screen}:{placement});
    }
    function select(placement,arg){
      const token=key(placement,arg);
      if(!placement||!allow||state==='unavailable'||state==='closed'||suspended()||seen.get(token))return;
      expose(placement,token);
      seen.set(token,true);
    }
    function measure(){
      if(!allow||state==='unavailable'||state==='closed'||!root.isConnected||suspended())return;
      const current=new Map();
      for(const button of buttons()){
        const r=button.getBoundingClientRect();
        if(!r.width||!r.height||r.bottom>innerHeight||r.right>innerWidth||r.top<0||r.left<0)continue;
        if(button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))current.set(identity(button),button.dataset.placement);
      }
      retain(current);
      for(const [token,placement] of current)expose(placement,token);
    }
    const queue=()=>{clearTimeout(timer);timer=setTimeout(measure,350);};
    const changed=()=>{
      observer?.disconnect();
      const next=buttons();
      if(!next.length){clearTimeout(timer);seen.clear();return;}
      if(seen.size)retain(new Set(Array.from(next,identity)));
      if(observer)for(const el of next)observer.observe(el);
      queue();
    };
    try{observer=new IntersectionObserver(queue,{threshold:[.9,1]});}catch(_){/* Measure on panel changes. */}
    return Object.assign(changed,{select,dispose(){observer?.disconnect();clearTimeout(timer);}});
  }
  if(allow)init();
  return {
    init,event,setEnabled,markActive,tick,checkDay,flush:ignore,close,offers,
    get enabled(){return allow;},
    get engagedSeconds(){return Math.floor(engagedSec);},
    get sessionSeconds(){return Math.max(0,Math.floor((now()-sessionStart)/1000));}
  };
}
module.exports={createAnalytics,dateInt,ACTIVE_WINDOW_MS,THRESHOLDS,MAX_PENDING};
