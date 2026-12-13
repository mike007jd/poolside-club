'use strict';
const assert=require('node:assert/strict');
const {fresh}=require('../tools/economy.cjs');
const {dayOf}=require('../src/meta/calendar.js');
const {activeTarget,targetFor}=require('../src/race.js');
const {rank,report}=require('../src/app/competition.js');
const {createCompetitionHost}=require('../src/platform/competition.js');
const {saveJpeg,canSave}=require('../src/platform/export.js');
const {shortcuts}=require('../src/platform/native.js');

async function goals(visit){
  let receive,outgoing;
  const host=createCompetitionHost({tap:{
    onShow(fn){receive=fn;},
    showShareboard({sceneParam,success}){outgoing=sceneParam;success();}
  }},{shareTemplate:'test'});
  const today=dayOf(Date.now());
  const seen=[];
  host.listen((id,target)=>seen.push([id,target]));
  const open=sceneParam=>receive({query:{sceneParam}});
  for(const scene of ['race=unknown','race=other&score=22222','room=22'])open(scene);
  assert.equal(seen.length,0);
  for(const score of ['NaN','0','-92','9e4','1','<script>','undefined','902710087401'])open('race=sprint&score='+score);
  assert(seen.length===8&&seen.every(x=>x[1]===null));
  assert(!await host.invite('daily',3300,today-1));
  assert(await host.invite('daily',3100,today));
  open(outgoing);open(outgoing);
  assert.equal(seen.length,9);
  const goal=seen.at(-1)[1];
  assert(activeTarget(goal,'daily',today)&&!activeTarget(goal,'sprint',today)&&!activeTarget(goal,'daily',today+1));
  assert.equal(goal.value,'3100 分');
  assert(await host.invite('sprint',26019,today));
  assert.equal(outgoing,'race=sprint&score=26019');
  open(outgoing);
  const target=seen.at(-1)[1];
  assert.equal(target.value,'26.019 秒');
  const {club}=fresh();
  const rows=values=>values.map((value,i)=>({value,rank:i+1}));
  const standings=(tab,scores,own)=>rank(club,{tab,data:{rows:rows(scores),me:{value:own}}},()=>null);
  assert.equal(standings('lake',[32345,39815,47015,51341],45814).target.score,39815);
  assert.equal(standings('daily',[4400,3498,2100],3027).target.score,3498);
  assert.equal(standings('daily',[2310,2000],3027).target,null);
  assert.equal(standings('chain',[30,20],10).target,null);
  assert.equal(targetFor('sprint',10,today),null);
  if(!visit)return;
  const pick=fresh().club;pick.setHand('female');
  const race=visit(pick);
  race.press('open','events');race.press('goal',1);
  assert.equal(race.layer('panel').d.target.tier,1);
  race.press('event','sprint');
  assert(!race.layer('panel').d.target);
  race.press('goal','3');race.press('goal','3');
  assert(!race.layer('panel').d.target);
  race.press('goal','2');race.press('race','sprint');
  assert.equal(race.s.race.target.score,32500);
  race.advance(2540,true);
  assert.equal(race.view.panel,'podium');assert.equal(pick.tickets,5);
  assert.equal(pick.standings().sprint,Math.round(+race.layer('panel').d.value*1000));
  const app=visit(club);app.app.invited('sprint',target);
  assert.equal(app.layer('panel').d.goal,'26.019 秒');
  app.press('first-swim');
  assert.equal(app.s.race.target.score,26019);
  assert.equal(club.standings().sprint,0);
  app.advance(2500,true);
  assert.equal(app.view.panel,'podium');
  const score=club.standings().sprint;
  assert(score>26019&&app.layer('panel').d.tip.includes('距目标'));
  const tickets=club.tickets;
  app.press('report');assert.equal(app.layer('panel').d.value,score);app.press('close');
  app.press('race','sprint');
  assert.equal(app.s.race.target.score,26019);assert.equal(app.s.race.best,score);assert.equal(club.tickets,tickets);
  const day=club.today;
  app.press('pause');app.press('leave');app.press('leave-now');app.ok();
  const card=report(club,'sprint',()=>'',null);
  assert.equal(card.day,day);
  assert.equal(card.value,score);
}
async function rivals(visit){
  const query=[],leaderboards={sprint:'bay',daily:'daily',lake:'lake'};
  const self={rank:109,score:35160,user:{openid:'private-ID',name:'看海'}};
  const list=[{rank:110,score:36700},null,{rank:108,score:34900},{rank:107,score:33920},{...self}];
  let broken=false,late;
  const manager={
    loadPlayerCenteredScores({leaderboardId,collection,maxCount,callback}){
      query.push([leaderboardId,collection,maxCount]);
      if(broken)return callback.onFailure(1,'unavailable');
      callback.onSuccess({leaderboard:{score:self},scores:list});
    },
    loadLeaderboardScores({leaderboardId,callback}){
      if(leaderboardId==='daily'){late=callback;return;}
      callback.onSuccess({leaderboard:{score:self},scores:[{rank:1,score:22866}]});
    }
  };
  const host=createCompetitionHost({tap:{getLeaderboardManager:()=>manager}},{leaderboards});
  const board=await host.load('sprint',true);
  assert.deepEqual(query,[['bay','public',4]]);
  assert.deepEqual(board.rows.map(x=>x.rank),[107,108,110]);
  assert(!JSON.stringify(board).includes('private-ID'));
  assert(board.near&&board.canSwitch&&board.me.rank===109);
  broken=true;
  const fallback=await host.load('sprint',true);
  assert(!fallback.near&&!fallback.canSwitch&&fallback.rows[0].rank===1);
  broken=false;
  const w=fresh(),c=w.club;
  assert(!rank(c,{tab:'daily',data:{...board,day:c.today-1}},()=>null).rows.length);
  if(!visit)return;
  c.setHand('female');
  const app=visit(c,{host:{competition:host}}),tap=app.press,data=()=>app.layer('panel').d;
  const flush=()=>new Promise(res=>setImmediate(res));
  tap('open','rank');await flush();tap('tab','sprint');await flush();
  late.onSuccess({scores:[{rank:1,score:3333}]});await flush();
  assert.equal(data().tab,'sprint');assert.equal(data().target.score,22866);
  tap('scope');await flush();
  assert.equal(data().target.rank,108);
  tap('rival','0');assert.equal(data().target.rank,107);
  tap('rival','2');tap('rival','33445');assert.equal(data().target.rank,107);
  tap('compete','sprint');tap('race','sprint');
  assert.equal(app.s.race.target.score,33920);assert.equal(app.s.race.target.rank,107);
  assert.equal(c.standings().sprint,0);
}
async function photos(){
  let shares=0,downloads=0;
  const share={File,navigator:{canShare:()=>true,share:async()=>{shares++;throw {name:'AbortError'};}},
    document:{createElement:()=>({click:()=>downloads++})}};
  assert(!canSave({tap:{},navigator:{share(){}}}));
  assert(canSave(share)&&canSave({...share,tap:{}}));
  const jpeg=new Blob(['ok'],{type:'image/jpeg'});
  assert.equal(await saveJpeg(share,jpeg,'swim.jpg','blob:local'),true);
  assert.deepEqual([downloads,shares],[1,0]);
  assert.equal(await saveJpeg({...share,tap:{}},jpeg,'swim.jpg'),null);
  assert.deepEqual([downloads,shares],[1,1]);
  const events=[];
  let fail='',name;
  const file={
    writeFile({filePath,data,encoding,success,fail:onFailure}){
      events.push('write');name=filePath;
      assert.equal(encoding,'base64');assert.equal(data,'eHl6');
      (fail==='write'?onFailure:success)();
    },
    unlink({filePath,success}){events.push('unlink');assert.equal(filePath,name);success();}
  };
  const win={tap:{env:{USER_DATA_PATH:'tapfile://usr'},getFileSystemManager:()=>file,
    saveImageToPhotosAlbum({filePath,success,fail:onFailure}){
      events.push('save');assert.equal(filePath,name);
      if(fail==='throw')throw Error('unavailable');
      (fail==='deny'?onFailure:success)();
    }},FileReader:class{readAsDataURL(){this.result='data:image/jpeg;base64,eHl6';this.onload();}}};
  for(fail of ['','deny','throw','write']){
    events.length=0;
    assert.equal(await saveJpeg(win,new Blob(['xyz']),'test.jpg'),fail==='');
    assert(name.startsWith('tapfile://usr/poolside-')&&name.endsWith('.jpg'));
    assert.deepEqual(events,fail==='write'?['write']:['write','save','unlink']);
  }
}
async function desktop(){
  const events=[];
  let denial=0;
  const tap={
    hasHomeScreenWidgetAndPinned({success}){events.push('probe');success({hasWidget:false,isPinned:false});},
    createHomeScreenWidget({success,fail}){
      events.push('desktop');
      denial?fail({errno:denial}):success();
    },
    requestReview({fail}){events.push('review');fail({code:'REVIEW_ALREADY_EXISTS'});}
  };
  const ios=shortcuts({tap,navigator:{userAgent:'iPhone'}});
  assert(!ios.desktop);
  await ios.probe();await ios.probe();
  assert.deepEqual(events,['probe']);
  assert(ios.desktop&&ios.links().length===2);
  assert.match(await ios.open('desktop'),/按引导页/);
  assert(!ios.desktop);assert(!await ios.open('desktop'));
  assert.match(await ios.open('review'),/谢谢/);
  assert(!ios.links().length);
  assert.deepEqual(events,['probe','desktop','review']);
  denial=1518006;
  const unsupported=shortcuts({tap});
  await unsupported.probe();await unsupported.open('desktop');
  assert(!unsupported.desktop);
  const pinned=shortcuts({tap:{...tap,hasHomeScreenWidgetAndPinned({success}){success({hasWidget:true,isPinned:true});}}});
  await pinned.probe();assert(!pinned.desktop);
  const absent=shortcuts({});
  await absent.probe();assert(!absent.links().length&&!await absent.open('desktop'));
}
async function verify(visit){
  await goals(visit);await rivals(visit);await photos();await desktop();
  console.log('Verified friend targets, public nearby scores, rival selection and fallback, no shared-score credits, and native photo export with cleanup');
}
module.exports=verify;
if(require.main===module)verify().catch(e=>{console.error(e);process.exitCode=1;});
