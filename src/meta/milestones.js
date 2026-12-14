'use strict';
// A day's distance is shared across venues and events. Base and sponsor are
// separate so a player can bank the free gift now and add the video bonus later.
const {obj}=require('./profile.js');
const STOPS=[
  [25,10,60],[75,15,75],[150,20,90],[300,30,120],[500,40,150],[800,60,200]
].map(([metres,coins,extra])=>({metres,coins,extra}));

function normalize(raw){
  const state={};
  for(const {metres} of STOPS){
    const value=obj(raw)[metres];
    if(value===1||value===2)state[metres]=value;
  }
  return state;
}
function progress(state,metres){
  return STOPS.map(stop=>({...stop,ready:metres>=stop.metres,
    claimed:!!state[stop.metres],sponsored:state[stop.metres]===2}));
}
function amount(state,metres,target,sponsored){
  const stop=STOPS.find(x=>x.metres===target);
  if(!stop||metres<target||state[target]===2)return 0;
  return (state[target]?0:stop.coins)+(sponsored?stop.extra:0);
}
module.exports={STOPS,normalize,progress,amount};
