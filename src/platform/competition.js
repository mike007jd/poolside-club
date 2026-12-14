'use strict';
// TapTap H5. Only public boards are used. No friend, avatar or profile permission is required.
const {cleanName,cleanAvatar}=require('./tap.js');
const {request:bridgeRequest}=require('./native.js');
const {BOARDS,EVENTS,targetFor}=require('../race.js');
const {dayOf,weekOf}=require('../meta/calendar.js');
const validScore=n=>Number.isSafeInteger(n)&&n>0;
function scoreRow(s){
  if(!s||!validScore(s.score))return null;
  const user=s.user||{};
  return {rank:validScore(s.rank)?s.rank:0,value:s.score,name:cleanName(user.name)||'泳友',
    photo:cleanAvatar(user.avatar?.smallUrl||user.avatar?.url)};
}
function request(start){
  return new Promise(resolve=>{
    const finish=result=>{clearTimeout(timer);resolve(result);};
    const timer=setTimeout(()=>finish(null),7000);
    try{
      const promise=start(res=>finish(res||{}),()=>finish(null));
      if(promise?.catch)promise.catch(()=>finish(null));
    }catch(_){finish(null);}
  });
}
function createCompetitionHost(win,{leaderboards={},shareTemplate=''}={}){
  const tap=win.tap;
  let manager=null;
  function get(){
    if(!manager)try{manager=tap?.getLeaderboardManager?.();}catch(_){/* unsupported host */}
    return manager;
  }
  const available=id=>!!leaderboards[id]&&typeof get()?.loadLeaderboardScores==='function';
  const call=(method,params)=>request((onSuccess,onFailure)=>get()[method]({...params,callback:{onSuccess,onFailure}}));
  // A swimmer with a score first sees opponents within reach. Older hosts,
  // empty neighbourhoods and failed reads fall back to the public leaders.
  async function load(id,near=false){
    if(!available(id))return {state:'local',rows:[]};
    await uploads;
    const query={leaderboardId:leaderboards[id],collection:'public'};
    const centered=typeof get().loadPlayerCenteredScores==='function';
    if(near&&centered){
      const res=await call('loadPlayerCenteredScores',{...query,maxCount:4});
      const self=res?.leaderboard?.score,me=scoreRow(self);
      if(me?.rank&&Array.isArray(res.scores)){
        // Some hosts include the current player in scores. Keep their fixed row only.
        const mine=self.user?.openid;
        const rows=res.scores.filter(s=>s!==self&&(!mine||s?.user?.openid!==mine))
          .map(scoreRow).filter(r=>r?.rank).sort((a,b)=>a.rank-b.rank);
        if(rows.length)return {state:'online',rows,me,near:true,canSwitch:true};
      }
    }
    const res=await call('loadLeaderboardScores',{...query,maxSize:50});
    if(!Array.isArray(res?.scores))return {state:'error',rows:[]};
    const me=scoreRow(res.leaderboard?.score);
    return {state:'online',rows:res.scores.map(scoreRow).filter(Boolean),me,near:false,
      canSwitch:!!me?.rank&&centered&&!near};
  }
  // Send the best total, never an increment. All boards use best-value aggregation,
  // so timeout retries cannot double a distance. Forget acknowledged scores when periods change.
  const sent=new Map();
  let uploads=Promise.resolve(true),pending=null,inFlight=null;
  function submit(standings,day){
    if(!Object.keys(leaderboards).length||typeof get()?.submitScores!=='function')return Promise.resolve(false);
    // Retain the best of a burst of orders, even if the host hasn't acknowledged
    // the first one yet. One slow network call must not cause a timeout per guest.
    if(pending?.day===day){
      for(const {id,time} of BOARDS){
        const score=standings[id],prev=pending.scores[id];
        if(validScore(score)&&(!validScore(prev)||(time?score<prev:score>prev)))pending.scores[id]=score;
      }
      return uploads;
    }
    if(inFlight?.day===day&&BOARDS.every(b=>inFlight.scores[b.id]===standings[b.id]))return uploads;
    const entry=pending={scores:{...standings},day};
    uploads=uploads.then(()=>{
      if(pending===entry)pending=null;
      inFlight=entry;
      return send(entry.scores,day);
    }).catch(()=>false).finally(()=>{inFlight=null;});
    return uploads;
  }
  async function send(standings,day){
    const today=dayOf(Date.now());
    const batch=[];
    for(const {id,time,period:scope} of BOARDS){
      const leaderboardId=leaderboards[id],score=standings[id];
      const period=scope==='daily'?day:scope==='weekly'?weekOf(day):0;
      if(scope==='daily'&&day!==today||scope==='weekly'&&period!==weekOf(today))continue;
      if(!leaderboardId||!validScore(score))continue;
      const best=sent.get(id);
      if(best?.period===period&&(time?score>=best.score:score<=best.score))continue;
      batch.push({id,period,leaderboardId,score});
    }
    if(!batch.length)return true;
    const res=await call('submitScores',{scores:batch.map(({leaderboardId,score})=>({leaderboardId,score}))});
    if(!Array.isArray(res?.results))return false;
    let count=0;
    for(const entry of batch){
      if(!res.results.some(r=>r.leaderboardId===entry.leaderboardId&&r.scoreResult))continue;
      sent.set(entry.id,entry);count++;
    }
    return count===batch.length;
  }
  async function open(id){
    if(!leaderboards[id]||typeof get()?.openLeaderboard!=='function')return false;
    await uploads;
    return !!await call('openLeaderboard',{leaderboardId:leaderboards[id]});
  }
  const canInvite=!!shareTemplate&&typeof tap?.showShareboard==='function';
  async function invite(event,score,day){
    const business=BOARDS.some(b=>b.id===event&&b.business);
    if(!canInvite||!business&&!EVENTS.some(e=>e.id===event))return false;
    // Success means the host displayed its share sheet. Never assume a post or grant anything.
    const target=targetFor(event,score,day);
    if(event==='daily'&&day!=null&&day!==dayOf(Date.now()))return false;
    // An invitation opens the live board. Names, earnings and ranks are
    // never imported from a share link.
    const sceneParam=business?'board='+event:'race='+event+(target?'&score='+score+(event==='daily'?'&day='+day:''):'');
    return (await bridgeRequest(tap,'showShareboard',{templateId:shareTemplate,sceneParam},7000)).ok;
  }
  async function copy(text){
    try{
      if(!win.navigator?.clipboard?.writeText)return false;
      await win.navigator.clipboard.writeText(text);return true;
    }catch(_){return false;}
  }
  function invitations(openEvent){
    let last='';
    return res=>{
      const param=res?.query?.sceneParam;
      if(typeof param!=='string'){last='';return;}
      if(param===last)return;
      const query=new URLSearchParams(param),id=query.get('race'),board=query.get('board');
      if(BOARDS.some(b=>b.id===board&&b.business)){
        last=param;openEvent(board,null);return;
      }
      if(!EVENTS.some(e=>e.id===id))return;
      last=param;
      const number=key=>/^[1-9][0-9]{0,6}$/.test(query.get(key))?Number(query.get(key)):0;
      openEvent(id,targetFor(id,number('score'),number('day')));
    };
  }
  return {available,load,submit,open,invite,canInvite,copy,invitations};
}
module.exports={createCompetitionHost};
