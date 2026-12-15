'use strict';
// This script runs as the first part of index.html arrives. The remaining
// controller code streams into the same document, with no extra round trip.
const {canArchive,keyboardDefault,readCapsule}=require('./environment.js');
const UI=require('../ui/shell.js');

function opening(defaults){
  if(!window.poolFirstVisit)return null;
  // Let the invitation flow resolve the exact race and target before showing it.
  try{if(window.tap?.getLaunchOptionsSync?.()?.query?.sceneParam)return null;}catch(_){}
  const root=document.createElement('div');
  root.id='ui';
  const choice={selected:'female',nail:''};
  const keyboard=keyboardDefault(window),archive=canArchive(window.tap);
  let pending,firstInput;
  function draw(){
    const data=defaults[choice.selected];
    ui.show('panel',UI.renderSwimmer({...data,keyboard,archive,nail:choice.nail||data.nail}));
  }
  function choose(act,arg){
    if(pending||document.hidden||innerHeight>=innerWidth)return;
    firstInput??=performance.now();
    if(act==='pick')choice.selected=arg;
    else if(act==='nail')choice.nail=arg;
    else{
      // Only one transition. The game owns saves, admission and settings.
      pending=[act,arg];
      ui.show('pop',UI.renderBusy({text:act==='first-swim'?'准备入水…':'正在打开…'}));
      return;
    }
    draw();
  }
  let emit=choose,changed;
  const ui=UI.createUI(root,(...args)=>emit(...args),()=>changed?.());
  function layout(){
    ui.portrait(innerHeight>=innerWidth);
    ui.setCapsule(readCapsule(window));
  }
  document.getElementById('launch').after(root);
  layout();draw();
  window.addEventListener('resize',layout);
  // If the HTML stream breaks after the selector, leave a way out of the busy screen.
  const timeout=setTimeout(()=>window.launchError('载入中断，轻点重试'),20000);
  return {choice,ui,connect(handler,offers){
    clearTimeout(timeout);
    document.getElementById('launch-error')?.remove();
    window.removeEventListener('resize',layout);
    emit=handler;changed=offers;
    if(pending)ui.show('pop',null);
    return {firstInput,pending};
  }};
}
module.exports={UI,opening};
