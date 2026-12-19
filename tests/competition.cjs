'use strict';
const assert=require('node:assert/strict');
const {createClub}=require('../src/meta/index.js');
const {VENUES}=require('../src/venues.js');
const {dayOf}=require('../src/meta/calendar.js');
const {createGame}=require('../src/game-core.js');
const {createStats,normalize}=require('../src/meta/stats.js');
const {course,begin,BOARDS,collect,push,medal,medalTarget,ghostDistance}=require('../src/race.js');
const {podium}=require('../src/app/competition.js');
const {raceHud}=require('../src/app/race-hud.js');
const {createCompetitionHost}=require('../src/platform/competition.js');
const {listenApp}=require('../src/platform/native.js');
const {tapConfig}=require('../tools/taptap.cjs');
const {fresh}=require('../tools/economy.cjs');
const {run}=require('../tools/race-check.cjs');
const {enter,stepTurn,cameraYaw,cameraPitch,wash,dock}=require('../src/turn.js');

function mechanics(){
  const {club,game}=fresh();
  club.setSetting('breast',true);
  assert(club.admit('sunset','sprint')&&game.dive());
  for(const [delta,text] of [[-5,'领先 0.01 秒'],[-4,'持平'],[0,'持平'],[4,'持平'],[5,'落后 0.01 秒']]){
    game.s.race.delta=delta;
    assert.equal(raceHud(game.s,club.session()).detail,text);
  }
  game.input('down',.2,.3,1);
  assert.equal(club.leave().breast,false);
  assert(club.settings.breast);
  const places=new Set();
  for(let day=0;day<VENUES.length;day++){
    const w=fresh();w.wait(86400*day);
    const e=course('daily',w.club.today),r=begin(e);
    places.add(e.venue);
    assert.deepEqual(r.marks,begin(course('daily',w.club.today)).marks);
    assert.notDeepEqual(r.marks,begin(course('daily',w.club.today+VENUES.length)).marks);
    const s={race:r,distance:r.marks[0].at,time:0};
    assert(!collect(s,1)&&collect(s,-1).perfect&&!collect(s,-1));
    assert.equal(r.bonus,100);
    const skill=run(w,'daily','skilled',{collect:true});
    assert.equal(w.club.tickets,3);
    assert.equal(skill.event.elapsed,60);
    assert(skill.event.valid&&skill.event.record&&skill.event.tier>=2);
    const mash=run(w,'daily','mashpull',{collect:true});
    assert(skill.event.score>mash.event.score*1.45);
    assert(!mash.event.first&&!mash.event.record);
    assert.equal(w.club.standings().daily,skill.event.score);
    assert.equal(w.club.competition().stamps,1);
  }
  assert.equal(places.size,VENUES.length);
  const kick={mode:'turn',entry:{},turn:1.52};
  assert(push(kick).grade===2&&!push(kick));
  const time=wall=>run(fresh(),'sprint','casual',{wall}).event.score;
  assert(time(0)<time(-.2)&&time(-.2)<time(null)&&time(null)===time(-.65));
  assert(time(0)<33000);
  const sprint=run(fresh(),'sprint','steady');
  assert.equal(sprint.meters,50);
  assert.equal(sprint.event.splits.length,10);
  assert.equal(sprint.event.splits.at(-1),sprint.event.score);
  assert(sprint.event.splits.every((ms,i)=>ms>(sprint.event.splits[i-1]||0)));
  assert.equal(sprint.event.form.kick,2);
  assert(sprint.event.form.strong>sprint.strokes*.8);
  const novice=fresh(),first=run(novice,'sprint','slow',{wall:null});
  const hint=podium(novice.club,first,()=>null);
  assert(hint.tip.includes('下滑')&&hint.target.includes('银牌')&&hint.welcome.includes('小满'));
  const gold=course('sprint',novice.club.today);
  assert.equal(medal(gold,run(fresh(),'sprint','mashpull').event.score),2);
  assert.equal(medal(gold,sprint.event.score),3);
  assert(sprint.event.score>20000&&sprint.event.score<=27500);
  const lake=run(fresh(),'lake','steady');
  assert.equal(lake.meters,100);
  assert(lake.event.score>=30000&&lake.event.score<=46000);
  assert.equal(lake.event.splits.length,20);
  assert.equal(lake.event.splits.at(-1),lake.event.score);
  assert(lake.event.splits.every((ms,i)=>ms>(lake.event.splits[i-1]||0)));
}
function calmTurns(){
  // The same inputs earn the same split times, touch and prize in both camera modes.
  for(const hz of [30,60,120]){
    const w=fresh();
    w.club.setSetting('calm',true);
    const calm=run(w,'sprint','casual',{hz}),roll=run(fresh(),'sprint','casual',{hz});
    assert.deepEqual(calm.event.splits,roll.event.splits);
    assert.deepEqual(calm.event.form,roll.event.form);
    assert.equal(calm.coins,roll.coins);
    for(const heading of [1,-1]){
      const s={heading,club:{ledger:{calm:true}},arms:[],venue:{length:25},speed:2,body:heading>0?0:Math.PI,
        pitch:-.14,yaw:heading>0?0:Math.PI,advance:24.25,z:-11.05*heading,lengths:0,water:{impulse(){}}};
      enter(s);
      assert(s.entry.calm&&s.entry.open);
      s.club.ledger.calm=false;
      let cover=0;
      for(let f=0;f<hz*3;f++){
        stepTurn(s,1/hz,()=>{});
        const yaw=cameraYaw(s),mask=wash(s);
        assert.equal(cameraPitch(s),s.pitch);
        if(s.turn>=dock||s.turn<.6)assert.equal(mask,0);
        if(mask===1)cover++;
        else assert(Math.abs(Math.sin(yaw))<1e-8,'view rotated outside wash');
        if(s.turn>dock)assert(Math.cos(yaw)*heading<-.999);
      }
      assert(cover/hz<.34&&cover/hz>.22);
    }
  }
}
function guides(){
  for(const id of ['sprint','lake']){
    const actual=run(fresh(),id,'casual').event;
    const event=course(id,20023);
    assert.equal(medalTarget(event,4),null);
    assert(!begin(event,{score:actual.score,splits:[100,200]}).ghost.length);
    const r=begin(event,actual);
    for(let i=0;i<r.ghost.length;i++){
      r.elapsed=r.ghost[i]/1000;
      assert(Math.abs(ghostDistance(r)-(i+1)*5)<.00001);
    }
    for(const tier of [1,2,3]){
      r.target=medalTarget(event,tier);
      assert.equal(r.target.tier,tier);
      r.elapsed=event.targets[tier-1]/2000;
      assert.equal(ghostDistance(r),event.meters/2);
      r.elapsed=999;assert.equal(ghostDistance(r),event.meters);
      const a=fresh(),b=fresh();
      const guided=run(a,id,'casual',{target:r.target}),plain=run(b,id,'casual');
      assert.deepEqual(guided.event.splits,plain.event.splits);
      assert.equal(guided.coins,plain.coins);
      assert.deepEqual(a.club.standings(),b.club.standings());
      assert.deepEqual(podium(a.club,guided,x=>x).tip,podium(b.club,plain,x=>x).tip);
      const label=podium(a.club,guided,x=>x).target;
      assert(guided.event.tier>=tier?label==='目标达成':label.includes(r.target.label.slice(0,2)));
    }
  }
}
function touchFinish(){
  for(const hz of [60,90,120]){
    const {club,game}=fresh(),s=game.s;
    assert(club.admit('sunset','sprint'));game.dive();
    let hand=.2,reach=0;
    for(let i=0;i<hz*55&&!s.race.done;i++){
      if(i%Math.round(hz*.61)===0){
        game.input('down',hand,.4,1);game.input('up',hand,.71,1);hand=1-hand;
      }
      game.tick(1/hz);
      if(s.distance>48.7){
        assert(!s.turn&&s.touch>=reach);
        reach=s.touch;
      }
    }
    assert.equal(reach,1);assert.equal(s.distance,50);assert.equal(s.lengths,2);
    assert.equal(club.read('session.turns'),1);
    assert.equal(s.somersault,0);assert(s.y>0&&Math.abs(s.touchSide)===1);
    const score=s.race.score;
    for(let i=0;i<hz/2;i++)game.tick(1/hz);
    assert.equal(s.race.score,score);assert.equal(s.distance,50);
    assert(s.y>.10&&s.speed<.05);
  }
}
function savedPace(){
  const w=fresh();
  const time=run(w,'sprint','skilled').event,light=run(w,'daily','casual').event;
  const day=w.club.today,source=w.host.load();
  const restore=()=>createClub({now:w.host.now,load:()=>source}).standings();
  assert.equal(restore().sprint,time.score);assert.equal(restore().daily,light.score);
  const d=source.competition.records;
  d.sprint.splits[3]=d.sprint.splits[2]+1;
  d.daily.bestDay--;
  assert.equal(restore().sprint,0);assert.equal(restore().daily,0);
  d.daily.bestDay=day;d.daily.score=999999;
  assert.equal(restore().daily,0);
  const race=begin(course('daily',day),{score:1200});
  const s={race,mode:'swim',time:12,distance:10,speed:2,pace:{gear:1,stamina:1}};
  const line=()=>raceHud(s,{strokes:12,chain:4}).detail;
  assert.equal(line(),'今日最佳 1200 分');
  Object.assign(race,{elapsed:12,combo:7,score:1100});
  assert.equal(line(),'7 连 · 还差 100 分');
  race.target=medalTarget(race,2);race.score=race.target.score;
  assert.equal(line(),'7 连 · 追平');race.score+=150;
  assert.equal(line(),'7 连 · 超出 150 分');
}
async function history(){
  const w=fresh({ads:true}),{club}=w;
  assert(!club.admit('sunset','lake')&&!club.admit('aurora','sprint')&&!club.admit('rain','fake'));
  const w1=run(w,'lake','casual'),coins=club.coins,score=club.standings().lake;
  assert(w1.sponsor>0&&w1.event.first&&w1.event.stamped);
  w.host.showAd=()=>false;
  assert(!(await club.watch('race_sponsor')).ok&&club.coins===coins);
  w.host.showAd=()=>true;
  assert((await club.watch('race_sponsor')).ok&&club.coins===coins+w1.sponsor);
  assert(!(await club.watch('race_sponsor')).ok&&club.standings().lake===score);
  const loaded=createClub(w.host);
  assert.equal(loaded.standings().lake,score);
  assert(loaded.admit('aurora','lake'));
  assert.deepEqual(loaded.race.ghost,w1.event.splits);
  loaded.track('distance',{meters:53});
  loaded.flush();
  const reloaded=createClub(w.host);
  assert(!reloaded.active&&reloaded.standings().lake===score&&reloaded.standings().week===153);
  const next=run(w,'lake','skilled');
  assert(!next.event.first&&next.event.record&&!next.event.stamped&&next.event.score<score);
  for(let i=1;i<7;i++){
    w.wait(86400-120);
    // Use the actual calendar instead of assuming the previous swim lasted 120 seconds.
    const r=run(w,'sprint','casual');
    assert(r.event.stamped&&r.event.first);
    assert.equal(r.event.milestone,[0,60,0,110,0,200,0][i]);
  }
  w.wait(86400);
  assert.equal(club.standings().week,0);
  assert.equal(club.competition().stamps,0);
  assert(club.standings().sprint>0&&club.standings().chain>0);
  const cross=fresh({start:Date.UTC(2026,0,5,15,59,45)});
  const result=run(cross,'daily','casual');
  assert(result.event.expired&&!result.event.valid&&!cross.club.standings().daily&&!cross.club.competition().stamps);
  const idle=fresh();
  const race=course('daily',idle.club.today);
  idle.game.show(require('../src/venues.js').venue(race.venue));
  idle.club.admit(race.venue,'daily');idle.game.dive();
  for(let i=0;i<600;i++)idle.game.tick(1/60);
  assert(!idle.club.race.elapsed&&idle.club.session().seconds===0);
  idle.game.input('down',.2,.3,1);idle.game.tick(.1);idle.game.pause();
  const frozen=idle.game.s.time;idle.game.tick(2);
  assert.equal(idle.game.s.time,frozen);
  assert(!idle.club.leave().event);
}
function emptyPool(){
  for(const ads of [false,true]){
    const w=fresh({ads}),c=w.club;
    c.setHand('female');
    while(c.tickets>0){assert(c.admit('sunset'));c.track('stroke');c.leave();c.dismiss();}
    assert(c.raceTicket);
    const {topup}=require('../src/app/model.js');
    assert.deepEqual(topup(c,'ticket').offers.map(x=>x.id),ads?['tickets','race']:['race']);
    assert(c.admit('sunset','sprint'));
    assert(!c.leave().ticket&&!c.tickets);
    const result=run(w,'sprint','casual');
    assert(result.ticket&&c.tickets===1&&!c.raceTicket);
    assert(podium(c,result,id=>id).ticket);
    assert(!run(w,'sprint','casual').ticket&&c.tickets===1);
    assert.equal(createClub(w.host).tickets,1);
    assert(c.admit('sunset')&&c.tickets===0);
  }
}
async function accounting(){
  const {club,host,wait}=fresh({ads:true});
  assert(club.admit('sunset'));club.leave();
  assert.equal(club.tickets,3);assert.equal(club.read('all.visits'),0);
  for(const m of [9.5,1.5]){
    assert(club.admit('sunset'));club.track('distance',{meters:m});
    const r=club.leave();
    if(m===1.5)assert(r.xp===2&&r.coins===1&&r.coins===club.coins);
  }
  assert((await club.watch('swim_boost')).ok);
  assert((await club.watch('try_on',{item:'nail_red'})).ok);
  assert.equal(club.offer('try_on',{item:'nail_green'}),'held');
  const tickets=club.tickets;
  assert(club.admit('sunset'));club.leave();
  assert(club.boostLeft===1000&&club.ledger.nail==='red'&&club.tickets===tickets);
  assert(club.admit('sunset'));club.track('distance',{meters:32.75});club.flush();
  const restored=createClub(host);
  const game=createGame({layers(){},stop(){},play(){}},restored);
  assert.equal(game.s.distance,32.75);assert.equal(game.s.heading,-1);
  assert.equal(restored.session().coins,6);assert.equal(restored.leave().coins,6);
  assert(restored.boostLeft===968&&restored.ledger.nail==='none');
  const st=createStats(normalize({}));
  let meters=0;
  for(let i=0;i<1000;i++){
    const mps=i%29<14?1.1:2.45;
    st.apply('time',{moving:true,dt:.1});
    st.apply('speed',{mps,dt:.1});
    meters+=mps*.1;
  }
  assert(st.get('all','fleet0')>1&&st.get('all','fleet0')<=meters+1e-6);
  let resolve;
  host.showAd=()=>new Promise(r=>resolve=r);
  const day=restored.today;
  const video=restored.watch('signin_double');
  wait(86400);assert.equal(restored.today,day);
  resolve(true);
  assert((await video).ok&&restored.today===day+1&&restored.signin().canSign);
  assert.equal(restored.signIn().day,2);
}
async function platform(){
  const list=BOARDS.map(b=>({title:b.title,leaderboard_open_id:'test-'+b.id,whitelist_only:false,display_limit:100,
    period_type:['daily','turnover'].includes(b.id)?'daily':['week','praise'].includes(b.id)?'weekly':'always',period_time:'00:00:00',calc_type:'best',
    score_type:b.time?'time':'numeric',score_order:b.time?'asc':'desc',score_unit:b.unit}));
  const config=()=>tapConfig(service=>{
    if(service==='leaderboard')return {list};
    assert.equal(service,'share-template');
    return {list:[{status:'approved',contents:'来晴湾游一场',template_code:'template'}]};
  });
  const cfg=config();
  assert(cfg.shareTemplate==='template'&&Object.keys(cfg.leaderboards).length===7);
  list[0].whitelist_only=true;list[1].calc_type='sum';list[2].score_order='desc';
  assert.deepEqual(Object.keys(config().leaderboards),['lake','chain','turnover','praise']);
  list[5].period_type='always';list[6].period_time='08:00:00';
  assert.deepEqual(Object.keys(config().leaderboards),['lake','chain']);
  const empty=createCompetitionHost({},cfg);
  assert.equal((await empty.load('daily')).state,'local');
  assert(!await empty.invite('sprint')&&!await empty.copy('text'));
  const sent=[];
  let onShow,invited,template;
  const manager={
    submitScores({scores,callback}){
      sent.push(scores);
      callback.onSuccess({results:scores.map(({leaderboardId,score})=>({leaderboardId,scoreResult:{rawScore:score}}))});
    },
    loadLeaderboardScores({leaderboardId,collection,callback}){
      assert.equal(collection,'public');
      if(leaderboardId==='test-week')return callback.onFailure(1,'offline');
      const me={rank:2,score:32333,user:{name:'泳友',openid:'hidden',avatar:{url:'data:bad'}}};
      callback.onSuccess({leaderboard:{score:me},scores:[{},me]});
    },
    openLeaderboard({callback}){callback.onSuccess({});}
  };
  const win={tap:{getLeaderboardManager:()=>manager,onShow(f){onShow=f;},offShow(f){assert.equal(f,onShow);onShow=null;},
    showShareboard({templateId,sceneParam,success}){template=[templateId,sceneParam];success();}}};
  const live=createCompetitionHost(win,cfg);
  const marks={daily:700,week:303,sprint:32333,chain:25,lake:42012,turnover:39,praise:6};
  await Promise.all([live.submit(marks,dayOf(Date.now())),live.submit(marks,dayOf(Date.now()))]);
  assert.deepEqual(sent.map(x=>x.length),[5,2]);assert.equal(new Set(sent.flat().map(s=>s.leaderboardId)).size,7);
  const board=await live.load('sprint');
  assert.equal(board.rows.length,1);
  assert.deepEqual(board.me,{rank:2,value:32333,name:'泳友',photo:''});
  assert.equal((await live.load('week')).state,'error');
  assert(await live.open('sprint')&&await live.invite('sprint'));
  assert.deepEqual(template,['template','race=sprint']);
  // Promise-only showShareboard (resolves without calling success callback).
  const promShare=createCompetitionHost({tap:{showShareboard:()=>Promise.resolve({})}},cfg);
  assert(await promShare.invite('sprint'));
  let reads=0,active=0;
  const callbacks=[],batches=[];
  const manager2={
    submitScores({scores,callback}){
      active++;
      batches.push(scores);
      callbacks.push(()=>{
        assert.equal(active--,1);
        callback.onSuccess({results:scores.map(s=>({leaderboardId:s.leaderboardId,scoreResult:{rawScore:s.score}}))});
      });
    },
    loadLeaderboardScores(r){reads++;manager.loadLeaderboardScores(r);}
  };
  const queued=createCompetitionHost({tap:{getLeaderboardManager:()=>manager2}},cfg);
  const day=dayOf(Date.now()),turn=()=>new Promise(resolve=>setImmediate(resolve));
  const uploads=[queued.submit(marks,day)];
  await turn();
  uploads.push(queued.submit({...marks,chain:26,sprint:31800,turnover:80},day),
    queued.submit({...marks,chain:27,turnover:131},day),queued.submit(marks,day));
  const loading=queued.load('sprint');
  for(let i=0;i<3;i++){
    await turn();
    assert.equal(reads,0);assert.equal(callbacks.length,1);callbacks.shift()();
  }
  assert.deepEqual(batches.map(b=>b.length),[5,2,3]);
  assert.deepEqual(batches[2],[
    {leaderboardId:'test-sprint',score:31800},{leaderboardId:'test-chain',score:27},{leaderboardId:'test-turnover',score:131}
  ]);
  assert((await Promise.all(uploads)).every(Boolean));
  assert.equal((await loading).state,'online');assert.equal(reads,1);
  let failures=0,nowMs=Date.now();
  const offline=createCompetitionHost({tap:{getLeaderboardManager:()=>({
    submitScores({callback}){failures++;setImmediate(()=>callback.onFailure(1,'offline'));}
  })}},{...cfg,now:()=>nowMs});
  const results=await Promise.all(Array.from({length:6},()=>offline.submit(marks,day)));
  assert.equal(failures,2);assert(results.every(value=>!value));
  assert(!await offline.submit(marks,day));assert.equal(failures,2,'30s per-board backoff suppresses immediate retry');
  nowMs+=30000;
  assert(!await offline.submit(marks,day));assert.equal(failures,4,'retries after 30s backoff expires');
  const cold=[];
  win.tap.getLaunchOptionsSync=()=>({query:{sceneParam:'race=lake'}});
  const unlisten=listenApp(win.tap,live.invitations(id=>cold.push(id)),()=>{});
  onShow(win.tap.getLaunchOptionsSync());onShow({query:{}});onShow(win.tap.getLaunchOptionsSync());
  assert.deepEqual(cold,['lake','lake']);unlisten();delete win.tap.getLaunchOptionsSync;
  const hidden=[];
  let hide;
  win.tap.onHide=fn=>hide=fn;
  win.tap.offHide=fn=>{assert.equal(fn,hide);hide=null;};
  const off=listenApp(win.tap,live.invitations(id=>invited=id),away=>hidden.push(away));
  onShow({query:{sceneParam:'race=other'}});assert(!invited);
  hide();hide();assert.deepEqual(hidden,[true]);
  onShow({query:{sceneParam:template[1]}});assert.equal(invited,'sprint');
  onShow({});assert.deepEqual(hidden,[true,false]);
  const stale=onShow,staleHide=hide;
  off();assert(!onShow&&!hide);
  staleHide();stale({query:{sceneParam:'race=lake'}});
  assert.equal(invited,'sprint');assert.deepEqual(hidden,[true,false]);
  for(const onShow of [null,()=>{throw Error('unsupported');}]){
    let watched=false;
    const done=listenApp({onShow,onHide(){watched=true;},getLaunchOptionsSync(){throw Error();}},()=>{},()=>{});
    assert(!watched);done();
  }
}
async function verify(){
  mechanics();calmTurns();guides();touchFinish();emptyPool();savedPace();await history();await accounting();await platform();
  console.log('Verified timed swims, glints, wall bonus, ghosts, stamps, visit ledger, midnight and TapTap callback contracts');
}
module.exports=verify;
if(require.main===module)verify().catch(e=>{console.error(e);process.exitCode=1;});
