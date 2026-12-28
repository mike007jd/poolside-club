'use strict';
// Use one onShow listener. It can both return a hidden game to the foreground
// and carry an invitation. Never register onHide without a working return path.
function listenApp(tap,open,visibility,onHide,initiallyHidden=false){
  let closed=false,hidden=!!initiallyHidden;
  function change(value){
    if(closed||hidden===value)return;
    hidden=value;visibility(value);
  }
  function show(res){
    if(closed)return;
    change(false);open(res);
  }
  const hide=()=>{
    if(closed)return;
    try{onHide?.();}catch(_){}
    change(true);
  };
  let initial;
  try{initial=tap?.getEnterOptionsSync?.();}catch(_){}
  if(!initial)try{initial=tap?.getLaunchOptionsSync?.();}catch(_){}
  try{open(initial);}catch(_){/* onShow can still supply the launch options. */}
  try{
    if(typeof tap?.onShow==='function'){
      tap.onShow(show);
      tap.onHide?.(hide);
    }
  }catch(_){/* The browser visibility events remain active. */}
  return ()=>{
    closed=true;
    try{tap?.offHide?.(hide);}catch(_){}
    try{tap?.offShow?.(show);}catch(_){}
  };
}
// TapTap bridges can be callback-only or provide a Promise as well. Settle on the first response.
function request(api,method,params={},ms=10000){
  return new Promise(resolve=>{
    let settled=false;
    const finish=(ok,data)=>{
      if(settled)return;
      settled=true;
      clearTimeout(timer);
      resolve({ok,data,code:data?.errno??data?.errCode??data?.code});
    };
    const timer=setTimeout(()=>finish(false),ms);
    const success=res=>finish(true,res),fail=err=>finish(false,err);
    try{api[method]({...params,success,fail})?.then?.(success,fail);}
    catch(e){fail(e);}
  });
}
// Only a file known to be absent may be written. Never add a code whose
// meaning is unconfirmed: the unread file could still hold the player's save.
// Some bridges pass the numeric codes as strings.
function missing(e){
  const codes=[e?.errno,e?.errCode,e?.code].filter(c=>c!=null);
  if(codes.length){
    const actual=codes.filter(c=>c!==0&&c!=='0');
    return actual.length>0&&actual.every(c=>['1300002','1301112','ENOENT'].includes(String(c)));
  }
  return /\benoent\b|\bno such file\b|\bfile (?:not found|does not exist)\b/i.test(String(e?.errMsg??e?.message??e??''));
}
module.exports={listenApp,request,missing};
