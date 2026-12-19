'use strict';
// Use one onShow listener. It can both return a hidden game to the foreground
// and carry an invitation. Never register onHide without a working return path.
function listenApp(tap,open,visibility,onHide){
  let closed=false,hidden=false;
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
    catch(_){fail();}
  });
}
function shortcuts(win){
  const tap=win.tap;
  let desktop='',busy=false,checked=false,review=typeof tap?.requestReview==='function';
  const ios=/iPad|iPhone|iPod/.test(win.navigator?.userAgent||'')||
    win.navigator?.platform==='MacIntel'&&win.navigator?.maxTouchPoints>1;
  async function probe(){
    if(checked||!tap?.hasHomeScreenWidgetAndPinned||!tap.createHomeScreenWidget)return;
    checked=true;
    const {ok,data}=await request(tap,'hasHomeScreenWidgetAndPinned',{},4600);
    if(!ok||typeof data?.hasWidget!=='boolean')return;
    if(!data.hasWidget)desktop='添加到桌面';
    else if(data.isPinned===false&&!ios)desktop='置顶到桌面';
  }
  function links(){
    const entries=[];
    if(desktop)entries.push({id:'desktop',name:desktop});
    if(review)entries.push({id:'review',name:'评价游戏'});
    return entries;
  }
  async function open(key){
    if(busy||!links().some(link=>link.id===key))return '';
    busy=true;
    const {ok,code}=await request(tap,key==='desktop'?'createHomeScreenWidget':'requestReview',{},30000);
    busy=false;
    if(key==='desktop'){
      if(ok||code===1518002||code===1518006)desktop='';
      if(ok)return ios?'按引导页提示添加到主屏幕':'已发起添加，请按系统提示完成';
      if(code===1518002)return '已添加到桌面';
      if(code===1518006)return '当前设备不支持桌面入口';
      if(code===1518003)return '没有添加，可在系统设置检查权限';
      return '暂时无法添加，请稍后再试';
    }
    if(ok){review=false;return '';}
    if([1100001,1100007,'REVIEW_ALREADY_EXISTS'].includes(code)){
      review=false;return '已经评价过了，谢谢';
    }
    if([1100006,'RATING_DISABLED'].includes(code))review=false;
    return '暂时无法打开评价页';
  }
  return {probe,links,open,get desktop(){return desktop;}};
}
module.exports={listenApp,request,shortcuts};
