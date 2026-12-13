#!/usr/bin/env node
// node tools/retention.cjs [分钟] [连续回访天数] [每组随机种子数] [各天活跃占比，逗号分隔]
// 用真实划水输入与存档模拟固定时长的玩法路线，包含界面和视频耗时。
// 自选率、填充率、完播率、回访天数都是情景输入，不能当作线上留存或收入。
'use strict';
const assert=require('node:assert/strict');
const {fresh,swim,PLAYERS,rng,due}=require('./economy.cjs');
const {run,visitFriend}=require('./race-check.cjs');
const {PLACEMENT}=require('../src/meta/ads.js');

async function simulate({minutes=15,days=2,kind='casual',seed=1,accept=.35,fill=.9,complete=.85,seconds=25}={}){
  assert([accept,fill,complete].every(n=>n>=0&&n<=1)&&seconds>=6);
  const w=fresh({ads:true}),c=w.club,start=w.now;
  const choice=rng(seed*137),cafe=rng(seed*317),supply=rng(seed*41),plan=PLAYERS[kind](rng(seed));
  const rows=[];
  c.setHand('female');
  for(let day=0;day<days;day++){
    w.wait((start+day*86400000-w.now)/1000);
    const remaining=()=>minutes*60-(w.now-start-day*86400000)/1000;
    const idle=s=>w.wait(Math.max(0,Math.min(s,remaining())));
    const previous=c.coins,meters=c.totals().meters;
    const log={day:day+1,offers:0,requests:0,shown:0,completed:0,video:0,swum:0,races:0,sessions:0,cups:0,letters:0,goals:0,spend:0,by:{}};
    w.host.showAd=(id,type)=>{
      assert.equal(type,'rewarded');log.requests++;
      if(supply()>=fill){idle(1);return false;}
      log.shown++;
      const end=supply()<complete,duration=end?seconds:6;
      idle(duration);log.video+=duration;
      if(end){log.completed++;log.by[id]=(log.by[id]||0)+1;}
      return end;
    };
    async function offer(id,arg={}){
      if(remaining()<seconds+2||c.offer(id,arg))return false;
      log.offers++;
      if(choice()>=accept)return false;
      return (await c.watch(id,arg)).ok;
    }
    async function afterVisit(r){
      log.sessions++;idle(4);
      if(r.sponsor)await offer(r.event?'race_sponsor':'swim_sponsor');
      c.dismiss();
      if(remaining()<10)return;
      if(c.signin().canSign){idle(4);if(!await offer('signin_double'))c.signIn();}
      if(r.delivered&&remaining()>=6){
        idle(6);
        if(!await offer('letter_double',{face:r.letter}))assert(c.claimLetter(r.letter));
        log.letters++;
      }
      const {due:ready,day,goal}=c.logbook().today;
      if(ready&&remaining()>=4){
        idle(4);
        if(!await offer('distance_double',{day,goal}))assert(c.claimGoal(day,goal));
        log.goals++;
      }
      if(c.clubhouse().cash){idle(4);if(!await offer('house_double'))c.withdraw();}
      for(const guest of c.clubhouse().guests){
        if(remaining()<4||!guest.ready||!c.serve(guest.face))continue;
        idle(4);
        if(remaining()<8||cafe()>=.65)continue;
        const order=c.order(guest.face);
        idle(8);
        if(c.pour(order.face,order.day,order.target+(cafe()-.5)*.22)){
          log.cups++;
          await offer('group_order',{face:order.face,day:order.day});
        }
      }
      for(const card of c.album())if(remaining()>=4&&card.ready&&c.albumStamp(card.id))idle(4);
      if(remaining()>5&&due(c)>0){idle(4);if(!await offer('achievement_double',{all:true}))c.claimAchievements();}
      const tasks=c.tasks();
      for(const kind of ['daily','weekly'])for(const row of tasks[kind]){
        if(remaining()>=3&&row.done&&!row.claimed){
          idle(3);if(!await offer('task_double',{kind,slot:row.slot}))c.claimTask(kind,row.slot);
        }
      }
      for(const chest of tasks.chests)if(remaining()>=3&&chest.open&&!chest.claimed){
        idle(3);if(!await offer('task_double',{at:chest.at}))c.claimChest(chest.at);
      }
      c.claimLevel();
      await offer('free_chest');
      if(remaining()>=6){
        const facility=c.clubhouse().facilities.filter(f=>f.cost>0).sort((a,b)=>a.cost-b.cost)[0];
        if(facility&&c.upgrade(facility.id,facility.cost)){log.spend+=facility.cost;idle(6);}
      }
      idle(6);
    }
    idle(day?3:7);
    const mail=c.mailbox().items.find(x=>x.ready&&!x.complete);
    if(mail&&remaining()>=100){
      c.openLetter(mail.face);idle(8);
      const t=w.now,r=visitFriend(w,mail);
      assert(r.delivered);
      log.swum+=(w.now-t)/1000;
      await afterVisit(r);
    }
    for(const id of ['sprint','daily','lake']){
      if(remaining()<(id==='lake'?115:68))break;
      const t=w.now,r=run(w,id,kind,{seed:seed+day,hz:30,collect:true});
      assert(r.event.valid);
      log.swum+=(w.now-t)/1000;log.races++;
      await afterVisit(r);
    }
    while(remaining()>=38){
      await offer('swim_boost');
      let venue=c.venues().filter(v=>v.entry==='ok').at(-1);
      if(!venue&&await offer('tickets'))venue=c.venues().find(v=>v.entry==='ok');
      if(!venue)break;
      const t=swim(w,venue.id,plan,{seconds:Math.min(142,Math.max(0,remaining()-5)),hz:30});
      if(!t)break;
      log.swum+=t.seconds;
      await afterVisit(t.settlement);
    }
    const elapsed=minutes*60-remaining();
    assert(log.completed<=log.shown&&log.shown<=log.requests&&log.requests<=log.offers);
    assert(log.video+log.swum<=elapsed+.1&&elapsed<=minutes*60+.1);
    for(const [id,n] of Object.entries(log.by))assert(n<=PLACEMENT[id].daily);
    rows.push({...log,elapsed,metres:Math.round(c.totals().meters-meters),income:c.coins-previous+log.spend,
      level:c.level().level,rooms:c.venues().filter(v=>v.unlocked).length,stamps:c.clubhouse().stamps,
      tomorrow:c.clubhouse().today,member:c.vip});
  }
  return rows;
}
// Active shares are assumptions, relative to the original cohort (launch day = 1).
// The conditional paths model consecutive sessions. No conversion from a callback to real paid revenue.
function economics(rows,active){
  assert.equal(active.length,rows.length);
  assert(active[0]===1&&active.every(n=>n>=0&&n<=1));
  const weighted=key=>rows.reduce((n,r,i)=>n+active[i]*r[key],0);
  const activeDays=active.reduce((n,x)=>n+x,0);
  const shown=weighted('shown'),completed=weighted('completed');
  const needed=units=>units?1000/units:null;
  return {activeDays,shown,completed,perActive:shown/activeDays,perActiveComplete:completed/activeDays,
    ecpmDAU:needed(shown/activeDays),ecpmLaunch:needed(rows[0].shown),ecpmCohort:needed(shown),ecpmComplete:needed(completed)};
}
async function compare(minutes,days,count,curve){
  assert(minutes>=2&&minutes<=120&&Number.isInteger(days)&&days>=1&&days<=30&&Number.isInteger(count)&&count>=1&&count<=50);
  const active=curve?curve.split(',').map(Number):Array(days).fill(1);
  const round=n=>n==null?'—':+n.toFixed(2);
  const columns=['day','metres','swum','video','cups','letters','goals','offers','requests','shown','completed','income','spend','level','rooms','stamps','tomorrow'];
  console.log('假设每次 '+minutes+' 分钟，填充 90%，完播 85%，每条 25 秒，早退 6 秒。每组 '+count+' 条路径。');
  console.log('各天活跃人数 / 首日新用户，情景输入',active.join(' / '));
  for(const accept of [0,.35,.7,1]){
    const list=[];
    for(let seed=1;seed<=count;seed++)list.push(await simulate({minutes,days,seed,accept}));
    console.log('玩家主动选择比例假设 '+Math.round(accept*100)+'%');
    const summary=Array.from({length:days},(_,i)=>Object.fromEntries(columns.map(k=>[k,list.reduce((sum,a)=>sum+a[i][k],0)/count])));
    console.table(summary.map(row=>Object.fromEntries(columns.map(k=>[k,round(row[k])]))));
    const econ=economics(summary,active);
    console.log('累计人均展示',round(econ.shown),'完播',round(econ.completed),'每活跃日展示',round(econ.perActive));
    console.log('假设每次展示均计费，达到 1 元所需净 eCPM，首日',round(econ.ecpmLaunch),'每活跃日',round(econ.ecpmDAU),
      days+' 天累计',round(econ.ecpmCohort),'若仅完播计费，累计需',round(econ.ecpmComplete));
    if(!econ.shown)continue;
    console.table([20,40,80,120].map(ecpm=>({
      '假设净 eCPM':ecpm,'首日':round(ecpm*summary[0].shown/1000),'ARPDAU':round(ecpm*econ.perActive/1000),
      '每名新增累计':round(ecpm*econ.shown/1000),'仅计完播的累计':round(ecpm*econ.completed/1000)
    })));
  }
}
module.exports={simulate,economics};
if(require.main===module)compare(+process.argv[2]||15,+process.argv[3]||2,+process.argv[4]||3,process.argv[5]).catch(e=>{console.error(e);process.exitCode=1;});
