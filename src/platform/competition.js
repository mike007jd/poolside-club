'use strict';
// TapTap H5. Only public boards are used. No friend, avatar or profile permission is required.
const {cleanName,cleanAvatar}=require('./tap.js');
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
  // Send the best total, never an increment. All five boards use best-value aggregation,
  // so timeout retries cannot double a distance. Forget acknowledged scores when periods change.
  const sent=new Map();
  let uploads=Promise.resolve(true),pending=null;
  function submit(standings,day){
    if(!Object.keys(leaderboards).length||typeof get()?.submitScores!=='function')return Promise.resolve(false);
    // Switching tabs while offline must not queue another timeout for the very same scores.
    if(pending&&pending.day===day&&BOARDS.every(b=>pending.scores[b.id]===standings[b.id]))return uploads;
    const entry=pending={scores:{...standings},day};
    uploads=uploads.then(()=>send(entry.scores,day)).catch(()=>false).finally(()=>{
      if(pending===entry)pending=null;
    });
    return uploads;
  }
  async function send(standings,day){
    const today=dayOf(Date.now());
    const batch=[];
    for(const {id,time} of BOARDS){
      const leaderboardId=leaderboards[id],score=standings[id];
      const period=id==='daily'?day:id==='week'?weekOf(day):0;
      if(id==='daily'&&day!==today||id==='week'&&period!==weekOf(today))continue;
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
    if(!canInvite||!EVENTS.some(e=>e.id===event))return false;
    // Success means the host displayed its share sheet. Never assume a post or grant anything.
    const target=targetFor(event,score,day);
    if(event==='daily'&&day!=null&&day!==dayOf(Date.now()))return false;
    const sceneParam='race='+event+(target?'&score='+score+(event==='daily'?'&day='+day:''):'');
    return !!await request((success,fail)=>tap.showShareboard({templateId:shareTemplate,sceneParam,success,fail}));
  }
  async function copy(text){
    try{
      if(!win.navigator?.clipboard?.writeText)return false;
      await win.navigator.clipboard.writeText(text);return true;
    }catch(_){return false;}
  }
  function listen(openEvent){
    let last='';
    const show=res=>{
      const param=res?.query?.sceneParam;
      if(typeof param!=='string'){last='';return;}
      if(param===last)return;
      const query=new URLSearchParams(param),id=query.get('race');
      if(!EVENTS.some(e=>e.id===id))return;
      last=param;
      const number=key=>/^[1-9][0-9]{0,6}$/.test(query.get(key))?Number(query.get(key)):0;
      openEvent(id,targetFor(id,number('score'),number('day')));
    };
    try{show(tap?.getLaunchOptionsSync?.());}catch(_){/* onShow also covers invitations. */}
    try{tap?.onShow?.(show);}catch(_){/* use the lobby */}
    return ()=>{try{tap?.offShow?.(show);}catch(_){}};
  }
  return {available,load,submit,open,invite,canInvite,copy,listen};
}
module.exports={createCompetitionHost,scoreRow};
