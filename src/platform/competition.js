'use strict';
// TapTap H5. Only public boards are used. No friend, avatar or profile permission is required.
const {cleanName,cleanAvatar}=require('./tap.js');
const {isTapHost}=require('./environment.js');
const {request:bridgeRequest}=require('./native.js');
const {BOARDS,EVENTS,targetFor}=require('../race.js');
const {dayOf,weekOf}=require('../meta/calendar.js');
// TapTap submitScores accepts 1..5 items. All seven public boards display the top 100.
const SUBMIT_LIMIT=5,DISPLAY_LIMIT=100;
const validScore=n=>Number.isSafeInteger(n)&&n>0;
function scoreRow(s){
  if(!s||!validScore(s.score))return null;
  const user=s.user||{};
  const display=typeof s.rankDisplay==='string'?s.rankDisplay.trim().slice(0,16):'';
  return {rank:validScore(s.rank)?s.rank:0,...(display?{display}:{}),value:s.score,name:cleanName(user.name)||'泳友',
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
function createCompetitionHost(win,{leaderboards={},shareTemplate='',event=()=>{}}={}){
  let manager=null;
  function get(){
    if(!manager)try{manager=win.tap?.getLeaderboardManager?.();}catch(_){/* unsupported host */}
    return manager;
  }
  const available=id=>!!leaderboards[id]&&typeof get()?.loadLeaderboardScores==='function';
  const call=(method,params)=>request((onSuccess,onFailure)=>get()[method]({...params,callback:{onSuccess,onFailure}}));
  const query=id=>({leaderboardId:leaderboards[id],collection:'public'});
  const canOpen=id=>!!leaderboards[id]&&typeof get()?.openLeaderboard==='function';
  // The public list may not include this player, even if they have a valid score.
  async function personal(id){
    if(!leaderboards[id]||typeof get()?.loadCurrentPlayerLeaderboardScore!=='function')return;
    await uploads;
    return call('loadCurrentPlayerLeaderboardScore',query(id));
  }
  async function player(id){
    let result=await personal(id);
    // Hosts without the dedicated method return the account on the list itself.
    if(result===undefined&&available(id)){
      await uploads;
      result=await call('loadLeaderboardScores',{...query(id),maxSize:1});
    }
    return result?{state:'online',me:scoreRow(result.currentUserScore||result.leaderboard?.score)}:{state:'error'};
  }
  async function load(id,near=false){
    if(!available(id))return {state:'local',rows:[]};
    await uploads;
    const centered=typeof get().loadPlayerCenteredScores==='function';
    const leaders=()=>call('loadLeaderboardScores',{...query(id),maxSize:DISPLAY_LIMIT});
    const nearby=near&&centered;
    const [personalResult,page]=await Promise.all([personal(id),nearby?
      call('loadPlayerCenteredScores',{...query(id),maxCount:4}):leaders()]);
    function read(res,around){
      const self=personalResult?.currentUserScore||personalResult?.leaderboard?.score||res?.leaderboard?.score;
      const me=scoreRow(self);
      if(!Array.isArray(res?.scores))return {state:'error',rows:[],me};
      const rows=[];
      for(const score of res.scores){
        const row=scoreRow(score);
        if(!row)continue;
        // Neither user IDs nor session tokens leave the adapter.
        const same=score===self||!!self?.user?.openid&&score.user?.openid===self.user.openid;
        if(around&&(same||!row.rank))continue;
        if(same)row.mine=true;
        rows.push(row);
      }
      if(around)rows.sort((a,b)=>a.rank-b.rank);
      return {state:'online',rows,me,near:around,canSwitch:!!me&&(!!me.rank||!!me.display)&&centered,
        personalFailed:personalResult===null&&!me};
    }
    const result=read(page,nearby);
    if(!nearby||result.me&&result.rows.length)return result;
    const fallback=read(await leaders(),false);
    return {...fallback,canSwitch:false,nearUnavailable:fallback.state==='online'&&fallback.rows.length>0};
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
      batch.push({id,period,scope,leaderboardId,score});
    }
    if(!batch.length)return true;
    let count=0;
    for(let i=0;i<batch.length;i+=SUBMIT_LIMIT){
      // Recheck the clock between requests, including a timeout over midnight.
      const current=dayOf(Date.now());
      const items=batch.slice(i,i+SUBMIT_LIMIT).filter(x=>!x.period||x.period===(x.scope==='weekly'?weekOf(current):current));
      if(!items.length)continue;
      const scores=items.map(({leaderboardId,score})=>({leaderboardId,score}));
      const res=await call('submitScores',{scores});
      if(!Array.isArray(res?.results)){
        for(const item of items)try{event('leaderboard_submit',{board:item.id,score:item.score,ok:false});}catch(_){}
        continue;
      }
      for(const item of items){
        const raw=res.results.find(r=>r?.leaderboardId===item.leaderboardId)?.scoreResult?.rawScore;
        const time=BOARDS.find(b=>b.id===item.id).time;
        // The server returns the best after this submission. A worse value is
        // not confirmation of our record and must remain eligible for a retry.
        const ok=validScore(raw)&&!(time?raw>item.score:raw<item.score);
        try{event('leaderboard_submit',{board:item.id,score:item.score,ok});}catch(_){}
        if(!ok)continue;
        sent.set(item.id,{period:item.period,score:raw});count++;
      }
    }
    return count===batch.length;
  }
  async function open(id){
    if(!canOpen(id))return false;
    await uploads;
    return !!await call('openLeaderboard',query(id));
  }
  const canInvite=!!shareTemplate&&typeof win.tap?.showShareboard==='function';
  async function invite(event,score,day){
    const business=BOARDS.some(b=>b.id===event&&b.business);
    if(!canInvite||!business&&!EVENTS.some(e=>e.id===event))return false;
    // Success means the host displayed its share sheet. Never assume a post or grant anything.
    const target=targetFor(event,score,day);
    if(event==='daily'&&day!=null&&day!==dayOf(Date.now()))return false;
    // An invitation opens the live board. Names, earnings and ranks are
    // never imported from a share link.
    const sceneParam=business?'board='+event:'race='+event+(target?'&score='+score+(event==='daily'?'&day='+day:''):'');
    return (await bridgeRequest(win.tap,'showShareboard',{templateId:shareTemplate,sceneParam},7000)).ok;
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
  return {available,inTap:()=>isTapHost(win),load,player,submit,open,canOpen,invite,canInvite,copy,invitations};
}
module.exports={createCompetitionHost};
