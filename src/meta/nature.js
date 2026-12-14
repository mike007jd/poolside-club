'use strict';
// The six observations survive laps and visits. A personal photograph is optional,
// and its blob and local key never enter a cloud save.
const {FAUNA}=require('../swim-state.js');
const {obj}=require('./profile.js');

function normalize(raw){
  const o=obj(raw),first={},unread={};
  for(const {id} of FAUNA){
    const day=o.first?.[id];
    if(!Number.isSafeInteger(day)||Math.abs(day)>=1e8)continue;
    first[id]=day;
    if(o.unread?.[id])unread[id]=true;
  }
  return {first,unread,tide:!!o.tide&&Object.keys(first).length===FAUNA.length};
}
function naturalist(state){
  const complete=()=>Object.keys(state.first).length===FAUNA.length;
  function observe(id,day){
    if(!FAUNA.some(f=>f.id===id)||state.first[id]!=null)return false;
    state.first[id]=day;
    state.unread[id]=true;
    return true;
  }
  function read(id){
    if(!Object.prototype.hasOwnProperty.call(state.unread,id))return false;
    delete state.unread[id];return true;
  }
  function setTide(on){
    if(!complete()||typeof on!=='boolean'||state.tide===on)return false;
    state.tide=on;return true;
  }
  function book(){
    const list=FAUNA.map(f=>({...f,first:state.first[f.id],unread:!!state.unread[f.id]}));
    return {list,count:list.filter(f=>f.first!=null).length,unread:list.filter(f=>f.unread).length,
      complete:complete(),tide:state.tide};
  }
  return {observe,read,setTide,book,hasNews:()=>Object.keys(state.unread).length>0};
}
module.exports={naturalist,normalize};
