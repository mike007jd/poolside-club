'use strict';
const inflate=require('../libs/tiny-inflate.js');
function bytesOf(str){
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(str);
  const raw=atob(str),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes;
}
async function unpack(data){
  const {layout,size,start}=data,packed=bytesOf(data.bytes);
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
  return start?buffer:{attributes,limits:data.limits,plainIndexCount:data.plainIndexCount,plainVertexCount:data.plainVertexCount};
}
module.exports={unpack,bytesOf};
