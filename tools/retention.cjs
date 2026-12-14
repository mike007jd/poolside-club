#!/usr/bin/env node
// node tools/retention.cjs [分钟] [连续回访天数] [每组随机种子数] [各天活跃占比，逗号分隔]
// 用真实划水输入与存档模拟固定时长的玩法路线，包含界面和视频耗时。
// 自选率、填充率、完播率、回访天数都是情景输入，不能当作线上留存或收入。
'use strict';
const assert=require('node:assert/strict');
const {fresh,swimSteps,PLAYERS,rng,due}=require('./economy.cjs');
const {run,visitFriend}=require('./race-check.cjs');
const {PLACEMENT}=require('../src/meta/ads.js');
const {showcase}=require('../src/app/business.js');

// reach: probability of following each optional post-swim menu. A player still
// sees the result and can always leave. operations=false replays the old path.
async function simulate({minutes=15,days=4,kind='casual',seed=1,accept=.35,fill=.9,complete=.85,seconds=25,
  operations=true,shopping=operations,reach=1,start,returnDays,freeFirst=false}={}){
  assert([accept,fill,complete,reach].every(n=>n>=0&&n<=1)&&seconds>=6&&seconds<=120);
  assert(minutes>=2&&minutes<=120&&Number.isInteger(days)&&days>=1&&days<=30&&PLAYERS[kind]);
  if(returnDays)assert(returnDays.length===days&&returnDays[0]);
  const w=fresh({ads:true,start}),c=w.club,origin=w.now;
  const choice=rng(seed*137),cafe=rng(seed*317),supply=rng(seed*41),plan=PLAYERS[kind](rng(seed));
  const navigation=rng(seed*10213),orders=rng(seed*7919),merchandise=rng(seed*5479),menu=()=>navigation()<reach;
  const rows=[];
  w.host.firstVideoDelay=60000;
  c.setHand('female');
  for(let day=0;day<days;day++){
    w.wait((origin+day*86400000-w.now)/1000);
    if(returnDays&&!returnDays[day]){rows.push(null);continue;}
    const remaining=()=>minutes*60-(w.now-origin-day*86400000)/1000;
    const idle=s=>w.wait(Math.max(0,Math.min(s,remaining())));
    const previous=c.coins,meters=c.totals().meters;
    const samples=new Set();
    const log={day,offers:0,requests:0,shown:0,completed:0,video:0,swum:0,races:0,sessions:0,cups:0,letters:0,goals:0,spend:0,
      orders:0,served:0,opening:0,awards:0,purchases:0,by:{},funnel:{}};
    w.host.showAd=(id,type)=>{
      assert.equal(type,'rewarded');log.requests++;log.funnel[id].requests++;
      if(supply()>=fill){idle(1);return false;}
      log.shown++;log.funnel[id].shown++;
      const end=supply()<complete,duration=end?seconds:6;
      idle(duration);log.video+=duration;
      if(end){log.completed++;log.by[id]=(log.by[id]||0)+1;log.funnel[id].completed++;}
      return end;
    };
    async function offer(id,arg={}){
      if(remaining()<seconds+2||c.videoWait()||c.offer(id,arg))return false;
      log.offers++;(log.funnel[id]??={offers:0,requests:0,shown:0,completed:0}).offers++;
      if(choice()>=accept)return false;
      return (await c.watch(id,arg)).ok;
    }
    async function casual(venue,seconds){
      const steps=swimSteps(w,venue,plan,{seconds,hz:30,until:w.now+1000*(remaining()-5)});
      let step=steps.next();
      while(!step.done){await offer(step.value.id,step.value.arg);step=steps.next();}
      return step.value;
    }
    async function desk(){
      if(!operations||remaining()<8||!menu())return;
      idle(3);
      for(let step=0;step<3&&remaining()>=4;step++){
        const b=c.business();
        if(!b.available)break;
        const rows=b.orders.filter(o=>o.size<=b.available);
        // Split between cash (large bookings) and likes (classes), with a daily special.
        const roll=orders();
        const order=rows.find(o=>roll<.35?o.hot:roll<.65&&o.id==='class')||rows.at(-1);
        const arg={id:order.id,served:b.served,day:b.day};
        idle(4);
        if(!await offer('booking_sponsor',arg))assert(c.receive(arg));
        log.served+=order.size;log.orders++;
        while(remaining()>=4){
          const {day,ready,target}=c.business();
          if(!ready&&!target?.ready)break;
          const args={day,goal:target?.goal};
          idle(4);
          if(!await offer(ready?'opening_gift':'service_goal',args))assert(c.claimBusiness(ready?'opening':'goal',args));
          if(ready){idle(2);log.opening++;}else log.awards++;
        }
      }
    }
    async function shop(){
      if(!shopping||remaining()<15||!menu())return;
      // Use the same real catalogue and prices for both paths. A trial is
      // considered once per item per day. A subsidy never auto-buys an item.
      if(!c.wish()){
        const pieces=showcase(c),item=pieces[Math.floor(merchandise()*pieces.length)];
        if(!item||!c.setWish(item.id))return;
        idle(5);
      }
      const wish=c.wish();
      idle(4);
      if(wish.need&&!samples.has(wish.id)){
        samples.add(wish.id);
        if(merchandise()<.5)await offer('try_on',{item:wish.id});
      }
      if(operations&&wish.need){
        const arg=c.fund('wish_fund',wish.id);
        if(arg)await offer('wish_fund',arg);
      }
      if(c.coins>=Math.round(wish.price*.8))await offer('shop_discount');
      const quote=c.wish();
      if(remaining()>=5&&!quote.need&&c.buy(quote.id,quote.price)){
        idle(5);log.spend+=quote.price;log.purchases++;
      }
    }
    async function afterVisit(r){
      log.sessions++;idle(4);
      if(r.sponsor)await offer(r.event?'race_sponsor':'swim_sponsor');
      c.dismiss();
      if(remaining()<10)return;
      await desk();
      if((c.signin().canSign||c.signin().bonus)&&remaining()>=4&&menu()){idle(4);if(!await offer('signin_double'))c.signIn();}
      if(c.season().due&&remaining()>=3&&menu()){idle(3);c.claimSeason();}
      if(menu())for(const m of c.milestones().stops){
        if(!m.ready||m.sponsored||remaining()<3)continue;
        idle(3);
        const arg={day:c.today,target:m.metres};
        if(!await offer('swim_day',arg)&&!m.claimed)c.claimMilestone(arg);
      }
      if(r.delivered&&remaining()>=6){
        idle(6);
        if(!await offer('letter_double',{face:r.letter}))assert(c.claimLetter(r.letter));
        log.letters++;
      }
      const {due:ready,day,goal}=c.logbook().today;
      if(ready&&remaining()>=4&&menu()){
        idle(4);
        if(!await offer('distance_double',{day,goal}))assert(c.claimGoal(day,goal));
        log.goals++;
      }
      const clubhouse=menu();
      if(clubhouse&&c.clubhouse().cash&&remaining()>=4){idle(4);if(!await offer('house_double'))c.withdraw();}
      if(clubhouse)for(const guest of c.clubhouse().guests){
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
      if(clubhouse)for(const card of c.album())if(remaining()>=4&&card.ready&&c.albumStamp(card.id))idle(4);
      if(remaining()>5&&due(c)>0&&menu()){idle(4);if(!await offer('achievement_double',{all:true}))c.claimAchievements();}
      const tasks=menu()&&c.tasks();
      if(tasks)for(const kind of ['daily','weekly'])for(const row of tasks[kind]){
        if(remaining()>=3&&row.done&&!row.claimed){
          idle(3);if(!await offer('task_double',{kind,slot:row.slot}))c.claimTask(kind,row.slot);
        }
      }
      if(tasks)for(const chest of tasks.chests)if(remaining()>=3&&chest.open&&!chest.claimed){
        idle(3);if(!await offer('task_double',{at:chest.at}))c.claimChest(chest.at);
      }
      c.claimLevel();
      await offer('free_chest');
      if(remaining()>=6&&clubhouse){
        const options=c.clubhouse().facilities.filter(f=>f.cost>0).sort((a,b)=>a.cost-b.cost);
        const facility=shopping&&options.length?options[(seed+day)%options.length]:options[0];
        if(operations&&facility&&facility.cost>c.coins){
          const arg=c.fund('build_fund',facility.id);
          if(arg){idle(3);await offer('build_fund',arg);}
        }
        if(facility&&remaining()>=6&&c.upgrade(facility.id,facility.cost)){log.spend+=facility.cost;idle(6);}
      }
      await shop();
      idle(6);
    }
    idle(day?3:7);
    if(operations&&day&&c.clubhouse().cash&&menu()){
      idle(4);if(!await offer('house_double'))c.withdraw();
    }
    const mail=c.mailbox().items.find(x=>x.ready&&!x.complete);
    if(mail&&remaining()>=100&&menu()){
      c.openLetter(mail.face);idle(8);
      const t=w.now,r=visitFriend(w,mail);
      assert(r.delivered);
      log.swum+=(w.now-t)/1000;
      await afterVisit(r);
    }
    if(freeFirst&&!day){
      const t=await casual('sunset',65);
      log.swum+=t.seconds;await afterVisit(t.settlement);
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
      if(remaining()<12)break;
      let venue=c.venues().filter(v=>v.entry==='ok').at(-1);
      if(!venue&&await offer('tickets'))venue=c.venues().find(v=>v.entry==='ok');
      if(!venue||remaining()<12)break;
      const t=await casual(venue.id,142);
      if(!t)break;
      log.swum+=t.seconds;
      await afterVisit(t.settlement);
    }
    const elapsed=minutes*60-remaining();
    assert(log.completed<=log.shown&&log.shown<=log.requests&&log.requests<=log.offers);
    assert(log.video+log.swum<=elapsed+.1&&elapsed<=minutes*60+.1);
    for(const k of ['offers','requests','shown','completed'])assert.equal(log[k],Object.values(log.funnel).reduce((v,d)=>v+d[k],0));
    for(const [id,n] of Object.entries(log.by))assert(n<=PLACEMENT[id].daily);
    rows.push({...log,elapsed,sales:c.business().sales,metres:Math.round(c.totals().meters-meters),income:c.coins-previous+log.spend,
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
  const columns=['day','metres','swum','video','orders','served','awards','cups','letters','goals','offers','requests','shown','completed','income','spend','level','rooms'];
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
    console.table([20,40,60,80,120].map(ecpm=>({
      '假设净 eCPM':ecpm,'首日':round(ecpm*summary[0].shown/1000),'ARPDAU':round(ecpm*econ.perActive/1000),
      '每名新增累计':round(ecpm*econ.shown/1000),'仅计完播的累计':round(ecpm*econ.completed/1000)
    })));
  }
}
module.exports={simulate,economics};
if(require.main===module)compare(+process.argv[2]||15,+process.argv[3]||4,+process.argv[4]||3,process.argv[5]??(process.argv[3]?undefined:'1,.25,.15,.10')).catch(e=>{console.error(e);process.exitCode=1;});
