'use strict';
const {storageKey,VERSION}=require('../meta/profile.js');
const {hash}=require('../meta/calendar.js');
const {request}=require('./native.js');
const {canArchive}=require('./environment.js');
const NAME='poolside_club_v'+VERSION;
const SIZE_LIMIT=1024*1024;

function deviceStore(win,playtest,onError){
  const key=storageKey(playtest);
  let replaced=false,lastError=null,warned=false;
  function report(err){
    lastError=err;
    if(!warned){
      warned=true;
      try{(win?.console||console).warn('[archive] localStorage write failed',err);}catch(_){}
    }
    if(typeof onError==='function')try{onError(err);}catch(_){}
  }
  return {
    get lastError(){return lastError;},
    get ok(){return !lastError;},
    load(){try{return JSON.parse(win.localStorage.getItem(key))||{};}catch(_){return {};}},
    save(data){
      // pagehide flushes the old game's progress during a cloud restore.
      if(replaced)return false;
      try{
        win.localStorage.setItem(key,JSON.stringify(data));
        lastError=null;warned=false;
        return true;
      }catch(err){
        report(err);
        return false;
      }
    },
    restart(data){
      if(replaced)return false;
      let previous;
      try{
        previous=win.localStorage.getItem(key);
        win.localStorage.setItem(key,JSON.stringify(data));
        lastError=null;warned=false;
        replaced=true;
        win.location.reload();
        return true;
      }catch(err){
        if(!replaced)report(err);
        else try{
          if(previous==null)win.localStorage.removeItem(key);
          else win.localStorage.setItem(key,previous);
        }catch(_){}
        replaced=false;return false;
      }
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

// The bridge is never called on launch. Only read the player's one matching slot.
// Upload and restore both re-check the file id after the confirmation screen.
function createArchive(tap,device){
  if(!canArchive(tap))return null;
  let manager,fs,busy=false,last=-Infinity;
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
  function upload(expected,snapshot){
    return operation(async()=>{
      const current=await list();
      if(!same(expected,current))return conflict();
      const wait=Math.ceil((last+60000-Date.now())/1000);
      if(wait>0)return problem('请在 '+wait+' 秒后再备份');
      if(snapshot?.data?.v!==VERSION||snapshot.data.active||!snapshot.data.hand)return problem('请先完成本次游泳');
      const {data,info}=snapshot;
      return temp(async filePath=>{
        // A checksum detects a damaged payload even if it can still be parsed as JSON.
        const json=JSON.stringify({name:NAME,data,checksum:hash(JSON.stringify(data))});
        if(byteLength(json)>SIZE_LIMIT)return problem('进度数据过大');
        if(!(await request(fs,'writeFile',{filePath,data:json,encoding:'utf8'})).ok)return problem('写入临时文件失败');
        const archiveMetaData={name:NAME,summary:'Lv.'+info.level+' · '+info.metres+' m',extra:JSON.stringify(info),
          playtime:Math.floor(data.stats.all.seconds||0)};
        const params={archiveMetaData,archiveFilePath:filePath};
        if(current)params.archiveUUID=current.uuid;
        const result=await request(manager,current?'updateArchive':'createArchive',params,20000);
        if(result.code===400001)return problem('每分钟可备份一次，请稍后再试');
        if(!result.ok)return problem('未能确认备份，请刷新云端记录',true);
        const archived=await list();
        if(!archived||archived.uuid!==result.data?.uuid||archived.fileId!==result.data?.fileId)return conflict();
        last=Date.now();
        return {ok:true,entry:archived};
      });
    });
  }
  function download(expected){
    return operation(async()=>{
      const current=await list();
      if(!current||!same(expected,current))return conflict();
      return temp(async filePath=>{
        const r=await request(manager,'getArchiveData',{archiveUUID:current.uuid,archiveFileId:current.fileId,
          targetFilePath:filePath},20000);
        if(!r.ok)return problem('存档下载失败，请稍后再试',true);
        const file=await request(fs,'readFile',{filePath,encoding:'utf8'});
        if(!file.ok||typeof file.data?.data!=='string'||byteLength(file.data.data)>SIZE_LIMIT)return problem('云端文件读取失败');
        const {name,data,checksum}=JSON.parse(file.data.data);
        const record=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
        if(name!==NAME||data?.v!==VERSION||data.active||!['male','female'].includes(data.hand)||
            checksum!==hash(JSON.stringify(data))||![data.level,data.shop,data.house,data.ads,data.stats?.all,data.settings].every(record)||
            Math.floor(data.stats.all.meters||0)!==current.metres||data.coins!==current.coins||!valid(data.tickets))
          return problem('存档信息不符，本机进度已保留',true);
        return {ok:true,data};
      });
    });
  }
  return {read:()=>operation(async()=>({ok:true,entry:await list()})),upload,download,restart:device.restart};
}
module.exports={createArchive,deviceStore};
