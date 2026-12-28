'use strict';
const {storageKey,VERSION}=require('../meta/profile.js');
const {request,missing}=require('./native.js');
const {hash}=require('../meta/calendar.js');
const {validSave,hasHand,hasProgress,saveScore,compareScore,covers,canReplace,sameGame,continues,infoOf}=require('./save-safety.js');
const saveFileName=playtest=>(playtest?'poolside_playtest_v':'poolside_club_v')+VERSION+'.json';
const parse=value=>typeof value==='string'?JSON.parse(value):value;

function deviceStore(win,playtest,onError,diagnose=()=>{}){
  const key=storageKey(playtest),tap=win?.tap,path=tap?.env?.USER_DATA_PATH+'/'+saveFileName(playtest);
  const sources=[],locked=new Set(),unavailable=new Set(),issues=new Set(),copies=new Map();
  let fs,asyncFS=false,hydrated=false,mirror=null,analyticsDisabled=false;
  const file={id:'fs'},previousPath=path+'.previous';
  let damaged; // exact missing/truncated primary while the previous file is in use
  // Kept for good once a game has started beside an unread file: `sides` holds
  // every branch not being played. The fork is `open` until that file is read.
  // Each save carries that mark itself, since a separate one could fail alone.
  const forkKey=key+'.apart';
  let fork=null,forked=false;
  let blocked=false,restoreError='',uncertain=false,initial=null;
  function unavailableNow(s,stage,error){
    unavailable.add(s.id);s.error=error||Error(stage);note(s.id+'_'+stage,error);
  }
  let replaced=false,lastError=null,hadSave=false,current=null,currentRaw=null,warned=false,loaded=false;
  function note(stage,error){
    if(issues.has(stage))return;
    issues.add(stage);diagnose(stage,error);
  }
  function lock(id,stage){locked.add(id);note(id+'_'+stage);}
  function report(err){
    lastError=err;
    if(!warned){warned=true;win.console?.warn?.('[archive] storage write failed');}
    onError?.(err);
    return false;
  }
  function clearError(){lastError=null;warned=false;return true;}
  // Never substitute an older file for a read error, another schema or a newer game.
  function needsPrevious(raw){
    if(damaged!==undefined)return raw===damaged;
    if(loaded)return false;
    if(raw==null)return true;
    if(typeof raw!=='string')return false;
    try{JSON.parse(raw);return false;}catch{return true;}
  }
  function recover(raw,backup){
    if(backup==null)return raw;
    let data;
    try{data=parse(backup);}catch{}
    if(!validSave(data)){lock('fs','invalid');return raw;}
    damaged=raw;
    return backup;
  }
  function readSync(name){
    try{return fs.readFileSync(name,'utf8')??null;}
    catch(e){if(!missing(e))throw e;return null;}
  }
  function syncFile(){
    const raw=readSync(path);
    return needsPrevious(raw)?recover(raw,readSync(previousPath)):raw;
  }
  // Before replacing the only durable file keep its previous bytes. Never rewrite
  // the backup used for recovery. If another key already holds the new snapshot
  // and has been read back, it protects the write without extra file traffic.
  const needsCopy=raw=>file.previous!=null&&damaged===undefined&&
    !sources.some(s=>s!==file&&s.previous===raw&&!unavailable.has(s.id)&&!locked.has(s.id));
  function putFile(_,raw){
    if(damaged!==undefined&&readSync(path)!==damaged)throw Error('file changed');
    if(needsCopy(raw)){
      fs.writeFileSync(previousPath,file.previous,'utf8');
      if(readSync(previousPath)!==file.previous)throw Error('previous readback');
      if(readSync(path)!==file.rawPrevious)throw Error('file changed');
    }
    fs.writeFileSync(path,raw,'utf8');
  }
  try{
    const ls=win.localStorage;
    if(ls)sources.push({id:'ls',get:k=>ls.getItem(k),put:(k,v)=>ls.setItem(k,v),remove:k=>ls.removeItem(k)});
  }catch(e){unavailableNow({id:'ls'},'open',e);}
  if(tap?.getStorageSync&&tap.setStorageSync)sources.push({id:'tap',get:k=>tap.getStorageSync(k),
    put:(k,v)=>tap.setStorageSync(k,v),remove:k=>tap.removeStorageSync?.(k)});
  if(tap?.env?.USER_DATA_PATH&&tap.getFileSystemManager){
    try{fs=tap.getFileSystemManager();}catch(e){unavailableNow(file,'open',e);}
    if(fs?.readFileSync&&fs.writeFileSync){
      sources.push(Object.assign(file,{get:syncFile,put:putFile,remove:()=>fs.unlinkSync?.(path)}));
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
  function comparable(source,raw,expected){
    if(raw==null||source.id==='tap'&&raw==='')return null;
    if(typeof raw==='string'){
      if(raw===expected||raw===source.attempt||raw===source.prior||raw===initial)return raw;
      if(raw===source.previous||raw===source.rawPrevious)return source.previous;
    }
    const d=decode(source.id,raw);
    return locked.has(source.id)?undefined:encoded(d);
  }
  function readRaw(source,expected){
    try{
      const value=comparable(source,source.get(key),expected);
      if(value!==undefined)unavailable.delete(source.id);
      return value;
    }catch(e){unavailableNow(source,'read',e);return undefined;}
  }
  function read(source){
    try{
      const raw=source.get(key),d=decode(source.id,raw);
      if(locked.has(source.id))return undefined;
      if(!loaded)source.rawPrevious=d&&typeof raw==='string'?raw:encoded(d);
      unavailable.delete(source.id);
      return d;
    }catch(e){unavailableNow(source,'read',e);return undefined;}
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
  const stores=()=>sources.filter(s=>s.id!=='fs'&&!locked.has(s.id)&&!unavailable.has(s.id));
  const rowOf=data=>({data,at:Date.now(),checksum:hash(JSON.stringify(data))});
  // Write and read back a separate recovery key BEFORE replacing a divergent
  // mirror or restoring a selection. Never let a quota failure erase the original.
  function retain(data){
    if(!data)return true;
    const row=rowOf(data),{checksum}=row;
    let kept=false;
    for(const s of stores()){
      try{
        const rows=history(s);
        if(rows.some(r=>r?.checksum===checksum&&JSON.stringify(r.data)===JSON.stringify(data))){kept=true;continue;}
        s.put(historyKey,JSON.stringify([row,...rows].slice(0,6)));
        const copy=history(s)[0];
        if(copy?.checksum===checksum&&JSON.stringify(copy.data)===JSON.stringify(data))kept=true;
      }catch(_){note(s.id+'_history_write');}
    }
    return kept;
  }
  // A row that cannot be read stays in the record as it is, in `lost`. That is
  // null for a store that did not answer, whose record must not be replaced.
  function readFork(){
    let found=null;
    for(const s of sources){
      if(s.id==='fs')continue;
      s.lost=null;
      try{
        // As in load(): an empty answer can be a passing fault. Ask twice.
        const raw=s.get(forkKey)||s.get(forkKey),lost=[];
        if(raw){
          let rows;
          try{rows=parse(raw).sides;}catch(_){}
          found??={open:false,sides:[]};
          for(const row of Array.isArray(rows)?rows:[raw])try{
            remember(row);
            if(!found.sides.some(r=>r.checksum===row.checksum))found.sides.push(row);
          }catch(_){lost.push(row);note(s.id+'_fork_read');}
        }
        s.lost=lost;
      }catch(_){note(s.id+'_fork_read');}
    }
    return found;
  }
  function putFork(next){
    let kept=false;
    for(const s of stores())if(s.lost)try{
      const raw=JSON.stringify({sides:[...next.sides,...s.lost]});
      s.put(forkKey,raw);if(s.get(forkKey)===raw)kept=true;
    }catch(_){note(s.id+'_fork_write');}
    if(kept){fork=next;for(const row of next.sides)remember(row);}
    return kept;
  }
  // Drop the copies that the played save, or another row, already continues.
  const sidesOf=(played,rows)=>rows.filter((r,i)=>hasProgress(r.data)&&!continues(played,r.data)&&
    !rows.some((x,j)=>j!==i&&continues(x.data,r.data)&&(j<i||!continues(r.data,x.data))));
  const holds=data=>!!fork?.sides.some(r=>continues(r.data,data));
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
    // Progress beside an unread file says nothing about that file. Wait in full.
    const settled=s=>{const d=read(s);return hasProgress(d)&&!d.apart;};
    const limit=!readFork()&&sources.some(settled)?1200:4500;
    let timer;
    let result=await Promise.race([
      early?Promise.resolve(early.promise).catch(()=>null):request(fs,'readFile',{filePath:path,encoding:'utf8'},limit),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(null),limit);})
    ]);
    clearTimeout(timer);
    hydrated=true;
    let raw=early?result?.data:result?.data?.data;
    if(!result?.ok&&missing(result?.error||result?.data)){
      result=await request(fs,'readFile',{filePath:path,encoding:'utf8'},limit);
      raw=result.data?.data;
    }
    if(!result?.ok){
      const error=result?.error||result?.data;
      if(!missing(error)){unavailableNow(file,error?'read':'timeout',error);return false;}
      raw=null;
    }
    if(raw===undefined){lock('fs','read');return false;}
    if(needsPrevious(raw)){
      try{raw=recover(raw,await readBytes(previousPath));}
      catch(e){
        if(raw!==null)lock('fs','parse');
        else unavailableNow(file,'read',e);
        return false;
      }
    }
    if(raw===null){file.previous=null;return false;}
    if(typeof raw!=='string'){lock('fs','read');return false;}
    mirror=decode('fs',raw);
    if(mirror){file.previous=JSON.stringify(mirror);file.rawPrevious=raw;}
    return !!mirror;
  }

  let timer=null,pending=null,writing=null,stale=false;
  function stopStale(id){
    stale=true;lock(id,'changed');
    clearTimeout(timer);timer=null;pending=null;
    return false;
  }
  // previous is confirmed. An interrupted verification may have committed
  // attempt, or left previous in place. Never write through an unknown head.
  function confirmed(s,raw){
    if(s===file&&raw===s.attempt)damaged=undefined;
    if(s.previous!==raw){s.prior=s.previous;s.rawPrevious=raw;}
    s.previous=raw;s.attempt=undefined;s.error=null;unavailable.delete(s.id);
  }
  const encoded=d=>d===undefined?undefined:d===null?null:JSON.stringify(d);
  const knownOld=(s,raw)=>raw!=null&&raw!==s.previous&&(raw===s.prior||raw===initial);
  // First sight of a source that launch could not read: absent, the same, or a
  // file whose last write never landed, still on an earlier copy of this game.
  const catchesUp=(s,raw)=>s.previous===undefined&&(raw===null||raw===initial||raw===currentRaw||
    s.id==='fs'&&sameGame(current,parse(raw))&&yields(parse(raw)));
  function checkHead(s,raw){
    if(raw===undefined)return true; // unreadable, skip only this source
    if(raw===s.previous||raw===s.attempt){
      confirmed(s,raw);return true;
    }
    if(catchesUp(s,raw)){confirmed(s,raw);return true;}
    if(knownOld(s,raw)||raw===null){
      unavailableNow(s,'recheck');return true;
    }
    return stopStale(s.id);
  }
  // Check every synchronous backend before modifying the first one.
  function stillCurrent(){
    if(stale)return false;
    for(const s of sources){
      if(locked.has(s.id))continue;
      let raw=readRaw(s);
      if(raw===null||knownOld(s,raw))raw=readRaw(s);
      if(!checkHead(s,raw))return false;
    }
    return true;
  }
  function verify(s,raw,actual){
    if(raw===actual){confirmed(s,raw);return true;}
    unavailableNow(s,'verify');
    if(actual!=null&&actual!==s.previous&&!knownOld(s,actual))stopStale(s.id);
    return false;
  }
  function schedule(raw){
    if(stale||!asyncFS||!fs.writeFile||!hydrated||locked.has('fs'))return;
    pending=raw;
    timer??=setTimeout(flushMirror,400);
  }
  // A forked launch waited 4.5 s for this file and may have to switch it. For
  // everyone else a file slower than 3 s stays out until the next launch.
  async function readBytes(filePath){
    const r=await request(fs,'readFile',{filePath,encoding:'utf8'},fork?4500:3000);
    if(!r.ok&&missing(r.data))return null;
    if(!r.ok||typeof r.data?.data!=='string')throw r.data||Error('mirror read');
    return r.data.data;
  }
  async function readFile(expected){
    let raw;
    try{
      raw=await readBytes(path);
      if(needsPrevious(raw))raw=recover(raw,await readBytes(previousPath));
    }catch(e){unavailableNow(file,'read',e);return undefined;}
    return comparable(file,raw,expected);
  }
  // Cloud staging may outlive a local write. A failing read alone must not
  // suppress backup, but an independent file revision still vetoes it.
  async function checkBackupFile(){
    if(!asyncFS||!hydrated||locked.has('fs'))return true;
    const before=file.previous,head=await readFile();
    if(head==null||head===before||head===file.previous||head===file.attempt||
      knownOld(file,head)||catchesUp(file,head))return true;
    return stopStale('fs');
  }
  async function flushMirror(){
    clearTimeout(timer);timer=null;
    if(writing)return writing;
    if(!pending||locked.has('fs')||stale||uncertain)return false;
    writing=(async()=>{
      while(pending){
        let head=await readFile();
        if(head===null||knownOld(file,head))head=await readFile();
        if(!checkHead(file,head)||head===undefined||unavailable.has('fs')||!stillCurrent()){
          if(!syncOK)report(Error(stale?'storage changed':'mirror read'));
          return false;
        }
        if(damaged!==undefined||needsCopy(pending)){
          const old=file.previous,expected=damaged===undefined?file.rawPrevious:damaged;
          try{
            if(damaged===undefined){
              const copy=await request(fs,'writeFile',{filePath:previousPath,data:old,encoding:'utf8'},5000);
              if(!copy.ok||await readBytes(previousPath)!==old)throw copy.data||Error('previous readback');
            }
            if(await readBytes(path)!==expected||!stillCurrent())throw Error('file changed');
          }catch(e){
            unavailableNow(file,'write',e);
            if(!syncOK)report(e);
            return false;
          }
        }
        if(!pending||stale||uncertain)return false;
        const raw=pending;pending=null;file.attempt=raw;
        const r=await request(fs,'writeFile',{filePath:path,data:raw,encoding:'utf8'},5000);
        const mirrorOK=r.ok&&verify(file,raw,await readFile(raw));
        if(!mirrorOK){
          if(!r.ok)unavailableNow(file,r.data?'write':'write_timeout',r.data);
          if(!syncOK)report(file.error||Error('mirror write'));
          if(!pending&&!stale)pending=raw;
          return false;
        }
        mirror=parse(raw);
        if(!pending&&!stale)clearError();
      }
      return !stale;
    })();
    try{return await writing;}finally{writing=null;}
  }
  function write(s,raw){
    s.attempt=raw;
    try{s.put(key,raw);return verify(s,raw,readRaw(s,raw));}
    catch(err){unavailableNow(s,'write',err);return false;}
  }
  function openFork(){fork={open:true,sides:fork?.sides||[]};}
  const stamp=data=>JSON.stringify({...data,savedAt:Date.now(),apart:fork?.open||undefined});
  // Nothing else on the device holds progress. Play on the key-value copies and
  // leave the file out of this session: no writes, and no late read to reconcile.
  // The next launch that can read it compares both saves.
  function standApart(){
    const kv=sources.filter(s=>s.id!=='fs');
    if(!unavailable.has('fs')||!kv.length||locked.size||unavailable.size>1||hasProgress(current)&&!fork)return;
    sources.splice(0,sources.length,...kv);
    asyncFS=false;unavailable.delete('fs');
    openFork();
    putFork(fork);
  }
  // Saves that parted while the file was unread are branches of a known fork,
  // not a conflict. Once both are kept the played one may go everywhere.
  function settleFork(choices,played){
    if(!fork)return;
    // Confirmed only by its contents or its absence, not by a missing interface.
    const unread=(sources.find(s=>s.id==='fs')||file).previous===undefined;
    if(unread)openFork();
    // Another game met at any time joins the record, or its store would stay locked.
    const met=choices.filter(d=>fork.open||!sameGame(d,current)).map(rowOf),sides=sidesOf(current,[...fork.sides,...met]);
    const found=sides.some(r=>!fork.sides.includes(r));
    if(found&&!retain(current))return;
    if(fork.open===unread&&!found&&sides.length===fork.sides.length)return;
    if(putFork({open:unread,sides}))forked=sides.length>0&&(found||!played.some(d=>sameGame(d,current)));
  }
  // The other branch can always come back, since this one is kept beside it.
  // Whichever is being played, no copy may replace a later one of its own game.
  function canRestore(data,base=current){
    const latest=sidesOf(null,[{data:base},...fork?.sides||[]]).filter(r=>sameGame(r.data,data));
    return latest.length?latest.some(r=>continues(data,r.data)):!base||!!fork||canReplace(data,base);
  }
  // On a forked device another game gives way only once it is on record.
  const yields=old=>!hasProgress(old)||
    retain(old)&&(holds(old)||(!fork||sameGame(current,old))&&canReplace(current,old));
  function load(){
    const choices=[],played=[];
    fork=readFork();
    for(const s of sources){
      if(s.id!=='fs')try{history(s);}catch(_){note(s.id+'_history_read');}
      // Some bridges transiently report a missing key. Confirm before healing.
      let d=read(s);
      if(d==null&&!locked.has(s.id))d=read(s);
      s.previous=encoded(d);
      if(d)choices.push(d);
      if(d&&s.id!=='fs')played.push(d);
    }
    if(played.some(d=>d.apart))openFork();
    if(mirror)choices.push(mirror);
    if(win.poolRecoveredSave){
      const d=decode('recovered',win.poolRecoveredSave);
      if(d)choices.push(d);
      delete win.poolRecoveredSave;
    }
    // Capture opt-outs before healing less advanced copies from the chosen save.
    analyticsDisabled=choices.some(d=>d.settings.analytics===false);
    choices.sort((a,b)=>compareScore(saveScore(b),saveScore(a)));
    // A pick always reaches every key-value store, but not an unread file. The
    // score of a branch left there must not undo that pick.
    // Nor may a store that was away during it, once the picked game went on.
    const moved=played.some(d=>hasProgress(d)&&!holds(d));
    const live=choices.filter(d=>hasProgress(d)&&(!moved&&played.includes(d)||!holds(d))),from=live.length?live:choices;
    current=from.find(d=>from.every(other=>canReplace(d,other)))||from[0]||null;loaded=true;hadSave=hasHand(current);
    initial=currentRaw=encoded(current);
    standApart();
    blocked=!hasProgress(current)&&(locked.size>0||unavailable.size>0);
    if(blocked||!current)return current||{};
    const raw=initial;
    if(!stillCurrent()){blocked=true;return current;}
    syncOK=sources.some(s=>s.previous===raw);
    settleFork(choices,played);
    for(const s of sources){
      if(stale||locked.has(s.id)||s.previous===raw)continue;
      const old=parse(s.previous);
      if(old&&!yields(old)){lock(s.id,'diverged');continue;}
      if(!unavailable.has(s.id)&&write(s,raw))syncOK=true;
    }
    if(mirror&&JSON.stringify(mirror)!==raw&&!yields(mirror))lock('fs','diverged');
    if(!mirror||JSON.stringify(mirror)!==raw)schedule(raw);
    return current;
  }
  let syncOK=false;
  function save(data){
    if(replaced||uncertain)return false;
    if(!loaded)load();
    if(blocked)return report(Error('unverified load'));
    if(!validSave(data)||current&&!covers(data,current)){note('local_regression');return report(Error('invalid save'));}
    const raw=stamp(data);
    if(!stillCurrent())return report(Error('storage changed'));
    syncOK=false;
    for(const s of sources){
      if(stale||locked.has(s.id)||unavailable.has(s.id))continue;
      if(write(s,raw))syncOK=true;
    }
    schedule(raw);
    if(stale)return report(Error('storage changed'));
    // Keep the in-memory head for backup and retries even when all writes fail.
    currentRaw=raw;current=parse(raw);
    if(syncOK)return clearError();
    if(!pending)return report(sources.find(s=>s.error)?.error||Error('storage unavailable'));
    lastError=Error('mirror pending');
    return false;
  }
  // A healthy peer confirmed the save. Repair lagging mirrors separately
  // without advancing savedAt or replaying any game actions.
  function retryPeers(){
    if(!current||blocked||stale||uncertain||replaced||lastError)return;
    const raw=currentRaw||JSON.stringify(current);
    const behind=s=>!locked.has(s.id)&&(s.previous!==raw||unavailable.has(s.id));
    const repairFile=asyncFS&&fs.writeFile&&!writing&&!timer&&behind(file);
    if(!repairFile&&!sources.some(behind))return;
    if(!stillCurrent())return;
    for(const s of sources){
      if(!stale&&behind(s)&&!unavailable.has(s.id))write(s,raw);
    }
    if(repairFile)schedule(raw);
  }
  function restoreFailure(message){
    restoreError=message;return false;
  }
  function restoreWriteError(err){
    return err?.name==='QuotaExceededError'?'本机存储额度不足，请清理后重试':
      '本机读写或回读核验失败，请重试';
  }
  function restart(data){
    restoreError='';
    if(replaced||uncertain)return restoreFailure('请重新打开游戏核对进度');
    if(!loaded)load();
    if(!hasProgress(data)||!canRestore(data)||!stillCurrent())
      return restoreFailure('进度或权益已变化，请重新核对');
    if(blocked||locked.size||[...unavailable].some(id=>id!=='fs'||!asyncFS)||
      asyncFS&&(!hydrated||!fs.writeFile||file.previous===undefined))
      return restoreFailure('部分本机存档未能核实，请重新读取');
    const fresh=!hasProgress(current);
    if(current&&!retain(current)&&!fresh||
      fork&&!fresh&&!putFork({...fork,sides:sidesOf(null,[...fork.sides,rowOf(current)])})){
      note('restore_copy');return restoreFailure('未能保留本机副本，已取消恢复');
    }
    const raw=stamp(data),changed=[],full=new Map();
    replaced=true;
    const rollback=()=>{
      for(const [s,prior] of changed){
        try{
          const actual=readRaw(s,raw);
          if(actual===raw){
            if(prior)s.put(key,prior);else s.remove(key);
            if(readRaw(s,prior)!==prior)throw Error('rollback');
          }else if(actual!==prior)throw Error('unknown head');
          confirmed(s,prior);
        }catch(_){uncertain=true;lock(s.id,'rollback');}
      }
      replaced=false;
      if(uncertain)restoreError='恢复结果未能核实，请重新打开游戏核对进度';
      return false;
    };
    for(const s of sources){
      changed.push([s,s.previous]);
      if(!write(s,raw)){
        // A fresh device can recover through another verified store. Skip only
        // a quota-limited key whose empty (or unplayed) contents stayed unchanged.
        if(s.id!=='fs'&&fresh&&s.error?.name==='QuotaExceededError'&&
          readRaw(s)===s.previous&&!locked.has(s.id)){
          full.set(s,s.previous);changed.pop();s.attempt=undefined;
          continue;
        }
        note('restore_write');restoreError=restoreWriteError(s.error);return rollback();
      }
    }
    function reload(){
      if(!changed.length&&file.previous!==raw)return restoreFailure('本机存储额度不足，请清理后重试');
      if(!stillCurrent()||sources.some(s=>unavailable.has(s.id)||locked.has(s.id)||
        s.previous!==(full.has(s)?full.get(s):raw)))
        return restoreFailure('本机存档已变化，请重新核对');
      try{win.location.reload();return true;}
      catch(_){note('reload');return restoreFailure('重新打开失败，请重试');}
    }
    if(!asyncFS)return reload()||rollback();
    schedule(raw);
    return flushMirror().then(async ok=>{
      if(ok&&file.previous===raw&&reload())return true;
      note('restore_mirror');pending=null;
      restoreError||=restoreWriteError(file.error);
      const actual=await readFile();
      if(actual===raw){
        confirmed(file,raw);
        if(current){
          schedule(currentRaw||JSON.stringify(current));
          if(!await flushMirror())uncertain=true;
        }else if((await request(fs,'unlink',{filePath:path})).ok&&await readFile()===null){
          confirmed(file,null);mirror=null;
        }else uncertain=true;
      }else if(actual===undefined||actual!==file.previous||issues.has('fs_write_timeout'))uncertain=true;
      return rollback();
    });
  }
  return {hydrate,load,save,retryPeers,restart,canRestore,flushMirror,localCopies,localData,checkBackup:stillCurrent,checkBackupFile,
    get analyticsDisabled(){return analyticsDisabled;},
    get unsafe(){return blocked||replaced||uncertain||locked.size>0||unavailable.size>0||!!lastError||asyncFS&&!hydrated;},
    get blocked(){return blocked;},get forked(){return forked;},get restoreError(){return restoreError;},
    get canPreviewOffline(){
      return blocked&&!current&&!locked.size&&!unavailable.has('ls')&&unavailable.size>0&&
        sources.some(s=>s.id==='ls'&&s.previous===null);
    },
    get backupBlocked(){return !loaded||blocked||stale||replaced||uncertain||locked.size>0||asyncFS&&!hydrated;},
    get current(){return current;},get hadSave(){return hadSave;},
    get ok(){return !lastError;},get lastError(){return lastError;},get storageLost(){return !!lastError;},
    close(){clearTimeout(timer);}
  };
}
module.exports={deviceStore,saveFileName};
