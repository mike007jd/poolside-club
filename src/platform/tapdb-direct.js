'use strict';
// Mobile H5 fallback for confirmed bridge unavailability. Its local install
// UUID is intentionally unrelated to cloud saves, TapTap accounts and ads.
const {isTapHost}=require('./environment.js');
const KEY='poolside.tapdb.install.v1';
const APP_ID='jxc66y3ociiqcv25';
function uuid(crypto){
  if(crypto.randomUUID)return crypto.randomUUID();
  const b=crypto.getRandomValues(new Uint8Array(16));
  b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
  const s=Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
  return [s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20)].join('-');
}
function installId(storage,crypto){
  try{
    const saved=storage?.getItem(KEY);
    if(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved))return saved;
  }catch{}
  const id=uuid(crypto);
  try{storage?.setItem(KEY,id);}catch{}
  return id;
}
function directSender({win,version,storage,fields,limit,channel,failure}){
  if(!fields||!version||!win?.fetch||!win.crypto?.getRandomValues||!isTapHost(win))return null;
  const ua=win.navigator?.userAgent||'';
  const os=/Android/i.test(ua)?'Android':/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/.test(ua)&&win.navigator.maxTouchPoints>1)?'iOS':'';
  if(!os)return null;
  const device_id=installId(storage,win.crypto);
  const queue=[],controllers=new Set();
  let active=0;
  async function post({eventName:name,properties:source,timestamp}){
    active++;
    const controller=win.AbortController?new win.AbortController():null;
    let timer;
    try{
      if(controller){
        controllers.add(controller);
        timer=win.setTimeout(()=>controller.abort(),8000);
      }
      const properties={os,channel:channel+'_direct',app_version:version,timestamp,event_uuid:uuid(win.crypto)};
      for(const key of fields[name].split(' '))if(Object.prototype.hasOwnProperty.call(source,key))properties[key]=source[key];
      const payload={index:APP_ID,type:'track',device_id,name,properties};
      const response=await win.fetch('https://e.tapdb.net/v2/event',{
        method:'POST',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',keepalive:true,
        signal:controller?.signal,headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:encodeURIComponent(JSON.stringify(payload))
      });
      if(response.status!==200||(await response.text()).trim()!=='1')failure('direct',{errno:response.status});
    }catch{failure('direct',{});}
    finally{
      if(controller){win.clearTimeout(timer);controllers.delete(controller);}
      active--;
      drain();
    }
  }
  function drain(){while(active<3&&queue.length)post(queue.shift());}
  return {
    send(item){
      if(typeof fields[item.eventName]!=='string'||queue.length>=limit)return;
      queue.push(item);drain();
    },
    cancel(){
      queue.length=0;
      for(const c of controllers)c.abort();
    }
  };
}
module.exports={directSender};
