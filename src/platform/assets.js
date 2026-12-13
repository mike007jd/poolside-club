'use strict';
// 按需取构建产物里的资源文件。清单由 build.cjs 生成：key -> {url, size, mesh?}。
// 这里不缓存取到的内容：调用方解码后即丢弃；失败的请求不留痕迹，下次调用重新请求。
function createAssets(manifest,{
  fetch=(...a)=>globalThis.fetch(...a),
  base='',retries=2,
  wait=ms=>new Promise(r=>setTimeout(r,ms))
}={}){
  function entry(key){
    const e=manifest[key];
    if(!e)throw Error('资源清单里没有 '+key);
    return e;
  }
  const url=key=>base+entry(key).url;
  // read(response) 取出内容并返回其字节数，用来核对长度（截断的响应与 404 页面都当失败重试）。
  async function request(key,read){
    const e=entry(key);
    for(let attempt=0;;attempt++){
      try{
        const r=await fetch(url(key));
        if(!r.ok)throw Error(key+' HTTP '+r.status);
        const [value,size]=await read(r);
        if(size!==e.size)throw Error(key+' 长度不符 '+size+'/'+e.size);
        return value;
      }catch(error){
        if(attempt>=retries)throw error;
        await wait(300*(attempt+1));
      }
    }
  }
  const bytes=key=>request(key,async r=>{const b=new Uint8Array(await r.arrayBuffer());return [b,b.byteLength];});
  return {
    url,
    blob:key=>request(key,async r=>{const b=await r.blob();return [b,b.size];}),
    bytes,
    // 打包网格：清单里的布局信息加上文件字节，交给 unpack()。
    async mesh(key){return {...entry(key).mesh,bytes:await bytes(key)};}
  };
}
module.exports={createAssets};
