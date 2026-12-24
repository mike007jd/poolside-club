'use strict';
// A device file that cannot be read must not lock out a player with no known
// save, and an older save behind it must survive the new game.
const assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {deviceStore,createArchive}=require('../src/platform/archive.js');
const {hostError}=require('../src/platform/host-error.js');
const {validate}=require('../tools/tap-events.cjs');
const {storageKey}=require('../src/meta/profile.js');
const key=storageKey(false),path='test/poolside_club_v4.json';
const raw=JSON.stringify,meters=v=>JSON.parse(v).stats.all.meters;

module.exports=async function gate({bridge,seed,swim}){
  // Ten weeks of play from a build that kept no transaction counters.
  const old=seed(9000).data;
  delete old.transactions;
  Object.assign(old,{coins:4200,tickets:6});old.signin.total=52;
  // The bridge never answers. Shorten the device timers, not the test.
  async function hurry(run){
    const real=global.setTimeout;
    global.setTimeout=(f,ms,...a)=>real(f,ms/200,...a);
    try{return await run();}finally{global.setTimeout=real;}
  }
  const REPLY={
    unknown:d=>d.fail({errno:1300013,errMsg:'readFile:fail permission denied'}),
    hang(){},
    throws(){throw Error('bridge');},
    missing:d=>d.fail({errno:1300002,errMsg:'readFile:fail'}),
    missing2:d=>d.fail({errCode:1301112,errMsg:'readFile:fail'})
  };
  function host(mode,{sync=false,file=null}={}){
    const b=bridge(),kv={ls:new Map(),tap:new Map()},h={b,kv,mode,file,writes:0,reloads:0,issues:[],toasts:0};
    const api=m=>({get:k=>m.get(k)??null,put:(k,v)=>{m.set(k,v);},drop:k=>{m.delete(k);}});
    const ls=api(kv.ls),tap=api(kv.tap);
    Object.assign(b.tap,{getStorageSync:k=>tap.get(k)??'',setStorageSync:tap.put,removeStorageSync:tap.drop});
    const {readFile,writeFile}=b.fs;
    // A host that reports a missing file still reads one it has written.
    const answer=()=>!h.mode.startsWith('missing')||h.file==null?REPLY[h.mode]:null;
    if(sync)Object.assign(b.fs,{readFileSync(){
      const reply=answer();
      if(reply)reply({fail(e){throw e;}});
      if(h.file==null)throw {errno:1300002};
      return h.file;
    },writeFileSync(_,v){h.writes++;h.file=v;}});
    else{
      b.fs.readFile=d=>{
        if(d.filePath!==path)return readFile(d);
        const reply=answer();
        if(reply)return reply(d);
        if(h.file==null)d.fail({errno:1300002});else d.success({data:h.file});
      };
      b.fs.writeFile=d=>{
        if(d.filePath!==path)return writeFile(d);
        h.writes++;h.file=d.data;d.success({});
      };
    }
    const win={localStorage:{getItem:ls.get,setItem:ls.put,removeItem:ls.drop},tap:b.tap,location:{reload(){h.reloads++;}}};
    h.open=()=>hurry(async()=>{
      const d=deviceStore(win,false,()=>h.toasts++,(stage,error)=>h.issues.push([stage,error]));
      await d.hydrate();
      const loaded=d.load();
      if(d.blocked)return {d,blocked:true};
      const c=createClub({load:()=>loaded,save:d.save,serializes:true,confirmSave:d.flushMirror,showAd:()=>true});
      return {d,c,a:createArchive(b.tap,d,{onRemoteNewer:e=>h.newer=e})};
    });
    h.wipe=()=>{kv.ls.clear();kv.tap.clear();};
    return h;
  }
  const settle=d=>hurry(()=>d.flushMirror());
  const failures=[];
  async function test(name,run){
    try{await run();}catch(e){failures.push(name+' '+e.stack.split('\n').slice(0,5).join(' '));}
  }
  for(const sync of [false,true])for(const mode of Object.keys(REPLY)){
    if(sync&&mode==='hang')continue;
    const known=mode.startsWith('missing'),tag=' '+mode+(sync?' sync':'');
    await test('new player'+tag,async()=>{
      const h=host(mode,{sync});
      let {d,c,a,blocked}=await h.open();
      assert(!blocked,'locked out');
      assert(!d.unsafe&&!d.backupBlocked,'a new player has nothing to be warned about');
      c.setHand('female');c.flush();d.close();
      // Leaving before the first stroke stores a valid save without progress.
      ({d,c,a,blocked}=await h.open());
      assert(!blocked&&c.hand==='female','locked out on the second launch');
      assert(c.admit('sunset'));c.track('stroke');c.track('distance',{meters:30});c.leave();c.dismiss();
      assert(d.ok&&!c.saveFailed);
      const tickets=c.tickets,ad=await c.watch('tickets');
      assert(ad.ok&&c.tickets===tickets+3,'the video pays');
      assert(c.admit('sunset'));c.leave();c.dismiss();c.flush();
      await settle(d);d.retryPeers();await settle(d);
      assert(d.ok&&!h.toasts);
      assert.equal(h.writes>0,known,'the file is written only when it is known to be absent');
      d.close();
      ({d,c,a}=await h.open());
      assert.equal(c.read('all.meters'),30);assert.equal(c.tickets,tickets+3);assert.equal(c.wallet().vipAds,1);
      swim(c,20);assert(d.ok&&!c.saveFailed);d.close();
      ({d,c,a}=await h.open());assert.equal(c.read('all.meters'),50);
      // The new player's own backups keep working.
      assert((await hurry(()=>a.autoBackup(c.archive()))).ok);d.close();
    });
  }
  for(const sync of [false,true])for(const mode of ['unknown','hang','throws']){
    if(sync&&mode==='hang')continue;
    const tag=' '+mode+(sync?' sync':'');
    await test('hidden old file'+tag,async()=>{
      const h=host(mode,{sync,file:raw(old)});
      let {d,c,blocked}=await h.open();assert(!blocked);
      c.setHand('male');swim(c,40);
      // The bridge recovers mid-session: the session keeps saving and the file is left alone.
      h.mode='';
      d.retryPeers();await settle(d);
      swim(c,20);await settle(d);
      assert(d.ok&&!c.saveFailed);
      assert.equal(meters(h.kv.ls.get(key)),60);assert.equal(h.file,raw(old));
      h.mode=mode;d.close();
      // Still unreadable on the second launch, then recovering again.
      ({d,c}=await h.open());assert.equal(c.read('all.meters'),60);
      h.mode='';
      d.retryPeers();await settle(d);swim(c,10);await settle(d);
      assert(d.ok&&!c.saveFailed);
      assert.equal(h.file,raw(old));d.close();
      ({d,c}=await h.open());
      assert.equal(c.read('all.meters'),9000,'the ten-week save comes back');
      assert(d.localCopies().some(e=>e.metres===70),'the new game is still listed');
      await settle(d);assert.equal(meters(h.file),9000);d.close();
      // Another unreadable launch shows the new game again, still able to save beside the file.
      h.mode=mode;
      ({d,c}=await h.open());assert.equal(c.read('all.meters'),70);
      h.mode='';d.retryPeers();await settle(d);
      c.setSetting('calm',true);await settle(d);assert(d.ok&&!c.saveFailed);
      assert.equal(meters(h.file),9000);d.close();
      ({d,c}=await h.open());
      assert.equal(c.read('all.meters'),9000);assert(d.localCopies().some(e=>e.metres===70));
      swim(c,30);await settle(d);assert(await c.retrySave());
      assert.equal(meters(h.file),9030);d.close();
      ({d,c}=await h.open());assert.equal(c.read('all.meters'),9030);d.close();
    });
    await test('hidden file, old cloud'+tag,async()=>{
      const h=host(mode,{sync});
      assert((await createArchive(h.b.tap,{}).upload(null,{data:old})).ok);
      const cloud=raw(h.b.saves),payload=raw([...h.b.payloads]);
      let {d,c,a}=await h.open();
      c.setHand('male');swim(c,40);
      for(let i=0;i<2;i++){
        h.newer=null;
        assert(!(await hurry(()=>a.autoBackup(c.archive()))).ok);
        assert(h.newer,'the player is told about the other save');
        assert.equal(raw(h.b.saves),cloud);assert.equal(raw([...h.b.payloads]),payload);
        d.close();
        ({d,c,a}=await h.open());assert.equal(c.read('all.meters'),40);
      }
      // The picker can go back to it, keeping the new game as a copy and the file untouched.
      const page=await hurry(()=>a.read()),pick=page.entries[0];
      assert(pick.metres===9000&&!pick.lower&&!page.canUpload);
      const got=await hurry(()=>a.download(pick));
      assert(got.ok&&a.canRestore(got.data,c.archive().data));
      assert(await hurry(()=>a.restart(got.data)));assert.equal(h.reloads,1);assert.equal(h.writes,0);d.close();
      ({d,c,a}=await h.open());
      assert.equal(c.read('all.meters'),9000);assert(d.localCopies().some(e=>e.metres===40));
      const less=(await hurry(()=>a.read())).copies.find(e=>e.metres===40);
      assert(less.lower,'the smaller branch cannot replace the larger one');d.close();
    });
    await test('reinstall restores the cloud'+tag,async()=>{
      const h=host(mode,{sync}),session=new Map();
      assert((await createArchive(h.b.tap,{}).upload(null,{data:old})).ok);
      let {d,c}=await h.open();
      const a=createArchive(h.b.tap,d,{session:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v)}});
      assert((await hurry(()=>a.autoRestore())).ok);assert.equal(h.reloads,1);assert.equal(h.writes,0);d.close();
      ({d,c}=await h.open());assert.equal(c.read('all.meters'),9000);assert(d.ok&&!c.saveFailed);d.close();
    });
  }
  await test('small cloud save',async()=>{
    // Even a cloud save the new game outgrew in every number is another branch.
    const h=host('unknown'),tiny=seed(10).data;
    delete tiny.transactions;tiny.coins=0;tiny.tickets=0;
    assert((await createArchive(h.b.tap,{}).upload(null,{data:tiny})).ok);
    const cloud=raw(h.b.saves);
    const {d,c,a}=await h.open();
    c.setHand('male');swim(c,400);
    assert(!(await a.autoBackup(c.archive())).ok);assert.equal(raw(h.b.saves),cloud);d.close();
  });
  await test('damaged and newer sources stay protected',async()=>{
    for(const bad of ['{','{}',raw({...old,v:5})])for(const id of ['fs','ls','tap']){
      const h=host(id==='fs'?'':'unknown',{file:id==='fs'?bad:null});
      if(id!=='fs')h.kv[id].set(key,bad);
      const {d,blocked}=await h.open();
      assert(blocked,id+' '+bad.slice(0,8));
      assert(!d.save(seed(20).data)&&!(await d.restart(old)));
      assert.equal(id==='fs'?h.file:h.kv[id].get(key),bad);
      assert.equal(h.writes,0);d.close();
    }
    const h=host('unknown');h.b.tap.getStorageSync=()=>{throw Error('io');};
    assert((await h.open()).blocked,'a second unreadable source is not an empty one');
  });
  await test('error codes',async()=>{
    // An unlisted code never counts as a missing file, whatever its message says.
    for(const [error,known] of [[{errno:1300002},1],[{errCode:1300002},1],[{errno:1301112},1],[{code:'ENOENT'},1],
      [{errMsg:'readFile:fail no such file or directory'},1],[{errMsg:'file does not exist'},1],[Error('ENOENT: open'),1],
      [{errno:1300013,errMsg:'no such file or directory'},0],[{errCode:-1,errMsg:'file not found'},0],[{errMsg:'readFile:fail'},0]]){
      const h=host('');h.b.fs.readFile=d=>h.file==null?d.fail(error):d.success({data:h.file});
      const {d,c}=await h.open();c.setHand('male');
      await settle(d);
      assert.equal(h.writes>0,!!known,raw(error));
      assert.equal(h.issues.length,known?0:1);
      if(!known){assert.equal(h.issues[0][0],'fs_read');assert.equal(h.issues[0][1],error);}
      d.close();
    }
    // The numeric code survives on its own: the direct channel drops messages.
    for(const [error,fields] of [
      [{errno:1300013,errMsg:'readFile:fail\npermission denied '+'x'.repeat(99)},{err_code:1300013,err_msg:('readFile:fail permission denied '+'x'.repeat(99)).slice(0,80)}],
      [{errCode:'1301000'},{err_code:1301000}],[{errno:-1,errCode:7,errMsg:'io'},{err_code:-1,err_msg:'errCode 7 io'}],
      [{code:'EACCES',message:'denied'},{err_msg:'EACCES denied'}],[Error('bridge'),{err_msg:'bridge'}],[undefined,{}],[{},{}]]){
      assert.deepEqual(hostError(error),fields);
      validate('game_error',{source:'storage',reason:'fs_read',venue:'',stage:'boot',fatal:false,...hostError(error)});
    }
    const thrown=host('throws');(await thrown.open()).d.close();
    assert.equal(thrown.issues[0][0],'fs_read');assert.equal(thrown.issues[0][1].message,'bridge');
    const silent=host('hang');(await silent.open()).d.close();
    assert.equal(silent.issues[0][0],'fs_timeout');
  });
  assert.equal(failures.length,0,failures.join('\n'));
  console.log('Verified new games behind an unreadable device file, hidden old saves, cloud branches and protected sources');
};
