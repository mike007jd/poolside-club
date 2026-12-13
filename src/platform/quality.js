'use strict';
// Only throttle drawing. Physics, tap timing and the stopwatch keep their own cadence.
const QUALITIES=[{id:'auto',name:'自动'},{id:'eco',name:'省电'},{id:'high',name:'高清'}];
const validQuality=id=>QUALITIES.some(q=>q.id===id);
const FULL=1920*1080,LOW=1024*576;
function createBudget(mode){
  let cap,elapsed,frames,batches,due,rate;
  function reset(value){
    mode=value;cap=mode==='eco'?LOW:FULL;
    elapsed=frames=batches=due=rate=0;
  }
  reset(mode);
  function draw(ms,behindPanel=false){
    const fps=behindPanel?15:mode==='eco'?30:0;
    if(fps!==rate){rate=fps;due=ms;}
    if(!fps)return true;
    const interval=1000/fps;
    if(ms<due-1)return false;
    if(ms-due>=interval)due=ms;
    due+=interval;
    return true;
  }
  function adapt(dt,pixels){
    if(mode!=='auto'||dt<=0||dt>=1)return false;
    elapsed+=dt;frames++;
    if(elapsed<=1.4)return false;
    const fps=frames/elapsed,old=cap;
    if(fps<38)cap=Math.max(450000,Math.min(pixels*.76,cap*.72));
    else if(batches>2&&fps>56&&pixels>cap*.98)cap=Math.min(FULL,cap*1.12);
    elapsed=frames=0;batches++;
    return old!==cap;
  }
  return {draw,adapt,reset,get mode(){return mode;},get limit(){return cap;},
    ratio:dpr=>Math.min(2.6,Math.max(mode==='high'?2:1.15,dpr||1))};
}
module.exports={QUALITIES,validQuality,createBudget};
