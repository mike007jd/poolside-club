'use strict';
const {storageKey,VERSION}=require('../meta/profile.js');
const {hash}=require('../meta/calendar.js');
const {request}=require('./native.js');
const {canArchive}=require('./environment.js');
const NAME='poolside_club_v'+VERSION;
const SIZE_LIMIT=1024*1024;
const saveFileName=playtest=>(playtest?'poolside_playtest_v':'poolside_club_v')+VERSION+'.json';

function parseSave(raw){
  if(raw&&typeof raw==='object'&&!Array.isArray(raw))return raw;
  if(typeof raw!=='string'||!raw)return null;
  try{
    const parsed=JSON.parse(raw);
    return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:null;
  }catch(_){return null;}
}
function saveScore(d){
  if(!d||typeof d!=='object')return [0,0,0,0,0,0,0,0,0];
  return [
    d.v===VERSION?1:0,
    d.hand==='male'||d.hand==='female'?1:0,
    Math.floor(Number(d.level?.xp)||0),
    Math.floor(Number(d.stats?.all?.meters)||0),
    Math.floor(Number(d.stats?.all?.visits)||0),
    Math.floor(Number(d.stats?.all?.seconds)||0),
    d.shop?.owned&&typeof d.shop.owned==='object'?Object.keys(d.shop.owned).length:0,
    Math.floor(Number(d.coins)||0),
    Number(d.day)||0
  ];
}
function compareScore(a,b){
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]-b[i];
  return 0;
}
const STARTERS=new Set(['deep_weave','nail_nude']);
function hasProgress(d){
  return !!d&&d.v===VERSION&&(d.hand==='male'||d.hand==='female')&&
    ((Number(d.level?.xp)||0)>0||(Number(d.stats?.all?.meters)||0)>=1||
     (Number(d.stats?.all?.visits)||0)>0||
     (d.shop?.owned&&typeof d.shop.owned==='object'&&Object.keys(d.shop.owned).some(k=>!STARTERS.has(k))));
}
function isRemoteNewer(localInfo,remote){
  return !!remote&&(localInfo.level<remote.level||localInfo.metres<remote.metres);
}

const MIRROR_SETTLE_MS=400;
const MIRROR_WRITE_MS=5000;
const MIRROR_BOOT_MS=1000;
const MIRROR_RECOVER_MS=4000;
const AUTO_GAP_MS=65000;
const CLOUD_SETTLE_MS=4000;
const PULLED_KEY='poolside.pulled';

function deviceStore(win,playtest,onError){
  const key=storageKey(playtest);
  const tap=win?.tap;
  const hasLS=()=>!!win?.localStorage;
  const hasTap=()=>typeof tap?.getStorageSync==='function'&&typeof tap?.setStorageSync==='function';
  let fs=null,fsChecked=false,fsPath='',hasSyncFS=false,hasAsyncFS=false,hasReadAsync=false;
  function getFS(){
    if(fsChecked)return fs;
    fsChecked=true;
    if(tap?.env?.USER_DATA_PATH&&typeof tap.getFileSystemManager==='function'){
      try{
        const mgr=tap.getFileSystemManager();
        if(mgr){
          hasSyncFS=typeof mgr.writeFileSync==='function';
          hasAsyncFS=typeof mgr.writeFile==='function'&&!hasSyncFS;
          hasReadAsync=typeof mgr.readFile==='function';
          if(hasSyncFS||hasAsyncFS||hasReadAsync){
            fs=mgr;
            fsPath=tap.env.USER_DATA_PATH+'/'+saveFileName(playtest);
          }
        }
      }catch(_){fs=null;hasSyncFS=false;hasAsyncFS=false;hasReadAsync=false;}
    }
    return fs;
  }
  getFS();

  function readTapRaw(){
    if(!hasTap())return {exists:false,value:null};
    try{
      const v=tap.getStorageSync(key);
      if(v===undefined||v===null||v==='')return {exists:false,value:null};
      return {exists:true,value:v};
    }catch(_){return {exists:false,value:null};}
  }
  function readFsSyncRaw(){
    const mgr=getFS();
    if(!mgr||typeof mgr.readFileSync!=='function')return {exists:false,value:null};
    try{
      const v=mgr.readFileSync(fsPath,'utf8');
      if(typeof v!=='string'||!v)return {exists:false,value:null};
      return {exists:true,value:v};
    }catch(_){return {exists:false,value:null};}
  }
  function writeLS(raw){
    if(!hasLS())return {ok:false,err:null,tried:false};
    try{win.localStorage.setItem(key,raw);return {ok:true,err:null,tried:true};}
    catch(err){return {ok:false,err,tried:true};}
  }
  function writeTap(raw){
    if(!hasTap())return {ok:false,err:null,tried:false};
    try{tap.setStorageSync(key,raw);return {ok:true,err:null,tried:true};}
    catch(err){return {ok:false,err,tried:true};}
  }
  function writeSyncFS(raw){
    const mgr=getFS();
    if(!mgr||!hasSyncFS)return {ok:false,err:null,tried:false};
    try{mgr.writeFileSync(fsPath,raw,'utf8');return {ok:true,err:null,tried:true};}
    catch(err){return {ok:false,err,tried:true};}
  }

  let replaced=false,lastError=null,warned=false,hadSave=false;
  let hydratedData=null,mirrorWriteAllowed=!hasAsyncFS||!hasReadAsync;
  let lsOk=false,tapOk=false,mirrorOk=false,mirrorFailed=false,writeAttemptFailed=false;
  let mirrorTimer=null,writing=false,again=false,pendingRaw=null;
  const waiters=[];

  function report(err){
    lastError=err;
    if(!warned){
      warned=true;
      try{(win?.console||console).warn('[archive] storage write failed',err);}catch(_){}
    }
    if(typeof onError==='function')try{onError(err);}catch(_){}
  }
  function settleWaiters(ok){
    if(!writing)for(const fn of waiters.splice(0))fn(ok);
  }
  function runAsyncWrite(){
    if(mirrorTimer){clearTimeout(mirrorTimer);mirrorTimer=null;}
    const mgr=getFS();
    if(!hasAsyncFS||!mgr||!mirrorWriteAllowed||pendingRaw==null){
      settleWaiters(false);return;
    }
    if(writing){again=true;return;}
    const rawToWrite=pendingRaw;
    writing=true;again=false;mirrorFailed=false;
    let settled=false;
    const done=ok=>{
      if(settled)return;
      settled=true;
      clearTimeout(late);
      writing=false;
      mirrorOk=ok;
      mirrorFailed=!ok;
      if(ok){
        writeAttemptFailed=false;lastError=null;warned=false;
      }else if(!lsOk&&!tapOk){
        writeAttemptFailed=true;
        report(Error('storage unavailable'));
      }
      if(again)runAsyncWrite();
      else settleWaiters(ok);
    };
    const late=setTimeout(()=>done(false),MIRROR_WRITE_MS);
    try{
      mgr.writeFile({filePath:fsPath,data:rawToWrite,encoding:'utf8',success:()=>done(true),fail:()=>done(false)});
    }catch(_){done(false);}
  }
  function scheduleMirror(raw){
    pendingRaw=raw;
    if(!hasAsyncFS||!mirrorWriteAllowed||replaced)return;
    if(writing){again=true;return;}
    if(mirrorTimer)return;
    mirrorTimer=setTimeout(runAsyncWrite,MIRROR_SETTLE_MS);
  }
  function flushMirror(overrideRaw){
    if(overrideRaw!==undefined){pendingRaw=overrideRaw;mirrorWriteAllowed=true;}
    if(!hasAsyncFS)return Promise.resolve(false);
    if(overrideRaw===undefined&&!mirrorTimer&&!mirrorFailed&&!writing)return Promise.resolve(mirrorOk);
    if(!mirrorWriteAllowed)return Promise.resolve(false);
    return new Promise(resolve=>{
      waiters.push(resolve);
      runAsyncWrite();
      if(!writing)settleWaiters(mirrorOk);
    });
  }
  function readLocalCandidates(){
    const out={lsData:null,tapData:null,candidates:[]};
    if(hasLS()){
      try{out.lsData=parseSave(win.localStorage.getItem(key));}catch(_){out.lsData=null;}
      if(out.lsData)out.candidates.push({id:'ls',data:out.lsData,score:saveScore(out.lsData)});
    }
    const tapRaw=readTapRaw();
    if(tapRaw.exists){
      out.tapData=parseSave(tapRaw.value);
      if(out.tapData)out.candidates.push({id:'tap',data:out.tapData,score:saveScore(out.tapData)});
    }
    return out;
  }
  async function hydrate(){
    const mgr=getFS();
    if(!hasAsyncFS||!hasReadAsync||!mgr){mirrorWriteAllowed=true;return false;}
    const early=win?.poolMirrorRead;
    if(early)try{delete win.poolMirrorRead;}catch(_){}
    const local=readLocalCandidates();
    const hasLocalHand=local.candidates.some(c=>c.data.v===VERSION&&(c.data.hand==='male'||c.data.hand==='female'));
    const limit=hasLocalHand?MIRROR_BOOT_MS:MIRROR_RECOVER_MS;
    const t0=early?.t0||Date.now();
    const readPromise=early?.promise||new Promise(resolve=>{
      try{
        mgr.readFile({
          filePath:fsPath,encoding:'utf8',
          success:r=>resolve(r&&typeof r.data==='string'?{ok:true,data:r.data}:{ok:false,error:{}}),
          fail:error=>resolve({ok:false,error})
        });
      }catch(error){resolve({ok:false,error});}
    });
    const wait=Math.max(0,limit-Math.max(0,Date.now()-t0));
    const reply=await new Promise(resolve=>{
      let settled=false;
      const finish=val=>{if(!settled){settled=true;clearTimeout(timer);resolve(val);}};
      const timer=setTimeout(()=>finish({timeout:true}),wait);
      Promise.resolve(readPromise).then(finish,error=>finish({ok:false,error}));
    });
    if(reply?.timeout)return false;
    if(!reply?.ok){
      const e=reply?.error;
      if(e?.errno===1300002||/no such file/i.test(String(e?.errMsg||e?.message||''))){
        mirrorWriteAllowed=true;
      }
      return false;
    }
    mirrorWriteAllowed=true;
    mirrorOk=true;mirrorFailed=false;
    const fsData=parseSave(reply.data);
    if(!fsData)return false;
    hydratedData=fsData;
    const fsScore=saveScore(fsData);
    let bestLocal=null;
    for(const c of local.candidates)if(!bestLocal||compareScore(c.score,bestLocal.score)>0)bestLocal=c;
    if(fsData.v===VERSION&&(!bestLocal||compareScore(fsScore,bestLocal.score)>0)){
      const raw=JSON.stringify(fsData);
      if(hasLS()&&(!local.lsData||compareScore(fsScore,saveScore(local.lsData))>0))writeLS(raw);
      if(hasTap()&&(!local.tapData||compareScore(fsScore,saveScore(local.tapData))>0))writeTap(raw);
      return true;
    }
    return false;
  }

  return {
    get lastError(){return lastError;},
    get ok(){return !lastError;},
    get hadSave(){return hadSave;},
    get storageLost(){return writeAttemptFailed&&!lsOk&&!tapOk&&!mirrorOk;},
    hydrate,
    flushMirror,
    close(){if(mirrorTimer){clearTimeout(mirrorTimer);mirrorTimer=null;}},
    load(){
      const {lsData,tapData,candidates}=readLocalCandidates();
      let fsData=hydratedData;
      if(fsData)candidates.push({id:'fs',data:fsData,score:saveScore(fsData)});
      else{
        const fsRaw=readFsSyncRaw();
        if(fsRaw.exists){
          fsData=parseSave(fsRaw.value);
          if(fsData)candidates.push({id:'fs',data:fsData,score:saveScore(fsData)});
        }
      }
      if(!candidates.length){hadSave=false;return {};}
      let best=candidates[0];
      for(let i=1;i<candidates.length;i++){
        if(compareScore(candidates[i].score,best.score)>0)best=candidates[i];
      }
      hadSave=best.data.v===VERSION&&(best.data.hand==='male'||best.data.hand==='female');
      if(best.data.v===VERSION){
        let raw=null;
        const sync=()=>{if(raw===null)raw=JSON.stringify(best.data);return raw;};
        if(hasLS()&&(!lsData||compareScore(best.score,saveScore(lsData))>0))writeLS(sync());
        if(hasTap()&&(!tapData||compareScore(best.score,saveScore(tapData))>0))writeTap(sync());
        if(hasSyncFS&&(!fsData||compareScore(best.score,saveScore(fsData))>0))writeSyncFS(sync());
        else if(hasAsyncFS&&mirrorWriteAllowed&&(!fsData||compareScore(best.score,saveScore(fsData))>0))scheduleMirror(sync());
      }
      return best.data;
    },
    save(data){
      // pagehide flushes the old game's progress during a cloud restore.
      if(replaced)return false;
      let raw;
      try{raw=JSON.stringify(data);}catch(err){writeAttemptFailed=true;report(err);return false;}
      const rLS=writeLS(raw),rTap=writeTap(raw);
      lsOk=rLS.ok;tapOk=rTap.ok;
      if(hasSyncFS){
        const rFS=writeSyncFS(raw);
        mirrorOk=rFS.ok;
        if(lsOk||tapOk||mirrorOk){
          writeAttemptFailed=false;lastError=null;warned=false;return true;
        }
        writeAttemptFailed=true;
        report(rLS.err||rTap.err||rFS.err||Error('storage unavailable'));
        return false;
      }
      if(hasAsyncFS){
        scheduleMirror(raw);
        if(lsOk||tapOk||mirrorWriteAllowed){
          writeAttemptFailed=false;lastError=null;warned=false;return true;
        }
        writeAttemptFailed=true;
        report(rLS.err||rTap.err||Error('storage unavailable'));
        return false;
      }
      if(lsOk||tapOk){
        writeAttemptFailed=false;lastError=null;warned=false;return true;
      }
      writeAttemptFailed=true;
      report(rLS.err||rTap.err||Error('storage unavailable'));
      return false;
    },
    restart(data){
      if(replaced)return hasAsyncFS?Promise.resolve(false):false;
      let raw;
      try{raw=JSON.stringify(data);}catch(err){writeAttemptFailed=true;report(err);return hasAsyncFS?Promise.resolve(false):false;}
      let lsPrev=null,hadLS=false;
      if(hasLS()){try{lsPrev=win.localStorage.getItem(key);hadLS=true;}catch(_){}}
      const tapPrev=readTapRaw();
      const fsPrev=hasSyncFS?readFsSyncRaw():{exists:false,value:null};
      const rLS=writeLS(raw),rTap=writeTap(raw);
      lsOk=rLS.ok;tapOk=rTap.ok;
      const rollback=rFS=>{
        if(rLS.ok&&hadLS){
          try{
            if(lsPrev==null)win.localStorage.removeItem(key);
            else win.localStorage.setItem(key,lsPrev);
          }catch(_){}
        }
        if(rTap.ok){
          try{
            if(tapPrev.exists)tap.setStorageSync(key,tapPrev.value);
            else tap.removeStorageSync?.(key);
          }catch(_){}
        }
        if(rFS?.ok&&hasSyncFS){
          const mgr=getFS();
          try{
            if(fsPrev.exists)writeSyncFS(fsPrev.value);
            else mgr?.unlinkSync?.(fsPath);
          }catch(_){}
        }
        replaced=false;
      };
      if(!hasAsyncFS){
        const rFS=hasSyncFS?writeSyncFS(raw):{ok:false,err:null};
        if(hasSyncFS)mirrorOk=rFS.ok;
        if(!rLS.ok&&!rTap.ok&&!rFS.ok){
          writeAttemptFailed=true;
          report(rLS.err||rTap.err||rFS.err||Error('storage unavailable'));
          return false;
        }
        writeAttemptFailed=false;lastError=null;warned=false;
        replaced=true;
        try{
          win.location.reload();
          return true;
        }catch(_){
          rollback(rFS);return false;
        }
      }
      replaced=true;
      if(mirrorTimer){clearTimeout(mirrorTimer);mirrorTimer=null;}
      return flushMirror(raw).then(rMirrorOk=>{
        if(!rLS.ok&&!rTap.ok&&!rMirrorOk){
          rollback({ok:false});
          writeAttemptFailed=true;
          report(rLS.err||rTap.err||Error('storage unavailable'));
          return false;
        }
        writeAttemptFailed=false;lastError=null;warned=false;
        try{
          win.location.reload();
          return true;
        }catch(_){
          rollback({ok:false});return false;
        }
      });
    }
  };
}

const valid=n=>Number.isSafeInteger(n)&&n>=0;
const byteLength=s=>typeof TextEncoder==='function'?new TextEncoder().encode(s).length:Buffer.byteLength(s);
function knownError(message,refresh=true){return Object.assign(Error(message),{known:true,refresh});}
function details(a){
  if(!a?.uuid||!a.fileId||a.saveSize>SIZE_LIMIT)throw knownError('存档信息不完整');
  let info;
  try{info=JSON.parse(a.extra);}catch(_){throw knownError('存档记录不完整');}
  if(!valid(info?.level)||!info.level||!valid(info.metres)||!valid(info.coins))throw knownError('存档记录不完整');
  return {uuid:a.uuid,fileId:a.fileId,at:a.modifiedTime*1000||0,level:info.level,metres:info.metres,coins:info.coins};
}
const same=(a,b)=>a?.uuid===b?.uuid&&a?.fileId===b?.fileId;
const problem=(message,refresh=false)=>({ok:false,message,refresh});
const conflict=()=>problem('云端进度已变化，请重新核对',true);

// Cloud archive manager: supports manual compare/backup/restore plus safe
// cooldown-gated auto-backup (never downgrading) and empty-device auto-restore.
function createArchive(tap,device,{event=()=>{},session=null,onRemoteNewer=null}={}){
  if(!canArchive(tap))return null;
  let manager,fs,busy=false,last=-Infinity,lastLooked=-Infinity,lastUploadedHash='';
  let backupTimer=null,backupDue=0;
  function pulledBefore(fileId){
    if(!session)return false;
    try{return session.getItem(PULLED_KEY)===fileId;}catch(_){return true;}
  }
  function markPulled(fileId){
    if(!session)return true;
    try{session.setItem(PULLED_KEY,fileId);return true;}catch(_){return false;}
  }
  async function list(){
    manager??=tap.getCloudSaveManager();
    fs??=tap.getFileSystemManager();
    if(!manager?.getArchiveList||!manager.createArchive||!manager.updateArchive||!manager.getArchiveData||
        !fs?.writeFile||!fs.readFile||!fs.unlink)throw knownError('宿主版本不支持',false);
    const r=await request(manager,'getArchiveList');
    if(!r.ok||!Array.isArray(r.data?.saves))throw knownError('未取到云存档列表');
    const files=r.data.saves.filter(a=>a.name===NAME);
    if(files.length>1)throw knownError('云端有冲突的存档',false);
    return files.length?details(files[0]):null;
  }
  async function operation(work){
    if(busy)return problem('上一次操作还未结束');
    busy=true;
    try{return await work();}
    catch(err){return problem(err?.known?err.message:'暂时无法读取云存档',err?.known?err.refresh:true);}
    finally{busy=false;}
  }
  async function temp(run){
    const filePath=tap.env.USER_DATA_PATH+'/swim_'+Date.now()+'_'+Math.random().toString(36).slice(2)+'.json';
    try{return await run(filePath);}
    finally{await request(fs,'unlink',{filePath},2000);}
  }
  async function performUpload(current,snapshot,payloadHash){
    const {data,info}=snapshot;
    return temp(async filePath=>{
      // A checksum detects a damaged payload even if it can still be parsed as JSON.
      const json=JSON.stringify({name:NAME,data,checksum:payloadHash});
      if(byteLength(json)>SIZE_LIMIT)return problem('进度数据过大');
      if(!(await request(fs,'writeFile',{filePath,data:json,encoding:'utf8'})).ok)return problem('写入临时文件失败');
      const archiveMetaData={name:NAME,summary:'Lv.'+info.level+' · '+info.metres+' m',extra:JSON.stringify(info),
        playtime:Math.floor(data.stats.all.seconds||0)};
      const params={archiveMetaData,archiveFilePath:filePath};
      if(current)params.archiveUUID=current.uuid;
      const result=await request(manager,current?'updateArchive':'createArchive',params,20000);
      if(result.code===400001)return problem('每分钟可备份一次，请稍后再试');
      if(result.code===400002)return problem('云端存档已变更，将在下次重新备份',true);
      if(!result.ok)return problem('未能确认备份，请刷新云端记录',true);
      const archived=await list();
      if(!archived||archived.uuid!==result.data?.uuid||archived.fileId!==result.data?.fileId)return conflict();
      last=Date.now();
      lastUploadedHash=payloadHash;
      return {ok:true,entry:archived};
    });
  }
  async function verifyDownload(current){
    return temp(async filePath=>{
      const r=await request(manager,'getArchiveData',{archiveUUID:current.uuid,archiveFileId:current.fileId,
        targetFilePath:filePath},20000);
      if(!r.ok)return problem('存档下载失败，请稍后再试',true);
      const readPath=r.data?.filePath||filePath;
      const file=await request(fs,'readFile',{filePath:readPath,encoding:'utf8'});
      if(!file.ok||typeof file.data?.data!=='string'||byteLength(file.data.data)>SIZE_LIMIT)return problem('云端文件读取失败');
      const {name,data,checksum}=JSON.parse(file.data.data);
      const record=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
      if(name!==NAME||data?.v!==VERSION||data.active||!['male','female'].includes(data.hand)||
          checksum!==hash(JSON.stringify(data))||![data.level,data.shop,data.house,data.ads,data.stats?.all,data.settings].every(record)||
          Math.floor(data.stats.all.meters||0)!==current.metres||data.coins!==current.coins||!valid(data.tickets))
        return problem('存档信息不符，本机进度已保留',true);
      return {ok:true,data};
    });
  }
  function upload(expected,snapshot){
    return operation(async()=>{
      const current=await list();
      if(!same(expected,current))return conflict();
      const wait=Math.ceil((last+60000-Date.now())/1000);
      if(wait>0)return problem('请在 '+wait+' 秒后再备份');
      if(snapshot?.data?.v!==VERSION||snapshot.data.active||!snapshot.data.hand)return problem('请先完成本次游泳');
      const payloadHash=hash(JSON.stringify(snapshot.data));
      return performUpload(current,snapshot,payloadHash);
    });
  }
  function autoBackup(snapshot){
    if(busy||Date.now()-last<AUTO_GAP_MS||snapshot?.data?.v!==VERSION||snapshot.data.active||!snapshot.data.hand||!hasProgress(snapshot.data))
      return Promise.resolve({ok:false,skipped:true});
    let payloadHash;
    try{payloadHash=hash(JSON.stringify(snapshot.data));}catch(_){return Promise.resolve({ok:false,skipped:true});}
    if(payloadHash===lastUploadedHash)return Promise.resolve({ok:false,skipped:true});
    return operation(async()=>{
      try{
        lastLooked=Date.now();
        const current=await list();
        if(isRemoteNewer(snapshot.info,current)){
          try{onRemoteNewer?.(current);}catch(_){}
          return {ok:false,skipped:true,reason:'remote_newer'};
        }
        const res=await performUpload(current,snapshot,payloadHash);
        event('archive',{action:'auto_upload',ok:!!res.ok});
        return res;
      }catch(err){
        event('archive',{action:'auto_upload',ok:false});
        throw err;
      }
    });
  }
  function scheduleBackup(getSnapshot){
    if(typeof getSnapshot!=='function')return;
    const wait=Math.max(CLOUD_SETTLE_MS,last+AUTO_GAP_MS-Date.now());
    const target=Date.now()+wait;
    if(backupTimer&&backupDue<=target)return;
    if(backupTimer)clearTimeout(backupTimer);
    backupDue=target;
    backupTimer=setTimeout(()=>{
      backupTimer=null;backupDue=0;
      autoBackup(getSnapshot());
    },wait);
  }
  function flushBackup(getSnapshot){
    if(!backupTimer&&Date.now()-last<AUTO_GAP_MS)return;
    if(backupTimer){clearTimeout(backupTimer);backupTimer=null;backupDue=0;}
    if(typeof getSnapshot==='function')autoBackup(getSnapshot());
  }
  function checkRemote(getSnapshot){
    if(busy||Date.now()-lastLooked<AUTO_GAP_MS)return Promise.resolve({ok:false,skipped:true});
    lastLooked=Date.now();
    return operation(async()=>{
      const current=await list();
      const snap=typeof getSnapshot==='function'?getSnapshot():null;
      if(snap?.info&&isRemoteNewer(snap.info,current)){
        try{onRemoteNewer?.(current);}catch(_){}
      }
      return {ok:true,entry:current};
    });
  }
  function dispose(){
    if(backupTimer){clearTimeout(backupTimer);backupTimer=null;backupDue=0;}
  }
  function download(expected){
    return operation(async()=>{
      const current=await list();
      if(!current||!same(expected,current))return conflict();
      return verifyDownload(current);
    });
  }
  function autoRestore(localSettings={}){
    return operation(async()=>{
      lastLooked=Date.now();
      const current=await list();
      if(!current||(current.level<=1&&current.metres<=0))return {ok:false,empty:true};
      if(pulledBefore(current.fileId))return {ok:false,blocked:true};
      const dl=await verifyDownload(current);
      if(!dl.ok){
        event('archive',{action:'auto_restore',ok:false});
        return dl;
      }
      if(localSettings&&typeof localSettings==='object'){
        for(const k of ['quality','scale','fps','analytics']){
          if(localSettings[k]!==undefined)dl.data.settings[k]=localSettings[k];
        }
      }
      if(!markPulled(current.fileId))return {ok:false,blocked:true};
      const restarted=!!(await device.restart(dl.data));
      event('archive',{action:'auto_restore',ok:restarted});
      return {ok:restarted,entry:current};
    });
  }
  return {
    read:()=>operation(async()=>({ok:true,entry:await list()})),
    upload,autoBackup,scheduleBackup,flushBackup,checkRemote,dispose,download,autoRestore,
    restart:device.restart
  };
}
module.exports={createArchive,deviceStore,saveFileName,saveScore,hasProgress,isRemoteNewer};
