'use strict';
const inflate=require('../libs/tiny-inflate.js');
async function unpack(data){
  // data: build.cjs 清单里的布局信息 {layout,size,start,...} 加文件字节 bytes（Uint8Array）。
  const {layout,size,start}=data,packed=data.bytes;
  let bytes;
  if(typeof DecompressionStream==='function'){
    const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'));
    bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  }else bytes=inflate(packed.subarray(2,-4),new Uint8Array(size));
  if(bytes.length!==size)throw Error('模型解压不完整');
  const buffer=new ArrayBuffer(size),attributes=[];
  new Uint8Array(buffer,0,start).set(bytes.subarray(0,start));
  let offset=start;
  for(const [key,n,count] of layout){
    const words=new Uint32Array(buffer,offset,n*count);
    for(let j=0;j<n;j++){
      let prev=0,p=offset+4*j*count;
      for(let i=0;i<count;i++,p++){
        const delta=bytes[p]|bytes[p+count]<<8|bytes[p+count*2]<<16|bytes[p+count*3]<<24;
        words[i*n+j]=prev=(prev+delta)|0;
      }
    }
    if(key)attributes.push([key,key==='index'?words:new Float32Array(buffer,offset,n*count),n]);
    offset+=words.byteLength;
  }
  if(offset!==size)throw Error('模型长度不匹配');
  return start?buffer:{attributes,limits:data.limits,plainIndexCount:data.plainIndexCount,plainVertexCount:data.plainVertexCount,style:data.style};
}
module.exports={unpack};
