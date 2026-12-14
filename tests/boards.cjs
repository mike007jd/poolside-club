'use strict';
const assert=require('node:assert/strict');
const {createCompetitionHost}=require('../src/platform/competition.js');
const {BOARDS}=require('../src/race.js');
const Cup=require('../src/app/competition.js');
const {dayOf}=require('../src/meta/calendar.js');
const {fresh}=require('../tools/economy.cjs');

module.exports=async function boards(visit){
  const leaderboards=Object.fromEntries(BOARDS.map(b=>[b.id,'board-'+b.id]));
  const day=dayOf(Date.now()),w=fresh({start:Date.now()}),calls=[],batches=[];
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
  console.log('Verified public scope and current-player query on seven boards, off-page ranks, partial retry and native UI');
};
