'use strict';
const assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {deviceStore,createArchive}=require('../src/platform/archive.js');
const {storageKey}=require('../src/meta/profile.js');
const key=storageKey(false),name='poolside_club_v4';
function bridge(){
  const files=new Map(),payloads=new Map(),saves=[],updates=[];
  let seq=0;
  const fs={
    writeFile(d){files.set(d.filePath,d.data);d.success({});},
    readFile(d){if(files.has(d.filePath))d.success({data:files.get(d.filePath)});else d.fail({errno:1300002});},
    unlink(d){files.delete(d.filePath);d.success({});}
  };
  function write(d){
    const uuid=d.archiveUUID||'u'+seq,fileId='f'+(++seq);
    const slot=saves.find(s=>s.uuid===uuid)||{};
    if(!slot.uuid)saves.push(slot);
    updates.push(uuid);
    Object.assign(slot,d.archiveMetaData,{uuid,fileId,modifiedTime:1700000000+seq});
    payloads.set(fileId,files.get(d.archiveFilePath));
    d.success({uuid,fileId});
  }
  const api={
    getArchiveList:async()=>({saves:structuredClone(saves)}),createArchive:write,updateArchive:write,
    getArchiveData(d){
      if(!payloads.has(d.archiveFileId))return d.fail({errCode:400002});
      files.set(d.targetFilePath,payloads.get(d.archiveFileId));d.success({filePath:d.targetFilePath});
    }
  };
  const tap={env:{USER_DATA_PATH:'test'},getCloudSaveManager:()=>api,getFileSystemManager:()=>fs};
  return {tap,api,saves,payloads,updates,files,fs};
}
function local(){
  const kv=new Map(),win={localStorage:{getItem:k=>kv.get(k),setItem:(k,v)=>kv.set(k,v),removeItem:k=>kv.delete(k)},location:{reload(){}}};
  return {kv,win};
}
function swim(c,m,event){
  assert(c.admit('sunset',event));c.track('stroke');c.track('distance',{meters:m});
  c.track('time',{dt:m/2,moving:true});c.leave();c.dismiss();c.flush();
  return c.archive();
}
function seed(m){
  const c=createClub();c.setHand('male');return swim(c,m);
}
async function policyBoundary(){
  const b=bridge(),open=()=>createArchive(b.tap,{restart(){throw Error('unsafe auto restore');}});
  const upload=await open().upload(null,seed(70));
  assert(upload.ok);
  assert((await open().autoBackup(seed(90))).ok);
  const page=await open().read(),manual=b.saves[0],next=seed(120);
  assert.equal(page.entry.kind,'auto');
  const write=b.fs.writeFile,original=manual.extra;
  // A mutable SDK response can change between staging and committing without
  // changing the file id, UUID or time. Neither writer may cross that boundary.
  b.api.getArchiveList=async()=>({saves:b.saves});
  for(const auto of [false,true]){
    b.fs.writeFile=d=>{write(d);manual.extra='{"v":5}';};
    const result=await (auto?open().autoBackup(next):open().upload(page.entry,next));
    assert.equal(b.updates.length,2,'metadata changed during staging');
    assert.equal(result.stage,'conflict');
    manual.extra=original;
  }
  b.fs.writeFile=write;
  manual.extra=JSON.stringify({...JSON.parse(original),past:['revised']});
  assert.equal((await open().upload(page.entry,next)).stage,'conflict');
  manual.extra=original;
  assert.equal((await open().upload({...page.entry,manualRef:null},next)).stage,'conflict');
  for(const bad of [null,{}, {name:'  '},{name,uuid:'bad',fileId:' '},{name:'poolside_club_v5',uuid:'future',fileId:'f5'}]){
    b.saves.push(bad);
    const partial=await open().read();
    assert(partial.ok&&!partial.canUpload&&partial.errors.length===1);
    assert.equal(partial.entries.length,2);
    assert((await open().download(partial.entries[0])).ok);
    assert(!(await open().upload(partial.entry,next)).ok);
    assert(!(await open().autoBackup(next)).ok);
    assert(!(await open().autoRestore()).ok);
    b.saves.pop();
  }
  assert.equal(b.updates.length,2);
  const success=await open().upload(page.entry,next);
  assert(success.ok&&success.entry.uuid===manual.uuid);
  assert((await open().history()).entries.some(e=>e.metres===70));
  console.log('Verified metadata-only races, pinned manual targets, partial reads and strict writes');
}
async function safety(){
  await policyBoundary();
  const peer=bridge(),first=createArchive(peer.tap,{}),another=createArchive(peer.tap,{});
  const results=await Promise.all([first.autoBackup(seed(60)),another.autoBackup(seed(70))]);
  assert.equal(peer.updates.length,1);
  assert.equal(results[1].stage,'busy');
  const knownEntry=peer.saves[0];
  knownEntry.updatedAt=1788888123456;delete knownEntry.modifiedTime;
  assert.equal((await first.read()).entry.at,knownEntry.updatedAt);
  peer.saves.length=0;
  assert.equal((await first.read()).canUpload,false);
  assert(!(await first.upload(null,seed(120))).ok);
  assert.equal(peer.updates.length,1);
  await require('./archive-faults.cjs')({bridge,seed,swim});
  await require('./save-gate.cjs')({bridge,seed,swim});
  const b=bridge(),issues=[];
  const open=(d={})=>createArchive(b.tap,d,{diagnose:s=>issues.push(s)});
  const manual=await open().upload(null,seed(100));
  assert(manual.ok);
  const pinned=structuredClone(b.saves[0]);
  for(const m of [120,140,160,180])assert((await open().autoBackup(seed(m))).ok);
  assert.equal(b.saves.length,3);
  assert.deepEqual(b.saves[0],pinned);
  assert(!b.updates.slice(1).includes(pinned.uuid));
  const page=await open().read();
  assert.deepEqual(page.entries.map(x=>x.metres),[180,160,100]);
  assert(page.entries.every(x=>x.at>=1700000000000&&x.seconds>0&&x.tickets===2));
  const old=await open().history(()=>false);
  assert.deepEqual(old.entries.map(x=>x.metres).sort(),[120,140]);
  assert((await open().download(old.entries[0])).ok);
  const count=b.updates.length;
  const blank=createClub();blank.setHand('female');
  for(const snap of [seed(1),blank.archive(),{info:{level:30,metres:999999},data:{v:4,hand:'male'}}]){
    assert(!(await open().upload(page.entry,snap)).ok);
    assert(!(await open().autoBackup(snap)).ok);
  }
  const grown=seed(200);
  assert(!(await open().upload(manual.entry,grown)).ok);
  const raw=b.payloads.get(pinned.fileId);
  for(const [corrupt,stage] of [['{','cloud_parse'],['{}','cloud_schema'],[JSON.stringify({...JSON.parse(raw),checksum:0}),'cloud_checksum']]){
    b.payloads.set(pinned.fileId,corrupt);
    const p=await open().read();
    assert.equal(p.errors[0].stage,stage);assert(!p.canUpload&&p.entries.length===2);
    assert(!(await open().upload(p.entry,grown)).ok);
    assert(!(await open().autoBackup(grown)).ok);
    assert(!(await open().autoRestore()).ok);
    assert(issues.includes(stage));
  }
  b.payloads.delete(pinned.fileId);
  assert.equal((await open().read()).errors[0].stage,'cloud_download');
  b.payloads.set(pinned.fileId,raw);
  const get=b.fs.readFile;b.fs.readFile=d=>d.fail({});
  assert.equal((await open().read()).errors[0].stage,'cloud_file');
  b.fs.readFile=get;
  const write=b.fs.writeFile;
  b.fs.writeFile=d=>write({...d,data:d.data.slice(0,-1)});
  assert.equal((await open().upload(page.entry,grown)).stage,'cloud_temp_verify');
  assert.equal((await open().autoBackup(grown)).stage,'cloud_temp_verify');
  assert.equal(b.updates.length,count);
  b.fs.writeFile=write;
  b.saves.push({...pinned,uuid:'fork'});
  const fork=await open().read();
  assert(fork.conflict&&!fork.canUpload&&fork.entries.length===4);
  assert(!(await open().autoBackup(grown)).ok&&!(await open().upload(fork.entry,grown)).ok);
  b.saves.pop();
  const list=b.api.getArchiveList;
  b.api.getArchiveList=async()=>{throw Error();};
  assert.equal((await open().read()).stage,'cloud_list');
  b.api.getArchiveList=list;
  assert.equal(count,b.updates.length);
  b.saves[0].name=name;b.saves[0].createdTime=b.saves[0].modifiedTime;delete b.saves[0].modifiedTime;
  const legacy=structuredClone(b.saves[0]);
  const fresh=await open().read();
  assert(fresh.entries.find(e=>e.kind==='legacy').at===legacy.createdTime*1000);
  b.api.createArchive=d=>d.fail({errCode:400003});
  assert.equal((await open().upload(fresh.entry,grown)).stage,'cloud_full');
  assert((await open().autoBackup(grown)).ok);
  assert.deepEqual(b.saves[0],legacy);
  // Never overwrite a paid-in-time entitlement with a higher XP total.
  const vip=seed(50);vip.data.ads.rewarded=15;
  const protectedCloud=bridge();
  const client=()=>createArchive(protectedCloud.tap,{});
  const savedVIP=await client().upload(null,vip);
  assert(savedVIP.ok);
  assert(!(await client().autoBackup(grown)).ok);
  assert(!(await client().upload(savedVIP.entry,grown)).ok);
  assert.equal(protectedCloud.updates.length,1);
  const {kv,win}=local(),stages=[];
  for(const broken of ['{','{}',JSON.stringify({...grown.data,v:5})]){
    kv.set(key,broken);
    const d=deviceStore(win,false,null,s=>stages.push(s));d.load();
    assert(d.unsafe&&!d.save(grown.data)&&!d.restart(grown.data));assert.equal(kv.get(key),broken);
    assert(!(await open(d).autoBackup(grown)).ok);
  }
  assert.deepEqual(stages,['ls_parse','ls_invalid','ls_future']);
  kv.set(key,JSON.stringify(seed(80).data));
  let d=deviceStore(win);d.load();
  assert(!d.restart(seed(30).data));
  assert(d.restart(grown.data));
  d=deviceStore(win);assert.equal(d.load().stats.all.meters,200);
  assert.equal(d.localCopies()[0].metres,80);
  kv.delete(key);d=deviceStore(win);d.load();
  const backupKey=key+'.recovery',history=kv.get(backupKey);
  kv.set(backupKey,JSON.stringify([{checksum:0},...JSON.parse(history)]));
  d=deviceStore(win);d.load();
  assert.equal(d.localCopies().length,1,'one broken record must not hide later recovery copies');
  kv.set(backupKey,history);
  const offline=createArchive(null,d),res=await offline.read();
  assert(!res.ok&&res.copies.length===1);
  const recovered=await offline.download(res.copies[0]);
  assert(recovered.ok&&offline.restart(recovered.data));
  kv.set(key,JSON.stringify(blank.archive().data));d=deviceStore(win);d.load();
  assert((await open(d).autoRestore()).ok);
  assert.equal(deviceStore(win).load().stats.all.meters,200);
  kv.set(key,JSON.stringify(seed(90).data));d=deviceStore(win);d.load();
  kv.set(key,JSON.stringify(grown.data));assert(!d.save(seed(100).data));
  assert.equal(JSON.parse(kv.get(key)).stats.all.meters,200);
  const mirror=local();
  const path='test/poolside_club_v4.json';
  b.files.set(path,JSON.stringify(grown.data));
  mirror.win.tap=b.tap;
  const delayed=deviceStore(mirror.win);
  assert(await delayed.hydrate());assert.equal(delayed.load().stats.all.meters,200);
  // A stale page must not write even the unaffected mirrors.
  const multi=local(),tapStore=new Map();
  multi.win.tap={...b.tap,getStorageSync:k=>tapStore.get(k),setStorageSync:(k,v)=>tapStore.set(k,v)};
  const stale=deviceStore(multi.win);
  await stale.hydrate();stale.load();
  const newer=seed(300).data;
  tapStore.set(key,JSON.stringify(newer));
  assert(!stale.save(seed(250).data));
  assert.equal(JSON.parse(multi.kv.get(key)).stats.all.meters,200);
  await stale.flushMirror();
  assert.equal(JSON.parse(b.files.get(path)).stats.all.meters,200);
  assert(!stale.restart(seed(350).data));
  const concurrent=local();concurrent.win.tap=b.tap;
  const writer=deviceStore(concurrent.win);
  await writer.hydrate();writer.load();
  assert(writer.save(seed(250).data));
  b.files.set(path,JSON.stringify(newer));
  assert(!await writer.flushMirror());
  assert.equal(JSON.parse(b.files.get(path)).stats.all.meters,300);
  assert(writer.unsafe&&!writer.restart(seed(350).data));
  const damaged=local();
  damaged.win.tap=b.tap;
  b.files.set(path,'{');
  const protectedMirror=deviceStore(damaged.win);
  assert(!await protectedMirror.hydrate());protectedMirror.load();
  assert(protectedMirror.unsafe&&protectedMirror.blocked&&!protectedMirror.save(seed(20).data));
  assert(!damaged.kv.has(key),'unverified old save must not start a new profile');
  damaged.kv.set(key,JSON.stringify(seed(10).data));
  const healthy=deviceStore(damaged.win);await healthy.hydrate();healthy.load();
  assert(healthy.unsafe&&healthy.save(seed(20).data));await healthy.flushMirror();healthy.close();
  await protectedMirror.flushMirror();
  assert.equal(b.files.get(path),'{');
  const badRead=local();
  badRead.kv.set(key,raw);
  badRead.win.localStorage.getItem=()=>{throw Error('transient');};
  const guarded=deviceStore(badRead.win);
  guarded.load();assert(guarded.unsafe&&!guarded.save(grown.data)&&!guarded.restart(grown.data));
  assert.equal(badRead.kv.get(key),raw);
  const quota=local(),prior=JSON.stringify(seed(55).data);
  quota.kv.set(key,prior);
  quota.win.localStorage.setItem=(k,v)=>{if(k!==key)throw Error('full');quota.kv.set(k,v);};
  const blocked=deviceStore(quota.win);
  blocked.load();assert(!blocked.restart(grown.data));
  assert.equal(quota.kv.get(key),prior);
  console.log('Verified isolated manual and automatic backups, legacy protection, invalid reads, history, stale writers and offline recovery');
}
// Optional checkout matrix: use the old game's own serializers on both sides
// of the SDK file boundary. No account, WebView or network is used.
async function upgrade(root){
  const old=require(root+'/src/meta/index.js'),platform=require(root+'/src/platform/archive.js');
  const b=bridge(),{kv,win}=local(),prev=platform.deviceStore(win,false);
  const c=old.createClub({load:prev.load,save:prev.save});
  c.setHand('female');c.signIn();
  const original=swim(c,225);
  assert((await platform.createArchive(b.tap,prev).upload(null,original)).ok);
  const cloud=createArchive(b.tap,{}),page=await cloud.read();
  assert.equal(page.entries[0].metres,225);
  const dl=await cloud.download(page.entries[0]);assert(dl.ok);
  const fromCloud=local();
  assert(deviceStore(fromCloud.win).restart(dl.data));
  for(const env of [win,fromCloud.win]){
    const store=deviceStore(env),next=createClub({load:store.load,save:store.save});
    const before=next.archive().data;
    for(const k of ['coins','tickets','hand','level','signin','shop','stats'])assert.partialDeepStrictEqual(before[k],original.data[k],k);
    const after=swim(next,65);
    assert(store.ok&&after.data.stats.all.meters===290);
    const restarted=createClub({load:deviceStore(env).load});
    assert.deepEqual(restarted.archive().data,after.data);
  }
  // Resume an interrupted legacy swim without consuming another ticket.
  const mid=local(),legacy=platform.deviceStore(mid.win,false);
  const active=old.createClub({load:legacy.load,save:legacy.save});
  active.setHand('male');assert(active.admit('sunset'));
  active.track('distance',{meters:14});active.flush();
  const remaining=active.tickets;
  const upgraded=deviceStore(mid.win);
  const resume=createClub({load:upgraded.load,save:upgraded.save});
  assert.equal(resume.active,'sunset');assert.equal(resume.tickets,remaining);
  resume.track('distance',{meters:11});resume.leave();resume.flush();
  assert(upgraded.ok);
  assert.equal(createClub({load:deviceStore(mid.win).load}).archive().data.stats.all.meters,25);
  assert(kv.has(key));
  assert((await createArchive(b.tap,{}).autoBackup(createClub({load:deviceStore(win).load}).archive())).ok);
  assert.equal(b.saves[0].fileId,'f1');
  console.log('Upgraded local and cloud, continued and restarted',root);
}
module.exports=safety;
if(require.main===module)(async()=>{await safety();for(const root of process.argv.slice(2))await upgrade(root);})();
