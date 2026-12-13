#!/usr/bin/env node
// node tools/retention.cjs [分钟] [连续回访天数] [每组随机种子数]
// 用真实划水输入与存档模拟固定时长的玩法路线，包含界面和视频耗时。
// 自选率、填充率、完播率、回访天数都是情景输入，不能当作线上留存或收入。
'use strict';
const assert=require('node:assert/strict');
const {fresh,swim,PLAYERS,rng,due}=require('./economy.cjs');
const {run}=require('./race-check.cjs');
const {PLACEMENT}=require('../src/meta/ads.js');

async function simulate({minutes=15,days=2,kind='casual',seed=1,accept=.35,fill=.9,complete=.85,seconds=25}={}){
  const w=fresh({ads:true}),c=w.club,start=w.now;
  const choice=rng(seed*137),cafe=rng(seed*317),supply=rng(seed*41),plan=PLAYERS[kind](rng(seed));
  const rows=[];
  c.setHand('female');
  for(let day=0;day<days;day++){
    w.wait((start+day*86400000-w.now)/1000);
    const remaining=()=>minutes*60-(w.now-start-day*86400000)/1000;
    const idle=s=>w.wait(Math.max(0,Math.min(s,remaining())));
    const previous=c.coins,meters=c.totals().meters;
    const log={day:day+1,offers:0,requests:0,shown:0,completed:0,video:0,swum:0,races:0,sessions:0,cups:0,spend:0,by:{}};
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
async function compare(minutes,days,count){
  assert(minutes>=2&&minutes<=120&&days>=1&&days<=30&&count>=1&&count<=50);
  for(const accept of [0,.35,.7,1]){
    const list=[];
    for(let seed=1;seed<=count;seed++)list.push(await simulate({minutes,days,seed,accept}));
    console.log('每次 '+minutes+' 分钟，自选率假设 '+Math.round(accept*100)+'%，填充 90%，完播 85%，每条 25 秒，共 '+count+' 条路径');
    const average=(rows,k)=>+(rows.reduce((n,row)=>n+row[k],0)/rows.length).toFixed(2);
    const summary=Array.from({length:days},(_,i)=>{
      const rows=list.map(a=>a[i]);
      return Object.fromEntries(['day','metres','swum','video','cups','requests','shown','completed','income','spend','level','rooms','stamps','tomorrow']
        .map(k=>[k,average(rows,k)]));
    });
    console.table(summary);
    // eCPM is for paid impressions. This conservative sensitivity calculation uses completions as a proxy.
    const n=average(list.flat(),'completed')*days;
    console.log('在这些回访和播放假设下，只按完整观看计，每名玩家达到 1 元需有效 eCPM',n?(1000/n).toFixed(2):'无广告');
  }
}
module.exports={simulate};
if(require.main===module)compare(+process.argv[2]||15,+process.argv[3]||2,+process.argv[4]||3).catch(e=>{console.error(e);process.exitCode=1;});
