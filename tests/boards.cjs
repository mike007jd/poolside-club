'use strict';
const assert=require('node:assert/strict');
const {createCompetitionHost}=require('../src/platform/competition.js');
const {createPlacings}=require('../src/app/placings.js');
const {BOARDS}=require('../src/race.js');
const Cup=require('../src/app/competition.js');
const {dayOf}=require('../src/meta/calendar.js');
const {fresh}=require('../tools/economy.cjs');

async function placings(day){
  let time=0,score=27234,updates=0;
  const requests=[],club={today:day,standings:()=>({sprint:score})};
  const network={available:()=>true,player:()=>new Promise(resolve=>requests.push(resolve))};
  const places=createPlacings(club,network,()=>time,()=>updates++);
  const read=()=>places.read('sprint'),flush=()=>new Promise(setImmediate);
  const result=(rank,value=score)=>({state:'online',me:{rank,value}});
  assert.equal(read().state,'loading');read();assert.equal(requests.length,1);
  score=26120;assert.equal(read().state,'loading');
  requests[0](result(5,27234));await flush();
  assert.equal(updates,0);assert.equal(read().place,'');
  requests[1](result(4,27234));await flush();
  assert.equal(read().state,'pending');assert.equal(read().place,'');
  places.remember('sprint',day,result(2));
  assert.deepEqual(read(),{state:'online',place:2,score:'26.120'});
  time+=60001;assert.equal(read().state,'loading');
  // A manual leaderboard refresh must supersede a late lobby response.
  places.remember('sprint',day,result(3));
  requests[2](result(8));await flush();assert.equal(read().place,3);
  places.reset('sprint');assert.equal(read().state,'loading');
  club.today++;requests[3](result(1));await flush();
  assert.equal(read().state,'loading');assert.equal(read().place,'');
  requests[4]({state:'error'});await flush();assert.equal(read().state,'error');
  network.available=()=>false;assert.equal(read().state,'local');
}

async function receipts(leaderboards){
  // Sunday, 1 second before both Beijing day and week roll over.
  const before=Date.UTC(2026,11,27,15,59,59);
  const token=ms=>Math.floor(ms/1000)-86399+'-'+Math.floor(ms/1000);
  const row=(id,rawScore)=>({leaderboardId:leaderboards[id],scoreResult:{rawScore}});
  const self=(id,score,periodToken=token(before))=>JSON.stringify({
    leaderboard:{id:leaderboards[id],period:{periodToken}},currentUserScore:{score}
  });
  function setup(reply,account){
    const calls={writes:[],reads:[],events:[]};
    let now=before;
    const manager={
      submitScores({scores,callback}){
        calls.writes.push(scores);
        if(typeof reply==='function')return reply(callback);
        callback.onSuccess(reply);
      },
      loadCurrentPlayerLeaderboardScore({leaderboardId,collection,callback}){
        calls.reads.push([leaderboardId,collection]);
        if(typeof account==='function')return account(callback);
        callback.onSuccess(account);
      }
    };
    const host=createCompetitionHost({tap:{getLeaderboardManager:()=>manager}},
      {leaderboards,now:()=>now,event:(name,e)=>calls.events.push([name,e.board,e.ok])});
    return {...calls,submit:values=>host.submit(values,dayOf(now)),tick:()=>{now+=1000;}};
  }
  const scores={daily:100,sprint:25000,lake:48000};
  const good=setup(JSON.stringify({results:[row('lake','47000'),row('daily','101'),row('sprint',24000)]}));
  assert(await good.submit(scores));assert(await good.submit(scores));
  assert.equal(good.writes.length,1);assert.equal(good.reads.length,0);
  const idOnly={results:[{leaderboardId:leaderboards.sprint}]};
  for(const [reply,account,ok] of [
    [idOnly,undefined,false],[idOnly,self('sprint',25001),false],
    [{},self('lake',24000),false],[undefined,self('sprint','24000'),true],
    [{results:[]},{leaderboard:{id:leaderboards.sprint},scores:[{score:21000}]},false],
    [idOnly,cb=>cb.onFailure(1),false],[idOnly,self('sprint','25000'),true]
  ]){
    const probe=setup(reply,account);
    assert.equal(await probe.submit({sprint:25000}),ok);
    assert.equal(await probe.submit({sprint:25000}),ok);
    assert.equal(probe.writes.length,1);
    assert.deepEqual(probe.reads,[[leaderboards.sprint,'public']]);
    assert.deepEqual(probe.events,[['leaderboard_submit','sprint',ok]]);
  }
  const hit=row('sprint',24000);
  for(const reply of [
    '{bad',false,{success:false,results:[hit]},{results:[{...hit,errCode:1}]},
    {results:[hit,row('sprint',27000)]},{results:[row('sprint','2.4e4')]},
    {results:[hit,row('lake',24000)]},{errorCode:1,results:[]},
    cb=>cb.onFailure(1),()=>{throw Error('adapter');},()=>Promise.reject(Error('host'))
  ]){
    const probe=setup(reply,self('sprint',24000));
    assert(!await probe.submit({sprint:25000}));assert(!await probe.submit({sprint:25000}));
    assert.equal(probe.writes.length,1);assert.equal(probe.reads.length,0);
    assert.equal(probe.events.length,1);
  }
  for(const id of ['daily','turnover','week','praise']){
    const mark={[id]:100},old=token(before-86400000);
    const stale=setup({results:[{...row(id,110),periodToken:old}]},self(id,110));
    assert(!await stale.submit(mark));assert.equal(stale.reads.length,0);
    assert(!await setup({},self(id,110,old)).submit(mark));
    assert(!await setup({},self(id,110,'')).submit(mark));
    assert(!await setup({},self(id,99)).submit(mark));
    assert(await setup({},self(id,110)).submit(mark));
    const crossing=setup(cb=>{crossing.tick();cb.onSuccess({results:[row(id,110)]});});
    assert(!await crossing.submit(mark));
    assert(await crossing.submit({[id]:1}));
    assert.deepEqual(crossing.writes.map(batch=>batch[0].score),[100,1]);
    const retry=setup(cb=>cb.onFailure(1));
    assert(!await retry.submit(mark));retry.tick();assert(!await retry.submit({[id]:1}));
    assert.deepEqual(retry.writes.map(batch=>batch[0].score),[100,1]);
  }
  console.log('Verified JSON receipts, current-account bound confirmation, timed records, rejections and Beijing period changes');
}

module.exports=async function boards(visit){
  const leaderboards=Object.fromEntries(BOARDS.map(b=>[b.id,'board-'+b.id]));
  const day=dayOf(Date.now()),w=fresh({start:Date.now()}),calls=[],batches=[];
  await placings(day);
  await receipts(leaderboards);
  const standings={daily:621,week:515,sprint:25903,lake:45671,chain:44,turnover:135,praise:3};
  let skip='board-week',failure=false;
  const self={rank:831,rankDisplay:'800+',score:25903,user:{openid:'private',name:'测试'}};
  const manager={
    submitScores({scores,callback}){
      assert(scores.length>0&&scores.length<=5);
      batches.push(scores.map(x=>x.leaderboardId));
      callback.onSuccess({results:scores.filter(x=>x.leaderboardId!==skip)
        .map(({score,leaderboardId})=>({leaderboardId,scoreResult:{rawScore:score}}))});
    },
    loadLeaderboardScores({collection,leaderboardId,maxSize,callback}){
      calls.push(['top',leaderboardId,collection,maxSize]);
      if(failure)return callback.onFailure(1,'failed');
      callback.onSuccess({scores:[{score:23700,rank:1,user:{name:'泳友'}}]});
    },
    loadCurrentPlayerLeaderboardScore({collection,leaderboardId,callback}){
      calls.push(['me',leaderboardId,collection]);
      callback.onSuccess({currentUserScore:self});
    },
    loadPlayerCenteredScores({collection,leaderboardId,callback}){
      calls.push(['near',leaderboardId,collection]);
      if(failure)return callback.onFailure(1,'offline');
      callback.onSuccess({scores:[{...self},{rank:830,score:25812}]});
    },
    openLeaderboard({collection,leaderboardId,callback}){
      calls.push(['full',leaderboardId,collection]);callback.onSuccess();
    }
  };
  const win={},network=createCompetitionHost(win,{leaderboards});
  assert.equal(network.available('sprint'),false);
  win.tap={getLeaderboardManager:()=>manager};
  assert.equal(await network.submit(standings,day),false);
  skip='';
  assert(await network.submit(standings,day));
  assert.deepEqual(batches.map(x=>x.length),[5,2,1]);
  assert.deepEqual(batches.at(-1),['board-week']);
  assert(await network.submit(standings,day)&&batches.length===3);
  assert(await network.submit({...standings,sprint:25001,week:400},day));
  assert.deepEqual(batches.at(-1),['board-sprint']);
  const board=await network.load('sprint');
  assert.equal(board.me.display,'800+');assert.equal(board.me.value,25903);
  assert(!JSON.stringify(board).includes('private'));assert(!board.near&&board.canSwitch);
  assert.deepEqual(calls[0],['top','board-sprint','public',100]);
  assert.equal((await network.load('sprint',true)).rows.length,1);
  failure=true;
  const offline=await network.load('sprint',true);
  assert.equal(offline.state,'error');assert(!offline.nearUnavailable);
  const error=await network.load('sprint');
  assert.equal(error.state,'error');assert.equal(error.me.rank,831);
  failure=false;
  w.club.setHand('female');
  assert(w.club.admit('sunset'));w.club.track('distance',{meters:30});w.club.leave();
  assert(w.club.standings().week>0);
  // A higher number is better everywhere except the two timed races.
  for(const {id,time} of BOARDS){
    const own=standings[id];
    const local={today:day,standings:()=>standings,competition:()=>({events:[]})};
    const pending=value=>Cup.rank(local,{tab:id,data:{state:'online',rows:[],me:{value}}},()=>null).pending;
    assert(!pending(own));assert(pending(time?own+1:own-1));assert(!pending(time?own-1:own+1));
  }
  const t=visit(w.club,{host:{competition:network}});
  t.press('open','rank');
  const flush=()=>new Promise(setImmediate);
  await flush();calls.length=0;
  for(const {id} of BOARDS){
    t.press('tab',id);await flush();
    const panel=t.layer('panel').d;
    assert(!panel.near&&panel.me&&panel.canOpen&&panel.tab===id);
    if(id==='sprint')assert.equal(panel.me.text,'25.903');
    t.press('full');await flush();
    assert.deepEqual(calls.splice(0),[['top','board-'+id,'public',100],['me','board-'+id,'public'],['full','board-'+id,'public']]);
  }
  // Hosts without a dedicated personal-score method may still return it in the header.
  const fallback={loadLeaderboardScores({maxSize,callback}){
    assert.equal(maxSize,1);callback.onSuccess({leaderboard:{score:self},scores:[]});
  }};
  const client=createCompetitionHost({tap:{getLeaderboardManager:()=>fallback}},{leaderboards});
  assert.equal((await client.player('sprint')).me.display,'800+');
  // A successful transport can still carry a stale record. Retry just those entries.
  const rounds=[];
  fallback.submitScores=({scores,callback})=>{
    rounds.push(scores.map(s=>s.leaderboardId));
    callback.onSuccess({results:scores.map(({score,leaderboardId})=>{
      const rawScore=rounds.length>1?score:score+({'board-daily':-1,'board-sprint':1}[leaderboardId]||0);
      return {leaderboardId,scoreResult:{rawScore}};
    })});
  };
  const scores={daily:600,sprint:27000,lake:48000};
  assert(!await client.submit(scores,day));
  assert(await client.submit(scores,day));
  assert.deepEqual(rounds,[['board-daily','board-sprint','board-lake'],['board-daily','board-sprint']]);
  // Persistent outbox survives transport failure + reload, enforces 30s backoff, and caps view wait.
  {
    const box=new Map();
    const storage={getItem:k=>box.has(k)?box.get(k):null,setItem:(k,v)=>box.set(k,String(v)),removeItem:k=>box.delete(k)};
    let clockMs=Date.now(),submits=0,online=false,hung=false;
    const outboxMgr={
      submitScores({scores,callback}){
        submits++;
        if(hung)return; // never settles
        if(!online)return callback.onFailure(-1,'offline');
        callback.onSuccess({results:scores.map(({leaderboardId,score})=>({leaderboardId,scoreResult:{rawScore:score}}))});
      },
      loadLeaderboardScores({callback}){callback.onSuccess({scores:[]});},
      loadCurrentPlayerLeaderboardScore({callback}){callback.onSuccess({});}
    };
    const outboxWin={tap:{getLeaderboardManager:()=>outboxMgr}};
    const h1=createCompetitionHost(outboxWin,{leaderboards,storage,now:()=>clockMs,viewWaitMs:30});
    assert.equal(await h1.submit({sprint:24500},day),false);
    assert(box.has('poolside.boards.outbox.v1'),'failed transport write persists outbox');
    assert.equal(submits,1);
    // Backoff prevents immediate storm on same board.
    assert.equal(await h1.submit({sprint:24500},day),false);
    assert.equal(submits,1);
    // After reload with online host, persisted outbox flushes even with empty current standings.
    online=true;
    const h2=createCompetitionHost(outboxWin,{leaderboards,storage,now:()=>clockMs,viewWaitMs:30});
    assert.equal(await h2.submit({},day),true);
    assert.equal(submits,2);
    assert(!box.has('poolside.boards.outbox.v1'),'outbox clears once confirmed');
    // viewWaitMs caps leaderboard open while upload hangs.
    hung=true;
    h2.submit({sprint:23900},day);
    const t0=Date.now();
    const res=await h2.load('sprint');
    assert.equal(res.state,'online');
    assert(Date.now()-t0<500,'viewWaitMs prevents hanging on slow upload');
  }
  console.log('Verified public scope and current-player query on seven boards, off-page ranks, partial retry and native UI');
};
