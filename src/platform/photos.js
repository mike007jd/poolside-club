'use strict';
// Private, origin-local swim photos. Keep binary data out of the player save.
// When storage is unavailable the same UI works for the current session only.
const {saveJpeg}=require('./export.js');
const LIMIT=12;
function createPhotos(win,playtest=false){
  const frames=new Map();
  let db=null,ready=null,serial=0,closed=false,unavailable=false,saving=0;
  function mount(id,record,temporary=false){
    const src=win.URL.createObjectURL(record.blob);
    frames.set(String(id),{...record,id:String(id),src,temporary});
  }
  function open(){
    if(ready)return ready;
    if(unavailable||closed)return Promise.resolve();
    ready=new Promise(resolve=>{
      let finished=false,timedOut=false;
      const done=(permanent=false)=>{
        if(finished)return;
        finished=true;clearTimeout(timer);
        if(permanent)unavailable=true;
        if(timedOut&&!db)ready=null;
        resolve();
      };
      // A backgrounded WebView can suspend a database open indefinitely; allow retry once foregrounded.
      const timer=setTimeout(()=>{timedOut=true;done();},3200);
      try{
        const request=win.indexedDB.open(playtest?'poolside.test.photos':'poolside.photos',1);
        request.onblocked=request.onerror=()=>done(true);
        request.onupgradeneeded=()=>request.result.createObjectStore('photos',{keyPath:'key',autoIncrement:true});
        request.onsuccess=()=>{
          const connection=request.result;
          const failed=permanent=>{connection.close();done(permanent);};
          if(finished||closed)return failed(false);
          connection.onversionchange=()=>{connection.close();if(db===connection)db=null;ready=null;};
          try{
            const all=connection.transaction('photos').objectStore('photos').getAll();
            all.onerror=()=>failed(true);
            all.onsuccess=()=>{
              if(finished||closed)return failed(false);
              db=connection;
              for(const record of all.result){
                if(!Number.isSafeInteger(record?.key)||!(record.blob instanceof win.Blob)||
                  !Number.isSafeInteger(record.at)||record.at<=0||record.at>=8e15)continue;
                try{mount(record.key,record);}catch(_){/* Unreadable cached image. */}
              }
              done(false);
            };
          }catch(_){failed(true);}
        };
      }catch(_){done(true);}
    });
    return ready;
  }
  function change(operation){
    return new Promise(resolve=>{
      if(!db)return resolve(null);
      try{
        const transaction=db.transaction('photos','readwrite');
        const req=operation(transaction.objectStore('photos'));
        transaction.oncomplete=()=>resolve({value:req.result});
        transaction.onabort=transaction.onerror=()=>resolve(null);
      }catch(_){resolve(null);}
    });
  }
  function snapshot(canvas){
    if(typeof win.OffscreenCanvas!=='function'||!(canvas?.width>0&&canvas?.height>0))return null;
    try{
      const off=new win.OffscreenCanvas(canvas.width,canvas.height);
      const ctx=off.getContext('2d',{alpha:false});
      if(!ctx)return null;
      ctx.drawImage(canvas,0,0);
      return off;
    }catch(_){return null;}
  }
  async function encode(canvas){
    // Read pixels in this frame. A WebGL canvas without preserveDrawingBuffer clears after presentation.
    const off=snapshot(canvas);
    if(off){
      await new Promise(done=>{
        if(typeof win.requestAnimationFrame==='function'&&!win.document?.hidden){
          let settled=false;
          const finish=()=>{if(settled)return;settled=true;clearTimeout(t);done();};
          const t=setTimeout(finish,50);
          win.requestAnimationFrame(finish);
        }else setTimeout(done,0);
      });
      return off.convertToBlob({type:'image/jpeg',quality:.91}).catch(()=>null);
    }
    return new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.91));
  }
  async function save(canvas,venue,subject=''){
    const blob=await encode(canvas);
    await open();
    if(!blob||closed)return null;
    if(frames.size+saving>=LIMIT)return {full:true};
    saving++;
    try{
      const record={venue,at:Date.now(),blob,subject};
      const saved=await change(store=>store.add(record));
      if(closed)return null;
      const id=saved?.value||'session'+(++serial);
      mount(id,record,!saved);
      return {id:String(id),temporary:!saved};
    }finally{saving--;}
  }
  async function remove(id){
    const photo=frames.get(id);
    if(!photo||!photo.temporary&&!await change(store=>store.delete(+id)))return false;
    win.URL.revokeObjectURL(photo.src);frames.delete(id);return true;
  }
  function list(){
    return [...frames.values()].sort((a,b)=>b.at-a.at).map(({id,venue,src,at,temporary,subject})=>({id,venue,src,at,temporary,subject}));
  }
  function exportPhoto(id){
    const photo=frames.get(id);
    if(!photo)return false;
    return saveJpeg(win,photo.blob,'晴湾泳社-'+photo.at+'.jpg',photo.src);
  }
  function dispose(){
    closed=true;db?.close();
    for(const photo of frames.values())win.URL.revokeObjectURL(photo.src);
    frames.clear();
  }
  return {open,save,list,remove,exportPhoto,dispose,limit:LIMIT};
}
module.exports={createPhotos,LIMIT};
