'use strict';
// Local calendar days as integers, so consecutive days differ by exactly one.
const DAY=86400000;
function dayOf(ms){
  const d=new Date(ms);
  return Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()))/DAY);
}
// Weeks start on Monday. Day 0 (1970-01-01) was a Thursday.
const weekOf=day=>Math.floor((day+3)/7);
const hourOf=ms=>new Date(ms).getHours();
function nextDay(ms){
  const d=new Date(ms);
  return new Date(d.getFullYear(),d.getMonth(),d.getDate()+1).getTime();
}
// Deterministic 32-bit hash for seeded draws.
function hash(...parts){
  let h=2166136261;
  for(const c of parts.join('|')){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}
  h^=h>>>15;h=Math.imul(h,2246822507);h^=h>>>13;
  return h>>>0;
}
module.exports={dayOf,weekOf,hourOf,nextDay,hash};
