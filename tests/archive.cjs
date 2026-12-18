'use strict';
const assert=require('node:assert/strict');
const {createArchive,deviceStore,saveFileName,hasProgress,isRemoteNewer}=require('../src/platform/archive.js');
const {createClub}=require('../src/meta/index.js');
const {VERSION,storageKey}=require('../src/meta/profile.js');

function device(){
  let value,called=0,fail=false,quota=false;
  const warnings=[],errors=[];
  const quotaErr=Object.assign(Error('QuotaExceededError'),{name:'QuotaExceededError'});
  const win={localStorage:{
    getItem:key=>key===storageKey(false)?value:null,
    setItem(key,v){assert.equal(key,storageKey(false));if(quota)throw quotaErr;value=v;},
    removeItem(){value=null;}
  },console:{warn(...a){warnings.push(a);}},location:{reload(){if(fail)throw Error('unavailable');called++;}}};
  const d=deviceStore(win,false,err=>errors.push(err));
  assert(d.ok&&d.lastError===null);
  assert(d.save({coins:45})&&d.ok&&d.lastError===null);
  // QuotaExceededError never crashes, surfaces lastError/ok/onError, throttles console.warn per streak, and clears on recovery.
  quota=true;
  assert.equal(d.save({coins:50}),false);
  assert(!d.ok&&d.lastError===quotaErr&&warnings.length===1&&errors.length===1);
  assert.equal(d.save({coins:51}),false);
  assert(!d.ok&&d.lastError===quotaErr&&warnings.length===1&&errors.length===2);
  assert.equal(d.restart({coins:60}),false);
  assert(!d.ok&&d.lastError===quotaErr&&called===0);
  quota=false;
  assert(d.save({coins:45})&&d.ok&&d.lastError===null);
  quota=true;
  assert.equal(d.save({coins:52}),false);
  assert(!d.ok&&d.lastError===quotaErr&&warnings.length===2);
  quota=false;
  assert(d.save({coins:45})&&d.ok&&d.lastError===null);
  fail=true;assert(!d.restart({coins:72}));
  assert.deepEqual(d.load(),{coins:45});
  fail=false;assert(d.restart({coins:72}));
  assert.equal(d.save({coins:46}),false);assert.equal(d.load().coins,72);
  assert.equal(called,1);
}
function multiSourceDevice(){
  const ls=new Map(),ts=new Map(),files=new Map();
  let lsQuota=false,reloads=0;
  const key=storageKey(false),filePath='tapfile://usr/'+saveFileName(false);
  const win={
    localStorage:{
      getItem:k=>ls.has(k)?ls.get(k):null,
      setItem:(k,v)=>{if(lsQuota)throw Error('quota');ls.set(k,String(v));},
      removeItem:k=>{ls.delete(k);}
    },
    tap:{
      env:{USER_DATA_PATH:'tapfile://usr'},
      getStorageSync:k=>ts.has(k)?ts.get(k):'',
      setStorageSync:(k,v)=>{ts.set(k,v);},
      removeStorageSync:k=>{ts.delete(k);},
      getFileSystemManager:()=>({
        readFileSync:(p)=>{if(!files.has(p))throw Error('ENOENT');return files.get(p);},
        writeFileSync:(p,d)=>{files.set(p,String(d));},
        unlinkSync:(p)=>{files.delete(p);}
      })
    },
    location:{reload(){reloads++;}},
    console:{warn(){}}
  };
  const d=deviceStore(win,false);
  const lv5={v:VERSION,hand:'female',level:{xp:3000,claimed:1},stats:{all:{meters:800,visits:5,seconds:600}},coins:120,shop:{owned:{band1:1}}};
  const lv1={v:VERSION,hand:'female',level:{xp:0,claimed:1},stats:{all:{meters:0,visits:0,seconds:0}},coins:0,shop:{owned:{}}};
  // Writes to all 3 backends.
  assert(d.save(lv5));
  assert(ls.has(key)&&ts.has(key)&&files.has(filePath));
  // localStorage quota failure still succeeds via tap storage & persistent file.
  lsQuota=true;
  const lv5More={...lv5,coins:135};
  assert(d.save(lv5More)&&d.ok);
  lsQuota=false;
  // Wiping localStorage self-heals from tap storage / persistent file.
  ls.clear();
  const recovered=d.load();
  assert.equal(recovered.coins,135);
  assert(d.hadSave&&ls.has(key));
  // Local Lv.1 fresh save NEVER beats TapTap storage Lv.5.
  ls.set(key,JSON.stringify(lv1));
  ts.set(key,JSON.stringify(lv5More));
  files.delete(filePath);
  const best=d.load();
  assert.equal(best.level.xp,3000);
  assert.equal(JSON.parse(ls.get(key)).level.xp,3000,'inferior localStorage gets healed');
  assert(files.has(filePath),'missing persistent file gets healed');
  // Persistent file alone also heals wiped localStorage + tap storage.
  ls.clear();ts.clear();
  const fromFile=d.load();
  assert.equal(fromFile.stats.all.meters,800);
  assert(ls.has(key)&&ts.has(key));
  // restart writes all 3 and rolls back all 3 on reload failure.
  win.location.reload=()=>{throw Error('no reload');};
  assert.equal(d.restart(lv1),false);
  assert.equal(JSON.parse(ls.get(key)).level.xp,3000);
  assert.equal(JSON.parse(ts.get(key)).level.xp,3000);
  assert.equal(JSON.parse(files.get(filePath)).level.xp,3000);
  assert.equal(reloads,0);
}
async function autoCloud(){
  const b=bridge(),events=[],restarts=[];
  const client=createArchive(b.tap,{restart:d=>{restarts.push(d);return true;}},{event:(n,p)=>events.push([n,p])});
  // Empty Lv.1 save is skipped by autoBackup.
  const emptyClub=createClub({load:()=>({v:VERSION,hand:'female'})});
  assert.equal(hasProgress(emptyClub.archive().data),false);
  const skipEmpty=await client.autoBackup(emptyClub.archive());
  assert(skipEmpty.skipped&&b.log.made===0);
  // Real progress backs up automatically.
  const highClub=createClub({load:()=>({v:VERSION,hand:'female',level:{xp:2000,claimed:1},stats:{all:{meters:814.734,seconds:543.62,visits:3}},coins:90,tickets:3})});
  const snap=highClub.archive();
  assert(hasProgress(snap.data));
  const up1=await client.autoBackup(snap);
  assert(up1.ok&&b.log.made===1&&events.some(([n,p])=>n==='archive'&&p.action==='auto_upload'&&p.ok===true));
  // Identical hash skips even if cooldown elapsed.
  const b2=bridge(),events2=[];
  const cl2=createArchive(b2.tap,{restart:d=>{restarts.push(d);return true;}},{event:(n,p)=>events2.push([n,p])});
  const up2=await cl2.autoBackup(snap);
  assert(up2.ok&&b2.log.made===1);
  const dup=await cl2.autoBackup(snap);
  assert(dup.skipped&&b2.log.made===1);
  // Anti-downgrade: lower-level/lower-metre save NEVER overwrites higher cloud save.
  const b3=bridge(),events3=[];
  const cl3=createArchive(b3.tap,{restart:d=>{restarts.push(d);return true;}},{event:(n,p)=>events3.push([n,p])});
  const seedHigh=await cl3.upload(null,snap);
  assert(seedHigh.ok);
  const b3Fresh=createArchive(b3.tap,{restart:d=>{restarts.push(d);return true;}},{event:(n,p)=>events3.push([n,p])});
  const lowClub=createClub({load:()=>({v:VERSION,hand:'male',stats:{all:{meters:12,seconds:10,visits:1}},coins:5,tickets:2})});
  assert(isRemoteNewer(lowClub.archive().info,seedHigh.entry));
  const refused=await b3Fresh.autoBackup(lowClub.archive());
  assert(refused.skipped&&refused.reason==='remote_newer'&&b3.log.made===1);
  assert(!events3.some(([n,p])=>n==='archive'&&p.action==='auto_upload'));
  // autoRestore restores valid cloud save preserving device-local settings.
  const rOk=await b3Fresh.autoRestore({quality:'low',scale:80,fps:30,analytics:false});
  assert(rOk.ok&&restarts.length===1);
  assert.equal(restarts[0].stats.all.meters,814.734);
  assert.equal(restarts[0].settings.quality,'low');
  assert.equal(restarts[0].settings.scale,80);
  assert.equal(restarts[0].settings.fps,30);
  assert.equal(restarts[0].settings.analytics,false);
  assert(events3.some(([n,p])=>n==='archive'&&p.action==='auto_restore'&&p.ok===true));
  // autoRestore no-ops cleanly on empty cloud or tampered checksum.
  const emptyCloud=createArchive(bridge().tap,{restart:()=>{throw Error('must not restart');}});
  const rEmpty=await emptyCloud.autoRestore();
  assert(!rEmpty.ok&&rEmpty.empty===true);
  const bad=JSON.parse(b3.log.data);
  bad.data.coins+=999;b3.log.data=JSON.stringify(bad);
  const rBad=await b3Fresh.autoRestore();
  assert(!rBad.ok&&restarts.length===1);
  assert(events3.some(([n,p])=>n==='archive'&&p.action==='auto_restore'&&p.ok===false));
}
function bridge(){
  const files=new Map(),saves=[{name:'other'}];
  const log={made:0,read:0,downloads:0,opened:0};
  const api={
    async getArchiveList(){log.read++;return {saves};},
    createArchive(d){
      assert(!d.archiveUUID);
      const meta=d.archiveMetaData;
      assert(meta.name==='poolside_club_v'+VERSION&&meta.playtime===543);
      assert.equal(JSON.parse(meta.extra).metres,814);
      assert.equal(saves.length,1);
      saves.push({uuid:'slot',...meta});
      upload(d);
    },
    updateArchive(d){assert.equal(d.archiveUUID,'slot');upload(d);},
    getArchiveData(d){
      assert.equal(d.archiveUUID,'slot');assert.equal(d.archiveFileId,saves[1].fileId);
      files.set(d.targetFilePath,log.data);log.downloads++;
      d.success({filePath:d.targetFilePath});
    }
  };
  function upload(d){
    const fileId='test-'+(++log.made);
    Object.assign(saves[1],d.archiveMetaData,{fileId,modifiedTime:1234});
    log.data=files.get(d.archiveFilePath);
    d.success({uuid:'slot',fileId});
  }
  const fs={
    writeFile(d){assert.equal(d.encoding,'utf8');files.set(d.filePath,d.data);d.success({});},
    readFile(d){assert.equal(d.encoding,'utf8');d.success({data:files.get(d.filePath)});},
    unlink(d){assert(d.filePath.startsWith('tapfile://usr/swim_'));files.delete(d.filePath);d.success({});}
  };
  const tap={env:{USER_DATA_PATH:'tapfile://usr'},getFileSystemManager:()=>fs,getCloudSaveManager(){log.opened++;return api;}};
  return {log,tap,api,fs,saves,files};
}
module.exports=async function archive(visit){
  device();
  multiSourceDevice();
  await autoCloud();
  assert(!createArchive({},{}));
  const {log,tap,api,fs,saves,files}=bridge();
  const c=createClub({load:()=>({v:VERSION,hand:'male',stats:{all:{meters:814.734,seconds:543.62,visits:4}},coins:83,tickets:4})});
  const restarts=[],client=()=>createArchive(tap,{restart:d=>{restarts.push(d);return true;}});
  let cloud=client();
  const t=visit(c,{host:{archive:cloud}});
  const press=t.press,after=()=>new Promise(r=>setImmediate(r));
  press('open','settings');
  assert(t.layer('panel').d.links.some(x=>x.id==='archive'));
  assert.equal(log.opened,0);
  press('link','archive');await after();assert.equal(t.view.panel,'archive');
  press('backup');press('cancel');await after();assert.equal(log.made,0);
  press('backup');press('apply-archive');await after();
  assert.equal(log.made,1);assert.equal(files.size,0);
  const entry=t.layer('panel').d.remote;
  assert.equal(entry.fileId,'test-1');
  assert(!/nickname|avatarUrl|photo|accessToken/i.test(log.data));
  const data=c.archive();
  assert(!(await cloud.upload(entry,data)).ok);
  assert(!(await client().upload(null,data)).ok);
  assert.equal(log.made,1);
  cloud=client();
  const moved=await cloud.upload(entry,data);assert(moved.ok&&moved.entry.fileId==='test-2');
  press('restore');press('apply-archive');await after();
  assert.equal(log.downloads,0);assert.equal(restarts.length,0);
  assert(t.layer('panel').d.error);
  press('refresh');await after();
  press('restore');press('apply-archive');press('close');await after();
  assert.equal(restarts.length,0);
  press('link','archive');await after();
  c.setSetting('quality','high');c.setSetting('fps',30);c.setSetting('scale',90);
  press('restore');press('apply-archive');await after();assert.equal(restarts.length,1);
  assert.deepEqual([restarts[0].settings.quality,restarts[0].settings.fps],['high',30]);
  assert.equal(restarts[0].settings.scale,90);
  assert.equal(restarts[0].stats.all.meters,814.734);
  assert.equal(files.size,0);
  const raw=JSON.parse(log.data);
  raw.data.shop.owned.corona=1;log.data=JSON.stringify(raw);
  assert(!(await cloud.download(moved.entry)).ok,'altered data');
  log.data='{';assert(!(await cloud.download(moved.entry)).ok,'malformed data');
  assert.equal(files.size,0);
  api.updateArchive=d=>d.fail({errCode:400001});
  assert.match((await client().upload(moved.entry,data)).message,/分钟/);
  fs.writeFile=d=>d.fail({errno:123});
  assert(!(await client().upload(moved.entry,data)).ok);
  assert.equal(files.size,0);
  saves.push({...saves[1],uuid:'conflict'});
  const conflictRead=await cloud.read();
  assert(!conflictRead.ok&&/冲突/.test(conflictRead.message),'two matching slots');
  const unsupported=createArchive({env:{USER_DATA_PATH:'tapfile://usr'},getFileSystemManager:()=>fs,getCloudSaveManager:()=>({})},{restart:()=>true});
  const noApi=await unsupported.read();
  assert(!noApi.ok&&/不支持/.test(noApi.message));
  press('close');press('close');press('join');press('pause');press('open','settings');
  assert(!c.archive()&&!t.layer('panel').d.links.some(x=>x.id==='archive'));
  // Transient createArchive/updateArchive network failures must NOT consume the 60s cooldown;
  // confirmed success DOES trigger the 60s cooldown, and concurrent calls stay locked by busy.
  {
    const b=bridge(),cl=createArchive(b.tap,{restart:()=>true});
    const origCreate=b.api.createArchive,origUpdate=b.api.updateArchive;
    let failOnce=true;
    b.api.createArchive=d=>{if(failOnce){failOnce=false;d.fail({errCode:-1});return;}origCreate(d);};
    const r1=await cl.upload(null,data);
    assert(!r1.ok&&/未能确认备份/.test(r1.message));
    const r2=await cl.upload(null,data);
    assert(r2.ok&&r2.entry.fileId==='test-1','retry right after createArchive failure must not hit 60s cooldown');
    const r3=await cl.upload(r2.entry,data);
    assert(!r3.ok&&/秒后再备份/.test(r3.message),'confirmed createArchive must enforce 60s cooldown');
    // Update path: transient failure + in-flight busy lock + immediate retry + cooldown after success.
    const cl2=createArchive(b.tap,{restart:()=>true});
    let releaseUpdate;
    b.api.updateArchive=d=>{releaseUpdate=()=>d.fail({errCode:-1});};
    const pending=cl2.upload(r2.entry,data);
    await after();
    const overlap=await cl2.upload(r2.entry,data);
    assert(!overlap.ok&&/还未结束/.test(overlap.message),'in-flight backup must reject concurrent upload');
    releaseUpdate();
    const u1=await pending;
    assert(!u1.ok&&/未能确认备份/.test(u1.message));
    b.api.updateArchive=origUpdate;
    const u2=await cl2.upload(r2.entry,data);
    assert(u2.ok&&u2.entry.fileId==='test-2','retry right after updateArchive failure must not hit 60s cooldown');
    const u3=await cl2.upload(u2.entry,data);
    assert(!u3.ok&&/秒后再备份/.test(u3.message),'confirmed updateArchive must enforce 60s cooldown');
  }
  console.log('Verified TapTap H5 manual backup, restore, conflict detection, cooldown recovery, storage error reporting, local flush protection and temp file cleanup');
};
