'use strict';
// Pick a pixel budget once per device session. A slow swim can suggest a change,
// but never changes this budget or the player's chosen frame rate.
const QUALITIES=[{id:'auto',name:'自动推荐'},{id:'eco',name:'省电'},{id:'high',name:'高清'}];
const validQuality=id=>QUALITIES.some(q=>q.id===id);
const validFps=value=>value===30||value===60;
const FULL=1920*1080,MEDIUM=1440*810,LOW=1024*576;
function recommendedLimit({deviceMemory:ram,hardwareConcurrency:cores}){
  if(ram>0&&ram<=4||cores>0&&cores<=4)return LOW;
  return cores>=8&&ram>=8?FULL:MEDIUM;
}
function createBudget(mode,fps,device={}){
  const auto=recommendedLimit(device);
  let due=0,rate=0,start=null,frames=0,slow=0,notified=false;
  function clearSamples(){start=null;frames=slow=0;}
  function reset(quality,target){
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
  // Count actual swim frames. Three consecutive slow two-second windows trigger
  // one toast per page. Discard stalls on load, pause and returning from background.
  function sample(ms){
    if(notified)return false;
    if(start===null){start=ms;return false;}
    frames++;
    const elapsed=ms-start;
    if(elapsed<2000)return false;
    slow=frames*1000<fps*.75*elapsed?slow+1:0;
    frames=0;start=ms;
    notified=slow>=3;
    return notified;
  }
  return {draw,sample,clearSamples,reset,get mode(){return mode;},get fps(){return fps;},
    get limit(){return mode==='auto'?auto:mode==='eco'?LOW:FULL;},
    ratio:dpr=>Math.min(2.6,Math.max(mode==='high'?2:1.15,dpr||1))};
}
module.exports={QUALITIES,validQuality,validFps,createBudget};
