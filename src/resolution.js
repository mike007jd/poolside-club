'use strict';
// Scale each dimension after applying the preset's pixel budget.
function bufferSize(w,h,pixelRatio,limit,scale=100){
  const r=Math.min(Math.max(pixelRatio,1),2.7,Math.sqrt(limit/(w*h)))*scale/100;
  return [Math.max(2,Math.round(w*r)),Math.max(2,Math.round(h*r))];
}
module.exports={bufferSize};
