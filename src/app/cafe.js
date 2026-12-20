'use strict';
const {fill}=require('../meta/cafe.js');

// The cup state lives on the panel. Only a finished order is part of the save.
function createBar({s,club,open,close,top,ad,buzz,record,say,sound,refresh,paint,submit}){
  let stop;
  function end(){
    stop?.();stop=null;
  }
  function serve(face,opening=false){
    const order=club.order(face);
    if(!order)return;
    sound.warm?.(['pour','serve']);
    open('bar',{order,opening:opening===true,start:null,miss:'',missKey:0});
  }
  function expired(p){
    if(p.order.day===club.today)return false;
    end();close();refresh();say('新一天开张了，看看今天的订单');
    return true;
  }
  function finish(p,portion){
    end();
    p.start=null;
    const {face,day,target}=p.order;
    const result=club.pour(face,day,portion);
    if(result){
      submit?.();
      p.order=club.order(face);p.miss='';
      if(s.ambient)sound.play?.('serve',.8);
      record('club',{action:'drink',recipe:p.order.id,perfect:!!result.perfect,coins:Math.floor(result.coins||0)});
      buzz(result.perfect?'medium':'light');
    }else{
      p.miss=portion>target?'倒多了一点，早些松手':'还差一点，等液面再升高些';
      p.missKey=(p.missKey||0)+1;
      paint(0,'');
    }
    refresh();
  }
  function portion(p){return fill(s.clock-p.start,p.order.duration);}
  function cancel(){
    const p=top();
    if(p?.id==='bar'&&p.start!=null){
      end();p.start=null;paint(0,'');
    }
  }
  function pour(phase){
    const p=top();
    if(expired(p)||p.order.receipt)return;
    if(phase==='cancel'){cancel();return;}
    if(p.start==null){
      if(phase==='up')return;
      p.start=s.clock;p.tapped=phase!=='down';p.ready=false;
      if(s.ambient)stop=sound.play?.('pour',.91);
      paint(0,p.tapped?'轻点停下':'松手停下');
      return;
    }
    if(phase==='up'&&s.clock-p.start<.25){p.tapped=true;paint(portion(p),'轻点停下');return;}
    finish(p,portion(p));
  }
  function frame(){
    const p=top();
    if(p?.id!=='bar'||club.busy||expired(p)||p.start==null)return;
    const level=portion(p),zone=Math.abs(p.order.target-level)<=p.order.tolerance;
    if(level>=1-1e-6){finish(p,1);return;}
    if(zone&&!p.ready){p.ready=true;buzz('light');}
    paint(level,p.tapped?'轻点停下':'松手停下',zone);
  }
  const actions={
    close(){end();close();},
    pour,
    group(){
      const p=top();
      if(expired(p)||!p.order.extra)return;
      const {face,day}=p.order;
      ad('group_order',{face,day},()=>{
        if(top()===p){
          const saved=club.order(face);
          if(saved&&saved.day===day)p.order=saved;
          else close();
        }
        if(s.ambient)sound.play?.('serve',.7);
        buzz('light');
      });
    }
  };
  function openingUpgrade(){
    const cafe=club.clubhouse().facilities.find(f=>f.id==='cafe');
    return !cafe.level&&cafe.cost&&club.coins>=cafe.cost?cafe:null;
  }
  function screen(p){
    const next=p.opening&&p.order.receipt?(openingUpgrade()?'查看开张方案':'和小满道别'):'';
    return ['renderBar',{order:p.order,next,miss:p.miss,missKey:p.missKey||0}];
  }
  return {actions,frame,cancel,serve,screen,openingUpgrade};
}
module.exports={createBar};
