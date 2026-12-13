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
  if(!(left>0&&left<w&&bottom>0&&bottom<h/2))return null;
  return {left,top,right:left+width,bottom,width,height};
}
function readCapsule(win,safe={}){
  if(!isTapHost(win))return null;
  const rect=hostCapsule(win);
  if(rect)return rect;
  const right=win.innerWidth-Math.max(safe.right||0,CAPSULE_GAP),top=Math.max(safe.top||0,CAPSULE_GAP);
  return {left:right-CAPSULE_W,top,right,bottom:top+CAPSULE_H,width:CAPSULE_W,height:CAPSULE_H};
}
module.exports={isTapHost,canVibrate,vibrate,readCapsule};
