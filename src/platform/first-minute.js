'use strict';
// TapTap《小游戏广告审核规范》3：首次启动游戏后 60 秒内或 1 个关卡内不设置任何广告展示。
// 原文没有给玩家自愿点的激励视频例外，也没说清「或」，所以玩满 60 秒且游完第一趟才开放，
// 开放前视频入口也不显示。只管这台设备的首次启动，回访玩家不用再等。
const FIRST_MINUTE=60000;
const LONGEST_GAP=4000; // 被挂起的 WebView 可能漏发生命周期事件，单次间隔最多算这么久
const SAVE_EVERY=5000;

// 记的是这台设备在前台玩过的时长，不是到点时刻，改系统时间不会提前开放。
// 不进存档：恢复来的云存档不代表这台设备已经玩过。
// played：加这道限制之前就游过的本机旧档，直接放行。
function firstMinute({read,write,roundDone,played=false,now=()=>performance.now()}){
  let spent=0,kept=-1,last=null;
  function keep(){
    const ms=Math.floor(spent);
    if(ms<=kept)return;
    kept=ms;
    try{write(ms);}catch(_){/* 存不上时本次仍按内存计 */}
  }
  let raw=null;
  try{raw=read();}catch(_){/* 读不到就从零计 */}
  const saved=Number(raw);
  if(raw!=null&&raw!==''&&Number.isFinite(saved)&&saved>=0)spent=kept=Math.min(FIRST_MINUTE,Math.floor(saved));
  // 首次启动马上写 0，之后恢复的云存档就不会被当成本机旧档。
  else{spent=played?FIRST_MINUTE:0;keep();}
  function beat(){
    if(spent>=FIRST_MINUTE)return;
    const t=now();
    if(last!=null)spent=Math.min(FIRST_MINUTE,spent+Math.min(LONGEST_GAP,Math.max(0,t-last)));
    last=t;
    if(spent>=FIRST_MINUTE||spent-kept>=SAVE_EVERY)keep();
  }
  return {
    get ms(){return spent;},
    beat,
    // 切后台、播广告或转竖屏：到下一次 beat 之间不算在玩。
    rest(){if(last==null)return;beat();last=null;keep();},
    open:()=>spent>=FIRST_MINUTE&&!!roundDone()
  };
}
// 设备上的一条小记录，本地存储不可用时用宿主的。
function deviceNote(win,key){
  const stores=[
    {get:()=>win.localStorage.getItem(key),put:v=>win.localStorage.setItem(key,v)},
    {get:()=>win.tap.getStorageSync(key),put:v=>win.tap.setStorageSync(key,v)}
  ];
  return {
    read(){
      for(const s of stores)try{const v=s.get();if(v!=null&&v!=='')return v;}catch(_){/* 换下一处 */}
      return null;
    },
    write(ms){for(const s of stores)try{s.put(String(ms));return;}catch(_){/* 换下一处 */}}
  };
}
module.exports={FIRST_MINUTE,firstMinute,deviceNote};
