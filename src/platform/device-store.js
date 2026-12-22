'use strict';
const {storageKey,VERSION}=require('../meta/profile.js');
const {request}=require('./native.js');
const {hash}=require('../meta/calendar.js');
const {validSave,hasHand,hasProgress,saveScore,compareScore,covers,canReplace,infoOf}=require('./save-safety.js');
const saveFileName=playtest=>(playtest?'poolside_playtest_v':'poolside_club_v')+VERSION+'.json';
const missing=e=>Number(e?.errno)===1300002||/ENOENT|no such file/i.test(e?.errMsg||e?.message||'');
const parse=value=>typeof value==='string'?JSON.parse(value):value;

function deviceStore(win,playtest,onError,diagnose=()=>{}){
  const key=storageKey(playtest),tap=win?.tap,path=tap?.env?.USER_DATA_PATH+'/'+saveFileName(playtest);
  const sources=[],locked=new Set(),issues=new Set(),copies=new Map();
  let fs,asyncFS=false,hydrated=false,mirror=null,mirrorOK=false;
  let replaced=false,lastError=null,hadSave=false,current=null,warned=false,loaded=false;
  function note(stage){
    if(issues.has(stage))return;
    issues.add(stage);diagnose(stage);
  }
  function lock(id,stage){locked.add(id);note(id+'_'+stage);}
  function report(err){
    lastError=err;
    if(!warned){warned=true;win.console?.warn?.('[archive] storage write failed');}
    onError?.(err);
    return false;
  }
  function clearError(){lastError=null;warned=false;return true;}
  try{
    const ls=win.localStorage;
    if(ls)sources.push({id:'ls',get:k=>ls.getItem(k),put:(k,v)=>ls.setItem(k,v),remove:k=>ls.removeItem(k)});
  }catch(_){lock('ls','open');}
  if(tap?.getStorageSync&&tap.setStorageSync)sources.push({id:'tap',get:k=>tap.getStorageSync(k),
    put:(k,v)=>tap.setStorageSync(k,v),remove:k=>tap.removeStorageSync?.(k)});
  if(tap?.env?.USER_DATA_PATH&&tap.getFileSystemManager){
    try{fs=tap.getFileSystemManager();}catch(_){lock('fs','open');}
    if(fs?.readFileSync&&fs.writeFileSync){
      sources.push({id:'fs',get:()=>{try{return fs.readFileSync(path,'utf8');}catch(e){if(!missing(e))throw e;return null;}},
        put:(_,v)=>fs.writeFileSync(path,v,'utf8'),remove:()=>fs.unlinkSync?.(path)});
    }else if(fs?.readFile)asyncFS=true;
    else if(fs?.writeFile||fs?.writeFileSync)lock('fs','unreadable');
  }
  function decode(id,raw){
    if(raw==null||id==='tap'&&raw==='')return null;
    let d;
    try{d=parse(raw);}catch(_){lock(id,'parse');return null;}
    if(!validSave(d)){lock(id,d?.v>VERSION?'future':'invalid');return null;}
    return d;
  }
  function read(source){
    try{return decode(source.id,source.get(key));}
    catch(_){lock(source.id,'read');return null;}
  }
  const historyKey=key+'.recovery';
  function remember(row){
    const {data,at,checksum}=row||{};
    if(!validSave(data)||hash(JSON.stringify(data))!==checksum)throw Error('history');
    copies.set(checksum,{data,at,checksum});
  }
  function history(s){
    const raw=s.get(historyKey);
    if(raw==null||raw==='')return [];
    const rows=parse(raw);
    if(!Array.isArray(rows))throw Error('history');
    for(const row of rows){
      try{remember(row);}catch(_){note(s.id+'_history_invalid');}
    }
    return rows;
  }
  // Write and read back a separate recovery key BEFORE replacing a divergent
  // mirror or restoring a selection. Never let a quota failure erase the original.
  function retain(data){
    if(!data)return true;
    const checksum=hash(JSON.stringify(data));
    const row={data,at:Date.now(),checksum};
    let kept=false;
    for(const s of sources){
      if(s.id==='fs'||locked.has(s.id))continue;
      try{
        const rows=history(s);
        if(rows.some(r=>r?.checksum===checksum&&JSON.stringify(r.data)===JSON.stringify(data))){kept=true;continue;}
        s.put(historyKey,JSON.stringify([row,...rows].slice(0,6)));
        if(history(s)[0]?.checksum===checksum)kept=true;
      }catch(_){note(s.id+'_history_write');}
    }
    return kept;
  }
  function localCopies(){
    return [...copies.values()].filter(r=>hasProgress(r.data)).map(r=>({
      ...infoOf(r.data),at:r.data.savedAt||r.at,seconds:r.data.stats.all.seconds||0,
      local:true,fileId:String(r.checksum),active:!!r.data.active
    }));
  }
  function localData(entry){
    const row=copies.get(Number(entry?.fileId));
    if(!row||hash(JSON.stringify(row.data))!==row.checksum)return null;
    return JSON.parse(JSON.stringify(row.data));
  }
  async function hydrate(){
    if(!asyncFS||hydrated)return false;
    const early=win.poolMirrorRead;
    delete win.poolMirrorRead;
    const limit=sources.some(s=>hasProgress(read(s)))?1200:4500;
    let timer;
    const result=await Promise.race([
      early?Promise.resolve(early.promise).catch(()=>null):request(fs,'readFile',{filePath:path,encoding:'utf8'},limit),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(null),limit);})
    ]);
    clearTimeout(timer);
    hydrated=true;
    if(!result?.ok){
      if(!missing(result?.error||result?.data))lock('fs',result?.error||result?.data?'read':'timeout');
      return false;
    }
    const raw=early?result.data:result.data?.data;
    if(typeof raw!=='string'){lock('fs','read');return false;}
    mirror=decode('fs',raw);
    return !!mirror;
  }

  let timer=null,pending=null,writing=null,stale=false;
  function stopStale(id){
    stale=true;lock(id,'changed');
    clearTimeout(timer);timer=null;pending=null;
    return false;
  }
  // Check every synchronous backend before modifying the first one.
  function stillCurrent(){
    if(stale)return false;
    for(const s of sources){
      if(locked.has(s.id))continue;
      const old=read(s);
      if(old&&JSON.stringify(old)!==s.previous)return stopStale(s.id);
    }
    return true;
  }
  function schedule(raw){
    if(stale||!asyncFS||!fs.writeFile||!hydrated||locked.has('fs'))return;
    pending=raw;
    timer??=setTimeout(flushMirror,400);
  }
  async function flushMirror(){
    clearTimeout(timer);timer=null;
    if(writing)return writing;
    if(!pending||locked.has('fs'))return mirrorOK;
    writing=(async()=>{
      while(pending){
        const check=await request(fs,'readFile',{filePath:path,encoding:'utf8'},3000);
        if(!check.ok&&!missing(check.data)){
          lock('fs','recheck');pending=null;
          if(!syncOK)report(Error('mirror read'));
          return false;
        }
        if(check.ok&&typeof check.data?.data!=='string')return stopStale('fs');
        if(check.ok&&(!mirror||check.data.data!==JSON.stringify(mirror))){
          const found=decode('fs',check.data.data);
          if(!found||JSON.stringify(found)!==JSON.stringify(mirror))return stopStale('fs');
        }
        if(!stillCurrent())return false;
        const raw=pending;pending=null;
        const r=await request(fs,'writeFile',{filePath:path,data:raw,encoding:'utf8'},5000);
        mirrorOK=r.ok;
        if(!r.ok){
          if(!r.data)lock('fs','write_timeout');
          note('fs_write');
          if(!syncOK)report(Error('mirror write'));
          if(!pending)pending=raw;
          return false;
        }
        mirror=parse(raw);clearError();
      }
      return true;
    })();
    try{return await writing;}finally{writing=null;}
  }
  function write(s,raw){
    try{s.put(key,raw);s.previous=raw;return true;}
    catch(err){s.error=err;note(s.id+'_write');return false;}
  }
  function load(){
    const choices=[];
    for(const s of sources){
      if(s.id!=='fs')try{history(s);}catch(_){note(s.id+'_history_read');}
      const d=read(s);
      s.previous=d?JSON.stringify(d):null;
      if(d)choices.push(d);
    }
    if(mirror)choices.push(mirror);
    if(win.poolRecoveredSave){
      const d=decode('recovered',win.poolRecoveredSave);
      if(d)choices.push(d);
      delete win.poolRecoveredSave;
    }
    choices.sort((a,b)=>compareScore(saveScore(b),saveScore(a)));
    current=choices[0]||null;loaded=true;hadSave=hasHand(current);
    if(!current)return {};
    const raw=JSON.stringify(current);
    for(const s of sources){
      if(locked.has(s.id)||s.previous===raw)continue;
      const old=parse(s.previous);
      if(old&&hasProgress(old)&&(!retain(old)||!canReplace(current,old))){lock(s.id,'diverged');continue;}
      write(s,raw);
    }
    if(mirror&&JSON.stringify(mirror)!==raw&&hasProgress(mirror)&&(!retain(mirror)||!canReplace(current,mirror)))lock('fs','diverged');
    if(!mirror||JSON.stringify(mirror)!==raw)schedule(raw);
    return current;
  }
  let syncOK=false;
  function save(data){
    if(replaced)return false;
    if(!loaded)load();
    if(!validSave(data)||current&&!covers(data,current)){note('local_regression');return report(Error('invalid save'));}
    const raw=JSON.stringify({...data,savedAt:Date.now()});
    if(!stillCurrent())return report(Error('storage changed'));
    syncOK=false;
    for(const s of sources){
      if(locked.has(s.id))continue;
      if(write(s,raw))syncOK=true;
    }
    schedule(raw);
    if(!syncOK&&!pending)return report(sources.find(s=>s.error)?.error||Error('storage unavailable'));
    current=parse(raw);
    return clearError();
  }
  function restart(data){
    if(replaced)return false;
    if(!loaded)load();
    if(!hasProgress(data)||current&&!canReplace(data,current))return false;
    if(!stillCurrent())return false;
    if(current&&!retain(current)){note('restore_copy');return false;}
    const previous=current,oldMirror=mirror,raw=JSON.stringify({...data,savedAt:Date.now()});
    const changed=[];
    for(const s of sources){
      if(locked.has(s.id))continue;
      changed.push([s,s.previous]);
    }
    replaced=true;
    const rollback=()=>{
      for(const [s,prior] of changed){
        try{
          if(s.previous!==raw||JSON.stringify(read(s))!==raw)continue;
          if(prior)s.put(key,prior);else s.remove(key);
          s.previous=prior;
        }catch(_){lock(s.id,'rollback');}
      }
      current=previous;replaced=false;
      return false;
    };
    for(const [s] of changed){
      if(!write(s,raw)||JSON.stringify(read(s))!==raw){note('restore_write');return rollback();}
    }
    function reload(){
      try{win.location.reload();return true;}catch(_){note('reload');return false;}
    }
    if(!asyncFS||!fs.writeFile||locked.has('fs')||!hydrated)return changed.length&&reload()||rollback();
    schedule(raw);
    return flushMirror().then(async ok=>{
      if(ok){
        const r=await request(fs,'readFile',{filePath:path,encoding:'utf8'});
        if(r.ok&&r.data?.data===raw&&reload())return true;
      }
      note('restore_mirror');
      pending=null;
      if(!locked.has('fs')&&(oldMirror||previous)){
        schedule(JSON.stringify(previous||oldMirror));await flushMirror();
      }
      return rollback();
    });
  }
  return {hydrate,load,save,restart,flushMirror,localCopies,localData,
    get unsafe(){return replaced||locked.size>0||!!lastError||asyncFS&&!hydrated;},
    get current(){return current;},get hadSave(){return hadSave;},
    get ok(){return !lastError;},get lastError(){return lastError;},get storageLost(){return !!lastError;},
    close(){clearTimeout(timer);}
  };
}
module.exports={deviceStore,saveFileName};
