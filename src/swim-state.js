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
module.exports={dock,kick,newScull,reefState,FAUNA};
