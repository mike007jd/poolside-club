'use strict';
// The lobby can restore a paused swim and show its records before the 3D runtime loads.
// Turn timing is shared by the race rules, motion and camera.
const dock=1.52,kick=1.76;
const newScull=()=>({at:-10,holding:null,grade:0,kicked:true,step:0,cue:null});
const reefState=()=>({depth:0,holding:false,diveHeld:false,seen:[],sighting:null,whaleLap:-1,whaleAt:0,turtleAt:-1,dolphinLap:-1,dolphinAt:0,breakers:[],breachAt:-1,dove:false});
// Positions along a 150 metre ring. The animals use the same centres and discovery ranges as the swimmer.
const FAUNA=[
  {id:'turtle',name:'绿海龟',at:6,near:8},
  {id:'dolphin',name:'宽吻海豚',at:29,near:12,surface:true},
  {id:'ray',name:'蝠鲼',at:55,near:11},
  {id:'jelly',name:'海月水母',at:78,near:9},
  {id:'whale',name:'座头鲸',at:111,near:18},
  {id:'school',name:'黄尾鱼群',at:136,near:10}
];
function newDrill(kind,metres=0,progress={}){
  if(kind==='escort')return {kind,partner:progress.partner??Math.min(25,metres),together:progress.together||0,beat:0};
  if(kind==='dive')return {kind,block:!metres,hold:null,air:false,reach:0,angle:0,quality:0,
    manual:false,flips:progress.flips||0,grips:progress.grips||0,pulls:progress.pulls||0,lastGrip:-9};
  return null;
}
module.exports={newDrill,dock,kick,newScull,reefState,FAUNA};
