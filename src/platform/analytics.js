'use strict';
// TapTap H5 TapDB analytics. Prefer the host; never replay an unacknowledged logEvent.
const {DAY,dayOf}=require('../meta/calendar.js');
const {loadScript}=require('./scripts.js');
const {isTapHost}=require('./environment.js');
const directUrl=typeof __TAPDB_URL__==='undefined'?null:__TAPDB_URL__;
const directLoader=directUrl?()=>loadScript(directUrl,'PoolTapDB'):null;
const RETRY_MS=[450,1600,5000];
const MAX_PENDING=64;
const ACTIVE_WINDOW_MS=20000;
const THRESHOLDS=[30,90,180,300,600,900,1800];
const INSTALL_KEY='poolside.tapdb.install.v1';
const ERROR_FIELDS={source:'string',reason:'string',venue:'string',stage:'string',fatal:'boolean',err_code:'number'};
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
function removeKey(store,key,remove,get,put){
  if(!store)return;
  try{
    store[remove](key);
    if(!store[get]?.(key))return;
  }catch(_){}
  // Some hosts lack removeStorageSync or silently ignore it.
  try{store[put](key,'');}catch(_){}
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
const hostCode=res=>Number(res?.errno??0);

function createAnalytics({tap,enabled=true,version='',channel='taptap_h5',playtest=false,storage,win,now=Date.now,seedFirstDay=null,loadDirect=directLoader,deferInit=false}={}){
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
  const savedAllowed=savedLS?.settings?.analytics!==false&&savedTap?.settings?.analytics!==false;
  let sessionStart=now();
  const initialDay=dayOf(sessionStart);
  let firstDay=validDay(persisted?.firstDay)?persisted.firstDay
    :validDay(seedFirstDay)?seedFirstDay
    :validDay(saved?.house?.firstDay)?saved.house.firstDay
    :Number.isFinite(saved?.openedAt)&&saved.openedAt>0?dayOf(saved.openedAt)
    :initialDay;
  let sessionIndex=(Number.isSafeInteger(persisted?.sessionIndex)&&persisted.sessionIndex>=0?persisted.sessionIndex:0)+1;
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

  let state='idle',manager=null,direct=null,launchChecked=false,consentEpoch=0;
  let lastActiveAt=-Infinity,engagedSec=0,nextThreshold=0;
  const pending=[];
  let attempts=0,timer,epoch=0,sequence=0;
  const diagnostics={failures:0,last:null};
  function failure(stage,err){
    diagnostics.failures++;
    diagnostics.last={stage,errno:hostCode(err)};
    if(diagnostics.failures<=3&&win?.tap)win.console?.warn?.('TapDB',stage,diagnostics.last.errno);
  }
  function ready(){
    state='ready';
    if(!allow){pending.length=0;return;}
    if(!launchChecked){launchChecked=true;checkDay('launch');}
    while(state==='ready'&&pending.length)send(pending.shift());
  }
  function fallback(rejected){
    if(!allow||playtest||!loadDirect||!win||!isTapHost(win)||state==='closed')return false;
    if(direct){if(rejected)direct.send(rejected);return true;}
    if(rejected&&pending.length<MAX_PENDING)pending.push(rejected);
    if(state==='loading')return true;
    win.clearTimeout?.(timer);
    const id=++epoch;
    state='loading';
    loadDirect().then(create=>{
      if(id!==epoch||!allow)return;
      direct=create({win,version,storage:st,installKey:INSTALL_KEY,limit:MAX_PENDING,channel,
        failure:(stage,err)=>{if(id===epoch)failure(stage,err);}});
      if(direct)ready();
      else {state='unavailable';pending.length=0;}
    }).catch(()=>{
      if(id===epoch){failure('direct_load',{});state='unavailable';pending.length=0;}
    });
    return true;
  }
  function retry(code){
    if(!allow||state==='closed'||state==='waiting')return;
    // A missing API can appear after first paint. Probe at 0, 450 and 2050 ms
    // before switching transport. A present but busy manager gets the full budget.
    if(code===1003&&attempts>=2&&fallback())return;
    const delay=RETRY_MS[attempts++];
    if(delay==null||!win?.setTimeout){
      if((code===1002||code===1003)&&fallback())return;
      state='unavailable';pending.length=0;return;
    }
    state='waiting';
    const id=epoch;
    timer=win.setTimeout(()=>{if(id===epoch&&state==='waiting'){state='idle';init();}},delay);
  }

  function cleanProps(name,props){
    const out={};
    if(props&&typeof props==='object'&&!Array.isArray(props)){
      for(const [k,v] of Object.entries(props)){
        if(k===RESERVED||!KEY_RE.test(k))continue;
        const t=typeof v;
        if(name==='game_error'){
          // String fields identify internal categories. No free-form text.
          if(ERROR_FIELDS[k]!==t||t==='string'&&v&&!KEY_RE.test(v))continue;
        }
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
    if(direct){direct.send(item);return;}
    const consent=consentEpoch;
    let settled=false;
    const fail=err=>{
      if(settled||!allow||state==='closed'||consent!==consentEpoch)return;
      settled=true;
      failure(item.eventName,err);
      const code=hostCode(err);
      if(code===1003||(code===1002&&(item.retried||direct||state==='loading'))){fallback(item);return;}
      if(code===1002&&pending.length<MAX_PENDING){
        pending.push({...item,retried:true});
        // A rejection may arrive synchronously during a flush or out of order.
        pending.sort((a,b)=>a.sequence-b.sequence);
        if(state==='ready')retry(code);
      }
    };
    const success=res=>{if(hostCode(res)!==0)fail(res);else settled=true;};
    try{
      manager.logEvent({eventName:item.eventName,properties:item.properties,success,fail})?.then?.(success,fail);
    }catch(err){fail(err);}
  }
  function event(name,properties={}){
    if(!allow||state==='unavailable'||state==='closed'||!name||typeof name!=='string')return;
    const w=wireName(name),item={eventName:w,properties:cleanProps(w,properties),timestamp:now(),sequence:sequence++};
    if(state==='ready')send(item);
    else if(pending.length<MAX_PENDING)pending.push(item);
    else if(CRITICAL.test(w)){const i=pending.findIndex(x=>!CRITICAL.test(x.eventName));if(i>=0){pending.splice(i,1);pending.push(item);}}
  }
  function checkDay(source='continuous'){
    if(allow&&source==='resume'&&state==='unavailable'&&win?.tap?.getTapDBDataAnalysisManager){
      state='idle';init();
    }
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
    if(dirty&&allow)persist();
  }
  function init(){
    if(!allow||state!=='idle')return;
    state='starting';
    const id=++epoch;
    let settled=false;
    const onSuccess=res=>{
      if(settled||id!==epoch||state!=='starting')return;
      if(hostCode(res)!==0){onFail(res);return;}
      win?.clearTimeout?.(timer);
      settled=true;ready();
    };
    const onFail=err=>{
      if(settled||id!==epoch||state!=='starting')return;
      settled=true;win?.clearTimeout?.(timer);
      failure('initialize',err);
      if(hostCode(err)===1001){state='unavailable';pending.length=0;}
      else retry(hostCode(err));
    };
    try{
      const host=win?.tap||tap;
      if(typeof host?.getTapDBDataAnalysisManager!=='function'){onFail({errno:1003});return;}
      manager=host.getTapDBDataAnalysisManager();
      if(!manager||typeof manager.initialize!=='function'||typeof manager.logEvent!=='function'){onFail({errno:1003});return;}
      const params={channel,success:onSuccess,fail:onFail};
      if(version)params.gameVersion=String(version);
      timer=win?.setTimeout?.(()=>onFail({}),4000);
      const ret=manager.initialize(params);
      if(ret&&typeof ret.then==='function')ret.then(onSuccess,onFail);
    }catch(err){onFail(err?.errno!=null?err:{errno:1003});}
  }
  function stop(){
    allow=false;epoch++;consentEpoch++;
    win?.clearTimeout?.(timer);
    pending.length=0;direct?.cancel();direct=manager=null;
    state='idle';
  }
  function setEnabled(next){
    if(state==='closed')return;
    if(!next){
      stop();
      attempts=sequence=engagedSec=nextThreshold=diagnostics.failures=0;
      lastActiveAt=-Infinity;diagnostics.last=null;
      sessionStart=firstDay=lastGameDay=null;sessionIndex=0;
      persistedOnce=launchChecked=dayOneSent=false;
      for(const key of playtest?[storeKey]:[storeKey,INSTALL_KEY]){
        removeKey(st,key,'removeItem','getItem','setItem');
        if(useTapStore)removeKey(tap,key,'removeStorageSync','getStorageSync','setStorageSync');
      }
      return;
    }
    allow=true;
    if(sessionStart===null){sessionStart=now();firstDay=dayOf(sessionStart);sessionIndex=1;}
    if(!persistedOnce)persist();
    if(state==='idle')init();
    else if(!launchChecked&&state==='ready'){
      launchChecked=true;
      checkDay('launch');
    }
  }
  function markActive(){
    if(allow)lastActiveAt=now();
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
    stop();state='closed';
  }
  if(!savedAllowed)setEnabled(false);
  else if(allow&&!deferInit)init();
  return {
    init,event,setEnabled,markActive,tick,checkDay,flush(){},close,
    get available(){return allow&&state!=='unavailable'&&state!=='closed';},
    get status(){return {state,attempts,direct:!!direct,...diagnostics};},
    get enabled(){return allow;},
    get engagedSeconds(){return Math.floor(engagedSec);},
    get sessionSeconds(){return !allow?0:Math.max(0,Math.floor((now()-sessionStart)/1000));}
  };
}
module.exports={createAnalytics,dateInt,ACTIVE_WINDOW_MS,THRESHOLDS,MAX_PENDING};
