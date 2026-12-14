'use strict';
// A route ticket survives an interrupted load and short swims. It is separate
// from both inventory trials and venue passes and cannot be spent on a race.
const {obj}=require('./profile.js');
const {FISH}=require('./clubhouse.js');
const METRES=25,SEATS=3;
const ROUTES=['sunset','reef','aurora'].map((id,i)=>({id,fish:i+1,name:FISH[i+1]}));
const BY_ID=Object.create(null);
for(const r of ROUTES)BY_ID[r.id]=r;
const GOLD=4;
function normalize(raw){
  const o=obj(raw),routes={};
  for(const {id} of ROUTES){
    const r=obj(o[id]);
    routes[id]={held:r.held===true,stamped:r.stamped===true,used:r.used===true};
  }
  routes.gold=!!o.gold&&ROUTES.every(r=>routes[r.id].stamped);
  return routes;
}
function createVoyages(state){
  const count=()=>ROUTES.filter(r=>state[r.id].stamped).length;
  const route=id=>BY_ID[id]||null;
  const held=id=>!!route(id)&&state[id].held;
  function choices(day,served){
    const featured=((day%ROUTES.length)+ROUTES.length)%ROUTES.length;
    return ROUTES.map((r,i)=>({...r,...state[r.id],inDays:(i-featured+ROUTES.length)%ROUTES.length,
      need:Math.max(0,SEATS-served)}));
  }
  function mayBook(arg,day,served,paid){
    if(arg?.day!==day)return false;
    const r=choices(day,served).find(x=>x.id===arg.venue);
    return !!r&&!r.held&&!r.used&&(paid?r.inDays>0:r.inDays===0&&!r.need);
  }
  function book(arg,day,served,paid){
    if(!mayBook(arg,day,served,paid))return null;
    const r=state[arg.venue];
    r.held=r.used=true;
    return {venue:arg.venue};
  }
  function finish(id,meters){
    const routeInfo=route(id);
    if(!routeInfo||!held(id))return null;
    const row=state[id],done=meters+1e-7>=METRES,first=done&&!row.stamped;
    if(done){
      row.held=false;
      row.used=row.stamped=true;
    }
    return {name:routeInfo.name,done,first,meters:METRES,stamps:count(),unlocked:first&&count()===ROUTES.length};
  }
  return {
    held,mayBook,book,finish,
    nextDay(){for(const {id} of ROUTES)state[id].used=false;},
    view(day,served){return {day,meters:METRES,stamps:count(),total:ROUTES.length,gold:state.gold,routes:choices(day,served)};},
    ready(day,served){return choices(day,served).some(x=>!x.inDays&&!x.need&&!x.held&&!x.used);},
    fish:id=>held(id)?route(id).fish:0,
    goal(id,meters){
      if(!held(id))return null;
      return {name:route(id).name+' · 同游',unit:'米',value:Math.min(METRES,Math.floor(meters+1e-7)),goal:METRES,voyage:true};
    },
    get unlocked(){return count()===ROUTES.length;},
    get gold(){return state.gold;},
    setGold(value){
      if(value&&count()!==ROUTES.length)return false;
      state.gold=!!value;return true;
    }
  };
}
module.exports={normalize,createVoyages,GOLD};
