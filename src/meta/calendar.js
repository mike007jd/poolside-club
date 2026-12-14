'use strict';
// 同场挑战和泳社日课都按北京时间结算。设备所在时区、夏令时切换不影响赛道。
const DAY=86400000,OFFSET=8*3600000;
const dayOf=ms=>Math.floor((ms+OFFSET)/DAY);
function dateText(day){
  if(!Number.isSafeInteger(day))return '';
  const date=new Date(day*DAY);
  return Number.isFinite(date.valueOf())?date.toISOString().slice(0,10).replace(/-/g,'.'):'';
}
// Weeks start on Monday. Day 0 (1970-01-01) was a Thursday.
const weekOf=day=>Math.floor((day+3)/7);
const hourOf=ms=>Math.floor((ms+OFFSET-dayOf(ms)*DAY)/3600000);
const nextDay=ms=>(dayOf(ms)+1)*DAY-OFFSET;
// Deterministic 32-bit hash for seeded draws.
function hash(...parts){
  let h=2166136261;
  for(const c of parts.join('|')){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}
  h^=h>>>15;h=Math.imul(h,2246822507);h^=h>>>13;
  return h>>>0;
}
module.exports={DAY,dayOf,weekOf,hourOf,nextDay,hash,dateText};
