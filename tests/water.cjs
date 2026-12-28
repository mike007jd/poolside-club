'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {createGame}=require('../src/game-core.js');
const {makeWater}=require('../src/ripples.js');
const {markSlot}=require('../src/billboards.js');
module.exports=function verifyWater(){
  const attr={itemSize:4};
  for(const slot of [0,2,3])markSlot(attr,slot);
  assert.deepEqual(attr.dirtyRanges,[[0,4],[8,8]]);
  attr.dirtyRanges.length=0;
  for(const slot of [539,0,2,4,6])markSlot(attr,slot);
  assert.deepEqual(attr.dirtyRanges,[[0,540*4]]);
  const kernel=fs.readFileSync(__dirname+'/../libs/ripples.wasm');
  const pair=[null,kernel].map(bytes=>{
    const game=createGame({play(){},layers(){},stop(){}},createClub({},'sunset'));
    game.s.water=makeWater(bytes);
    game.standby();return game;
  });
  const [a,b]=pair.map(g=>g.s.water);
  assert(b.pixels.buffer.byteLength>a.pixels.byteLength,'SIMD kernel not used');
  assert(b.pixels.buffer.byteLength<=a.pixels.byteLength*5,'field exceeded the previous five arrays');
  for(let i=0;i<1560;i++){
    for(const g of pair){
      if(i===1460)g.standby();
      const side=Math.floor(i/31)%2?.22:.78;
      if(i%31===0)g.input('down',side,.32,1);
      if(i%31===7)g.input('move',side,.65,1);
      if(i%31===8)g.input('up',side,.68,1);
      if(i%155===0)g.input('down',1-side,.32,2);
      if(i%155===8)g.input('up',1-side,.68,2);
      g.tick(1/60);
    }
    assert.equal(a.texture(),b.texture());
    assert.equal(Buffer.compare(a.pixels,b.pixels),0,'different wave field on frame '+i);
  }
  assert(pair[0].s.distance===pair[1].s.distance);
  assert.deepEqual(a.particles,b.particles);
  for(let i=0;i<240;i++){
    for(const g of pair){
      g.tick(i%3===0?1/30:1/120);
      if(i%7===0)g.s.water.impulse(.11,g.s.z,.2,.027,.45,0,1);
      if(i===81)g.s.water.reset(g.s);
    }
    assert.equal(a.texture(),b.texture());
    assert.equal(Buffer.compare(a.pixels,b.pixels),0,'wave field on mixed-rate frame '+i);
  }
  for(const key of ['epoch','births','revision','particles'])assert.deepEqual(a[key],b[key],key);
  assert.equal(pair[0].s.distance,pair[1].s.distance);
  console.log('Wave solver matched the JS field byte-for-byte on 1,800 frames, including mixed rates and resets');
};
