'use strict';
// Only a visible, actionable screen counts. A selector may pass control to
// the club before its artwork finishes, so both use the same readiness check.
const nextFrame=()=>new Promise(resolve=>window.requestAnimationFrame(resolve));
async function afterPaint(){
  await window.poolArtReady;
  await nextFrame();await nextFrame();
  if(window.PerformanceObserver?.supportedEntryTypes?.includes('paint')){
    for(let i=0;i<4&&!performance.getEntriesByName('first-contentful-paint').length;i++)await nextFrame();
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
