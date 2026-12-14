'use strict';
// Only called from an explicit save/export action. The native album requires a local file path.
const {request}=require('./native.js');
function base64(win,blob){
  return new Promise((resolve,reject)=>{
    const reader=new win.FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onabort=reader.onerror=reject;
    reader.readAsDataURL(blob);
  });
}
const shareFiles=win=>!!(win.File&&win.navigator?.canShare&&win.navigator?.share);
const canSave=win=>!win.tap||nativeAlbum(win.tap)||shareFiles(win);
function nativeAlbum(tap){
  return !!tap?.env?.USER_DATA_PATH&&typeof tap.getFileSystemManager==='function'&&typeof tap.saveImageToPhotosAlbum==='function';
}
async function saveAlbum(win,blob){
  const tap=win.tap;
  try{
    if(!blob||!nativeAlbum(tap))return false;
    const fs=tap.getFileSystemManager();
    if(!fs?.writeFile||!fs.unlink)return false;
    const nonce=Date.now()+'-'+Math.random().toString(36).slice(2);
    const filePath=tap.env.USER_DATA_PATH+'/poolside-'+nonce+'.jpg';
    const data=await base64(win,blob);
    if(!data)return false;
    if(!(await request(fs,'writeFile',{filePath,data,encoding:'base64'})).ok)return false;
    try{return (await request(tap,'saveImageToPhotosAlbum',{filePath},45000)).ok;}
    finally{await request(fs,'unlink',{filePath},2000);}
  }catch(_){return false;}
}
function saveJpeg(win,blob,name,src){
  if(!blob)return false;
  if(nativeAlbum(win.tap))return saveAlbum(win,blob);
  try{
    if(win.tap&&shareFiles(win)){
      const files=[new win.File([blob],name,{type:'image/jpeg'})];
      if(win.navigator.canShare({files}))return win.navigator.share({files}).then(()=>true,e=>e?.name==='AbortError'?null:false);
    }
    if(win.tap)return false;
    const link=win.document.createElement('a');
    link.href=src||win.URL.createObjectURL(blob);link.download=name;
    if(!src)(win.setTimeout||setTimeout)(()=>win.URL.revokeObjectURL(link.href),30000);
    if(win.document.body?.appendChild){win.document.body.appendChild(link);link.click();link.remove?.();}
    else link.click();
    return true;
  }catch(_){return false;}
}
module.exports={saveJpeg,canSave};
