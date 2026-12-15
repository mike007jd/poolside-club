'use strict';
const assert=require('node:assert/strict');
const {createArchive,deviceStore}=require('../src/platform/archive.js');
const {createClub}=require('../src/meta/index.js');
const {VERSION,storageKey}=require('../src/meta/profile.js');

function device(){
  let value,called=0,fail=false;
  const win={localStorage:{
    getItem:key=>key===storageKey(false)?value:null,
    setItem(key,v){assert.equal(key,storageKey(false));value=v;},
    removeItem(){value=null;}
  },location:{reload(){if(fail)throw Error('unavailable');called++;}}};
  const d=deviceStore(win,false);
  d.save({coins:45});
  fail=true;assert(!d.restart({coins:72}));
  assert.deepEqual(d.load(),{coins:45});
  fail=false;assert(d.restart({coins:72}));
  d.save({coins:46});assert.equal(d.load().coins,72);
  assert.equal(called,1);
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
  console.log('Verified TapTap H5 manual backup, restore, conflict detection, local flush protection and temp file cleanup');
};
