'use strict';
const {dayOf,dateText}=require('../meta/calendar.js');
const {venue}=require('../venues.js');
const {clock}=require('./model.js');
function logPage(club,p,scenic,photos=[]){
  const book=club.logbook(),row=book.days.find(x=>x.day===p.day&&x.metres)||book.today;
  const images=[scenic(row.venue),...photos.filter(f=>dayOf(f.at)===row.day&&f.venue===row.venue).map(f=>f.src)];
  const frame=(p.frame||0)%images.length;
  return {...book,row,photo:images[frame],place:venue(row.venue).name,multiple:images.length>1,frame,
    date:dateText(row.day),days:book.days.map(x=>({...x,date:dateText(x.day).slice(5)}))};
}
function souvenir(data,player){
  const {row,place,date,photo}=data;
  return {id:'log',day:row.day,title:'泳历 · 单日里程',score:row.metres.toLocaleString('en-US'),unit:'米',photo,date,
    value:row.metres,venue:place,player:player?.name||'晴湾泳友',medal:row.complete?'目标达成':'',
    summary:clock(row.seconds)+'   ·   '+row.strokes+' 划   ·   最长连划 '+row.chain+' 次',
    message:'《晴湾泳社》'+date+'，我游了 '+row.metres+' 米，最常去的是'+place+'。'};
}
function journalPanel({club,open,close,top,scenic,host,claimOrDouble,refresh,record}){
  const page=(p=top())=>logPage(club,p,scenic,host.photos?.list());
  function enter(){
    if(club.active)return;
    open('logbook',{day:club.logbook().days.find(x=>x.due)?.day});
    record('logbook',{action:'open'});
    const p=top();
    host.photos?.open().then(()=>{if(top()===p)refresh();});
  }
  const actions={
    close,
    select(day){
      if(!club.logbook().days.some(r=>r.day===+day&&(r.metres||r.day===club.today)))return;
      top().day=+day;top().frame=0;
    },
    photo(){top().frame=page().frame+1;},
    target(n){if(club.setGoal(+n))record('logbook',{action:'goal',metres:+n});},
    collect(){
      const {row}=page();
      if(!row.due)return;
      const {day,goal}=row;
      claimOrDouble('里程达标',{coins:row.coins},'distance_double',{day,goal},()=>club.claimGoal(day,goal),undefined,{source:'log',id:day+':'+goal,count:1});
    },
    card(){
      const data=page();
      if(!data.row.metres)return;
      open('report',{data:souvenir(data,host.player?.())});
    },
    standings(){open('events',{event:'sprint'});}
  };
  return {enter,actions,screen:p=>['renderLogbook',page(p)]};
}
module.exports={journalPanel,logPage,souvenir};
