'use strict';
const {wardrobe}=require('./model.js');
function createFitting({s,club,view,top,open,close,ready,record}){
  let finger=null;
  function selection(p){
    const wardrobePanel=p.owner||p;
    const data=wardrobe(club,{mode:wardrobePanel.id,slot:wardrobePanel.slot});
    const items=data.items.filter(i=>i.slot===data.slot&&(data.mode==='shop'||i.owned));
    return {items,coins:data.wallet.coins};
  }
  function inspect(id){
    if(s.stage!=='gallery')return;
    const p=top(),item=selection(p).items.find(i=>i.id===id);
    if(!item)return;
    const slot=item.slot;
    ready('fitting:'+id,[[s.venue,false],[s.venue,{slot,id}]],()=>{
      if(top()!==p)return;
      const owner=p.owner||p;
      owner.selected=id;
      if(!p.owner)open('fitting',{owner});
      const last=s.fitting;
      s.fitting={id,slot,at:last?.at??s.time,zoom:last?.zoom||1,angle:last?.angle||0};
      view.invalidate?.();finger=null;
      record('fitting',{item:id,slot,owned:item.owned});
    },{text:'正在准备试衣镜',hint:'左右拖动，转动手腕看细节'});
  }
  function screen(p){
    const {items,coins}=selection(p);
    const item=items.find(i=>i.id===s.fitting.id);
    return ['renderFitting',{item,coins,many:items.length>1,zoom:s.fitting.zoom}];
  }
  function pointer(type,x,y,id){
    const f=s.fitting;
    if(!f)return false;
    if(type==='down')finger={id,x,start:f.angle};
    else if(finger&&finger.id===id){
      if(type==='move')f.angle=Math.max(-1.05,Math.min(1.13,finger.start+(x-finger.x)*3.7*(f.slot==='watch'?-1:1)));
      else finger=null;
    }
    return true;
  }
  const controls={
    close(){
      s.fitting=null;finger=null;view.invalidate?.();close();
    },
    zoom(){s.fitting.zoom=s.fitting.zoom===1?2:1;view.invalidate?.();},
    change(dir){
      const {items}=selection(top()),i=items.findIndex(g=>g.id===s.fitting.id);
      if(items.length>1)inspect(items[(i+(dir==='next'?1:-1)+items.length)%items.length].id);
    }
  };
  return {inspect,screen,controls,pointer,cancel(){finger=null;}};
}
module.exports={createFitting};
