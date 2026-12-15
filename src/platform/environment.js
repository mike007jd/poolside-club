'use strict';
// Shared by the streaming selector and the game. Keep these probes independent
// of the account, storage, controller and simulation modules.
function keyboardDefault(win){
  if(win.matchMedia?.('(pointer: coarse)').matches)return false;
  return !!win.matchMedia?.('(pointer: fine)').matches||!win.navigator?.maxTouchPoints;
}
function canArchive(tap){
  return !!tap?.env?.USER_DATA_PATH&&typeof tap.getCloudSaveManager==='function'&&typeof tap.getFileSystemManager==='function';
}

// 跑在 TapTap 宿主里：有全局 tap，或 UA 带 TapTap。
function isTapHost(win){
  const ua=win.navigator&&win.navigator.userAgent||'';
  return !!win.tap||/\bTapTap\b/i.test(ua);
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

module.exports={keyboardDefault,canArchive,isTapHost,readCapsule};
