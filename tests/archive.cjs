'use strict';
const assert=require('node:assert/strict');
const {createArchive,deviceStore,saveFileName,hasProgress,isRemoteNewer}=require('../src/platform/archive.js');
const {createClub}=require('../src/meta/index.js');
const {VERSION,storageKey}=require('../src/meta/profile.js');

const sample=patch=>({...createClub({load:()=>({v:VERSION,hand:'female'})}).archive().data,...patch});
function device(){
  let value,history,called=0,fail=false,quota=false;
  const warnings=[],errors=[];
  const quotaErr=Object.assign(Error('QuotaExceededError'),{name:'QuotaExceededError'});
  const win={localStorage:{
    getItem:key=>key===storageKey(false)?value:history,
    setItem(key,v){if(quota)throw quotaErr;if(key===storageKey(false))value=v;else history=v;},
    removeItem(){value=null;}
  },console:{warn(...a){warnings.push(a);}},location:{reload(){if(fail)throw Error('unavailable');called++;}}};
  const d=deviceStore(win,false,err=>errors.push(err));
  assert(d.ok&&d.lastError===null);
  assert(d.save(sample({coins:45}))&&d.ok&&d.lastError===null);
  // QuotaExceededError never crashes, surfaces lastError/ok/onError, throttles console.warn per streak, and clears on recovery.
  quota=true;
  assert.equal(d.save(sample({coins:50})),false);
  assert(!d.ok&&d.lastError===quotaErr&&warnings.length===1&&errors.length===1);
  assert.equal(d.save(sample({coins:51})),false);
  assert(!d.ok&&d.lastError===quotaErr&&warnings.length===1&&errors.length===2);
  assert.equal(d.restart(sample({coins:60})),false);
  assert(!d.ok&&d.lastError===quotaErr&&called===0);
  quota=false;
  assert(d.save(sample({coins:45}))&&d.ok&&d.lastError===null);
  quota=true;
  assert.equal(d.save(sample({coins:52})),false);
  assert(!d.ok&&d.lastError===quotaErr&&warnings.length===2);
  quota=false;
  assert(d.save(sample({coins:45}))&&d.ok&&d.lastError===null);
  fail=true;assert(!d.restart(sample({coins:72})));
  assert.equal(d.load().coins,45);
  fail=false;assert(d.restart(sample({coins:72})));
  assert.equal(d.save(sample({coins:46})),false);assert.equal(d.load().coins,72);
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
  const lv5=sample({v:VERSION,hand:'female',level:{xp:3000,claimed:1},stats:{all:{meters:800,visits:5,seconds:600}},coins:120,shop:{owned:{band1:1}}});
  const lv1=sample({v:VERSION,hand:'female',level:{xp:0,claimed:1},stats:{all:{meters:0,visits:0,seconds:0}},coins:0,shop:{owned:{}}});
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
async function asyncMirrorAndGuards(){
  const ls=new Map(),files=new Map(),events=[],order=[];
  const key=storageKey(false),filePath='tapfile://usr/'+saveFileName(false);
  const lv4=sample({v:VERSION,hand:'male',level:{xp:1500,claimed:1},stats:{all:{meters:814.734,seconds:543.62,visits:4}},coins:88,shop:{owned:{deep_weave:1,nail_nude:1}}});
  const lv4Next={...lv4,coins:99};
  // 1. Async-only FileSystemManager: hydrate recovers wiped localStorage.
  files.set(filePath,JSON.stringify(lv4));
  let writeCount=0,holdWrite=null,reloadCount=0;
  const fsAsync={
    readFile({filePath:p,success,fail}){
      setImmediate(()=>{
        if(files.has(p))success({data:files.get(p)});
        else fail({errno:1300002,errMsg:'no such file or directory'});
      });
    },
    writeFile({filePath:p,data,success,fail}){
      writeCount++;
      const finish=()=>{files.set(p,data);order.push('write:'+writeCount);success({});};
      if(holdWrite)holdWrite=finish;
      else setImmediate(finish);
    }
  };
  const win={
    localStorage:{
      getItem:k=>ls.has(k)?ls.get(k):null,
      setItem:(k,v)=>{ls.set(k,String(v));},
      removeItem:k=>{ls.delete(k);}
    },
    tap:{env:{USER_DATA_PATH:'tapfile://usr'},getFileSystemManager:()=>fsAsync},
    location:{reload(){order.push('reload');reloadCount++;}},
    console:{warn(){}}
  };
  const d=deviceStore(win,false);
  assert.equal(await d.hydrate(),true);
  assert.equal(d.load().coins,88);
  assert.equal(JSON.parse(ls.get(key)).coins,88,'hydrate heals wiped localStorage');
  // 2. Single-flight async write queue + flushMirror waits for in-flight write & queued update.
  holdWrite=true;
  assert(d.save(lv4));
  const flushing1=d.flushMirror();
  await new Promise(r=>setImmediate(r));
  const inFlight=holdWrite;
  holdWrite=null;
  assert(d.save({...lv4,coins:91}));
  inFlight();
  await flushing1;
  assert.equal(JSON.parse(files.get(filePath)).coins,91,'again-queued write lands before flush resolves');
  // 3. restart() waits for async writeFile callback BEFORE calling location.reload().
  order.length=0;
  holdWrite=true;
  const restarting=d.restart(lv4Next);
  await new Promise(r=>setImmediate(r));
  assert.equal(reloadCount,0,'must NOT reload before async mirror write completes');
  assert.equal(d.save({...lv4Next,coins:1}),false,'sealed immediately before reload');
  const finishRestartWrite=holdWrite;holdWrite=null;
  finishRestartWrite();
  assert.equal(await restarting,true);
  assert.equal(reloadCount,1);
  assert(order.indexOf('reload')>0&&order[order.length-1]==='reload');
  d.close();

  // 4. Non-1300002 readFile error must NOT allow mirror writes to clobber untouched file.
  const untouched=new Map([[filePath,'PRESERVED']]);
  let errWriteCalls=0;
  const dErr=deviceStore({
    localStorage:{getItem:()=>null,setItem(){throw Error('blocked');},removeItem(){}},
    tap:{env:{USER_DATA_PATH:'tapfile://usr'},getFileSystemManager:()=>({
      readFile({fail}){setImmediate(()=>fail({errno:1300005,errMsg:'io error'}));},
      writeFile(){errWriteCalls++;}
    })},
    location:{reload(){}},console:{warn(){}}
  },false);
  assert.equal(await dErr.hydrate(),false);
  assert.equal(dErr.save(lv4),false);
  assert.equal(dErr.storageLost,true,'all local backends failed -> storageLost=true');
  assert.equal(errWriteCalls,0,'must not overwrite mirror after transient read error');
  assert.equal(untouched.get(filePath),'PRESERVED');
  dErr.close();

  // 5. sessionStorage infinite-reload guard on autoRestore.
  const b=bridge(),restarts=[];
  const seedClient=createArchive(b.tap,{restart:()=>true});
  const club=createClub({load:()=>lv4});
  const seeded=await seedClient.upload(null,club.archive());
  assert(seeded.ok);
  const sess=new Map();
  const sessionStore={getItem:k=>sess.has(k)?sess.get(k):null,setItem:(k,v)=>{sess.set(k,String(v));}};
  const c1=createArchive(b.tap,{restart:d=>{restarts.push(d);return true;}},{event:(n,p)=>events.push([n,p]),session:sessionStore});
  const r1=await c1.autoRestore();
  assert(r1.ok&&restarts.length===1);
  assert.equal(sess.get('poolside.pulled'),seeded.entry.fileId);
  const r2=await c1.autoRestore();
  assert(!r2.ok&&r2.blocked===true&&restarts.length===1,'blocks repeat auto-reload of same fileId');
  const cThrow=createArchive(b.tap,{restart:()=>{throw Error('must not reload');}},{session:{getItem(){throw Error();},setItem(){throw Error();}}});
  const r3=await cThrow.autoRestore();
  assert(!r3.ok&&r3.blocked===true,'blocks auto-reload when sessionStorage is unreadable');

  // 6. onRemoteNewer + checkRemote + flushBackup.
  const newerSeen=[];
  const lowClub=createClub({load:()=>({v:VERSION,hand:'male',stats:{all:{meters:10,seconds:8,visits:1}},coins:2,tickets:2})});
  const cNew=createArchive(b.tap,{restart:()=>true},{onRemoteNewer:e=>newerSeen.push(e)});
  const checked=await cNew.checkRemote(()=>lowClub.archive());
  assert(checked.ok&&newerSeen.length===1&&newerSeen[0].fileId===seeded.entry.fileId);
  cNew.dispose();
  // scheduleBackup / flushBackup uploads pending change immediately on exit flush.
  const b2=bridge(),c2=createArchive(b2.tap,{restart:()=>true});
  c2.scheduleBackup(()=>club.archive());
  c2.flushBackup(()=>club.archive());
  await new Promise(r=>setTimeout(r,30));
  assert.equal(b2.log.made,1,'flushBackup runs deferred upload immediately');
  c2.dispose();
  // 7. Incomparable totals, future schemas, legacy metadata and untrusted ancestry.
  {
    const a={level:2,metres:100,coins:5},b={level:1,metres:500,coins:99};
    assert(isRemoteNewer(a,b),'a higher level does not replace a longer distance');
    assert.equal(isRemoteNewer(b,a),true,'lower level loses to higher level with fewer metres');
    assert.equal(isRemoteNewer({level:2,metres:100,coins:200},{level:2,metres:100,coins:50}),false,'same level/metres after spending coins is not older');
    assert.equal(isRemoteNewer({level:9,metres:9999},{v:VERSION+1,level:1,metres:0}),true,'future schema always blocks overwrite');
    // Future extra.v guard refuses autoBackup, upload, download, and autoRestore.
    const bf=bridge(),noticed=[];
    const futureSave={uuid:'future-slot',name:'poolside_club_v'+VERSION,fileId:'future-1',modifiedTime:2000,saveSize:100,
      extra:JSON.stringify({v:VERSION+1,level:1,metres:0,coins:0})};
    bf.saves.push(futureSave);
    let fRestarts=0;
    const cf=createArchive(bf.tap,{restart:()=>{fRestarts++;return true;}},{onRemoteNewer:e=>noticed.push(e)});
    const fRead=await cf.read();
    assert(fRead.ok&&fRead.entry.future===true);
    const fAuto=await cf.autoBackup(club.archive());
    assert(fAuto.skipped&&fAuto.reason==='future_version'&&bf.log.made===0&&noticed.length===1);
    assert(!(await cf.upload(fRead.entry,club.archive())).ok&&bf.log.made===0);
    assert(!(await cf.autoRestore()).ok&&fRestarts===0);
    assert(!(await cf.download(fRead.entry)).ok);
    cf.dispose();
    // Legacy metadata-less slot triggers judge() download probe before autoBackup / autoRestore.
    const bl=bridge();
    const clSeed=createArchive(bl.tap,{restart:()=>true});
    const highSeed=await clSeed.upload(null,club.archive());
    assert(highSeed.ok);
    bl.saves[1].extra=''; // Simulate legacy build without extra metadata.
    let lRestarts=0;
    const clProbe=createArchive(bl.tap,{restart:()=>{lRestarts++;return true;}});
    const lowSnap=lowClub.archive();
    const blockedLegacy=await clProbe.autoBackup(lowSnap);
    assert(blockedLegacy.skipped&&blockedLegacy.reason==='remote_newer'&&bl.log.downloads===2&&bl.log.made===1);
    const restoredLegacy=await clProbe.autoRestore();
    assert(restoredLegacy.ok&&lRestarts===1&&bl.log.downloads===3);
    clProbe.dispose();
    // An ancestor hint must not hide an unreadable slot.
    const bd=bridge();
    const childSlot={uuid:'head-uuid',name:'poolside_club_v'+VERSION,fileId:'head-2',modifiedTime:2000,saveSize:100,
      extra:JSON.stringify({v:VERSION,level:3,metres:250,coins:50,writer:'w_a',rev:2,past:['old-1']})};
    const oldSlot={uuid:'old-uuid',name:'poolside_club_v'+VERSION,fileId:'old-1',modifiedTime:1000,saveSize:100,
      extra:JSON.stringify({v:VERSION,level:2,metres:100,coins:20,writer:'w_a',rev:1,past:[]})};
    bd.saves.push(oldSlot,childSlot);
    const cd=createArchive(bd.tap,{restart:()=>true});
    const dagRead=await cd.read();
    assert(dagRead.conflict&&!dagRead.canUpload&&dagRead.errors.length===2,'metadata ancestry never proves an unreadable archive safe');
    cd.dispose();
  }
}
function bridge(){
  const files=new Map(),saves=[{name:'other'}];
  const log={made:0,read:0,downloads:0,opened:0};
  const api={
    async getArchiveList(){log.read++;return {saves};},
    createArchive(d){
      assert(!d.archiveUUID);
      const meta=d.archiveMetaData;
      assert(meta.name.startsWith('poolside_club_v'+VERSION+'_')&&meta.playtime===543);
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
  await asyncMirrorAndGuards();
  // Simulate the real ticket button, including the success popup and ad lock.
  {
    let unavailable=true,plays=0,value=sample({tickets:2,coins:8,ads:{rewarded:14}});
    const c=createClub({load:()=>value,save:data=>{if(unavailable)return false;value=data;},
      showAd:()=>{plays++;return true;}});
    const backups=[],t=visit(c,{host:{backup:urgent=>backups.push(urgent)}});
    t.ok();t.press('tickets');await new Promise(r=>setImmediate(r));
    assert(t.ui.toasts.some(x=>x.text.includes('重试保存')));
    assert.notEqual(t.layer('pop')?.d?.title,'泳券到手');
    assert(backups.includes(true)&&c.vip&&c.saveFailed);
    t.press('tickets');assert.equal(plays,1);
    unavailable=false;assert(await c.retrySave());assert(await c.retrySave());
    assert.equal(value.tickets,8);assert.equal(value.coins,208);assert.equal(value.ads.rewarded,15);
  }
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
  data.data.coins++;
  const moved=await cloud.upload(entry,data);assert(moved.ok&&moved.entry.fileId==='test-2');
  const beforeStale=log.downloads;press('restore');press('apply-archive');await after();
  assert.equal(log.downloads,beforeStale);assert.equal(restarts.length,0);
  assert(t.layer('panel').d.error);
  press('refresh');await after();
  press('restore');press('cancel');press('close');await after();
  assert.equal(restarts.length,0);
  press('link','archive');await after();
  c.setSetting('quality','high');c.setSetting('fps',30);c.setSetting('scale',90);
  press('restore');press('apply-archive');await after();assert.equal(restarts.length,1);
  assert.deepEqual([restarts[0].settings.quality,restarts[0].settings.fps],['high',30]);
  assert.equal(restarts[0].settings.scale,90);
  assert.equal(restarts[0].stats.all.meters,814.734);
  assert.equal(files.size,0);
  const good=log.data,raw=JSON.parse(log.data);
  raw.data.shop.owned.corona=1;log.data=JSON.stringify(raw);
  assert(!(await cloud.download(moved.entry)).ok,'altered data');
  log.data='{';assert(!(await cloud.download(moved.entry)).ok,'malformed data');
  assert.equal(files.size,0);
  log.data=good;data.data.coins++;
  api.updateArchive=d=>d.fail({errCode:400001});
  assert.match((await client().upload(moved.entry,data)).message,/分钟/);
  fs.writeFile=d=>d.fail({errno:123});
  assert(!(await client().upload(moved.entry,data)).ok);
  assert.equal(files.size,0);
  saves.push({...saves[1],uuid:'conflict'});
  const conflictRead=await cloud.read();
  assert(conflictRead.conflict&&!conflictRead.canUpload,'two matching slots');
  const unsupported=createArchive({env:{USER_DATA_PATH:'tapfile://usr'},getFileSystemManager:()=>fs,getCloudSaveManager:()=>({})},{restart:()=>true});
  const noApi=await unsupported.read();
  assert(!noApi.ok&&/不支持/.test(noApi.message));
  press('close');press('close');press('join');press('pause');press('open','settings');
  assert(!c.archive()&&t.layer('panel').d.links.some(x=>x.id==='archive'));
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
    data.data.coins++;
    const cl2=createArchive(b.tap,{restart:()=>true});
    let releaseUpdate;
    b.api.updateArchive=d=>{releaseUpdate=()=>d.fail({errCode:-1});};
    const pending=cl2.upload(r2.entry,data);
    await after();
    const overlap=await cl2.upload(r2.entry,data);
    assert(!overlap.ok&&/核对存档/.test(overlap.message),'in-flight backup must reject concurrent upload');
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
