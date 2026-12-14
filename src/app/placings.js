'use strict';
// Only cache the signed-in player's result. Public pages still reload every
// time the player opens a board. No ranks are derived from local records.
const {better,scoreText}=require('../race.js');
function createPlacings(club,network,now,refresh){
  const cache=new Map();
  function remember(id,day,data){
    if(day!==club.today||!data)return;
    const me=data.me;
    cache.set(id,{day,best:club.standings()[id],at:now(),state:me?'online':data.personalFailed?'error':data.state,
      score:me?.value,place:me?.display||me?.rank||''});
  }
  function read(id){
    const best=club.standings()[id],day=club.today;
    if(!network?.player||!network.available(id))return {state:'local',place:''};
    let data=cache.get(id);
    if(!data||data.day!==day||data.best!==best||now()-data.at>60000){
      data={day,best,at:now(),state:'loading'};
      cache.set(id,data);
      network.player(id).catch(()=>({state:'error'})).then(row=>{
        if(cache.get(id)!==data||day!==club.today||best!==club.standings()[id])return;
        remember(id,day,row);
        refresh(id);
      });
    }
    if(data.state==='online'&&better(id,best,data.score))return {state:'pending',place:''};
    return {state:data.state,place:data.place||'',score:data.score?scoreText(id,data.score):''};
  }
  return {read,remember,reset:id=>cache.delete(id)};
}
module.exports={createPlacings};
