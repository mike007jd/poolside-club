'use strict';
const inflate=require('../libs/tiny-inflate.js');
function nextSlice(){
  if(typeof requestAnimationFrame==='function'&&!(typeof document!=='undefined'&&document.hidden)){
    return new Promise(done=>{
      let settled=false;
      const finish=()=>{if(settled)return;settled=true;clearTimeout(t);done();};
      const t=setTimeout(finish,50);
      requestAnimationFrame(finish);
    });
  }
  return new Promise(done=>setTimeout(done,0));
}
async function unpack(data){
  // data: build.cjs 清单里的布局信息 {layout,size,start,...} 加文件字节 bytes（Uint8Array）。
  const {layout,size,start}=data,packed=data.bytes;
  let bytes;
  if(typeof DecompressionStream==='function'){
    try{
      const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'));
      bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    }catch(_){bytes=inflate(packed.subarray(2,-4),new Uint8Array(size));}
  }else bytes=inflate(packed.subarray(2,-4),new Uint8Array(size));
  if(bytes.length!==size)throw Error('模型解压不完整');
  const buffer=new ArrayBuffer(size),attributes=[];
  new Uint8Array(buffer,0,start).set(bytes.subarray(0,start));
  let offset=start,slice=performance.now();
  for(const [key,n,count,bits] of layout){
    const words=bits?new Float32Array(buffer,offset,n*count):new Uint32Array(buffer,offset,n*count);
    const scale=bits?2**-bits:1;
    for(let j=0;j<n;j++){
      let prev=0,p=offset+4*j*count;
      for(let i=0;i<count;i++,p++){
        const delta=bytes[p]|bytes[p+count]<<8|bytes[p+count*2]<<16|bytes[p+count*3]<<24;
        // Only quantized attributes use signed zigzag deltas. Preserve raw GLB words.
        const step=bits?(delta>>>1)^-(delta&1):delta;
        prev=(prev+step)|0;
        words[i*n+j]=bits?prev*scale:prev;
        if((i&8191)===8191&&performance.now()-slice>5){
          await nextSlice();
          slice=performance.now();
        }
      }
    }
    if(key)attributes.push([key,key==='index'?words:new Float32Array(buffer,offset,n*count),n]);
    offset+=words.byteLength;
    if(performance.now()-slice>5){
      await nextSlice();
      slice=performance.now();
    }
  }
  if(offset!==size)throw Error('模型长度不匹配');
  // 场景是整个 GLB。手和腕饰是属性表，头部带一张底色贴图（压缩图片字节），清单里的其余字段（关节、配色、材质等）原样带上。
  if(!data.albedo)return buffer;
  const {layout:_l,size:_s,start:_t,bytes:_b,albedo,...rest}=data;
  return {...rest,attributes,albedo:{type:albedo.type,bytes:new Uint8Array(buffer,0,albedo.size)}};
}
module.exports={unpack};
