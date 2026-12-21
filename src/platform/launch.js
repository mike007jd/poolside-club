'use strict';
// Only a visible, actionable screen counts. A selector may pass control to
// the club before its artwork finishes, so both use the same readiness check.
const nextFrame=()=>new Promise(resolve=>window.requestAnimationFrame(resolve));
const afterCommit=()=>new Promise(resolve=>window.requestAnimationFrame(()=>setTimeout(resolve,0)));
// Report as soon as the interactive cover shell has painted; do not block
// sceneId=7 on external portrait image decodes that can stall on Android WebViews.
async function afterPaint(){
  await afterCommit();
  if(window.PerformanceObserver?.supportedEntryTypes?.includes('paint')&&!performance.getEntriesByName('first-contentful-paint').length){
    for(let i=0;i<2&&!performance.getEntriesByName('first-contentful-paint').length;i++)await nextFrame();
  }
}
function reportInteractive(report){
  performance.mark('pool:interactive');
  const costTime=Math.round(performance.now());
  if(report&&typeof window.tap?.reportScene==='function'){
    try{window.tap.reportScene({sceneId:7,costTime,success(){},fail(){}})?.catch?.(()=>{});}catch(_){}
  }
  return costTime;
}
module.exports={afterPaint,reportInteractive};
