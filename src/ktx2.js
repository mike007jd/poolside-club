'use strict';
// 3D 贴图的 GPU 压缩版：ASTC 块原样装在 KTX2 里（无超压缩、单层、自带 mip 链），
// 由共用贴图脚本按 tools/tex.json 离线生成。显卡直接吃这些块，不用解码器。
// 只在引擎脚本里用，标题页不加载。
// vkFormat（UNORM）-> [WebGL 内部格式, 块宽, 块高]。着色器自己做颜色换算，所以不收 sRGB 版本。
const ASTC={157:[0x93B0,4,4],161:[0x93B2,5,5],165:[0x93B4,6,6],171:[0x93B7,8,8],179:[0x93BB,10,10],183:[0x93BD,12,12]};
function readKtx2(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u32=o=>v.getUint32(o,true);
  // 老 WebView 没有 BigInt：64 位偏移按两个 32 位读。
  const u64=o=>u32(o)+u32(o+4)*4294967296;
  if(bytes.byteLength<80||u32(0)!==0x58544bab||u32(4)!==0xbb303220||u32(8)!==0x0a1a0a0d)throw Error('不是 KTX2 文件');
  const vk=u32(12),astc=ASTC[vk];
  if(!astc||u32(44)!==0||u32(28)!==0||u32(32)!==0||u32(36)!==1)throw Error('KTX2 不是未超压缩的线性 ASTC（vkFormat '+vk+'）');
  const [internalFormat,bx,by]=astc,width=u32(20),height=u32(24),count=u32(40),mipmaps=[];
  if(!width||!height||!count||count>1+Math.floor(Math.log2(Math.max(width,height)))||80+24*count>bytes.length)throw Error('KTX2 尺寸或级数不对');
  for(let i=0;i<count;i++){
    const at=80+24*i,offset=u64(at),length=u64(at+8);
    const w=Math.max(1,width>>i),h=Math.max(1,height>>i);
    if(offset<80+24*count||length!==Math.ceil(w/bx)*Math.ceil(h/by)*16||offset+length>bytes.byteLength)throw Error('KTX2 第 '+i+' 级数据长度不对');
    mipmaps.push({data:bytes.subarray(offset,offset+length),width:w,height:h});
  }
  return {width,height,internalFormat,block:bx+'x'+by,mipmaps};
}
module.exports={readKtx2};
