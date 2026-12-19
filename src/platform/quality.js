'use strict';
// Only the 3D drawing buffer adapts. The draw cap, simulation and saved
// preferences stay independent of frame-time feedback.
const QUALITIES=[{id:'auto',name:'自动推荐'},{id:'eco',name:'省电'},{id:'high',name:'高清'}];
const validQuality=id=>QUALITIES.some(q=>q.id===id);
const validFps=value=>value===30||value===60;
const FULL=1920*1080,MEDIUM=1440*810,MOBILE_HD=1280*720,MOBILE=1200*675,LOW=1024*576,FLOOR=864*486;
const SOFTWARE_RE=/swiftshader|llvmpipe|softpipe|software|warp|subzero/i;
const LOW_GPU_RE=/mali-(?:4|t6|t7|t8|g31|g51|g52)|adreno.*(?:3\d\d|4\d\d|50\d|51\d|61\d)|powervr\s*(?:sgx|ge8)/i;
const MID_GPU_RE=/mali-g(?:57|68|71|72|76|77)|adreno.*(?:53\d|54\d|62\d|63\d|64\d|65\d|71\d|72\d)|intel\s*(?:uhd|hd)/i;
const HIGH_GPU_RE=/apple\s*(?:m[1-9]|a1[4-9]|gpu)|nvidia|rtx|gtx|radeon\s*rx|adreno.*(?:7[3-9]\d|8\d\d)|mali-g(?:78|710|715|720|725|925)|immortalis/i;
// Classifies GPU + memory/core budget into tier 0 (full) .. 3 (eco). RAM/cores may downgrade, never upgrade past GPU.
function chooseTier({renderer='',deviceMemory:ram,hardwareConcurrency:cores}={}){
  const r=String(renderer||'').trim();
  if(r&&SOFTWARE_RE.test(r))return 3;
  let tier=1;
  if(r){
    if(LOW_GPU_RE.test(r))tier=2;
    else if(HIGH_GPU_RE.test(r))tier=0;
    else if(MID_GPU_RE.test(r))tier=1;
  }
  if(ram>0&&ram<=2)tier=Math.max(tier,3);
  else if(ram>0&&ram<=4)tier=Math.max(tier,2);
  else if(ram>0&&ram<=6)tier=Math.max(tier,1);
  if(cores>0&&cores<=2)tier=Math.max(tier,3);
  else if(cores>0&&cores<=4)tier=Math.max(tier,2);
  return tier;
}
function recommendedLimit(device={}){
  if(device.renderer){
    const tier=chooseTier(device);
    return tier===0?FULL:tier===1?MEDIUM:LOW;
  }
  const {deviceMemory:ram,hardwareConcurrency:cores}=device;
  if(ram>0&&ram<=4||cores>0&&cores<=4)return LOW;
  return cores>=8&&ram>=8?FULL:MEDIUM;
}
function evenlyPaced(gaps,share=.9,spread=.1){
  if(!Array.isArray(gaps)||gaps.length<8)return false;
  const sorted=gaps.slice().sort((a,b)=>a-b);
  const median=sorted[sorted.length>>1];
  if(!(median>0))return false;
  let near=0;
  for(const g of sorted)if(Math.abs(g-median)<=median*spread)near++;
  return near>=sorted.length*share;
}
const LOCK_RATES=[24,25,30,45,50];
function isRefreshLock(actual,gaps,best){
  if(!evenlyPaced(gaps)||actual<22)return false;
  if(Math.abs(actual-30)<=2)return true;
  return LOCK_RATES.some(r=>Math.abs(actual-r)<=1.5)&&(!best||actual>=best*.85);
}
const SCALES=[60,70,80,85,90,100].map(id=>({id,name:id+'%'}));
const validScale=value=>SCALES.some(s=>s.id===value);
function isMobile(device={}){
  return device.userAgentData?.mobile||/Android|iPhone|iPad|iPod/.test(device.userAgent)||
    (device.maxTouchPoints>1&&/^(MacIntel|iPhone|iPad|iPod)$/.test(device.platform));
}
function createBudget(mode,fps,device={}){
  const mobile=isMobile(device);
  // Handheld HD still renders more pixels than auto. Keep the cap fixed
  // across both frame-rate choices, including after an automatic downshift.
  const high=mobile?MOBILE_HD:FULL;
  let recommended=Math.min(recommendedLimit(device),mobile?MOBILE:FULL);
  let auto=recommended,due=0,rate=0,start=null,last=0,frames=0,slow=0,notified=false,bestFps=0,gaps=[];
  function clearSamples(){start=null;frames=slow=0;gaps=[];}
  function setRenderer(renderer){
    if(!renderer)return false;
    const next=Math.min(recommendedLimit({...device,renderer}),mobile?MOBILE:FULL);
    recommended=Math.min(recommended,next);
    if(auto>recommended){auto=recommended;return mode==='auto';}
    return false;
  }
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
    if(start===null){start=last=ms;gaps=[];return false;}
    // An evenly paced refresh lock (e.g. Low Power Mode 30 Hz, 24/25/45/50 Hz)
    // cannot be relieved by shrinking the drawing buffer.
    const gap=ms-last;
    if(gap>0&&gap<250)gaps.push(gap);
    last=ms;
    frames++;
    const elapsed=ms-start;
    if(elapsed<(adaptive?1000:2000))return false;
    const actual=frames*1000/elapsed;
    const capped=mobile&&isRefreshLock(actual,gaps,bestFps);
    if(actual>bestFps)bestFps=actual;
    slow=!capped&&actual<fps*(adaptive ? .8 : .75)?slow+1:0;
    frames=0;start=ms;gaps=[];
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
  return {draw,sample,clearSamples,reset,setRenderer,get mode(){return mode;},get fps(){return fps;},
    get limit(){return mode==='auto'?auto:mode==='eco'?LOW:high;},
    ratio:dpr=>Math.min(2.6,Math.max(mode==='high'?2:1.15,dpr||1))};
}
module.exports={SCALES,validScale,QUALITIES,validQuality,validFps,createBudget,chooseTier,evenlyPaced};
