'use strict';
// Only the 3D drawing buffer adapts. The draw cap, simulation and saved
// preferences stay independent of frame-time feedback.
const QUALITIES=[{id:'auto',name:'自动推荐'},{id:'eco',name:'省电'},{id:'high',name:'高清'}];
const validQuality=id=>QUALITIES.some(q=>q.id===id);
const validFps=value=>value===30||value===60;
const FULL=1920*1080,MEDIUM=1440*810,MOBILE_HD=1280*720,MOBILE=1200*675,LOW=1024*576,FLOOR=864*486;
function recommendedLimit({deviceMemory:ram,hardwareConcurrency:cores}){
  if(ram>0&&ram<=4||cores>0&&cores<=4)return LOW;
  return cores>=8&&ram>=8?FULL:MEDIUM;
}
const SCALES=[60,70,80,85,90,100].map(id=>({id,name:id+'%'}));
const validScale=value=>SCALES.some(s=>s.id===value);
function isMobile(device={}){
  return device.userAgentData?.mobile||/Android|iPhone|iPad|iPod/.test(device.userAgent)||
    (device.maxTouchPoints>1&&/^(MacIntel|iPhone|iPad|iPod)$/.test(device.platform));
}
const defaultScale=device=>isMobile(device)?85:100;
function createBudget(mode,fps,device={}){
  const mobile=isMobile(device);
  // Handheld HD still renders more pixels than auto. Keep the cap fixed
  // across both frame-rate choices, including after an automatic downshift.
  const high=mobile?MOBILE_HD:FULL;
  const recommended=Math.min(recommendedLimit(device),mobile?MOBILE:FULL);
  let auto=recommended,due=0,rate=0,start=null,last=0,frames=0,slow=0,notified=false,steady30=true;
  function clearSamples(){start=null;frames=slow=0;steady30=true;}
  function reset(quality,target){
    if(mode!==quality)auto=recommended;
    mode=quality;fps=target;rate=0;clearSamples();
  }
  // Advance the deadline, not the simulation. Preserve fractional refresh intervals.
  function draw(ms,behindPanel=false){
    const target=behindPanel?15:fps;
    if(rate!==target){rate=target;due=ms;}
    if(ms<due-1)return false;
    const interval=1000/rate;
    if(ms-due>=interval)due=ms;
    due+=interval;
    return true;
  }
  // Require two consecutive slow seconds before reallocating render targets.
  // Keep the lower budget across pauses so a marginal device never oscillates.
  function sample(ms,resize){
    const adaptive=mobile&&mode==='auto'&&auto>FLOOR;
    if(notified&&!adaptive)return false;
    if(start===null){start=last=ms;return false;}
    // A steady 30 Hz host clock can cap a 60 fps request (e.g. Low Power
    // Mode). A smaller drawing buffer cannot remove that cap.
    if(Math.abs(ms-last-1000/30)>5)steady30=false;
    last=ms;
    frames++;
    const elapsed=ms-start;
    if(elapsed<(adaptive?1000:2000))return false;
    const actual=frames*1000/elapsed;
    const capped=mobile&&steady30&&Math.abs(actual-30)<1;
    slow=!capped&&actual<fps*(adaptive ? .8 : .75)?slow+1:0;
    frames=0;start=ms;steady30=true;
    if(adaptive&&slow>=2){
      auto=auto>LOW?LOW:FLOOR;
      clearSamples();
      resize?.();
    }
    // At a fixed budget, retain the existing three two-second windows.
    if(slow<3)return false;
    notified=true;
    return true;
  }
  return {draw,sample,clearSamples,reset,get mode(){return mode;},get fps(){return fps;},
    get limit(){return mode==='auto'?auto:mode==='eco'?LOW:high;},
    ratio:dpr=>Math.min(2.6,Math.max(mode==='high'?2:1.15,dpr||1))};
}
module.exports={SCALES,validScale,defaultScale,QUALITIES,validQuality,validFps,createBudget};
