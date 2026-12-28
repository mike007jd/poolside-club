'use strict';
// The canvas has alpha:false. A silently skipped fullscreen draw reads back
// opaque black, so check RGB at several positions before discarding a pass.
function presentation(renderer,effects,simple){
  let stage,next=0,basic=false;
  function draw(mode,now){
    if(renderer.lost)return false;
    let check=mode!==stage||now>=next;
    if(!basic){
      try{
        effects();
        if(check&&!renderer.hasPicture())basic=true;
      }catch{
        basic=true;check=true;
      }
    }
    if(basic){
      if(renderer.lost)return false;
      simple();
      if(check&&!renderer.hasPicture())throw Error('泳池画面未显示');
    }
    if(check){stage=mode;next=now+3000;}
    return !renderer.lost;
  }
  return {draw,get basic(){return basic;},invalidate(){next=0;},reset(){basic=false;next=0;}};
}
module.exports={presentation};
