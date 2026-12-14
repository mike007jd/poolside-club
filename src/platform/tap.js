'use strict';
// TapTap 宿主的可选能力（广告在 ads.js）。win 为 window 或测试替身，所有读数都是页面 CSS 像素。

// 跑在 TapTap 宿主里：有全局 tap，或 UA 带 TapTap。
function isTapHost(win){
  const ua=win.navigator&&win.navigator.userAgent||'';
  return !!win.tap||/\bTapTap\b/i.test(ua);
}

const canVibrate=win=>!!win.tap&&typeof win.tap.vibrateShort==='function';
// 短振动（约 15 ms）。type: 'light' | 'medium' | 'heavy'。宿主没有该能力或失败时静默返回 false。
function vibrate(win,type='light'){
  const tap=win.tap;
  if(!tap||typeof tap.vibrateShort!=='function')return false;
  try{
    const run=tap.vibrateShort({type,fail(){}});
    if(run&&typeof run.catch==='function')run.catch(()=>{});
    return true;
  }catch(_){return false;}
}

// 宿主右上角菜单胶囊的矩形 {left, top, right, bottom, width, height}，界面据此让位。
// 优先 tap.getMenuButtonBoundingClientRect()；个别容器按物理像素返回，右沿超出视口时按 dpr 折回。
// 读不到时在 TapTap 里按横屏常见胶囊估算：右上角约 88×34，距安全区边至少 16。不在 TapTap 里返回 null。
// safe: 当前安全区 {top, right}（CSS 像素），没有就当 0。
const CAPSULE_W=88,CAPSULE_H=34,CAPSULE_GAP=16;
function hostCapsule(win){
  let r;
  try{r=win.tap&&typeof win.tap.getMenuButtonBoundingClientRect==='function'?win.tap.getMenuButtonBoundingClientRect():null;}
  catch(_){return null;}
  if(!r||!(r.width>0)||!(r.height>0))return null;
  let width=r.width,height=r.height;
  let left=Number.isFinite(r.left)?r.left:Number.isFinite(r.right)?r.right-width:NaN;
  let top=Number.isFinite(r.top)?r.top:Number.isFinite(r.bottom)?r.bottom-height:NaN;
  if(!Number.isFinite(left)||!Number.isFinite(top))return null;
  const w=win.innerWidth,h=win.innerHeight,dpr=win.devicePixelRatio||1;
  if(dpr>1&&left+width>w*1.1){left/=dpr;top/=dpr;width/=dpr;height/=dpr;}
  const bottom=top+height;
  if(!(left>0&&left<w&&top>=0&&bottom>0&&bottom<h/2))return null;
  return {left,top,right:left+width,bottom,width,height};
}
function readCapsule(win,safe={}){
  if(!isTapHost(win))return null;
  const rect=hostCapsule(win);
  if(rect)return rect;
  const right=win.innerWidth-Math.max(safe.right||0,CAPSULE_GAP),top=Math.max(safe.top||0,CAPSULE_GAP);
  return {left:right-CAPSULE_W,top,right,bottom:top+CAPSULE_H,width:CAPSULE_W,height:CAPSULE_H};
}

// ——— 玩家的 TapTap 头像和昵称 ———
// 文档（小游戏 API，H5 包里是否可用没有明说）：tap.getSetting / tap.getUserInfo / tap.createUserInfoButton，都是回调式。
// 所以每一步都先探测接口在不在；不在、抛错、失败都安静地当作「没有」，界面回落到手型头像，不报错、不拦流程。
//   start()        启动时调一次：已经授权过（authSetting['scope.userInfo']）就静默取一次，没授权什么都不弹。
//   get()          {name, avatar} 或 null。avatar 可能是 ''（用户没有头像）。头像地址会随用户换头像失效，不存盘，每次启动重取。
//   request(rect)  玩家点了大厅头像：宿主支持、还没取到、这次会话没问过时，在 rect（页面 CSS 像素）上盖一枚宿主的原生
//                  授权按钮并返回 true（这次点击到此为止，玩家再点一下落在原生按钮上，宿主弹授权）；否则返回 false，调用方照旧。
//                  一次会话只问一次：按钮还在时页面的头像又被点到，说明原生按钮没盖住（没画出来或位置偏了），收起并照旧。
//   dismiss()      收起还没用上的授权按钮（玩家去做别的了，或等久了）。
// 授权没成（103 用户拒绝、100 不支持、104 没同意隐私协议、112/1025 后台没声明权限…）这次会话都不再发起。
const NAME_MAX=12,AVATAR_SIZE=132,ASK_TIMEOUT=8000;
// createUserInfoButton 的 style 按宿主的逻辑像素摆放；文档没写它和页面 CSS 像素的关系，这里按 1:1。真机上位置偏了改这个系数。
const BUTTON_SCALE=1;
function cleanName(v){
  const chars=[...String(v==null?'':v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g,'').trim()];
  return chars.length>NAME_MAX?chars.slice(0,NAME_MAX-1).join('')+'…':chars.join('');
}
// 只收 http(s) 地址；地址末尾的数字是边长（0/46/64/96/132），换成够头像位用的一档。
function cleanAvatar(v){
  const url=typeof v==='string'?v.trim():'';
  if(!/^https?:\/\/[^\s"'<>]+$/i.test(url))return '';
  return url.replace(/\/(0|46|64|96|132)$/,'/'+AVATAR_SIZE);
}
function createPlayer(win,changed=()=>{}){
  const tap=win.tap,can=name=>!!tap&&typeof tap[name]==='function';
  let info=null,refused=false,button=null,timer=0;
  function take(res){
    const u=res&&res.userInfo;
    if(!u||typeof u!=='object')return false;
    const name=cleanName(u.nickName),avatar=cleanAvatar(u.avatarUrl);
    if(!name&&!avatar)return false;
    info={name,avatar};
    try{changed(info);}catch(_){/* the interface's problem, not the host's */}
    return true;
  }
  function fetch(){
    try{tap.getUserInfo({withCredentials:false,lang:'zh_CN',success:take,fail(){}})?.catch?.(()=>{});}catch(_){/* stays on the hand */}
  }
  function start(){
    if(!can('getSetting')||!can('getUserInfo'))return;
    try{
      tap.getSetting({success(res){if(res&&res.authSetting&&res.authSetting['scope.userInfo']===true)fetch();},fail(){}})?.catch?.(()=>{});
    }catch(_){/* stays on the hand */}
  }
  function dismiss(){
    if(timer&&win.clearTimeout)win.clearTimeout(timer);
    timer=0;
    const b=button;button=null;
    if(b){try{if(typeof b.destroy==='function')b.destroy();else if(typeof b.hide==='function')b.hide();}catch(_){/* gone already */}}
  }
  function request(rect){
    if(button){dismiss();return false;}
    if(info||refused||!can('createUserInfoButton')||!rect||!(rect.width>0)||!(rect.height>0))return false;
    try{
      const k=BUTTON_SCALE;
      const b=tap.createUserInfoButton({type:'text',text:'授权',withCredentials:false,lang:'zh_CN',
        style:{left:rect.left*k,top:rect.top*k,width:rect.width*k,height:rect.height*k,lineHeight:rect.height*k,
          backgroundColor:'#d7f53a',color:'#10210a',textAlign:'center',fontSize:Math.round(rect.height*k*.34),borderRadius:rect.height*k/2}});
      if(!b||typeof b.onTap!=='function'){refused=true;button=b||null;dismiss();return false;}
      button=b;refused=true;
      b.onTap(res=>{
        dismiss();
        // 拿到就用；没拿到（拒绝或任何错误）这次会话不再问。
        take(res);
      });
      if(typeof b.show==='function')b.show();
      if(win.setTimeout)timer=win.setTimeout(dismiss,ASK_TIMEOUT);
      return true;
    }catch(_){refused=true;dismiss();return false;}
  }
  return {start,get:()=>info,request,dismiss,get asking(){return !!button;}};
}
module.exports={isTapHost,canVibrate,vibrate,readCapsule,createPlayer,cleanName,cleanAvatar};
