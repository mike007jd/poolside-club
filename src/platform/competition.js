'use strict';
// TapTap H5. Only public boards are used. No friend, avatar or profile permission is required.
const {cleanName,cleanAvatar}=require('./tap.js');
const {isTapHost}=require('./environment.js');
const {request:bridgeRequest}=require('./native.js');
const {BOARDS,EVENTS,targetFor}=require('../race.js');
const {dayOf,weekOf}=require('../meta/calendar.js');
// TapTap submitScores accepts 1..5 items. All seven public boards display the top 100.
const SUBMIT_LIMIT=5,DISPLAY_LIMIT=100;
const BACKOFF_MS=30000,VIEW_WAIT_MS=2500;
const OUTBOX_KEY='poolside.boards.outbox.v1';
const validScore=n=>Number.isSafeInteger(n)&&n>0;
const periodOf=(scope,day)=>scope==='daily'?day:scope==='weekly'?weekOf(day):0;
const confirms=(item,value)=>validScore(value)&&(item.time?value<=item.score:value>=item.score);
function scoreValue(raw){
  const value=typeof raw==='string'&&/^[1-9]\d*$/.test(raw)?Number(raw):raw;
  return validScore(value)?value:0;
}
function accepted(row){
  return !!row&&typeof row==='object'&&!Array.isArray(row)&&!row.error&&row.ok!==false&&row.success!==false&&
    [row.code,row.errCode,row.errorCode,row.errno].every(code=>code==null||code===0||code==='0');
}
function submittedRows(res,scores){
  if(!accepted(res))return null;
  const rows=Object.keys(res).length?res.results:[];
  if(!Array.isArray(rows)||rows.some(row=>!scores.some(s=>s.leaderboardId===row?.leaderboardId)))return null;
  return rows;
}
function coversPeriod(item,token,start,end){
  if(item.scope==='always')return true;
  const range=typeof token==='string'&&/^(\d{10})-(\d{10})$/.exec(token);
  return !!range&&Number(range[1])<=Math.floor(Math.min(start,end)/1000)&&Math.floor(Math.max(start,end)/1000)<=Number(range[2]);
}
function readOutbox(win,storage){
  let raw=null;
  if(storage)try{raw=storage.getItem(OUTBOX_KEY);}catch(_){}
  if(!raw&&storage===undefined)try{raw=win?.localStorage?.getItem(OUTBOX_KEY);}catch(_){}
  if(!raw&&storage===undefined)try{raw=win?.tap?.getStorageSync?.(OUTBOX_KEY);}catch(_){}
  if(!raw)return {};
  try{
    const parsed=typeof raw==='string'?JSON.parse(raw):raw;
    return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{};
  }catch(_){return {};}
}
function writeOutbox(win,storage,map){
  const keys=Object.keys(map);
  const raw=keys.length?JSON.stringify(map):'';
  const apply=st=>{try{if(raw)st.setItem(OUTBOX_KEY,raw);else st.removeItem?.(OUTBOX_KEY);}catch(_){}};
  if(storage){apply(storage);return;}
  if(win?.localStorage)apply(win.localStorage);
  try{
    if(raw)win?.tap?.setStorageSync?.(OUTBOX_KEY,raw);
    else win?.tap?.removeStorageSync?.(OUTBOX_KEY);
  }catch(_){}
}
function scoreRow(s){
  const value=scoreValue(s?.score);
  if(!value)return null;
  const user=s.user||{};
  const display=typeof s.rankDisplay==='string'?s.rankDisplay.trim().slice(0,16):'';
  return {rank:scoreValue(s.rank),...(display?{display}:{}),value,name:cleanName(user.name)||'泳友',
    photo:cleanAvatar(user.avatar?.smallUrl||user.avatar?.url)};
}
function request(start,timeout=7000){
  return new Promise(resolve=>{
    const finish=result=>{clearTimeout(timer);resolve(result);};
    const timer=setTimeout(()=>finish(null),timeout);
    try{
      const promise=start(res=>{
        // Some WebViews encode the entire callback, including score lists, as JSON.
        if(typeof res==='string'&&res.trim()[0]==='{'){
          try{res=JSON.parse(res);}catch(_){return finish(null);}
        }
        finish(res==null||res===''?{}:res);
      },()=>finish(null));
      if(promise?.catch)promise.catch(()=>finish(null));
    }catch(_){finish(null);}
  });
}
function createCompetitionHost(win,{leaderboards={},shareTemplate='',event=()=>{},storage,now=Date.now,viewWaitMs=VIEW_WAIT_MS}={}){
  let manager=null;
  function get(){
    if(!manager)try{manager=win.tap?.getLeaderboardManager?.();}catch(_){/* unsupported host */}
    return manager;
  }
  const available=id=>!!leaderboards[id]&&typeof get()?.loadLeaderboardScores==='function';
  const call=(method,params,timeout)=>request((onSuccess,onFailure)=>get()[method]({...params,callback:{onSuccess,onFailure}}),timeout);
  const query=id=>({leaderboardId:leaderboards[id],collection:'public'});
  const canOpen=id=>!!leaderboards[id]&&typeof get()?.openLeaderboard==='function';
  function waitUploads(){
    return new Promise(resolve=>{
      let settled=false;
      const done=()=>{if(!settled){settled=true;clearTimeout(timer);resolve();}};
      const timer=setTimeout(done,Math.max(0,viewWaitMs));
      Promise.resolve(uploads).then(done,done);
    });
  }
  // The public list may not include this player, even if they have a valid score.
  async function personal(id){
    if(!leaderboards[id]||typeof get()?.loadCurrentPlayerLeaderboardScore!=='function')return;
    await waitUploads();
    return call('loadCurrentPlayerLeaderboardScore',query(id));
  }
  async function player(id){
    let result=await personal(id);
    // Hosts without the dedicated method return the account on the list itself.
    if(result===undefined&&available(id)){
      await waitUploads();
      result=await call('loadLeaderboardScores',{...query(id),maxSize:1});
    }
    return result?{state:'online',me:scoreRow(result.currentUserScore||result.leaderboard?.score)}:{state:'error'};
  }
  async function load(id,near=false){
    if(!available(id))return {state:'local',rows:[]};
    await waitUploads();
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
  const sent=new Map(),backoff=new Map();
  const outbox=readOutbox(win,storage);
  let uploads=Promise.resolve(true),pending=null,inFlight=null;
  function saveOutbox(){writeOutbox(win,storage,outbox);}
  function queueOutbox(item){
    const prev=outbox[item.id];
    if(!prev||prev.period!==item.period||(item.time?item.score<prev.score:item.score>prev.score)){
      outbox[item.id]={period:item.period,scope:item.scope,score:item.score,day:item.day};
    }
  }
  async function receipt(item,rows,start){
    if(!rows)return null;
    if(rows.length){
      const hits=rows.filter(row=>row.leaderboardId===item.leaderboardId);
      if(!hits.length)return 0; // Keep partial batches eligible for a later submit.
      if(hits.length!==1||!accepted(hits[0]))return null;
      const {scoreResult,periodToken}=hits[0];
      if(periodToken!=null&&!coversPeriod(item,periodToken,start,now()))return null;
      if(scoreResult!=null&&!accepted(scoreResult))return null;
      if(scoreResult?.rawScore!=null)return scoreValue(scoreResult.rawScore)||null;
    }
    // Only an empty success can trigger one current-account read. Do not call
    // personal() here: it waits for the very upload we are confirming.
    if(typeof get()?.loadCurrentPlayerLeaderboardScore!=='function'||periodOf(item.scope,dayOf(now()))!==item.period)return null;
    const own=await call('loadCurrentPlayerLeaderboardScore',query(item.id),2000);
    if(!accepted(own)||!accepted(own.currentUserScore)||own.leaderboard?.id!==item.leaderboardId||
      !coversPeriod(item,own.leaderboard.period?.periodToken,start,now()))return null;
    const value=scoreValue(own.currentUserScore.score);
    return confirms(item,value)?value:null;
  }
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
    const ts=now(),today=dayOf(ts);
    const batch=[];
    let outboxDirty=false;
    for(const {id,time,period:scope} of BOARDS){
      const leaderboardId=leaderboards[id];
      const period=periodOf(scope,day),current=periodOf(scope,today);
      const saved=outbox[id];
      if(saved){
        const expired=!validScore(saved.score)||saved.period!==current;
        if(expired){delete outbox[id];outboxDirty=true;}
      }
      const validCur=period===current?standings[id]:0;
      const queued=outbox[id];
      let score=validScore(validCur)?validCur:0,usePeriod=period,useDay=day;
      if(queued&&validScore(queued.score)&&(!score||queued.period===period&&(time?queued.score<score:queued.score>score))){
        score=queued.score;usePeriod=queued.period;useDay=queued.day??day;
      }
      if(!leaderboardId||!validScore(score))continue;
      const best=sent.get(id);
      if(best?.period===usePeriod&&(time?score>=best.score:score<=best.score)){
        if(outbox[id]){delete outbox[id];outboxDirty=true;}
        continue;
      }
      batch.push({id,time,period:usePeriod,scope,leaderboardId,score,day:useDay});
    }
    if(outboxDirty)saveOutbox();
    if(!batch.length)return true;
    const ready=batch.filter(item=>{
      const wait=backoff.get(item.id);
      return wait?.period!==item.period||wait.until<=ts;
    });
    let count=0,dirty=false;
    for(let i=0;i<ready.length;i+=SUBMIT_LIMIT){
      // Recheck the clock between requests, including a timeout over midnight.
      const start=now(),current=dayOf(start);
      const items=ready.slice(i,i+SUBMIT_LIMIT).filter(x=>x.period===periodOf(x.scope,current));
      if(!items.length)continue;
      const scores=items.map(({leaderboardId,score})=>({leaderboardId,score}));
      const rows=submittedRows(await call('submitScores',{scores}),scores);
      const rawScores=await Promise.all(items.map(item=>receipt(item,rows,start)));
      const end=now();
      for(const [index,item] of items.entries()){
        const raw=rawScores[index],active=item.period===periodOf(item.scope,dayOf(end));
        // The server returns the best after this submission. A worse value is
        // not confirmation of our record and must remain eligible for a retry.
        const ok=active&&confirms(item,raw);
        try{event('leaderboard_submit',{board:item.id,score:item.score,ok});}catch(_){}
        if(active&&!ok){
          if(raw==null)backoff.set(item.id,{period:item.period,until:end+BACKOFF_MS});
          queueOutbox(item);dirty=true;continue;
        }
        backoff.delete(item.id);
        if(outbox[item.id]){delete outbox[item.id];dirty=true;}
        if(ok){sent.set(item.id,{period:item.period,score:raw});count++;}
      }
    }
    if(dirty)saveOutbox();
    return count===batch.length;
  }
  async function open(id){
    if(!canOpen(id))return false;
    await waitUploads();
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
