'use strict';
// A tap proves the offer was visible even before the transition timer fires.
// Keep offer identity local so internal args never leave the client.
function offers(analytics,root,suspended,getScreen=()=>''){
  let observer,timer;
  const seen=new Map();
  const buttons=()=>root.querySelectorAll('[data-layer]:not([inert]) [data-placement]:not(:disabled)');
  const key=(placement,arg='')=>placement+'|'+arg;
  const identity=button=>key(button.dataset.placement,button.dataset.arg);
  function retain(ids){
    for(const token of seen.keys())if(!ids.has(token))seen.delete(token);
  }
  function expose(placement,token){
    if(seen.has(token))return;
    seen.set(token,false);
    const screen=typeof getScreen==='function'?getScreen():'';
    analytics.event('ad_offer',screen?{placement,screen}:{placement});
  }
  function select(placement,arg){
    const token=key(placement,arg);
    if(!placement||!analytics.available||suspended()||seen.get(token))return;
    expose(placement,token);
    seen.set(token,true);
  }
  function measure(){
    if(!analytics.available||!root.isConnected||suspended())return;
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
  return Object.assign(changed,{select,dispose(){observer?.disconnect();clearTimeout(timer);}});
}
module.exports={offers};
