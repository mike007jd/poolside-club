'use strict';
const assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {deviceStore,createArchive}=require('../src/platform/archive.js');
const {canReplace}=require('../src/platform/save-safety.js');
const {storageKey}=require('../src/meta/profile.js');
const key=storageKey(false),path='test/poolside_club_v4.json';
const raw=JSON.stringify;
const quota=()=>Object.assign(Error('full'),{name:'QuotaExceededError'});

module.exports=async function faults({bridge,seed,swim}){
  function host(initial,async=false){
    const b=bridge(),fault={},values={},issues=[],history=new Map();
    let reloads=0;
    for(const id of ['ls','tap','fs'])values[id]=initial?raw(initial):null;
    function read(id){
      const mode=fault[id];
      if(mode==='read')throw Error('io');
      if(mode==='miss'){delete fault[id];return id==='tap'?'':null;}
      if(mode==='once'){delete fault[id];throw Error('readback');}
      if(typeof mode==='function'){delete fault[id];return mode();}
      return values[id];
    }
    function put(id,v){
      if(fault[id]==='quota')throw quota();
      if(fault[id]==='drop')return;
      values[id]=v;
      if(fault[id]==='verify')fault[id]='once';
    }
    const kv=id=>({getItem:k=>k===key?read(id):history.get(id+k),
      setItem:(k,v)=>k===key?put(id,v):history.set(id+k,v),
      removeItem:k=>k===key?values[id]=null:history.delete(id+k)});
    const tap=kv('tap');
    Object.assign(b.tap,{getStorageSync:tap.getItem,setStorageSync:tap.setItem,removeStorageSync:tap.removeItem});
    if(!async)Object.assign(b.fs,{readFileSync:()=>read('fs'),writeFileSync:(_,v)=>put('fs',v),unlinkSync:()=>put('fs',null)});
    else{
      const {readFile,writeFile}=b.fs;
      b.fs.readFile=d=>{
        if(d.filePath!==path)return readFile(d);
        try{const data=read('fs');if(data==null)d.fail({errno:1300002});else d.success({data});}catch(e){d.fail(e);}
      };
      b.fs.writeFile=d=>{
        if(d.filePath!==path)return writeFile(d);
        try{put('fs',d.data);d.success({});}catch(e){d.fail(e);}
      };
    }
    const win={localStorage:kv('ls'),tap:b.tap,location:{reload(){reloads++;}}};
    async function open(){
      const d=deviceStore(win,false,null,n=>issues.push(n));
      await d.hydrate();
      const c=createClub({load:d.load,save:d.save,serializes:true,confirmSave:d.flushMirror,showAd:()=>true});
      return {d,c,a:createArchive(b.tap,d)};
    }
    return {open,b,values,fault,issues,get reloads(){return reloads;}};
  }
  const old=seed(80).data;old.ads.rewarded=14;
  const failures=[];
  async function test(name,run){
    try{await run();}catch(e){failures.push(name+' '+e.stack.split('\n').slice(0,5).join(' '));}
  }
  for(const async of [false,true]){
    await test('VIP pending '+async,async()=>{
      const h=host(old,async),{d,c,a}=await h.open();
      Object.assign(h.fault,{ls:'quota',tap:'quota',fs:'quota'});
      const result=await c.watch('tickets');
      assert(!result.ok&&result.reason==='storage'&&c.vip&&c.tickets===8);
      assert(!c.notices.some(n=>n.type==='vip'));
      assert.equal((await c.watch('free_chest')).reason,'storage');
      assert(!d.ok);
      assert((await a.autoBackup(c.archive())).ok);
      assert.equal(JSON.parse(h.b.payloads.get(h.b.saves[0].fileId)).data.ads.rewarded,15);
      delete h.fault.fs;assert(await c.retrySave());
      assert.equal(c.notices.filter(n=>n.type==='vip').length,1);
      assert.equal(c.wallet().vipAds,15);
      assert.equal(c.coins,old.coins+200);
      d.close();
      const next=await h.open();
      assert(next.c.vip&&next.c.tickets===8&&next.c.coins===old.coins+200);
      next.d.close();
    });
    for(const id of ['ls','tap','fs']){
      await test('empty then old '+async+id,async()=>{
        const h=host(old,async);h.values[id]=raw(seed(800).data);h.fault[id]='miss';
        const {d,c}=await h.open();await d.flushMirror();
        assert.equal(JSON.parse(h.values[id]).stats.all.meters,800);
        assert(c.archive().data.stats.all.meters===800||d.unsafe);
        d.close();
      });
      for(const mode of ['read','verify','drop','quota','stale']){
        await test(mode+' '+async+id,async()=>{
          const h=host(old,async),{d,c,a}=await h.open();
          if(mode!=='stale')h.fault[id]=mode;
          assert((await c.watch('tickets')).ok);await d.flushMirror();
          if(mode==='stale')h.fault[id]=()=>raw(old);
          assert((await c.watch('swim_boost')).ok);await d.flushMirror();
          assert((await a.upload(null,c.archive())).ok);
          delete h.fault[id];d.retryPeers();await d.flushMirror();
          for(const value of Object.values(h.values))assert.equal(JSON.parse(value).ads.rewarded,16);
          d.close();
          const after=await h.open();assert(after.c.vip&&after.c.tickets===8&&after.c.boostLeft===1000);
          after.d.close();
        });
      }
    }
    await test('unread sole save '+async,async()=>{
      const h=host(null,async);h.values.fs=raw(old);h.fault.fs='read';
      const {d,c}=await h.open();assert(!d.blocked);
      c.setHand('female');swim(c,20);await d.flushMirror();
      assert(d.ok&&!c.saveFailed);
      assert.equal(JSON.parse(h.values.ls).stats.all.meters,20);assert.equal(h.values.fs,raw(old));
      delete h.fault.fs;d.close();
      const next=await h.open();
      assert.equal(next.c.archive().data.stats.all.meters,80);assert.equal(next.c.tickets,2);
      assert(next.d.localCopies().some(e=>e.metres===20));next.d.close();
    });
    await test('only file lies '+async,async()=>{
      const h=host(old,async),{d,c}=await h.open();
      Object.assign(h.fault,{ls:'quota',tap:'quota',fs:'drop'});
      assert.equal((await c.watch('tickets')).reason,'storage');
      assert(!d.ok);delete h.fault.fs;assert(await c.retrySave());
      assert.equal(JSON.parse(h.values.fs).ads.rewarded,15);d.close();
    });
  }
  await test('fork and consumption',async()=>{
    async function ad(id,arg){
      const c=createClub({load:()=>structuredClone(old),showAd:()=>true});
      assert((await c.watch(id,arg)).ok);return c;
    }
    const boost=await ad('swim_boost'),pass=await ad('venue_trial',{venue:'aurora'}),tickets=await ad('tickets');
    const a=boost.archive(),b=pass.archive(),t=tickets.archive();
    assert(!canReplace(a.data,b.data)&&!canReplace(b.data,a.data));
    const grown=swim(boost,10);
    assert(!canReplace(grown.data,t.data));
    assert(canReplace(swim(tickets,10).data,t.data));
    assert(pass.admit('aurora'));pass.track('stroke');pass.leave();pass.dismiss();
    assert(canReplace(pass.archive().data,b.data));
    const h=host(a.data);h.values.tap=raw(b.data);
    const {d}=await h.open();assert(d.unsafe&&h.values.tap===raw(b.data)&&h.values.ls===raw(a.data));d.close();
    const remote=()=>createArchive(h.b.tap,{});
    const up=await remote().upload(null,t);assert(up.ok);
    assert(!(await remote().upload(up.entry,grown)).ok&&!(await remote().autoBackup(grown)).ok);
  });
  await test('legacy grants, regular purchases and refunds',async()=>{
    const legacy=structuredClone(old);delete legacy.transactions;legacy.coins=1000;
    const c=createClub({load:()=>legacy,showAd:()=>true});
    assert((await c.watch('shop_discount')).ok);
    const discount=c.archive().data;
    const fork=structuredClone(discount);delete fork.discount;fork.stats.all.meters+=1;
    assert(!canReplace(fork,discount));
    assert(c.buy('jade_ring'));assert(canReplace(c.archive().data,discount));
    assert((await c.watch('try_on',{item:'abyss_gauge'})).ok);
    const trial=c.archive().data;
    assert(!canReplace({...trial,trial:null},trial));
    assert(c.admit('sunset'));c.leave();c.dismiss();
    assert.equal(c.tickets,trial.tickets);
    assert(!canReplace({...c.archive().data,tickets:0},trial));
    assert(canReplace(swim(c,25).data,trial));
  });
  for(const async of [false,true]){
    await test('transient startup failure '+async,async()=>{
      const h=host(old,async);h.fault.fs='read';
      const {d,c,a}=await h.open();assert((await c.watch('tickets')).ok);await d.flushMirror();
      assert((await a.autoBackup(c.archive())).ok);
      delete h.fault.fs;d.retryPeers();await d.flushMirror();
      assert.equal(JSON.parse(h.values.fs).ads.rewarded,15);
      assert(!d.unsafe);d.close();
    });
    await test('two live writers '+async,async()=>{
      const h=host(old,async),first=await h.open(),second=await h.open();
      assert((await first.c.watch('tickets')).ok);await first.d.flushMirror();
      const before=structuredClone(h.values);
      assert(!(await second.c.watch('swim_boost')).ok);
      assert(!(await second.a.autoBackup(second.c.archive())).ok);
      assert.deepEqual(h.values,before);first.d.close();second.d.close();
    });
    await test('concurrent write during staging '+async,async()=>{
      const h=host(old,async),{a,c,d}=await h.open();
      const real=h.b.fs.writeFile,other=raw(seed(800).data);
      h.b.fs.writeFile=p=>{real(p);if(p.filePath!==path)h.values.fs=other;};
      assert(!(await a.autoBackup(c.archive())).ok);
      assert.equal(h.b.updates.length,0);assert.equal(h.values.fs,other);
      assert(!d.save(seed(950).data));assert.equal(h.values.ls,raw(old));d.close();
    });
    await test('restore without hidden higher save '+async,async()=>{
      const h=host(seed(80).data,async);h.values.fs=raw(seed(800).data);h.fault.fs='read';
      const {d}=await h.open();
      assert(!(await d.restart(seed(180).data))&&!h.reloads);
      assert.equal(JSON.parse(h.values.fs).stats.all.meters,800);
      delete h.fault.fs;d.close();
      const after=await h.open();assert.equal(after.c.archive().data.stats.all.meters,800);after.d.close();
    });
    for(const mode of ['quota','drop','verify']){
      await test('restore rollback '+async+mode,async()=>{
        const base=seed(80).data,h=host(base,async),{d}=await h.open();
        h.fault.fs=mode;
        assert(!(await d.restart(seed(150).data)));
        assert.equal(h.reloads,0);assert(d.restoreError);
        assert.equal(d.restoreError.includes('额度'),mode==='quota');
        for(const v of Object.values(h.values))assert.deepEqual(JSON.parse(v),base);
        delete h.fault.fs;assert(await d.restart(seed(150).data));assert.equal(h.reloads,1);
        d.close();const after=await h.open();assert.equal(after.c.archive().data.stats.all.meters,150);after.d.close();
      });
    }
  }
  await test('exit backup',async()=>{
    const h=host(old),{a,c,d}=await h.open();
    a.scheduleBackup(()=>c.archive());const exit=a.flushBackup(()=>c.archive());a.dispose();
    await exit;await new Promise(r=>setImmediate(r));
    assert.equal(h.b.updates.length,1);d.close();
  });
  await test('restore retry',async()=>{
    const h=host(null),session=new Map();
    const {d}=await h.open();
    assert((await createArchive(h.b.tap,{}).upload(null,seed(180))).ok);
    const client=()=>createArchive(h.b.tap,d,{session:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v)}});
    h.fault.tap='verify';
    const result=await client().autoRestore();
    assert(!result.ok&&result.message&&!result.message.includes('空间'));
    assert.equal(h.reloads,0);
    assert((await client().autoRestore()).ok);assert.equal(h.reloads,1);
    d.close();
  });
  assert.equal(failures.length,0,failures.join('\n'));
  console.log('Verified storage faults, VIP retries, spending, forks, exit upload and restore retry');
};
