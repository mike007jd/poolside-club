'use strict';
const {GOLD}=require('../meta/voyages.js');
const {venue}=require('../venues.js');
function expeditions({club,scenic,open,close,desk,ad,join,say,record,buzz}){
  const key=(id,day)=>id+':'+day;
  function enter(){
    open('voyages');
    record('voyage',{action:'open',count:club.voyages().stamps});
  }
  function screen(){
    const v=club.voyages();
    return ['renderVoyages',{...v,routes:v.routes.map(x=>({
      ...x,place:venue(x.id).name,photo:scenic(x.id),token:key(x.id,v.day),
      sponsored:!club.offer('voyage',{venue:x.id,day:v.day})
    }))}];
  }
  function start(token,sponsored){
    const v=club.voyages(),r=v.routes.find(x=>token===key(x.id,v.day));
    if(!r||r.used&&!r.held)return say('路线已更新，请重新选择','warn');
    const arg={venue:r.id,day:v.day};
    const sail=pass=>{
      if(!pass)return say('还未获得本次巡游资格','warn');
      if(club.entry(r.id)==='ok')record('voyage',{action:'sail',venue:r.id,sponsored,count:v.stamps});
      join(r.id);
    };
    if(sponsored)ad('voyage',arg,sail);
    else sail(r.held?arg:club.embark(arg));
  }
  return {enter,screen,actions:{
    close,
    desk(){desk.enter('voyage');},
    sail:token=>start(token,false),
    sponsor:token=>start(token,true),
    gold(){
      const v=club.voyages();
      if(v.stamps!==v.total||!club.decorate('fish',v.gold?0:GOLD))return;
      buzz('light');
      record('voyage',{action:'gold',enabled:!v.gold});
      say(v.gold?'已切换为独游':'流金锦鲤将在自由游里陪你','good');
    }
  }};
}
module.exports={expeditions};
