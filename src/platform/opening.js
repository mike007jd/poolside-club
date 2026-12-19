'use strict';
// The first-visit selector is an independent screen. No account, save, 3D or
// club code is needed to pick a swimmer, change nails or start a transition.
const {canArchive,isTapHost,keyboardDefault,readCapsule,readSafeArea,safeAreaProbe}=require('./environment.js');
const {lazyContext,resumeContext}=require('./audio-context.js');
const {loadScript}=require('./scripts.js');
const {listenApp,request}=require('./native.js');
const {afterPaint,reportInteractive}=require('./launch.js');
const {createAnalytics}=require('./analytics.js');
const UI=require('../ui/shell.js');

// Share speculative and explicit requests. Failed preloads never lock out a retry.
function script(url,name){
  let task;
  return ()=>task??=loadScript(url,name).catch(e=>{task=null;throw e;});
}
function cleanErr(err){
  const raw=typeof err==='string'?err:err?.message||String(err||'');
  return raw.replace(/[\r\n\t]+/g,' ').trim().slice(0,80);
}
function opening({club,world,defaults,bay,playtest,version=''}){
  const fetchClub=script(club,'PoolClub'),fetchWorld=script(world,'PoolWorld');
  if(!window.poolFirstVisit){
    fetchClub().then(start=>start(),err=>{
      const preview=!!new URLSearchParams(window.location.search).get('venue');
      if(!preview&&!playtest){
        const a=createAnalytics({tap:window.tap,enabled:true,version,playtest,win:window});
        const msg=cleanErr(err);
        a.event('game_error',{source:'opening_club',reason:'network',venue:'',stage:'boot',fatal:true,...(msg?{err_msg:msg}:{})});
      }
      window.launchError('泳社载入失败，轻点重试');
    });
    return;
  }
  const root=document.createElement('div');
  root.id='ui';
  const choice={selected:'female',nail:''};
  const keyboard=keyboardDefault(window),archive=!playtest&&canArchive(window.tap);
  const analytics=createAnalytics({tap:window.tap,enabled:!playtest,version,playtest,win:window});
  let pending,firstInput,connected=false,painted=false,reported=false,away=false,invitation,hideSent=false,probed=false;
  const blocked=()=>away||document.hidden||innerHeight>=innerWidth;
  function sendHide(reason){
    if(connected||hideSent)return;
    hideSent=true;
    analytics.event('game_hide',{screen:'new',stage:'cover',venue:'',lesson:'tap',level:1,visits:0,
      total_metres:0,session_metres:0,engaged_seconds:analytics.engagedSeconds,reason,in_ad:false});
  }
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
  function recoverOrProbe(){
    if(probed||connected||pending||playtest)return;
    probed=true;
    const earlyRead=window.poolMirrorRead;
    if(!earlyRead?.promise){probeCloud();return;}
    let done=false;
    const next=reply=>{
      if(done)return;done=true;clearTimeout(timer);
      if(connected||pending)return;
      if(reply?.ok&&typeof reply.data==='string'){
        let saved;
        try{saved=JSON.parse(reply.data);}catch(_){saved=null;}
        if(saved?.v===4&&(saved.hand==='male'||saved.hand==='female')){
          const raw=JSON.stringify(saved);
          try{window.localStorage.setItem('poolside.club.v1',raw);}catch(_){}
          try{window.tap?.setStorageSync?.('poolside.club.v1',raw);}catch(_){}
          const trip=pending={action:['mirror-restore'],since:performance.now()};
          ui.show('pop',UI.renderBusy({text:'正在恢复本机进度…'}));
          fetchClub().then(start=>{
            if(pending!==trip||connected)return;
            trip.start=start;resume();
          },()=>{
            if(pending!==trip||connected)return;
            pending=null;ui.show('pop',null);
          });
          return;
        }
      }
      probeCloud();
    };
    const timer=setTimeout(()=>next(null),2000);
    Promise.resolve(earlyRead.promise).then(next,()=>next(null));
  }
  function probeCloud(){
    if(connected||pending||playtest||!archive)return;
    let mgr;
    try{mgr=window.tap?.getCloudSaveManager?.();}catch(_){return;}
    if(!mgr?.getArchiveList)return;
    request(mgr,'getArchiveList',{},6000).then(r=>{
      if(connected||pending||!r.ok||!Array.isArray(r.data?.saves))return;
      const files=r.data.saves.filter(a=>a?.name==='poolside_club_v4');
      if(files.length!==1)return;
      let info;
      try{info=JSON.parse(files[0].extra);}catch(_){return;}
      if(info?.v!=null&&(!Number.isSafeInteger(info.v)||info.v>4))return;
      if(!(info?.level>1||info?.metres>0))return;
      const trip=pending={action:['auto-restore'],since:performance.now()};
      ui.show('pop',UI.renderBusy({text:'正在恢复云端进度…'}));
      fetchClub().then(start=>{
        if(pending!==trip||connected)return;
        trip.start=start;resume();
      },()=>{
        if(pending!==trip||connected)return;
        pending=null;ui.show('pop',null);
      });
    }).catch(()=>{});
  }
  function interactive(){
    if(connected||!painted||reported||blocked()||pending)return;
    reported=true;
    const ms=reportInteractive(!playtest);
    if(window.requestIdleCallback)window.requestIdleCallback(warm,{timeout:800});
    else setTimeout(warm,100);
    recoverOrProbe();
    analytics.event('game_cover',{cover_ms:ms,returning:false,screen:'new',video:typeof window.tap?.createRewardedVideoAd==='function'});
  }
  function enter(action){
    const trip=pending={action,since:performance.now()};
    const venue=action?.[0]==='first-swim'||action?.[0]==='confirm-swimmer';
    if(!early.gameStartSent&&venue){
      early.gameStartSent=true;
      analytics.event('game_start',{enter_ms:Math.round(trip.since),
        entry:action[0]==='first-swim'?'first_swim':'confirm_swimmer',
        venue:'sunset',mode:action[0]==='first-swim'?'sprint':'free',returning:false});
    }
    ui.show('pop',UI.renderLoading(venue?{...bay,firstAt:trip.since,phase:'正在打开泳社'}:{text:'正在打开'}));
    const task=fetchClub();
    if(venue)fetchWorld().catch(()=>{});
    task.then(start=>{
      if(pending!==trip||connected)return;
      trip.start=start;resume();
    },err=>{
      if(pending!==trip||connected)return;
      const msg=cleanErr(err);
      analytics.event('game_error',{source:'opening_club',reason:'network',venue:venue?'sunset':'',stage:'cover',fatal:false,...(msg?{err_msg:msg}:{})});
      ui.show('pop',UI.renderLoadFail({title:'泳社载入中断',text:'请检查网络后重试。',cancel:'返回'}));
    });
  }
  function resume(){
    if(connected)return;
    if(blocked())return;
    hideSent=false;
    if(pending?.start)pending.start(early);
    else interactive();
  }
  function choose(act,arg,element,trusted){
    if(blocked())return;
    analytics.markActive();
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
      else if(act==='retry'){
        analytics.event('game_error',{source:'opening_club',reason:'retry',venue:pending.action?.[0]==='first-swim'?'sunset':'',stage:'cover',fatal:false,err_msg:'retry'});
        enter(pending.action);
      }
      return;
    }
    if(act==='pick')choice.selected=arg;
    else if(act==='nail')choice.nail=arg;
    else{enter([act,arg]);return;}
    draw();
  }
  let emit=choose,changed;
  const ui=UI.createUI(root,(...args)=>emit(...args),()=>changed?.());
  let probe=null,ot=0;
  if(isTapHost(window))probe=safeAreaProbe(document);
  function layout(){
    ui.portrait(innerHeight>=innerWidth);
    const safe=readSafeArea(window,probe);
    ui.setSafeArea?.(safe);
    ui.setCapsule(readCapsule(window,safe));
    resume();
  }
  const onOrient=()=>{clearTimeout(ot);ot=setTimeout(()=>{ot=0;connected||layout();},160);};
  const onVis=()=>document.hidden?sendHide('visibility'):resume();
  const onPageHide=()=>sendHide('pagehide');
  const onActive=()=>!connected&&!blocked()&&analytics.markActive();
  const winEv=(on,t,f,o)=>window[(on?'add':'remove')+'EventListener'](t,f,o);
  const vvEv=on=>window.visualViewport?.[(on?'add':'remove')+'EventListener']('resize',layout);
  const early={choice,ui,analytics,fetchWorld,openedAt:Date.now(),gameStartSent:false,connect(handler,offers){
    connected=true;unlisten();clearTimeout(ot);
    probe?.remove();probe=null;
    winEv(0,'resize',layout);winEv(0,'orientationchange',onOrient);vvEv(0);
    document.removeEventListener('visibilitychange',onVis);
    winEv(0,'pagehide',onPageHide);winEv(0,'pointerdown',onActive);winEv(0,'keydown',onActive);
    emit=handler;changed=offers;
    ui.show('pop',null);
    return {firstInput,pending:pending?.action,since:pending?.since,reported,invitation};
  }};
  document.getElementById('launch').after(root);
  if(probe)document.body.appendChild(probe);
  layout();draw();
  winEv(1,'resize',layout);winEv(1,'orientationchange',onOrient);vvEv(1);
  document.addEventListener('visibilitychange',onVis);
  winEv(1,'pagehide',onPageHide);winEv(1,'pointerdown',onActive,{passive:true});winEv(1,'keydown',onActive,{passive:true});
  const unlisten=listenApp(window.tap,res=>{
    if(!res?.query?.sceneParam)return;
    invitation=res;
    if(!pending)enter(null);
  },hidden=>{
    away=hidden;
    if(hidden)sendHide('host_hide');
    else resume();
  });
  afterPaint().then(()=>{painted=true;interactive();});
}
module.exports={UI,opening};
