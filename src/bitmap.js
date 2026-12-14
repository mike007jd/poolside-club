'use strict';
// Keep the compressed asset for context restoration. A decoded picture
// is needed only between the decode and the WebGL upload.
async function decode(blob,texture){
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
  try{image.src=url;await image.decode();return image;}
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
async function restoreImage(texture){
  const source=texture.asset;
  if(!source||texture.image)return;
  const image=await decode(source,texture);
  // A venue switch, full-resolution upgrade, or shutdown can race a decode.
  if(texture.asset!==source||texture.image){image.close?.();return;}
  texture.image=image;texture.needsUpdate=true;
}
module.exports={decode,install,dropImage,evict,restoreImage};
