'use strict';
const {createArchivePolicy,archiveTimeMs,validArchiveRef,sameArchive:same}=require('./shared/archives.mjs');
const {VERSION}=require('../meta/profile.js');
const {hash}=require('../meta/calendar.js');
const {request}=require('./native.js');
const {canArchive}=require('./environment.js');
const {deviceStore,saveFileName}=require('./device-store.js');
const {saveScore,hasProgress,validSave,canReplace,sameGame,infoOf}=require('./save-safety.js');
const NAME='poolside_club_v'+VERSION;
const MANUAL=NAME+'_manual',AUTO=[NAME+'_auto_1',NAME+'_auto_2'];
const policy=createArchivePolicy({legacy:[NAME],manual:MANUAL,automatic:AUTO});
const kind=name=>policy.kind(name)||'legacy';
const SIZE_LIMIT=1024*1024;
const AUTO_GAP_MS=65000,CLOUD_SETTLE_MS=4000,PULLED_KEY='poolside.pulled';
const byteLength=s=>new TextEncoder().encode(s).length;
// Hold the exact SDK revision across the picker, staging and final write.
// Include unknown poolside versions too, even when policy ignores their names.
const signature=rows=>JSON.stringify(rows.map(r=>JSON.stringify(
  [r.name,r.uuid,r.fileId,r.at,r.extra,r.saveSize])).sort());
function confirmedView(entry,rows){
  if(!entry)return null;
  const manual=rows.find(r=>r.name===MANUAL);
  return {...entry,signature:signature(rows),manualRef:manual?{uuid:manual.uuid,fileId:manual.fileId}:null};
}
const problem=(stage,message)=>({ok:false,stage,message,refresh:true});
const conflict=()=>problem('conflict','云端进度已变化，请刷新后重新核对');
const isRemoteNewer=(info,r)=>!!r&&(!info||r.future||r.v>VERSION||r.level>info.level||r.metres>info.metres);
function details(a){
  let meta;
  try{meta=JSON.parse(a.extra);}catch(_){}
  const past=Array.isArray(meta?.past)?meta.past.filter(id=>typeof id==='string'&&id.length&&id.length<=128).slice(0,16):[];
  const at=archiveTimeMs(a,Number(meta?.savedAt));
  // Preserve SDK fields used by policy.plan/verify/confirm. Never retain the
  // host's mutable object, and never substitute parsed metadata for extra.
  const {name,uuid,fileId,modifiedTime,createdTime,extra,saveSize}=a;
  const named=typeof name==='string'&&!!name.trim();
  return {name,uuid,fileId,modifiedTime,createdTime,extra,saveSize,kind:kind(name),at,meta,past,
    invalid:!named||!validArchiveRef(a)||saveSize>SIZE_LIMIT,
    future:meta?.v>VERSION||named&&!name.startsWith(NAME+'_')&&name!==NAME};
}
function blocked(entry){
  if(entry.future)return {...problem('future','存档版本较新，请升级游戏'),future:true};
  if(entry.invalid)return problem('metadata','存档信息不完整');
}
function createArchive(tap,device,{event=()=>{},session=null,onRemoteNewer=null,diagnose=()=>{}}={}){
  const online=canArchive(tap);
  const backupBlocked=()=>device.backupBlocked??device.unsafe;
  const canRestore=(data,base=device.current)=>device.canRestore?device.canRestore(data,base):!base||canReplace(data,base);
  // A branch the device keeps by itself never holds up the one being played.
  const held=v=>!!device.holds?.(v.data);
  const behind=(data,v)=>held(v)||canReplace(data,v.data);
  if(!online&&!device.localCopies)return null;
  let manager,fs,busy=false,last=-Infinity,lastLooked=-Infinity,backoffUntil=0,lastUploadedHash='';
  let backupTimer=null,backupDue=0,disposed=false;
  const fault=(stage,message)=>{diagnose(stage);return problem(stage,message);};
  async function operation(work){
    if(busy)return problem('busy','正在核对存档，请稍后刷新');
    busy=true;
    try{return await work();}
    catch(e){return fault(e?.stage||'cloud_access',e?.stage?e.message:'暂时无法读取云存档');}
    finally{busy=false;}
  }
  async function list(){
    if(!online)throw problem('unsupported','当前环境无法连接 TapTap 云存档');
    manager??=tap.getCloudSaveManager();
    fs??=tap.getFileSystemManager();
    if(!manager?.getArchiveList||!manager.getArchiveData||!fs?.readFile||!fs.unlink)
      throw problem('unsupported','宿主版本不支持');
    const r=await request(manager,'getArchiveList');
    if(!r.ok||!Array.isArray(r.data?.saves))
      throw problem('cloud_list','未取到云存档列表，请重试');
    // Keep malformed records as explicit blockers for every write, without
    // preventing the picker from inspecting the other valid files.
    return r.data.saves.filter(a=>typeof a?.name!=='string'||!a.name.trim()||/^poolside_club_v\d+/.test(a.name))
      .map(a=>details(a||{})).sort((a,b)=>b.at-a.at);
  }
  async function temp(run){
    const filePath=tap.env.USER_DATA_PATH+'/swim_'+Date.now()+'_'+Math.random().toString(36).slice(2)+'.json';
    try{return await run(filePath);}
    finally{await request(fs,'unlink',{filePath},2000);}
  }
  async function verifyDownload(current){
    const invalid=blocked(current);
    if(invalid){diagnose(invalid.stage);return invalid;}
    return temp(async filePath=>{
      const r=await request(manager,'getArchiveData',{archiveUUID:current.uuid,archiveFileId:current.fileId,
        targetFilePath:filePath},20000);
      if(!r.ok)return fault('cloud_download','存档下载失败');
      const file=await request(fs,'readFile',{filePath:r.data?.filePath||filePath,encoding:'utf8'});
      const raw=file.data?.data;
      if(!file.ok||typeof raw!=='string'||byteLength(raw)>SIZE_LIMIT)return fault('cloud_file','云端文件读取失败');
      let payload;
      try{payload=JSON.parse(raw.replace(/^\uFEFF/,''));}catch(_){return fault('cloud_parse','存档无法解析');}
      const {name,data,checksum}=payload||{};
      if(data?.v>VERSION){diagnose('future');return blocked({future:true});}
      if(name!==NAME||!validSave(data)||data.active)return fault('cloud_schema','存档结构不完整');
      if(checksum!==hash(JSON.stringify(data)))return fault('cloud_checksum','存档校验未通过');
      const info=infoOf(data),meta=current.meta;
      if(meta&&['metres','coins'].some(k=>meta[k]!=null&&meta[k]!==info[k]))
        return fault('cloud_metadata','云档摘要与文件不符');
      return {ok:true,data,checksum,entry:{...current,...info,at:current.at||info.at,checksum,empty:!hasProgress(data)}};
    });
  }
  // Never infer a winner from past[] alone. It is a set of hints, not proof
  // that an existing file is disposable or even belongs to this revision.
  async function inspect(){
    const rows=await list(),verified=[],errors=[];
    for(const row of rows){
      const result=await verifyDownload(row);
      if(result.ok)verified.push(result);
      else errors.push({...result,at:row.at});
    }
    const rest=verified.filter(v=>!held(v)),best=rest.find(v=>rest.every(other=>canReplace(v.data,other.data)));
    const conflict=['name','uuid','fileId'].some(key=>rows.length!==new Set(rows.map(r=>r[key])).size)||
      rest.length>0&&!best&&!(device.current&&rest.every(v=>canReplace(device.current,v.data)));
    const entry=confirmedView(best?.entry||verified[0]?.entry||rows.find(r=>r.future),rows);
    return {rows,verified,entry,errors,conflict};
  }
  function preview(v){
    return {...v.entry,lower:!canRestore(v.data)};
  }
  async function read(){
    const res=await operation(async()=>{
      const {rows,verified,errors,entry,conflict}=await inspect();
      const entries=verified.map(preview);
      return {ok:true,entry,entries,errors,conflict,history:references(rows).length>0,
        canUpload:!errors.length&&!conflict&&!backupBlocked()&&verified.every(v=>!device.current||behind(device.current,v))};
    });
    return {...res,copies:device.localCopies?.().map(e=>({...e,lower:!canRestore(device.localData(e))}))||[]};
  }
  function references(rows){
    const seen=new Set(rows.map(r=>r.fileId)),refs=[];
    for(const row of rows){
      if(blocked(row))continue;
      for(const fileId of row.past){
        if(seen.has(fileId))continue;
        seen.add(fileId);
        refs.push({uuid:row.uuid,fileId,history:true,at:0});
      }
    }
    return refs;
  }
  function history(cancelled=()=>false){
    return operation(async()=>{
      const entries=[];
      for(const ref of references(await list())){
        if(cancelled())break;
        const v=await verifyDownload(ref);
        if(v.ok&&!v.entry.empty)entries.push(preview(v));
      }
      return {ok:true,entries};
    });
  }
  function download(expected){
    return operation(async()=>{
      if(expected?.local){
        const data=device.localData(expected);
        return hasProgress(data)?{ok:true,data}:problem('local_copy','副本已变化，请刷新');
      }
      const rows=await list();
      const current=(expected?.history?references(rows):rows).find(row=>same(row,expected));
      if(!current)return conflict();
      const result=await verifyDownload(current),others=[];
      if(!result.ok)return result;
      // Picking one of several branches settles them. The device keeps the rest.
      for(const row of rows)if(row!==current){
        const v=await verifyDownload(row);
        if(v.ok&&!canReplace(result.data,v.data))others.push(v.data);
      }
      if(result.entry.empty||result.checksum!==expected.checksum||signature(await list())!==signature(rows))return conflict();
      return {...result,others};
    });
  }
  function upload(expected,snapshot,automatic=false){
    const skip=(reason,message)=>({ok:false,skipped:automatic,reason,message});
    const data=snapshot?.data;
    if(!online||disposed||backupBlocked()||!hasProgress(data)||data.active||device.current&&!canReplace(data,device.current))
      return Promise.resolve(skip('local','本机进度尚未核实，已暂停备份'));
    const now=Date.now(),wait=Math.ceil((Math.max(backoffUntil,last+(automatic?AUTO_GAP_MS:60000))-now)/1000);
    if(wait>0)return Promise.resolve(skip('cooldown','请在 '+wait+' 秒后再备份'));
    const serialized=JSON.stringify(data),checksum=hash(serialized);
    if(automatic&&busy)return Promise.resolve(skip('busy'));
    if(automatic&&checksum===lastUploadedHash)return Promise.resolve(skip('unchanged'));
    return operation(async()=>{
      lastLooked=Date.now();
      const {rows,verified,errors,entry,conflict:fork}=await inspect();
      if(errors.length){
        if(errors.some(e=>e.future)){onRemoteNewer?.(entry);return skip('future_version','云端有新版存档');}
        return skip('unreadable_remote','有云档未通过核验，已暂停备份');
      }
      if(!automatic&&(!same(expected,entry)||entry&&expected.signature!==entry.signature))return conflict();
      if(JSON.stringify(data)!==serialized)return conflict();
      const refuse=v=>{onRemoteNewer?.(v.entry);return skip('remote_newer','云端有更高进度或其他权益，已保留云档');};
      const higher=verified.find(v=>!behind(data,v));
      if(higher)return refuse(higher);
      if(fork)return skip('conflict','云端有不同分支，已暂停备份');
      const names=automatic?AUTO:[MANUAL];
      const slots=verified.filter(v=>names.includes(v.entry.name));
      if(slots.some(v=>v.checksum===checksum)){
        if(automatic)lastUploadedHash=checksum;
        return skip('unchanged','此进度已备份');
      }
      // Separate UUIDs. The original mixed-use slot is read-only forever.
      // Automatic saves can only target the weaker of the two automatic slots.
      let keep=slots.length===2&&!canReplace(slots[0].data,slots[1].data)?slots[1]:slots[0];
      // On a forked device, rotate the file of the game being played. Another
      // game's file gives way only when this device holds it, the older one first.
      const own=slots.filter(v=>sameGame(v.data,data));
      if(automatic&&device.fork&&slots.length===2&&own.length<2){
        const drop=own[0]||[slots[1],slots[0]].find(held);
        if(!drop)return refuse(slots[0]);
        keep=slots.find(v=>v!==drop);
      }
      let plan;
      try{
        plan=policy.plan(rows,automatic?{kind:'auto',keep:keep?.entry}:{kind:'manual',expected:expected?.manualRef??null});
      }catch{return conflict();}
      const {target}=plan;
      const past=target?[target.fileId,...target.past].slice(0,16):[];
      const info=infoOf(data),extra={...info,v:VERSION,past,savedAt:now};
      while(byteLength(JSON.stringify(extra))>1000&&past.length)past.pop();
      const archiveMetaData={name:plan.name,summary:'Lv.'+info.level+' · '+info.metres+' m',
        extra:JSON.stringify(extra),playtime:info.seconds};
      const json=JSON.stringify({name:NAME,data,checksum});
      if(byteLength(json)>SIZE_LIMIT)return problem('size','进度数据过大');
      return temp(async filePath=>{
        if(!(await request(fs,'writeFile',{filePath,data:json,encoding:'utf8'})).ok)return fault('cloud_temp','写入临时文件失败');
        const staged=await request(fs,'readFile',{filePath,encoding:'utf8'});
        if(!staged.ok||staged.data?.data!==json)return fault('cloud_temp_verify','临时文件核验失败，未上传');
        if(device.checkBackupFile&&!await device.checkBackupFile())return conflict();
        const current=await list();
        try{plan.verify(current);}catch{return conflict();}
        // An automatic upload already in flight may finish during pagehide.
        if(signature(current)!==signature(rows)||disposed&&!automatic||
          device.checkBackup&&!device.checkBackup()||backupBlocked()||
          JSON.stringify(data)!==serialized||device.current&&!canReplace(data,device.current))return conflict();
        const params={archiveMetaData,archiveFilePath:filePath};
        if(target)params.archiveUUID=target.uuid;
        const result=await request(manager,target?'updateArchive':'createArchive',params,20000);
        if(Number(result.code)===400001){backoffUntil=Date.now()+AUTO_GAP_MS;return problem('limit','每分钟可备份一次，请稍后再试');}
        if([400003,400005].includes(Number(result.code)))return fault('cloud_full','云存档额度已满，现有存档已保留');
        if(!result.ok)return fault('cloud_upload','未能确认备份，请刷新云端记录');
        last=Date.now();backoffUntil=0;
        const after=await list();
        let saved;
        try{saved=plan.confirm(result.data,after);}catch{return conflict();}
        const check=await verifyDownload(saved);
        if(!check.ok||check.checksum!==checksum)return fault('cloud_readback','备份回读未通过，请刷新');
        if(automatic)lastUploadedHash=checksum;
        return {ok:true,entry:confirmedView(check.entry,after)};
      });
    });
  }
  async function autoBackup(snapshot){
    const result=await upload(null,snapshot,true);
    if(!result.skipped)event('archive',{action:'auto_upload',ok:result.ok});
    return result;
  }
  function scheduleBackup(getSnapshot){
    if(disposed||!online||typeof getSnapshot!=='function')return;
    const wait=Math.max(CLOUD_SETTLE_MS,last+AUTO_GAP_MS-Date.now(),backoffUntil-Date.now());
    const target=Date.now()+wait;
    if(backupTimer&&backupDue<=target)return;
    if(backupTimer)clearTimeout(backupTimer);
    backupDue=target;
    backupTimer=setTimeout(()=>{
      backupTimer=null;backupDue=0;
      flushBackup(getSnapshot);
    },wait);
  }
  async function flushBackup(getSnapshot){
    if(disposed||!online||typeof getSnapshot!=='function')return;
    if(backupTimer){clearTimeout(backupTimer);backupTimer=null;backupDue=0;}
    const result=await autoBackup(getSnapshot());
    if(result.reason==='busy'||result.reason==='cooldown'||result.stage==='limit')scheduleBackup(getSnapshot);
    return result;
  }
  function checkRemote(getSnapshot){
    if(!online||busy||Date.now()-lastLooked<AUTO_GAP_MS)return Promise.resolve({ok:false,skipped:true});
    lastLooked=Date.now();
    return operation(async()=>{
      const {entry,verified}=await inspect();
      const data=getSnapshot()?.data;
      if(entry?.future||verified.some(v=>!behind(data,v)))onRemoteNewer?.(entry);
      return {ok:true,entry};
    });
  }
  function dispose(){disposed=true;clearTimeout(backupTimer);backupTimer=null;}
  function autoRestore(localSettings={},cancelled=()=>false){
    return operation(async()=>{
      lastLooked=Date.now();
      const stop=()=>disposed||backupBlocked()||hasProgress(device.current)||device.current?.active||cancelled();
      if(stop())return {ok:false,blocked:true};
      const {entry,verified,rows,errors,conflict:fork}=await inspect();
      if(errors.length||fork){
        event('archive',{action:'auto_restore',ok:false});
        return errors[0]||conflict();
      }
      if(!entry||entry.empty)return {ok:false,empty:true};
      const data=verified.find(v=>same(v.entry,entry)).data;
      if(signature(await list())!==signature(rows)||stop())return conflict();
      try{
        if(session?.getItem(PULLED_KEY)===entry.fileId)return {ok:false,blocked:true};
        session?.setItem(PULLED_KEY,entry.fileId);
      }catch(_){return {ok:false,blocked:true};}
      for(const k of ['quality','scale','fps','analytics']){
        if(localSettings[k]!==undefined)data.settings[k]=localSettings[k];
      }
      let ok=false;
      try{ok=!!(await device.restart(data));}
      finally{
        // The loop guard only belongs to a committed reload.
        if(!ok)try{
          if(session?.getItem(PULLED_KEY)===entry.fileId)session.setItem(PULLED_KEY,'');
        }catch(_){}
      }
      event('archive',{action:'auto_restore',ok});
      return ok?{ok,entry}:problem('restore',device.restoreError||'恢复未完成，请重试');
    });
  }
  return {read,upload:(expected,snapshot)=>upload(expected,snapshot),autoBackup,scheduleBackup,flushBackup,checkRemote,dispose,download,history,autoRestore,
    get current(){return device.current;},get unsafe(){return backupBlocked();},get restoreError(){return device.restoreError;},get localTime(){return device.current?.savedAt;},
    canRestore,restart:device.restart};
}
module.exports={createArchive,deviceStore,saveFileName,saveScore,hasProgress,isRemoteNewer};
