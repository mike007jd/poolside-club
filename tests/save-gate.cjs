'use strict';
// A device file that cannot be read must not lock out a player with no known
// save, and an older save behind it must survive the new game.
const assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {deviceStore,createArchive}=require('../src/platform/archive.js');
const {hostError}=require('../src/platform/host-error.js');
const {validate}=require('../tools/tap-events.cjs');
const {storageKey}=require('../src/meta/profile.js');
const {hash}=require('../src/meta/calendar.js');
const key=storageKey(false),path='test/poolside_club_v4.json';
const raw=JSON.stringify,meters=v=>JSON.parse(v).stats.all.meters;

module.exports=async function gate({bridge,seed,swim}){
  // Ten weeks of play from a build that kept no transaction counters.
  const old=seed(9000).data;
  delete old.transactions;
  Object.assign(old,{coins:4200,tickets:6});old.signin.total=52;
  // Fire timers in due order once nothing else can run. Real time, however
  // short, lets a busy machine expire a limit before the reply it waits for.
  const due=[];
  let clock=0;
  async function hurry(run){
    const {setTimeout,clearTimeout}=global;
    global.setTimeout=(f,ms=0,...a)=>{const t={at:clock+ms,f:()=>f(...a)};due.push(t);return t;};
    global.clearTimeout=t=>{const i=due.indexOf(t);i<0?clearTimeout(t):due.splice(i,1);};
    let live=true;
    const work=(async()=>run())(),stop=()=>{live=false;};
    work.then(stop,stop);
    try{
      while(await new Promise(done=>setImmediate(done)),live){
        const t=due.sort((a,b)=>a.at-b.at).shift();
        if(t){clock=t.at;t.f();}
      }
      return await work;
    }finally{Object.assign(global,{setTimeout,clearTimeout});}
  }
  const REPLY={
    unknown:d=>d.fail({errno:1300013,errMsg:'readFile:fail permission denied'}),
    hang(){},
    throws(){throw Error('bridge');},
    missing:d=>d.fail({errno:1300002,errMsg:'readFile:fail'}),
    missing2:d=>d.fail({errCode:1301112,errMsg:'readFile:fail'})
  };
  // Pass another device's bridge as `b` to share its cloud. `next` overrides
  // the coming reads of the file, one entry each: a reply name or a delay.
  function host(mode,{sync=false,file=null,b=bridge()}={}){
    const kv={ls:new Map(),tap:new Map()},h={b,kv,mode,file,delay:0,next:[],writes:0,reloads:0,issues:[],toasts:0};
    const api=m=>({get:k=>m.get(k)??null,put:(k,v)=>{m.set(k,v);},drop:k=>{m.delete(k);}});
    const ls=api(kv.ls),tap=api(kv.tap);
    Object.assign(b.tap,{getStorageSync:k=>tap.get(k)??'',setStorageSync:tap.put,removeStorageSync:tap.drop});
    const {readFile,writeFile}=b.fs;
    // A host that reports a missing file still reads one it has written.
    const answer=()=>!h.mode.startsWith('missing')||h.file==null?REPLY[h.mode]:null;
    if(sync)Object.assign(b.fs,{readFileSync(){
      const reply=REPLY[h.next.shift()]||answer();
      if(reply)reply({fail(e){throw e;}});
      if(h.file==null)throw {errno:1300002};
      return h.file;
    },writeFileSync(_,v){h.writes++;h.file=v;}});
    else{
      b.fs.readFile=d=>{
        if(d.filePath!==path)return readFile(d);
        const turn=h.next.shift(),reply=REPLY[turn]||answer();
        if(reply)return reply(d);
        const done=()=>h.file==null?d.fail({errno:1300002}):d.success({data:h.file}),wait=turn??h.delay;
        wait?setTimeout(done,wait):done();
      };
      b.fs.writeFile=d=>{
        if(d.filePath!==path)return writeFile(d);
        h.writes++;h.file=d.data;d.success({});
      };
    }
    const win={localStorage:{getItem:ls.get,setItem:ls.put,removeItem:ls.drop},tap:b.tap,location:{reload(){h.reloads++;}}};
    h.win=win;
    h.open=()=>hurry(async()=>{
      const d=deviceStore(win,false,()=>h.toasts++,(stage,error)=>h.issues.push([stage,error]));
      await d.hydrate();
      const loaded=d.load();
      if(d.blocked)return {d,blocked:true};
      const c=createClub({load:()=>loaded,save:d.save,serializes:true,confirmSave:d.flushMirror,showAd:()=>true,firstVideoDelay:60000});
      return {d,c,a:createArchive(b.tap,d,{onRemoteNewer:e=>h.newer=e})};
    });
    // Every place the current save is written, in metres.
    h.held=()=>[kv.ls.get(key),kv.tap.get(key),h.file].map(meters);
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
      await settle(d);assert.deepEqual(h.held(),[9000,9000,9000]);d.close();
      // Another unreadable launch keeps the save the player was just shown, away from the file.
      h.mode=mode;
      ({d,c}=await h.open());assert.equal(c.read('all.meters'),9000);
      h.mode='';d.retryPeers();await settle(d);
      swim(c,30);await settle(d);assert(d.ok&&!c.saveFailed);
      assert.equal(meters(h.file),9000);d.close();
      ({d,c}=await h.open());
      assert.equal(c.read('all.meters'),9030);await settle(d);
      assert.deepEqual(h.held(),[9030,9030,9030]);
      assert.deepEqual(d.localCopies().filter(e=>d.canRestore(d.localData(e))).map(e=>e.metres),[70]);d.close();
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
      assert(!less.lower,'the new game can be picked again');
      assert((await hurry(()=>a.autoBackup(swim(c,100)))).ok);d.close();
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
  // Pick a listed save through the same calls as the panel.
  async function pick(h,a,metres,from='copies'){
    const entry=(await hurry(()=>a.read()))[from].find(e=>e.metres===metres&&!e.lower);
    assert(entry,metres+' m cannot be picked');
    const got=await hurry(()=>a.download(entry)),reloads=h.reloads;
    assert(got.ok&&a.canRestore(got.data));
    got.data.settings.quality='low';
    assert(await hurry(()=>a.restart(got.data)),a.restoreError);
    assert.equal(h.reloads,reloads+1);
  }
  const healthy=d=>assert(!d.unsafe&&!d.backupBlocked&&d.ok,'backup or restore stopped');
  // Whether or not the old save's totals exceed the new game's in every counter.
  const PLAYS={race:c=>swim(c,40,'sprint'),async video(c){if(c.tickets<4)assert((await c.watch('tickets')).ok);swim(c,40);}};
  for(const sync of [false,true])for(const [name,play] of Object.entries(PLAYS))await test('both branches '+name+(sync?' sync':''),async()=>{
    const h=host('unknown',{sync,file:raw(old)});
    let {d,c,a}=await h.open();c.setHand('male');await play(c);await settle(d);d.close();
    h.mode='';
    ({d,c,a}=await h.open());
    assert.equal(c.read('all.meters'),9000);healthy(d);assert(d.forked,'the player is told once');
    await settle(d);assert.deepEqual(h.held(),[9000,9000,9000]);
    assert.deepEqual(d.localCopies().map(e=>e.metres).sort(),[40,9000]);
    assert((await hurry(()=>a.autoBackup(c.archive()))).ok);
    swim(c,100);await settle(d);d.close();
    ({d,c,a}=await h.open());assert.equal(c.read('all.meters'),9100);healthy(d);assert(!d.forked);
    // To the new game. The old save outranks it, but stays put.
    await pick(h,a,40);d.close();
    for(let i=0;i<2;i++){
      ({d,c,a}=await h.open());assert.equal(c.read('all.meters'),40);healthy(d);
      await settle(d);assert.deepEqual(h.held(),[40,40,40]);d.close();
    }
    ({d,c,a}=await h.open());swim(c,5,'sprint');await settle(d);
    // And back, to the latest state of each.
    await pick(h,a,9100);d.close();
    ({d,c,a}=await h.open());assert.equal(c.read('all.meters'),9100);healthy(d);await settle(d);
    assert.deepEqual(h.held(),[9100,9100,9100]);
    assert(!d.localCopies().some(e=>[40,9000].includes(e.metres)&&d.canRestore(d.localData(e))),'an outdated copy of either game');
    // Many changes of mind never push either branch out of the list.
    for(let i=0;i<4;i++){
      await pick(h,a,45);d.close();({d,c,a}=await h.open());assert.equal(c.read('all.meters'),45);
      await pick(h,a,9100);d.close();({d,c,a}=await h.open());assert.equal(c.read('all.meters'),9100);
    }
    healthy(d);d.close();
  });
  for(const mode of ['unknown','hang'])await test('smaller old save with more rights '+mode,async()=>{
    const small=seed(600).data;
    delete small.transactions;Object.assign(small,{coins:900,tickets:0});small.ads.rewarded=17;
    delete small.ads.freeEntry;small.house.firstDay=require('../src/meta/ads.js').LAST_FREE_DAY;small.shop.owned.sea_glass=1;
    const h=host(mode,{file:raw(small)});
    let {d,c,a}=await h.open();c.setHand('male');swim(c,400);swim(c,400);await settle(d);d.close();
    h.mode='';
    for(let i=0;i<3;i++){
      ({d,c,a}=await h.open());assert.equal(c.read('all.meters'),800);healthy(d);
      await settle(d);assert.deepEqual(h.held(),[800,800,800]);d.close();
    }
    ({d,c,a}=await h.open());await pick(h,a,600);d.close();
    ({d,c,a}=await h.open());
    assert.equal(c.read('all.meters'),600);assert(c.freeEntry&&c.archive().data.shop.owned.sea_glass);healthy(d);
    await settle(d);assert.deepEqual(h.held(),[600,600,600]);
    await pick(h,a,800);d.close();
  });
  // An opening time may be absent, or lie ahead of a clock that was corrected later.
  const DATES={before(d){d.openedAt=1;},never(d){delete d.openedAt;d.house.firstDay=null;},ahead(d){d.openedAt=Date.now()+3600000;}};
  for(const [name,date] of Object.entries(DATES))await test('outdated copy of the other game, opened '+name,async()=>{
    const first=seed(300).data;date(first);
    const h=host('unknown',{file:raw(first)});
    let {d,c,a}=await h.open();c.setHand('male');PLAYS.race(c);await settle(d);d.close();
    h.mode='';({d,c,a}=await h.open());assert.equal(c.read('all.meters'),300);healthy(d);
    swim(c,100);await settle(d);await pick(h,a,40);d.close();
    ({d,c,a}=await h.open());assert.equal(c.read('all.meters'),40);healthy(d);
    // It outranks the game being played, but not the later state of its own.
    const stale=d.localData(d.localCopies().find(e=>e.metres===300));
    assert(!d.canRestore(stale)&&!(await d.restart(stale)),'300 m replaced 400 m');
    await pick(h,a,400);d.close();
  });
  // Launches without a file interface say nothing about the file.
  const BRIDGES={bridge:()=>undefined,path:t=>({...t,env:{}}),manager:t=>({...t,getFileSystemManager(){throw Error('fs');}}),
    methods:t=>({...t,getFileSystemManager:()=>({})})};
  for(const sync of [false,true])for(const [name,cut] of Object.entries(BRIDGES))await test('launches without a file '+name+(sync?' sync':''),async()=>{
    const h=host('unknown',{sync,file:raw(old)}),{tap}=h.b;
    delete tap.setStorageSync;
    let {d,c,a}=await h.open();c.setHand('male');await PLAYS.video(c);await settle(d);d.close();
    h.win.tap=cut(tap);
    for(const m of [50,60]){({d,c}=await h.open());swim(c,10,'sprint');assert.equal(c.read('all.meters'),m);assert(d.ok&&!c.saveFailed);d.close();}
    h.win.tap=tap;h.mode='';
    ({d,c,a}=await h.open());assert.equal(c.read('all.meters'),9000);healthy(d);assert(d.forked);
    await settle(d);assert.deepEqual([h.kv.ls.get(key),h.file].map(meters),[9000,9000]);
    await pick(h,a,60);d.close();
  });
  // Fail every write of the fork record while ordinary saves succeed.
  function refuse(h,on){
    const {tap}=h.b,ls=h.win.localStorage,put=[tap.setStorageSync,ls.setItem];
    const guard=f=>(k,v)=>{if(k===key+'.apart'&&on())throw Error('io');f(k,v);};
    tap.setStorageSync=guard(put[0]);ls.setItem=guard(put[1]);
  }
  for(const [name,launches,metres] of [['once',1,9000],['three times',3,9000],['three times, new game ahead',3,20]])await test('fork record refused '+name,async()=>{
    const first=metres===20?seed(20).data:structuredClone(old);first.shop.owned.sea_glass=first.openedAt=1;
    const h=host('unknown',{file:raw(first)});
    let n=1,shown;
    refuse(h,()=>n<=launches);
    let {d,c,a}=await h.open();
    c.setHand('male');await PLAYS.video(c);assert(d.ok&&!c.saveFailed,'the new game is saved');await settle(d);d.close();
    h.mode='';
    for(n=2;n<5;n++){
      ({d,c,a}=await h.open());
      if(shown)assert.equal(c.read('all.meters'),shown,'progress lost');
      // Neither game is overwritten while the other cannot be recorded. That ends with the fault.
      assert.equal(d.backupBlocked,n<=launches,'launch '+n);
      swim(c,10,'sprint');await settle(d);assert(d.ok);shown=c.read('all.meters');d.close();
    }
    ({d,c,a}=await h.open());healthy(d);await pick(h,a,metres===20?20:40);d.close();
    ({d,c,a}=await h.open());healthy(d);await pick(h,a,shown);d.close();
  });
  await test('cloud restore on a new device without a fork record',async()=>{
    const h=host('unknown');refuse(h,()=>true);
    assert((await createArchive(h.b.tap,{}).upload(null,{data:old})).ok);
    let {d,c}=await h.open();c.flush();d.close();
    ({d}=await h.open());
    const kv=new Map(),session={getItem:k=>kv.get(k),setItem:(k,v)=>kv.set(k,v)};
    assert((await hurry(()=>createArchive(h.b.tap,d,{session}).autoRestore())).ok,d.restoreError);d.close();
    ({d,c}=await h.open());assert.equal(c.read('all.meters'),9000);assert(d.ok&&!c.saveFailed);d.close();
  });
  await test('damaged fork rows',async()=>{
    const apart=key+'.apart',other=seed(70).data;other.openedAt=7;
    const good=d=>({data:d,at:1,checksum:hash(raw(d))}),bad={...good(other),checksum:1};
    // [localStorage, bridge storage], a value that throws until the second launch, the game that must stay selectable.
    for(const [name,ls,tap,read] of [['first row',{sides:[bad,good(other)]},{sides:[bad,good(other)]},70],
      ['one store',{sides:[bad]},{sides:[good(other)]},70],['no record','{',{sides:[good(other)]},70],['unreadable',null,{sides:[good(other)]}]]){
      const h=host('',{file:raw(old)}),text=v=>typeof v==='string'?v:raw(v),get=h.b.tap.getStorageSync;
      for(const m of [h.kv.ls,h.kv.tap])m.set(key,raw(old));
      if(ls)h.kv.ls.set(apart,text(ls));
      h.kv.tap.set(apart,text(tap));
      if(!read)h.b.tap.getStorageSync=k=>{if(k===apart)throw Error('io');return get(k);};
      let {d,c,a}=await h.open();healthy(d);
      assert(!read||d.localCopies().some(e=>e.metres===read),name+' hides the rest');
      // Every write of the record starts from what was read.
      if(read){await pick(h,a,read);d.close();({d,c,a}=await h.open());healthy(d);swim(c,10);d.close();}
      h.b.tap.getStorageSync=get;d.close();
      ({d,c,a}=await h.open());
      for(const [m,v] of [[h.kv.ls,ls],[h.kv.tap,tap]])for(const row of v==='{'?[v]:v?.sides||[])
        if(row===bad||v==='{')assert(m.get(apart).includes(raw(row)),name+' dropped a row');
      await pick(h,a,read?9000:70);d.close();
    }
  });
  await test('a fork record that reads empty once',async()=>{
    const apart=key+'.apart',h=host('unknown',{sync:true,file:raw(old)}),{tap}=h.b,get=tap.getStorageSync;
    let {d,c,a}=await h.open();c.setHand('male');await PLAYS.video(c);d.close();
    h.mode='';({d,c,a}=await h.open());await pick(h,a,40);d.close();
    // From here the record alone holds the old game: the file fails again and
    // the recovery list has moved on.
    h.mode='unknown';h.file=null;h.win.localStorage=undefined;
    ({d,c}=await h.open());swim(c,10,'sprint');d.close();
    h.kv.tap.delete(key+'.recovery');
    let blank=1;
    tap.getStorageSync=k=>k===apart&&blank-->0?'':get(k);
    ({d,c}=await h.open());assert(blank<1);swim(c,10,'sprint');d.close();
    ({d,c,a}=await h.open());assert.equal(c.read('all.meters'),60);await pick(h,a,9000);d.close();
  });
  await test('another game is replaced only once it is on record',async()=>{
    // It ranks above the new game in every counter, and the record cannot be written.
    const first=seed(900).data;first.openedAt=1;first.ads.rewarded=5;first.tickets=99;first.coins=9999;
    const h=host('unknown',{file:raw(first)});
    let {d,c,a}=await h.open();c.setHand('male');PLAYS.race(c);await settle(d);d.close();
    h.mode='';
    let full=true;refuse(h,()=>full);
    ({d,c,a}=await h.open());await settle(d);d.close();
    assert([...h.kv.ls.keys()].length&&h.held().includes(40),'the new game left the device');
    full=false;
    ({d,c,a}=await h.open());healthy(d);await pick(h,a,c.read('all.meters')===40?900:40);d.close();
  });
  for(const more of [0,20])await test('a choice made while the bridge is away, then '+more+' m',async()=>{
    const h=host('unknown',{file:raw(old)}),{tap}=h.b;
    let {d,c,a}=await h.open();c.setHand('male');await PLAYS.video(c);await settle(d);d.close();
    h.mode='';({d,c,a}=await h.open());assert.equal(c.read('all.meters'),9000);await settle(d);d.close();
    h.win.tap=undefined;
    ({d,c}=await h.open());
    assert(await d.restart(d.localData(d.localCopies().find(e=>e.metres===40))),d.restoreError);d.close();
    ({d,c}=await h.open());assert.equal(c.read('all.meters'),40);if(more)swim(c,more,'sprint');d.close();
    h.win.tap=tap;
    ({d,c,a}=await h.open());
    if(more)assert.equal(c.read('all.meters'),40+more,'the bridge brought the other game back');
    healthy(d);await settle(d);await pick(h,a,more?9000:c.read('all.meters')===40?9000:40);d.close();
  });
  await test('a choice made while the file is unreadable',async()=>{
    const h=host('unknown',{file:raw(old)});
    let {d,c,a}=await h.open();c.setHand('male');await PLAYS.video(c);d.close();
    h.mode='';({d}=await h.open());await settle(d);d.close();
    h.mode='unknown';({d,c,a}=await h.open());assert.equal(c.read('all.meters'),9000);
    await pick(h,a,40);d.close();assert.equal(meters(h.file),9000);
    h.mode='';({d,c,a}=await h.open());
    assert.equal(c.read('all.meters'),40,'a higher score must not undo the choice');healthy(d);
    await settle(d);assert.deepEqual(h.held(),[40,40,40]);await pick(h,a,9000);d.close();
  });
  await test('an older cloud copy picked over a higher file',async()=>{
    const h=host('unknown',{file:raw(old)}),tiny=seed(10).data,more=structuredClone(tiny);
    tiny.openedAt=more.openedAt=1;more.stats.all.meters=more.level.xp=15;
    let {d,c,a}=await h.open();c.setHand('male');swim(c,40);d.close();
    h.mode='';({d}=await h.open());assert(d.forked);await settle(d);d.close();
    for(const data of [tiny,more])assert((await createArchive(h.b.tap,{}).autoBackup({data})).ok);
    h.mode='unknown';({d,c,a}=await h.open());await pick(h,a,10,'entries');d.close();
    h.mode='';({d,c,a}=await h.open());
    assert.equal(c.read('all.meters'),10);healthy(d);
    for(const m of [40,9000])assert(d.localCopies().some(e=>e.metres===m&&d.canRestore(d.localData(e))),m+' m lost');
    assert((await hurry(()=>a.read())).entries.some(e=>e.metres===15&&!e.lower));
    d.close();
    // Even without a new branch, a file that changes the shown game is announced.
    const k=host('unknown',{file:raw(old)});
    ({d,c,a}=await k.open());c.setHand('male');
    assert((await hurry(()=>a.autoBackup(swim(c,40)))).ok);await pick(k,a,40,'entries');d.close();
    k.mode='';({d,c}=await k.open());assert.equal(c.read('all.meters'),9000);assert(d.forked);d.close();
  });
  for(const delay of [800,2000,4000])await test('slow file '+delay,async()=>{
    const h=host('hang',{file:raw(old)});
    let {d,c,a}=await h.open();c.setHand('male');swim(c,40);d.close();
    h.mode='';h.delay=delay;
    ({d,c,a}=await h.open());assert.equal(c.read('all.meters'),9000);healthy(d);
    // A file that can be read in time can also be switched.
    await pick(h,a,40);assert.deepEqual(h.held(),[40,40,40]);d.close();
  });
  await test('slow file behind a known save',async()=>{
    // No fork: the launch gave up on the file after 1.2 s, so its lagging copy
    // must not surface in the checks around a write and stop every later save.
    const ahead=structuredClone(old);ahead.stats.all.meters+=10;ahead.level.xp+=10;
    const h=host('',{file:raw(old)});h.delay=3500;
    for(const id of ['ls','tap'])h.kv[id].set(key,raw(ahead));
    for(let i=1;i<4;i++){
      const {d,c,a}=await h.open();
      for(let k=0;k<3;k++){swim(c,10,'sprint');await settle(d);}
      assert(d.ok&&!c.saveFailed,'saves stopped on launch '+i);
      assert.deepEqual(h.held(),[9010+30*i,9010+30*i,9000]);
      assert((await hurry(()=>a.autoBackup(c.archive()))).ok);
      assert(!h.issues.some(([stage])=>stage==='fs_changed'));d.close();
    }
  });
  // The last session closed before its file write landed, then launch misses
  // the file and a later read finds that older copy.
  for(const [name,sync,next,delay=0] of [['fails',false,['unknown']],['is slow',false,[1600]],['is slow like all others',false,[],1600],
    ['fails twice',true,['unknown','unknown']]])await test('lagging file whose first read '+name,async()=>{
    const ahead=structuredClone(old);ahead.stats.all.meters+=10;ahead.level.xp+=10;
    const h=host('',{sync});h.delay=delay;
    for(const id of ['ls','tap'])h.kv[id].set(key,raw(ahead));
    for(let i=1;i<4;i++){
      h.file=raw(old);h.next=[...next];
      const {d,c,a,blocked}=await h.open();
      assert(!blocked,'locked out on launch '+i);
      for(let k=0;k<3;k++){swim(c,10,'sprint');await settle(d);}
      assert(d.ok&&!c.saveFailed,'saves stopped on launch '+i);healthy(d);
      assert.deepEqual(h.held(),Array(3).fill(9010+30*i));
      assert((await hurry(()=>a.autoBackup(c.archive()))).ok);
      assert(!h.issues.some(([stage])=>stage==='fs_changed'));d.close();
    }
  });
  await test('cloud backup before the first file check',async()=>{
    const ahead=structuredClone(old);ahead.stats.all.meters+=10;ahead.level.xp+=10;
    const h=host('',{file:raw(old)});h.next=['unknown'];
    for(const id of ['ls','tap'])h.kv[id].set(key,raw(ahead));
    const {d,c,a}=await h.open();
    assert((await hurry(()=>a.autoBackup(c.archive()))).ok);
    swim(c,10,'sprint');await settle(d);healthy(d);
    assert.deepEqual(h.held(),[9020,9020,9020]);d.close();
  });
  // What the played save does not contain is never overwritten.
  for(const sync of [false,true])for(const other of ['further on','another game'])await test('unread file '+other+(sync?' sync':''),async()=>{
    const hidden=structuredClone(old);
    if(other==='further on'){hidden.stats.all.meters+=500;hidden.level.xp+=500;}
    else Object.assign(hidden,{openedAt:7,coins:99999});
    const kept=raw(hidden),h=host('',{sync,file:kept});
    h.next=['unknown','unknown'].slice(+!sync);
    for(const id of ['ls','tap'])h.kv[id].set(key,raw(old));
    const {d,c,a,blocked}=await h.open();
    if(!blocked)for(let k=0;k<3;k++){swim(c,10,'sprint');await settle(d);}
    if(!blocked)assert(!(await hurry(()=>a.autoBackup(c.archive()))).ok);
    assert.equal(h.file,kept);d.close();
  });
  // With every key-value read failing at launch the fork record is unknown too.
  await test('forked device whose key-value stores answer late',async()=>{
    const small=seed(60).data,big=seed(500).data;small.openedAt=1;big.openedAt=2;small.apart=true;
    const h=host('',{file:raw(big)}),{tap}=h.b,ls=h.win.localStorage,get=[tap.getStorageSync,ls.getItem];
    for(const id of ['ls','tap'])h.kv[id].set(key,raw(small));
    let down=true;
    const late=f=>k=>{if(down)throw Error('io');return f(k);};
    tap.getStorageSync=late(get[0]);ls.getItem=late(get[1]);
    let {d,c}=await h.open();assert.equal(c.read('all.meters'),500);
    down=false;swim(c,30,'sprint');await settle(d);d.close();
    for(const id of ['ls','tap'])assert.equal(h.kv[id].get(key),raw(small),id+' lost the other game');
    ({d,c}=await h.open());await settle(d);
    assert(d.localCopies().some(e=>e.metres===60&&d.canRestore(d.localData(e))));
    assert(h.kv.tap.get(key+'.apart').includes(raw(small)),'the other game is not on record');d.close();
  });
  await test('a second window after the first missed the file',async()=>{
    const h=host('',{file:raw(old)});
    for(const id of ['ls','tap'])h.kv[id].set(key,raw(old));
    h.next=['unknown'];
    const one=await h.open(),two=await h.open();
    swim(two.c,40,'sprint');await settle(two.d);
    assert.deepEqual(h.held(),[9040,9040,9040]);
    swim(one.c,10,'sprint');await settle(one.d);
    assert(one.c.saveFailed,'the first window went on saving');
    assert.deepEqual(h.held(),[9040,9040,9040]);one.d.close();two.d.close();
  });
  await test('a copy that cannot be kept',async()=>{
    // Without room for the second copy neither branch may be replaced.
    const h=host('unknown',{file:raw(old)}),tap=h.b.tap.setStorageSync,ls=h.win.localStorage.setItem;
    let {d,c,a}=await h.open();c.setHand('male');await PLAYS.video(c);await settle(d);d.close();
    h.mode='';
    const full=put=>(k,v)=>{if(k!==key)throw Object.assign(Error('full'),{name:'QuotaExceededError'});put(k,v);};
    h.b.tap.setStorageSync=full(tap);h.win.localStorage.setItem=full(ls);
    ({d,c,a}=await h.open());assert(d.backupBlocked);
    await settle(d);assert.deepEqual(h.held(),[40,40,9000]);
    assert(!(await hurry(()=>a.autoBackup(c.archive()))).ok);d.close();
    h.b.tap.setStorageSync=tap;h.win.localStorage.setItem=ls;
    ({d,c,a}=await h.open());healthy(d);await pick(h,a,40);d.close();
  });
  await test('a forked device adds no second game to the cloud',async()=>{
    const h=host('unknown',{file:raw(old)}),cloud=()=>raw([h.b.saves,...h.b.payloads]);
    let {d,c,a}=await h.open();c.setHand('male');await PLAYS.video(c);await settle(d);d.close();
    h.mode='';
    ({d,c,a}=await h.open());assert((await hurry(()=>a.autoBackup(c.archive()))).ok);
    const kept=cloud();
    await pick(h,a,40);d.close();
    for(let i=0;i<3;i++){
      ({d,c,a}=await h.open());swim(c,20,'sprint');await settle(d);healthy(d);h.newer=null;
      assert.equal((await hurry(()=>a.autoBackup(c.archive()))).reason,'remote_newer');
      assert(h.newer,'the player is told');assert.equal(cloud(),kept);
      const page=await hurry(()=>a.read());
      assert(!page.canUpload&&!page.conflict&&!page.entries[0].lower);d.close();
    }
    // So another device that goes on with the old game keeps its backups.
    const more=structuredClone(old);more.stats.all.meters+=500;more.level.xp+=500;
    const next=host('',{file:raw(more),b:h.b});
    for(let i=1;i<4;i++){
      ({d,c,a}=await next.open());swim(c,20,'sprint');await settle(d);
      assert((await hurry(()=>a.autoBackup(c.archive()))).ok&&!next.newer);
      const page=await hurry(()=>a.read());
      assert(page.canUpload&&page.entries.some(e=>e.metres===9500+20*i&&!e.lower));d.close();
    }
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
  for(const source of ['fs','ls','tap'])await test('analytics mirror '+source,async()=>{
    const played=JSON.parse(raw(old)),disabled=JSON.parse(raw(old));
    disabled.settings.analytics=false;
    played.settings.analytics=true;played.level.xp++;
    const h=host('',{file:raw(source==='fs'?disabled:played)});
    for(const side of ['ls','tap'])h.kv[side].set(key,raw(source===side?disabled:played));
    const {d,c}=await h.open();
    assert.equal(d.analyticsDisabled,true);
    c.setSetting('analytics',false);
    await settle(d);
    for(const text of [h.file,h.kv.ls.get(key),h.kv.tap.get(key)]){
      const save=JSON.parse(text);
      assert.equal(save.settings.analytics,false);
      assert.equal(save.level.xp,played.level.xp);
      assert.equal(save.coins,played.coins);
    }
    d.close();
  });
  await test('error codes',async()=>{
    // An unlisted code never counts as a missing file, whatever its message says.
    for(const [error,known] of [[{errno:1300002},1],[{errCode:1300002},1],[{errno:1301112},1],[{code:'ENOENT'},1],
      [{errno:'1300002'},1],[{errCode:'1301112',errMsg:'readFile:fail'},1],[{errno:'1300013',errMsg:'no such file'},0],[{errno:'13000020'},0],
      [{errno:0,errCode:1300002},1],[{errno:'0',errCode:'1301112',code:'ENOENT'},1],
      [{errno:1300002,errCode:1300013,errMsg:'no such file'},0],[{errno:'1301112',code:'EIO'},0],[{errno:0,errMsg:'no such file'},0],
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
    // Only numeric codes can go to either analytics channel.
    for(const [error,fields] of [
      [{errno:1300013,errMsg:'readFile:fail\npermission denied '+'x'.repeat(99)},{err_code:1300013}],
      [{errCode:'1301000'},{err_code:1301000}],[{errno:-1,errCode:7,errMsg:'io'},{err_code:-1}],
      [{code:'EACCES',message:'denied'},{}],
      [{errMsg:"open '/data/user/0/a b/save.json' failed"},{}],
      [{errMsg:'readFile:fail open tapfile://usr/u_1024/save.json: denied'},{}],
      [{errMsg:'open /Users/Alice Smith/save.json failed'},{}],
      [{errMsg:'open C:\\Users\\Alice Smith\\save.json'},{}],
      [Error('bridge'),{}],[undefined,{}],[{},{}]]){
      assert.deepEqual(hostError(error),fields);
      validate('game_error',{source:'storage',reason:'fs_read',venue:'',stage:'boot',fatal:false,...hostError(error)});
    }
    const thrown=host('throws');(await thrown.open()).d.close();
    assert.equal(thrown.issues[0][0],'fs_read');assert.equal(thrown.issues[0][1].message,'bridge');
    const silent=host('hang');(await silent.open()).d.close();
    assert.equal(silent.issues[0][0],'fs_timeout');
  });
  assert.equal(failures.length,0,failures.join('\n'));
  console.log('Verified new games behind an unreadable device file, two selectable branches, one game in the cloud and protected sources');
};
