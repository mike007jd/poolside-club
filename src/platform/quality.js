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
// Automatic quality downgrade verification (ported from seabreeze-gym/src/world/pacing.ts):
// requires >= 15% FPS gain (or recovery to the frame-rate target) after a step before
// persisting/continuing, avoiding pointless resolution drops on CPU stalls.
const downgradeRules={warmup:5,settle:15,window:1,windows:3,steps:2,fps:40,share:.9,spread:.1,lock:.85,gain:1.15};
function autoDowngrade(rules=downgradeRules){
  let settling=rules.warmup,windows=0,seconds=0,steps=0,slowRate=0,best=0,halted=false,check=null;
  const gaps=[];
  function reset(warmup=rules.warmup){
    settling=Math.max(settling,warmup);
    windows=seconds=slowRate=0;
    gaps.length=0;
  }
  function sample(dt,hz,level){
    if(!check&&(halted||steps>=rules.steps||level>=3))return;
    if(!(dt>0)||dt>.5){reset(2);return;}
    if(settling>0){settling-=dt;return;}
    seconds+=dt;gaps.push(dt);
    if(seconds<rules.window)return;
    const fps=gaps.length/seconds;
    const even=evenlyPaced(gaps,rules.share,rules.spread);
    gaps.length=seconds=0;
    best=Math.max(best,fps);
    const limit=Math.min(rules.fps,hz*.8);
    if(check){
      check.total+=fps;
      if(++check.windows<rules.windows)return;
      const after=check.total/check.windows,before=check.before;
      check=null;
      if(after>=limit||after>=before*rules.gain)return 'keep';
      halted=true;
      return;
    }
    const slow=fps<limit&&!(even&&fps>=best*rules.lock);
    windows=slow?windows+1:0;
    slowRate=slow?slowRate+fps:0;
    if(windows<rules.windows)return;
    check={before:slowRate/windows,total:0,windows:0};
    steps++;
    windows=slowRate=0;
    settling=rules.settle;
    return 'down';
  }
  return {reset,sample,cancel(){check=null;},get steps(){return steps;},get exhausted(){return halted||steps>=rules.steps;}};
}
// 90 s thermal cool-down pacer (ported from fishing-park/src/ui/display.ts):
// when a 60 fps session sustains choppy sub-42 fps misses across 5 consecutive 2 s windows,
// step down to steady 30 fps for 90 s; reset() restores 60 fps immediately.
const THERMAL_WINDOW_MS=2000,THERMAL_HOT_WINDOWS=5,THERMAL_COOLDOWN_MS=90000;
class FramePacer{
  constructor(onCoolChange){
    this.due=0;this.lastDraw=-1;this.prevGap=0;this.winStart=0;
    this.draws=0;this.slow=0;this.jitter=0;this.hotWindows=0;this.coolUntil=-1;
    this.onCoolChange=onCoolChange;
  }
  get cooling(){return this.coolUntil>=0;}
  reset(){
    const wasCooling=this.cooling;
    this.due=0;this.lastDraw=-1;this.prevGap=0;this.winStart=0;
    this.draws=this.slow=this.jitter=this.hotWindows=0;this.coolUntil=-1;
    if(wasCooling)this.onCoolChange?.(false);
  }
  _resetWindow(time){this.winStart=time;this.draws=this.slow=this.jitter=0;}
  observe(time,limit){
    if(limit!==60){
      const wasCooling=this.cooling;
      this.lastDraw=-1;this.prevGap=0;this.hotWindows=0;this.coolUntil=-1;
      if(wasCooling)this.onCoolChange?.(false);
      return;
    }
    if(this.coolUntil>=0){
      if(time<this.coolUntil)return;
      this.coolUntil=-1;this.hotWindows=0;this.lastDraw=time;this.prevGap=0;
      this._resetWindow(time);
      this.onCoolChange?.(false);
      return;
    }
    const gap=time-this.lastDraw;
    if(this.lastDraw<0||gap<=0||gap>800){
      this.lastDraw=time;this.prevGap=0;this.hotWindows=0;this._resetWindow(time);
      return;
    }
    this.lastDraw=time;this.draws++;
    if(gap>24)this.slow++;
    if(this.prevGap>0&&Math.abs(gap-this.prevGap)>8)this.jitter++;
    this.prevGap=gap;
    const elapsed=time-this.winStart;
    if(elapsed>=THERMAL_WINDOW_MS){
      const struggling=this.draws*1000<42*elapsed&&this.slow>this.draws*.4&&this.jitter>this.draws*.15;
      this.hotWindows=struggling?this.hotWindows+1:0;
      this._resetWindow(time);
      if(this.hotWindows>=THERMAL_HOT_WINDOWS){
        this.coolUntil=time+THERMAL_COOLDOWN_MS;
        this.hotWindows=0;
        this.onCoolChange?.(true);
      }
    }
  }
  draw(time,limit){
    const active=limit===60&&this.coolUntil>=0&&time<this.coolUntil?30:limit;
    const period=1000/active;
    if(time+1<this.due)return false;
    if(!this.due||time+1>=this.due+period)this.due=time;
    this.due+=period;
    this.observe(time,limit);
    return true;
  }
}
const GAIN_RATIO=1.15,CHECK_SETTLE_WINDOWS=2,CHECK_MEASURE_WINDOWS=2;
function createBudget(mode,fps,device={}){
  const mobile=isMobile(device);
  // Handheld HD still renders more pixels than auto. Keep the cap fixed
  // across both frame-rate choices, including after an automatic downshift.
  const high=mobile?MOBILE_HD:FULL;
  let recommended=Math.min(recommendedLimit(device),mobile?MOBILE:FULL);
  let auto=recommended,due=0,rate=0,start=null,last=0,frames=0,slow=0,slowRate=0,notified=false,bestFps=0;
  let halted=false,verified=false,check=null;
  const gaps=[];
  const pacer=new FramePacer(device.onCoolChange);
  function clearSamples(){start=null;frames=slow=slowRate=0;gaps.length=0;}
  function setRenderer(renderer){
    if(!renderer)return false;
    const next=Math.min(recommendedLimit({...device,renderer}),mobile?MOBILE:FULL);
    recommended=Math.min(recommended,next);
    if(auto>recommended){auto=recommended;return mode==='auto';}
    return false;
  }
  function reset(quality,target){
    if(mode!==quality){auto=recommended;halted=false;verified=false;}
    check=null;
    mode=quality;fps=target;rate=0;
    pacer.reset();
    clearSamples();
  }
  // Advance the deadline, not the simulation. Preserve fractional refresh intervals,
  // and engage 90 s 30 fps thermal cool-down on sustained jittery sub-42 fps misses.
  function draw(ms,behindPanel=false){
    const cooling=fps===60&&!behindPanel&&pacer.coolUntil>=0&&ms<pacer.coolUntil;
    const target=behindPanel?15:cooling?30:fps;
    if(rate!==target){rate=target;due=ms;}
    if(ms<due-1)return false;
    const interval=1000/rate;
    if(ms-due>=interval)due=ms;
    due+=interval;
    if(behindPanel){
      pacer.lastDraw=-1;pacer.prevGap=0;pacer.hotWindows=0;pacer._resetWindow(ms);
    }else pacer.observe(ms,fps);
    return true;
  }
  // Require two consecutive slow seconds before reallocating render targets, then
  // verify measurable FPS gain (>=15%) so CPU stalls revert instead of blurring further.
  function sample(ms,resize){
    const coolingNow=pacer.coolUntil>=0&&ms<pacer.coolUntil;
    const adaptive=mobile&&mode==='auto'&&!halted&&(auto>FLOOR||!!check);
    if(notified&&!adaptive)return false;
    if(start===null){start=last=ms;gaps.length=0;return false;}
    // An evenly paced refresh lock (e.g. Low Power Mode 30 Hz, 24/25/45/50 Hz)
    // cannot be relieved by shrinking the drawing buffer.
    const gap=ms-last;
    if(gap>0&&gap<250)gaps.push(gap);
    last=ms;
    frames++;
    const elapsed=ms-start;
    if(elapsed<(adaptive?1000:2000))return false;
    const actual=frames*1000/elapsed;
    const capped=coolingNow||mobile&&isRefreshLock(actual,gaps,bestFps);
    if(actual>bestFps)bestFps=actual;
    frames=0;start=ms;gaps.length=0;
    if(check&&mobile&&mode==='auto'){
      if(capped)return false;
      if(check.settle>0){check.settle--;return false;}
      check.total+=actual;
      if(++check.windows<CHECK_MEASURE_WINDOWS)return false;
      const after=check.total/check.windows,before=check.before,prev=check.prev;
      check=null;
      if(after>=fps*.8||after>=before*GAIN_RATIO){
        verified=true;
      }else{
        halted=true;
        if(prev>LOW&&auto===LOW){
          auto=prev;
          clearSamples();
          resize?.();
        }
      }
      return false;
    }
    const isSlow=!capped&&actual<fps*(adaptive?.8:.75);
    slow=isSlow?slow+1:0;
    slowRate=isSlow?slowRate+actual:0;
    if(adaptive&&auto>FLOOR&&slow>=2){
      const before=slowRate/slow,prev=auto;
      auto=auto>LOW?LOW:FLOOR;
      verified=false;
      check={before,prev,settle:CHECK_SETTLE_WINDOWS,windows:0,total:0};
      clearSamples();
      resize?.();
      return false;
    }
    // At a fixed budget, retain the existing three two-second windows.
    if(slow<3)return false;
    notified=true;
    return true;
  }
  return {draw,sample,clearSamples,reset,setRenderer,get mode(){return mode;},get fps(){return fps;},
    get cooling(){return pacer.cooling;},get halted(){return halted;},get verified(){return verified;},
    get limit(){return mode==='auto'?auto:mode==='eco'?LOW:high;},
    ratio:dpr=>Math.min(2.6,Math.max(mode==='high'?2:1.15,dpr||1))};
}
module.exports={SCALES,validScale,QUALITIES,validQuality,validFps,createBudget,chooseTier,evenlyPaced,autoDowngrade,downgradeRules,FramePacer};
