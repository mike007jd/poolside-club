'use strict';
// Only called from an explicit save/export action. The native album requires a local file path.
function nativeCall(obj,key,params,ms=10000){
  return new Promise(resolve=>{
    const done=ok=>{clearTimeout(timer);resolve(ok);};
    const timer=setTimeout(()=>done(false),ms);
    try{
      obj[key]({...params,success:()=>done(true),fail:()=>done(false)})?.then?.(()=>done(true),()=>done(false));
    }catch(_){done(false);}
  });
}
function base64(win,blob){
  return new Promise((resolve,reject)=>{
    const reader=new win.FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onabort=reader.onerror=reject;
    reader.readAsDataURL(blob);
  });
}
function canSave(tap){
  return !!tap?.env?.USER_DATA_PATH&&typeof tap.getFileSystemManager==='function'&&typeof tap.saveImageToPhotosAlbum==='function';
}
async function saveAlbum(win,blob){
  const tap=win.tap;
  try{
    if(!blob||!canSave(tap))return false;
    const fs=tap.getFileSystemManager();
    if(!fs?.writeFile||!fs.unlink)return false;
    const nonce=Date.now()+'-'+Math.random().toString(36).slice(2);
    const filePath=tap.env.USER_DATA_PATH+'/poolside-'+nonce+'.jpg';
    const data=await base64(win,blob);
    if(!data)return false;
    if(!await nativeCall(fs,'writeFile',{filePath,data,encoding:'base64'}))return false;
    try{return await nativeCall(tap,'saveImageToPhotosAlbum',{filePath},45000);}
    finally{await nativeCall(fs,'unlink',{filePath},2000);}
  }catch(_){return false;}
}
function saveJpeg(win,blob,name,src){
  if(!blob)return false;
  if(canSave(win.tap))return saveAlbum(win,blob);
  try{
    if(win.navigator?.canShare&&win.navigator.share&&win.File){
      const files=[new win.File([blob],name,{type:'image/jpeg'})];
      if(win.navigator.canShare({files}))return win.navigator.share({files}).then(()=>true,e=>e.name==='AbortError');
    }
    if(win.tap)return false;
    const link=win.document.createElement('a');
    link.href=src||win.URL.createObjectURL(blob);link.download=name;
    if(!src)setTimeout(()=>win.URL.revokeObjectURL(link.href),30000);
    link.click();return true;
  }catch(_){return false;}
}
module.exports={saveJpeg,canSave};
