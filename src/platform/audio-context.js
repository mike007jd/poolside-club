'use strict';
// The first real tap can happen before the club script arrives. Keep that
// gesture's context and use it for the entire visit, including the first dive.
function openContext(win){
  const Context=win.AudioContext||win.webkitAudioContext;
  if(!Context)return null;
  try{return new Context({latencyHint:'interactive'});}catch(_){return null;}
}
function resumeContext(context){
  if(context&&context.state!=='running'&&context.state!=='closed')context.resume().catch(()=>{});
}
module.exports={openContext,resumeContext};
