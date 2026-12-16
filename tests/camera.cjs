'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createPhotos,LIMIT}=require('../src/platform/photos.js');
const {createClub}=require('../src/meta/index.js');
const {CARDS}=require('../src/meta/clubhouse.js');
const {VERSION}=require('../src/meta/profile.js');

module.exports=async function verifyCamera(visit){
  // Every collected photo has its own scene, separate from the small selection tiles.
  const frames=new Set(CARDS.map(c=>fs.readFileSync('assets/card_'+c.id+'.webp').toString('base64')));
  assert.equal(frames.size,21);
  for(const c of CARDS)assert(fs.existsSync('assets/thumbs/'+c.venue+'.webp'));
  const valid=new Set(),win={
    URL:{createObjectURL(){const url='blob:'+ ++seq;valid.add(url);return url;},revokeObjectURL(url){valid.delete(url);}},
    get indexedDB(){throw Error('access denied');},Blob,tap:{}
  };
  let seq=0;
  const photos=createPhotos(win),canvas={toBlob:fn=>fn(new Blob(['frame']))};
  assert.equal(await photos.save({toBlob:fn=>fn(null)},'rain'),null);
  const {id,temporary}=await photos.save(canvas,'rain');
  assert(temporary&&photos.list().length===1&&valid.has(photos.list()[0].src));
  assert(!photos.exportPhoto(id));
  assert(await photos.remove(id)&&!valid.size);
  for(let n=0;n<LIMIT;n++)assert((await photos.save(canvas,'sunset')).temporary);
  assert((await photos.save(canvas,'aurora')).full&&photos.list().length===LIMIT);
  photos.dispose();assert.equal(valid.size,0);
  assert.equal(await photos.save(canvas,'rain'),null);
  // Concurrent saves near LIMIT must not exceed LIMIT.
  {
    const concurrent=createPhotos(win);
    for(let n=0;n<LIMIT-1;n++)await concurrent.save(canvas,'sunset');
    const [a,b]=await Promise.all([concurrent.save(canvas,'sunset'),concurrent.save(canvas,'rain')]);
    assert.equal(concurrent.list().length,LIMIT);
    assert(a.temporary&&b.full||b.temporary&&a.full);
    concurrent.dispose();
  }
  const album=createPhotos(win);
  const reef=await album.save(canvas,'reef','turtle');
  assert.equal(album.list()[0].subject,'turtle');assert(await album.remove(reef.id));
  let shots=0,ready;
  const view={invalidate(){},capture(){shots++;return {toBlob:resolve=>{ready=resolve;}};}};
  const club=createClub({load:()=>({v:VERSION,hand:'female'})}),t=visit(club,{host:{photos:album},view});
  t.press('join','sunset');t.advance(175,true);
  t.press('pause');t.press('camera');
  assert.equal(t.view.panel,'camera');
  const at=t.s.time;
  // The viewfinder looks the way the finger goes, as render.js builds the camera from the frame.
  const T=require('../tools/bundle.cjs').three();
  const look=()=>new T.Vector3(0,0,-1).applyEuler(new T.Euler(t.s.photo.pitch,-t.s.photo.yaw,0,'YXZ'));
  const drag=(points,id=1)=>{
    t.app.pointer('down',...points[0],id);
    for(const p of points.slice(1))t.app.pointer('move',...p,id);
    t.app.pointer('up',...points.at(-1),id);
  };
  drag([[.3,.6],[.5,.6]]);
  assert(look().x>.1&&Math.abs(look().y)<1e-9,'right swipe turns right');
  t.press('reset');drag([[.5,.6],[.5,.3]]);
  assert(look().y>.1&&Math.abs(look().x)<1e-9,'up swipe looks up');
  // Equal drags in screen pixels turn equal angles on both axes, here on a 2:1 screen.
  view.lens={x:2,y:1};
  t.press('reset');drag([[.5,.5],[.6,.5]]);const across=t.s.photo.yaw;
  t.press('reset');drag([[.5,.5],[.5,.3]]);
  assert(Math.abs(across-t.s.photo.pitch)<1e-9&&across>0);
  delete view.lens;
  // A second finger neither steers nor doubles the turn of the first.
  t.press('reset');drag([[.3,.5],[.5,.4]]);const one={...t.s.photo};
  t.press('reset');
  t.app.pointer('down',.3,.5,1);t.app.pointer('down',.7,.5,2);
  t.app.pointer('move',.5,.4,1);t.app.pointer('move',.9,.4,2);
  t.app.pointer('up',.9,.4,2);t.app.pointer('move',.5,.4,1);t.app.pointer('up',.5,.4,1);
  assert(Math.abs(t.s.photo.yaw-one.yaw)<1e-9&&Math.abs(t.s.photo.pitch-one.pitch)<1e-9);
  t.app.pointer('down',.2,.5,2);t.app.pointer('move',.8,.5,2);t.app.pointer('up',.8,.5,2);
  assert(Math.abs(t.s.photo.yaw-one.yaw-.6*16/9*1.43)<1e-9,'the next first finger steers');
  t.press('hands');t.press('zoom','2');t.advance(120);
  assert.equal(t.s.time,at);
  assert(t.s.photo.yaw>0&&t.s.photo.pitch>0&&!t.s.photo.hands&&t.s.photo.zoom===2);
  t.press('snap');t.press('snap');assert.equal(shots,1);
  ready(new Blob(['image']));await new Promise(resolve=>setImmediate(resolve));
  t.press('photos');t.press('print',album.list()[0].id);t.press('clean');
  assert.equal(t.view.panel,'print');
  t.press('remove');t.press('cancel');assert.equal(album.list().length,1);
  t.press('remove');t.press('remove-now');await new Promise(resolve=>setImmediate(resolve));
  assert(!album.list().length&&t.view.panel==='photos'&&!valid.size);
  t.press('close');t.press('reset');t.press('close');t.press('resume');
  assert.equal(t.s.photo,null);assert.equal(t.s.stage,'swim');
  t.exit();t.press('banner');t.press('race','sprint');t.press('pause');t.press('camera');
  assert.equal(t.view.panel,'pause');
  album.dispose();
  console.log('Verified 21 unique postcards, viewfinder controls, photo limit, storage fallback and cleanup');
};
