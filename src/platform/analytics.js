'use strict';
// Only call the H5 host. No account id, names, photographs, device details or custom network requests.
// All events are best-effort; missing, blocked or failed analytics never hold up a swim.
const ignore=()=>{};
function createAnalytics(tap,enabled){
  const off={start:ignore,event:ignore,calendar:ignore,tick:ignore,flush:ignore,close:ignore,offers:ignore};
  if(!enabled||typeof tap?.getTapDBDataAnalysisManager!=='function')return off;
  let state='waiting',manager,elapsed=0,water=0,day=0;
  const pending=[];
  function close(){state='off';pending.length=0;}
  function send(params){
    try{manager.logEvent({...params,success:ignore,fail:ignore})?.catch?.(ignore);}catch(_){}
  }
  function event(name,properties={}){
    if(state==='off')return;
    const info={eventName:'pool_'+name,properties:{...properties,cohort_day:day}};
    if(state==='ready')send(info);
    else if(pending.length<24)pending.push(info);
  }
  function start(cohort,props){
    if(state!=='waiting')return;
    day=cohort;state='starting';
    for(const data of pending)data.properties.cohort_day=day;
    pending.unshift({eventName:'pool_open',properties:{...props,cohort_day:day}});
    const success=()=>{
      if(state!=='starting')return;
      state='ready';
      for(const data of pending.splice(0))send(data);
    };
    try{
      manager=tap.getTapDBDataAnalysisManager();
      if(!manager?.initialize||!manager?.logEvent)return close();
      manager.initialize({success,fail:close})?.then?.(success,close);
    }catch(_){close();}
  }
  function flush(){
    if(elapsed>=.5)event('play',{active_ms:Math.round(elapsed*1000),swim_ms:Math.round(water*1000)});
    elapsed=water=0;
  }
  // Keep an overnight swim distinct from coming back to a backgrounded WebView.
  function calendar(next,source){
    if(state==='waiting'||state==='off'||next<=day)return;
    flush();day=next;
    event('calendar',{source});
  }
  function tick(dt,swimming){
    if(state==='off'||dt<=0||dt>1)return;
    elapsed+=dt;
    if(swimming)water+=dt;
    if(elapsed>=60)flush();
  }
  // A tap proves the offer was visible even before the transition timer fires.
  // Retry requests count separately, but the same on-screen offer is selected only once.
  function offers(root,suspended){
    let observer,timer;
    const seen=new Map();
    const buttons=()=>root.querySelectorAll('[data-layer]:not([inert]) [data-placement]:not(:disabled)');
    // An order, a facility and each unlocked milestone can share a placement.
    // Keep the offer identity local. Only the placement name is reported.
    const key=(placement,arg='')=>placement+'|'+arg;
    const identity=button=>key(button.dataset.placement,button.dataset.arg);
    function retain(ids){
      for(const token of seen.keys())if(!ids.has(token))seen.delete(token);
    }
    function expose(placement,token){
      if(seen.has(token))return;
      seen.set(token,false);
      event('ad',{placement,step:'offer',code:0});
    }
    function select(placement,arg){
      const token=key(placement,arg);
      if(!placement||state==='off'||suspended()||seen.get(token))return;
      expose(placement,token);
      seen.set(token,true);
      event('ad',{placement,step:'select',code:0});
    }
    function measure(){
      if(state==='off'||!root.isConnected||suspended())return;
      const current=new Map();
      for(const button of buttons()){
        const r=button.getBoundingClientRect();
        if(!r.width||!r.height||r.bottom>innerHeight||r.right>innerWidth||r.top<0||r.left<0)continue;
        if(button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))current.set(identity(button),button.dataset.placement);
      }
      retain(current);
      for(const [token,placement] of current)expose(placement,token);
    }
    const queue=()=>{clearTimeout(timer);timer=setTimeout(measure,350);};
    const changed=()=>{
      observer?.disconnect();
      const next=buttons();
      if(!next.length){clearTimeout(timer);seen.clear();return;}
      if(seen.size)retain(new Set(Array.from(next,identity)));
      if(observer)for(const el of next)observer.observe(el);
      queue();
    };
    try{observer=new IntersectionObserver(queue,{threshold:[.9,1]});}catch(_){/* Measure on panel changes. */}
    // A caller may tear down the game while an animation is still pending.
    return Object.assign(changed,{select,dispose(){observer?.disconnect();clearTimeout(timer);}});
  }
  return {event,start,calendar,tick,flush,close,offers};
}
module.exports={createAnalytics};
