'use strict';
// Keep the compressed asset for context restoration. A decoded picture
// is needed only between the decode and the WebGL upload.
// GPU-compressed maps arrive as KTX2 bytes. readKtx2 comes from the engine
// script, so the title page carries no texture reader.
async function decode(blob,texture,readKtx2){
  if(blob instanceof Uint8Array){
    // Orientation and premultiplied coverage were baked in before encoding.
    texture.flipY=false;
    return readKtx2(blob);
  }
  const source=blob&&typeof blob.slice==='function'&&!blob.type?blob.slice(0,blob.size,'image/webp'):blob;
  if(typeof createImageBitmap==='function'){
    try{
      const bitmap=await createImageBitmap(source,{imageOrientation:texture.flipY?'flipY':'none',
        premultiplyAlpha:texture.premultiplyAlpha?'premultiply':'none',colorSpaceConversion:'none'});
      texture.flipY=false;
      return bitmap;
    }catch(_){/* Some WebViews cannot decode WebP as a bitmap. */}
  }
  const image=new Image(),url=URL.createObjectURL(source);
  try{
    if(typeof image.decode==='function'){image.src=url;await image.decode();}
    else await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=url;});
    return image;
  }
  finally{URL.revokeObjectURL(url);}
}

function install(texture,blob,image){
  if(texture.asset||texture.image){
    texture.dispose();
    dropImage(texture);
  }
  texture.asset=blob;
  texture.image=image;
  texture.needsUpdate=true;
}
function dropImage(texture){
  texture.image?.close?.();
  texture.image=null;
}
function evict(texture){
  texture.asset=null;
  dropImage(texture);
}
async function restoreImage(texture,readKtx2,fallback){
  const source=texture.asset,previous=texture.image;
  const replace=fallback&&source instanceof Uint8Array;
  if(!source||(previous&&!replace))return;
  const data=replace?await fallback():source;
  const image=await decode(data,texture,readKtx2);
  // A venue switch, full-resolution upgrade, or shutdown can race a decode.
  if(texture.asset!==source||texture.image!==previous){image.close?.();return;}
  texture.asset=data;texture.image=image;texture.needsUpdate=true;
}
module.exports={decode,install,dropImage,evict,restoreImage};
