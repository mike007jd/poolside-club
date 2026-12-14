'use strict';
// 「前往」只摆好下一场。入水、花券和开始比赛都要再点一下。
function route(task,selected,club,keyboard=false){
  if(task.stat==='finishes')return {race:'sprint'};
  if(task.stat==='hits')return {race:'daily'};
  let venue=task.venue||(club.entry(selected)==='ok'?selected:'sunset');
  if(task.stat==='chain'&&task.goal>20)venue='aurora';
  if(task.stat==='kicks'||task.stat==='turns')venue='sunset';
  let breast;
  if(task.stat==='glides')breast=true;
  if(['chain','sightings','swift0'].includes(task.stat)||task.stat==='notes'&&['baths','canyon'].includes(venue))breast=false;
  const cue={
    glides:keyboard?'蛙泳 · 按住空格，双圈重合时松开':'蛙泳 · 按住，双圈重合时松手',
    kicks:keyboard?'到池壁时，双圈重合按 W 蹬壁':'到池壁时，等双圈重合再点一下',
    float:'游到 5–10 米处，松手听雨',
    sightings:keyboard?'按住 S 下潜，松开上浮':'先长按下潜，再松手回到水面',
    chain:'自由泳 · 左右交替，稳住节奏',
    swift0:keyboard?'自由泳 · 交替长按 A 和 D':'自由泳 · 交替向下长划'
  };
  return {id:task.id,venue,breast,hint:cue[task.stat]||task.name};
}
function find(list,id){
  return list.daily.find(t=>t.id===id)||list.weekly.find(t=>t.id===id);
}
function inWater(t,place,breast){
  if(!t||t.done||place&&t.venue&&t.venue!==place)return false;
  if(['buys','equips','visits','finishes','hits','dailyTasks'].includes(t.stat))return false;
  if(['turns','kicks'].includes(t.stat)&&['aurora','reef'].includes(place))return false;
  if(t.stat==='chain')return !breast&&(t.goal<=20||['aurora','reef'].includes(place));
  if(t.stat==='glides')return breast;
  return true;
}
module.exports={route,find,inWater};
