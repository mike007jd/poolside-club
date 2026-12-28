'use strict';
// 3D 贴图的 GPU 压缩版：ASTC 块原样装在 KTX2 里（无超压缩、单层、自带 mip 链），
// 由共用贴图脚本按 tools/tex.json 离线生成。显卡直接吃这些块，不用解码器。
// 只在引擎脚本里用，标题页不加载。
// vkFormat（UNORM 与 SRGB）-> [WebGL 内部格式, 块宽, 块高, 是否 sRGB]。
const ASTC={
  157:[0x93B0,4,4,false],158:[0x93D0,4,4,true],
  161:[0x93B2,5,5,false],162:[0x93D2,5,5,true],
  165:[0x93B4,6,6,false],166:[0x93D4,6,6,true],
  171:[0x93B7,8,8,false],172:[0x93D7,8,8,true],
  179:[0x93BB,10,10,false],180:[0x93DB,10,10,true],
  183:[0x93BD,12,12,false],184:[0x93DD,12,12,true]
};
function readKtx2(bytes,skipLevels=0){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u32=o=>v.getUint32(o,true);
  // 老 WebView 没有 BigInt：64 位偏移按两个 32 位读，并拦住超安全整数范围。
  const u64=o=>{
    const lo=u32(o),hi=u32(o+4);
    if(hi>0x1fffff)throw Error('KTX2 偏移超出安全整数范围');
    return lo+hi*4294967296;
  };
  if(bytes.byteLength<80||u32(0)!==0x58544bab||u32(4)!==0xbb303220||u32(8)!==0x0a1a0a0d)throw Error('不是 KTX2 文件');
  const vk=u32(12),typeSize=u32(16),astc=ASTC[vk];
  if(!astc||typeSize!==1||u32(44)!==0||u32(28)!==0||u32(32)!==0||u32(36)!==1)throw Error('KTX2 不是未超压缩的 ASTC（vkFormat '+vk+'）');
  const [internalFormat,bx,by,srgb]=astc,width=u32(20),height=u32(24),count=u32(40),mipmaps=[];
  const indexEnd=80+24*count;
  if(!width||!height||!count||count>1+Math.floor(Math.log2(Math.max(width,height)))||indexEnd>bytes.byteLength)throw Error('KTX2 尺寸或级数不对');
  const dfdOff=u32(48),dfdLen=u32(52),kvdOff=u32(56),kvdLen=u32(60);
  let headerEnd=indexEnd;
  if(dfdLen>0){
    if(dfdOff<indexEnd||dfdOff+dfdLen>bytes.byteLength)throw Error('KTX2 DFD 越界');
    headerEnd=Math.max(headerEnd,dfdOff+dfdLen);
  }
  if(kvdLen>0){
    if(kvdOff<indexEnd||kvdOff+kvdLen>bytes.byteLength)throw Error('KTX2 KVD 越界');
    headerEnd=Math.max(headerEnd,kvdOff+kvdLen);
  }
  let upperBound=bytes.byteLength;
  for(let i=0;i<count;i++){
    const at=80+24*i,offset=u64(at),length=u64(at+8),uncompressed=u64(at+16);
    const w=Math.max(1,width>>i),h=Math.max(1,height>>i);
    if(uncompressed!==length||length!==Math.ceil(w/bx)*Math.ceil(h/by)*16)throw Error('KTX2 第 '+i+' 级数据长度不对');
    if(offset%16!==0)throw Error('KTX2 第 '+i+' 级偏移未 16 字节对齐');
    if(offset<headerEnd||offset+length>upperBound)throw Error('KTX2 第 '+i+' 级数据长度越界或与前一级重叠');
    upperBound=offset;
    mipmaps.push({data:bytes.subarray(offset,offset+length),width:w,height:h});
  }
  const skip=skipLevels>0?Math.min(count-1,Math.floor(skipLevels)):0;
  const kept=skip>0?mipmaps.slice(skip):mipmaps;
  return {width:kept[0].width,height:kept[0].height,internalFormat,srgb,block:bx+'x'+by,mipmaps:kept};
}
module.exports={readKtx2};
