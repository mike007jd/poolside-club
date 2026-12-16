'use strict';
// The first-visit selector is an independent screen. No account, save, 3D or
// club code is needed to pick a swimmer, change nails or start a transition.
const {canArchive,isTapHost,keyboardDefault,readCapsule}=require('./environment.js');
const {lazyContext,resumeContext}=require('./audio-context.js');
const {loadScript}=require('./scripts.js');
const {listenApp}=require('./native.js');
const {afterPaint,reportInteractive}=require('./launch.js');
const {createAnalytics}=require('./analytics.js');
const UI=require('../ui/shell.js');

// Share speculative and explicit requests. Failed preloads never lock out a retry.
function script(url,name){
  let task;
  return ()=>task??=loadScript(url,name).catch(e=>{task=null;throw e;});
}
function opening({club,world,defaults,bay,playtest}){
  const fetchClub=script(club,'PoolClub'),fetchWorld=script(world,'PoolWorld');
  if(!window.poolFirstVisit){
    fetchClub().then(start=>start(),()=>window.launchError('泳社载入失败，轻点重试'));
    return;
  }
  const root=document.createElement('div');
  root.id='ui';
  const choice={selected:'female',nail:''};
  const keyboard=keyboardDefault(window),archive=!playtest&&canArchive(window.tap);
  const analytics=createAnalytics(window.tap,!playtest);
  let pending,firstInput,connected=false,painted=false,reported=false,away=false,invitation;
  const blocked=()=>away||document.hidden||innerHeight>=innerWidth;
  function draw(){
    const data=defaults[choice.selected];
    ui.show('panel',UI.renderSwimmer({...data,keyboard,archive,nail:choice.nail||data.nail}));
  }
  // A common script is useful for every choice. Only warm the engine too
  // when the connection is known to be fast. No WebGL or venue requests here.
  function canWarm(){
    const n=navigator.connection;
    return !connected&&!pending&&!blocked()&&navigator.onLine!==false&&!n?.saveData&&
      (!n?.effectiveType||n.effectiveType==='4g')&&!(n?.downlink>0&&n.downlink<2);
  }
  async function warm(){
    if(!canWarm())return;
    try{
      await fetchClub();
      if(canWarm()&&!(navigator.connection?.downlink>0&&navigator.connection.downlink<5))await fetchWorld();
    }catch(_){/* On demand the player gets the normal retry screen. */}
  }
  function interactive(){
    if(connected||!painted||reported||blocked()||pending)return;
    reported=true;
    const ms=reportInteractive(!playtest);
    if(window.requestIdleCallback)window.requestIdleCallback(warm,{timeout:800});
    else setTimeout(warm,100);
    analytics.start(0,{screen:'new',ms,video:typeof window.tap?.createRewardedVideoAd==='function'});
  }
  function enter(action){
    const trip=pending={action,since:performance.now()};
    const venue=action?.[0]==='first-swim'||action?.[0]==='confirm-swimmer';
    ui.show('pop',UI.renderLoading(venue?{...bay,firstAt:trip.since,phase:'正在打开泳社'}:{text:'正在打开'}));
    const task=fetchClub();
    if(venue)fetchWorld().catch(()=>{});
    task.then(start=>{
      if(pending!==trip||connected)return;
      trip.start=start;resume();
    },()=>{
      if(pending!==trip||connected)return;
      ui.show('pop',UI.renderLoadFail({title:'泳社载入中断',text:'请检查网络后重试。',cancel:'返回'}));
    });
  }
  function resume(){
    if(connected||blocked())return;
    if(pending?.start)pending.start(early);
    else interactive();
  }
  function choose(act,arg,element,trusted){
    if(blocked())return;
    firstInput??=performance.now();
    if(!pending){
      // A real click on the visible selector proves readiness even if a
      // portrait is still loading. Record it before the next download.
      if(trusted){painted=true;interactive();}
      early.context??=lazyContext(window);
      resumeContext(early.context);
    }
    if(pending){
      if(act==='cancel-load'||act==='cancel'){pending=null;ui.show('pop',null);interactive();}
      else if(act==='retry')enter(pending.action);
      return;
    }
    if(act==='pick')choice.selected=arg;
    else if(act==='nail')choice.nail=arg;
    else{enter([act,arg]);return;}
    draw();
  }
  let emit=choose,changed;
  const ui=UI.createUI(root,(...args)=>emit(...args),()=>changed?.());
  let probe=null;
  if(isTapHost(window)){
    probe=document.createElement('div');
    probe.style.cssText='position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) 0 0';
  }
  function layout(){
    ui.portrait(innerHeight>=innerWidth);
    let safe;
    if(probe){
      const cs=window.getComputedStyle(probe);
      safe={top:parseFloat(cs.paddingTop)||0,right:parseFloat(cs.paddingRight)||0};
    }
    ui.setCapsule(readCapsule(window,safe));
    resume();
  }
  const early={choice,ui,analytics,fetchWorld,openedAt:Date.now(),connect(handler,offers){
    connected=true;unlisten();
    probe?.remove();probe=null;
    window.removeEventListener('resize',layout);
    document.removeEventListener('visibilitychange',resume);
    emit=handler;changed=offers;
    ui.show('pop',null);
    return {firstInput,pending:pending?.action,since:pending?.since,reported,invitation};
  }};
  document.getElementById('launch').after(root);
  if(probe)document.body.appendChild(probe);
  layout();draw();
  window.addEventListener('resize',layout);
  document.addEventListener('visibilitychange',resume);
  const unlisten=listenApp(window.tap,res=>{
    if(!res?.query?.sceneParam)return;
    invitation=res;
    if(!pending)enter(null);
  },hidden=>{away=hidden;resume();});
  afterPaint().then(()=>{painted=true;interactive();});
}
module.exports={UI,opening};
