'use strict';
// Private, origin-local swim photos. Keep binary data out of the player save.
// When storage is unavailable the same UI works for the current session only.
const LIMIT=12;
function createPhotos(win,playtest=false){
  const frames=new Map();
  let db=null,ready=null,serial=0,closed=false;
  function mount(id,record,temporary=false){
    const src=win.URL.createObjectURL(record.blob);
    frames.set(String(id),{...record,id:String(id),src,temporary});
  }
  function open(){
    if(ready)return ready;
    ready=new Promise(resolve=>{
      let finished=false;
      const done=()=>{finished=true;clearTimeout(timer);resolve();};
      // A backgrounded WebView can suspend a database open indefinitely.
      const timer=setTimeout(done,3200);
      try{
        const request=win.indexedDB.open(playtest?'poolside.test.photos':'poolside.photos',1);
        request.onblocked=request.onerror=done;
        request.onupgradeneeded=()=>request.result.createObjectStore('photos',{keyPath:'key',autoIncrement:true});
        request.onsuccess=()=>{
          const connection=request.result;
          const failed=()=>{connection.close();done();};
          if(finished||closed)return failed();
          connection.onversionchange=()=>{connection.close();if(db===connection)db=null;};
          try{
            const all=connection.transaction('photos').objectStore('photos').getAll();
            all.onerror=failed;
            all.onsuccess=()=>{
              if(finished||closed)return failed();
              db=connection;
              for(const record of all.result){
                if(!Number.isSafeInteger(record?.key)||!(record.blob instanceof win.Blob)||
                  !Number.isSafeInteger(record.at)||record.at<=0||record.at>=8e15)continue;
                try{mount(record.key,record);}catch(_){/* Unreadable cached image. */}
              }
              done();
            };
          }catch(_){failed();}
        };
      }catch(_){done();}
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
  async function save(canvas,venue){
    // Read pixels in this frame. A WebGL canvas without preserveDrawingBuffer clears after presentation.
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.91));
    await open();
    if(!blob||closed)return null;
    if(frames.size>=LIMIT)return {full:true};
    const record={venue,at:Date.now(),blob};
    const saved=await change(store=>store.add(record));
    if(closed)return null;
    const id=saved?.value||'session'+(++serial);
    mount(id,record,!saved);
    return {id:String(id),temporary:!saved};
  }
  async function remove(id){
    const photo=frames.get(id);
    if(!photo||!photo.temporary&&!await change(store=>store.delete(+id)))return false;
    win.URL.revokeObjectURL(photo.src);frames.delete(id);return true;
  }
  function list(){
    return [...frames.values()].sort((a,b)=>b.at-a.at).map(({id,venue,src,at,temporary})=>({id,venue,src,at,temporary}));
  }
  function exportPhoto(id){
    const photo=frames.get(id);
    if(!photo)return false;
    const name='晴湾泳社-'+photo.at+'.jpg';
    try{
      if(win.navigator.canShare&&win.navigator.share&&win.File){
        const files=[new win.File([photo.blob],name,{type:'image/jpeg'})];
        if(win.navigator.canShare({files}))return win.navigator.share({files}).then(()=>true,e=>e.name==='AbortError');
      }
      if(win.tap)return false;
      const a=win.document.createElement('a');a.href=photo.src;a.download=name;a.click();
      return true;
    }catch(_){return false;}
  }
  function dispose(){
    closed=true;db?.close();
    for(const photo of frames.values())win.URL.revokeObjectURL(photo.src);
    frames.clear();
  }
  return {open,save,list,remove,exportPhoto,dispose,limit:LIMIT};
}
module.exports={createPhotos,LIMIT};
