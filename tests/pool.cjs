'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {script}=require('../tools/bundle.cjs');
const {BAY,CANYON}=require('../src/venues.js');

// Real pool loader with an isolated browser surface. No GPU or network needed.
module.exports=async function verify(){
  const {js}=await script("module.exports=require('./platform/pool.js');",{globalName:'pool'});
  for(const mode of ['world','hands','crossing','late']){
    const calls={},marks=[],disposed=[];
    let textures,release;
    const pending=new Promise(resolve=>release=resolve);
    const runtime={
      T:{Texture:class {dispose(){}},WebGLRenderer:class {}},
      makeRenderer(_t,_r,maps){
        textures=maps;
        return {prepareSwimmer(){},setHand(){},invalidate(){},destroy(){}};
      },
      unpack:async x=>x,makeWorld:x=>x
    };
    const win={PoolWorld:mode==='world'?undefined:runtime};
    const {createPool}=vm.runInNewContext(js+';pool',{
      console,window:win,setTimeout,clearTimeout,URLSearchParams,performance:{mark:name=>marks.push(name)},
      document:{createElement:()=>({remove(){}}),head:{appendChild:s=>s.onerror()}},
      createImageBitmap:async key=>({key,close(){disposed.push(key);}})
    });
    async function data(key){
      calls[key]=(calls[key]||0)+1;
      if(mode==='hands'&&key==='hands_female'&&calls[key]===1)throw Error('interrupted');
      if(mode==='crossing'&&key==='low_loggia')await pending;
      return key;
    }
    const view=createPool({club:{hand:'female',ledger:{}},assets:{blob:data,mesh:data},install(){}});
    if(mode==='world'){
      await assert.rejects(view.open(BAY),/PoolWorld/);
      win.PoolWorld=runtime;
    }
    await view.open(mode==='crossing'||mode==='late'?CANYON:BAY);
    if(mode==='hands')await assert.rejects(view.warm(),/interrupted/);
    const trip=mode==='crossing'?view.prepare(BAY,false):null;
    const work=view.warm();
    await new Promise(r=>setImmediate(r));
    release();
    await Promise.all([trip,work]);
    if(mode==='late')await view.prepare(BAY,false);
    for(const key of ['wave','finish','loggia','bay','pores','dermis','mineral']){
      assert.equal(textures[key].image.key,key);
      assert.equal(calls[key],1,key);
      const low=key!=='mineral'&&(key!=='loggia'||mode!=='late');
      assert.equal(calls['low_'+key]||0,+low,key);
      assert.equal(disposed.includes('low_'+key),low,key);
    }
    assert.deepEqual(marks,['pool:swimmer','pool:detail']);
    view.destroy();
  }
  console.log('Verified interrupted renderer and hand loads, overlapping venues, full-size upgrades and bitmap disposal');
};
