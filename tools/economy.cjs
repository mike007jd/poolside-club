#!/usr/bin/env node
// 经济与成就节奏的模拟：用真实的玩法（src/game-core.js）和运营层（src/meta），让几种水平的「玩家」从新存档开始游。
//   node tools/economy.cjs            打印「新号前 30 分钟」各水平的金币 / 经验 / 等级 / 成就档数（不看广告、看广告两列）
//   node tools/economy.cjs --first    只打印各种新手第一趟（落日湾 25 米）弹出的成就
// check.cjs 的 testEconomy 用同一套函数钉住新手第一趟的成就数与金币上限、三十分钟的等级与金币上限。
// 输入都带种子，同一份代码两次运行结果相同。
'use strict';
const {createGame}=require('../src/game-core.js');
const {createClub}=require('../src/meta/index.js');
const P=require('../src/meta/shop.js');
const {VENUES}=require('../src/venues.js');
const A=require('../src/meta/achievements.js'),D=require('../src/meta/ads.js');
const {SWIFT,BRISK}=require('../src/meta/stats.js');

function rng(seed){
  let x=seed>>>0||1;
  return ()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296;};
}
// 一种玩家 = 一个返回下一拍的函数：{gap 到下一拍的秒数, pull 是否下划发力, rest 这一拍不划}。
// jitter 是人手的节拍误差（占间隔的比例，均匀分布）。
const PLAYERS={
  // 新手：慢慢点、忽快忽慢地点、狂点、狂点加下划。
  slow:r=>()=>({gap:1+.5*(r()-.5)}),
  uneven:r=>()=>({gap:.35+.75*r(),pull:r()<.3}),
  mash:r=>()=>({gap:.08+.17*r()}),
  mashpull:r=>()=>({gap:.1+.2*r(),pull:true}),
  // 上手：稳稳地下划巡航，偶尔歇两拍。
  casual:r=>()=>r()<.04?{gap:1.6,rest:true}:{gap:.72*(1+.2*(r()-.5)),pull:true},
  // 熟练：大多数时候加速挡，体力够就冲一段，手上有一成的节拍误差。
  skilled:r=>{
    let eased=false,gap=.6;
    return s=>{
      const p=s.pace;
      if(p.stamina<.2)eased=true;
      if(p.stamina>.85)eased=false;
      const goal=p.winded?.75:eased?.54:.42;
      gap=goal>gap?goal:Math.max(goal,gap*.9);
      return {gap:gap*(1+.2*(r()-.5)),pull:true};
    };
  },
  // 高手：贴着最快的均匀节拍冲刺，体力见底前收回加速挡，回满再冲，误差很小。
  expert:r=>{
    let eased=false,gap=.6;
    return s=>{
      const p=s.pace;
      if(p.stamina<.1)eased=true;
      if(p.stamina>.97)eased=false;
      const goal=p.winded?.75:eased?.52:.37;
      gap=goal>gap?goal:Math.max(goal,gap*.9);
      return {gap:gap*(1+.05*(r()-.5)),pull:true};
    };
  }
};
const NOVICES=['slow','uneven','mash','mashpull'];
// 会管体力的冲刺：体力回满就从 0.7 秒一拍收紧到 fast 秒一拍，体力见底或岔气就回巡航等它回满。
// fast 取刚进冲刺的 0.48 秒时一箱体力撑得最久；取 0.35 秒是最快的均匀节拍，几秒就空。
function pacer(fast,pull=true){
  let gap=.7,go=true;
  return s=>{
    const p=s.pace;
    if(p.winded||p.stamina<.03)go=false;
    if(p.stamina>.99)go=true;
    gap=go?Math.max(fast,gap*.85):.75;
    return {gap,pull};
  };
}
// 单馆预览里（所有馆都能进，不读写存档）让一种划法游 seconds 秒，返回保持住的速度和划频：
// swift[i] 是保持 SWIFT[i] m/s 以上一口气游过的米数，brisk[i] 是 BRISK[i] 划/分以上均匀连划的划数。
function able(a,read){
  let n=0;
  for(const t of a.tiers){const v=read(t.stat)||0;if(/fleet|pulse/.test(t.stat)?v<=0:v<t.goal)break;n++;}
  return n;
}
function trial(venue,plan,seconds=60,hz=60){
  const club=createClub({},venue),game=createGame(SOUND,club),s=game.s;
  s.water.tick=()=>{};
  game.standby();
  let due=0,k=0;
  for(let i=0;i<seconds*hz;i++){
    const t=i/hz;
    if(t>=due-1e-9){
      const b=plan(s,k,t);
      if(!b.rest){
        const x=k++%2?.75:.25;
        game.input('down',x,.4,1);if(b.pull)game.input('move',x,.7,1);game.input('up',x,b.pull?.7:.4,1);
      }
      due+=Math.max(1/hz,b.gap);
    }
    game.tick(1/hz);
  }
  return {club,swift:SWIFT.map((_,i)=>club.read('all.swift'+i)),brisk:BRISK.map((_,i)=>club.read('all.brisk'+i)),
    // 这种划法在「破水而出」「双桨如飞」上最终能到第几档：一口气的门槛要够到，累计的门槛只看这种划法攒不攒得起来。
    speed:able(A.BY_ID.speed,club.read),cadence:able(A.BY_ID.cadence,club.read)};
}
const SOUND={layers(){},stop(){},play(){}};

// 新存档。ads 为真时宿主有广告可播，每次都看完。
function fresh({ads=false,start=Date.UTC(2026,0,5,4)}={}){
  let t=start,data=null;
  const host={now:()=>t,random:rng(4),load:()=>data,save:v=>{data=v;}};
  if(ads)host.showAd=()=>true;
  const club=createClub(host),game=createGame(SOUND,club);
  // 水面波纹只给画面用，占模拟九成时间：这里不算。
  game.s.water.tick=()=>{};
  return {club,game,host,wait(sec){t+=sec*1000;},get now(){return t;}};
}
// 入馆游 seconds 秒（或游满 lengths 趟）再离馆。返回这段时间里达成的成就通知。
function swim(w,venue,plan,limits){
  return swimSteps(w,venue,plan,limits).next().value;
}
// Timed simulations may pause at a find. The video uses wall time, never swim time.
function* swimSteps(w,venue,plan,{seconds=Infinity,lengths=Infinity,hz=60,until=Infinity}={}){
  const {club,game}=w,s=game.s,v=VENUES.find(x=>x.id===venue);
  game.show(v);
  if(!club.admit(venue))return null;
  game.dive();
  const mark=club.notices.length;
  let due=0,k=0,t=0;
  const seen=new Set();
  while(t<seconds&&s.lengths<lengths&&w.now<until){
    if(t>=due-1e-9){
      const b=plan(s,k,t);
      if(!b.rest){
        const x=k++%2?.75:.25;
        game.input('down',x,.4,1);if(b.pull)game.input('move',x,.7,1);game.input('up',x,b.pull?.7:.4,1);
      }
      due+=Math.max(1/hz,b.gap);
    }
    game.tick(1/hz);w.wait(1/hz);t+=1/hz;
    if(until!==Infinity&&s.mode==='swim'&&s.depth<.1){
      const offer=club.waterReward();
      if(offer&&!seen.has(offer.token)){seen.add(offer.token);yield offer;}
    }
  }
  const got=club.notices.slice(mark).filter(n=>n.type==='achievement');
  game.pause();
  const settlement=club.leave();
  game.show(v);
  return {got,settlement,seconds:t};
}
// 一次领取能到手的成就金币（各项待领档位之和）。
const due=club=>club.achievements().reduce((n,a)=>n+a.due.coins,0);
// 新手第一趟：落日湾游完第一个 25 米。返回弹出的成就横幅数、连升的档数和这些档位的金币。
function firstLength(kind,seed=1){
  const w=fresh(),plan=PLAYERS[kind](rng(seed));
  const r=swim(w,'sunset',plan,{lengths:1,seconds:90});
  const tiers=r.got.reduce((n,x)=>n+x.to-x.from,0);
  return {kind,seed,seconds:r.seconds,banners:r.got.length,tiers,coins:due(w.club),
    list:r.got.map(n=>n.achievement+' '+n.from+'→'+n.to)};
}

// 一次坐下来玩 minutes 分钟：每次入馆游 stint 秒，离馆后把能领的都领了，在大厅停 lobby 秒再进下一趟。
// 泳券用完就停在大厅。馆选已解锁里最新的一个（新馆的首档成就和水景都在那里）。
// ads 为真时凡是有的广告都看：跨馆里程加倍、离馆赞助、免费宝箱、签到 / 任务 / 活跃宝箱 / 成就的金币双倍
//（双倍先给最值钱的）、泳券用完补券。log 里按来源记金币，其中 ads 是看广告多出来的全部。
async function sitting(w,plan,log,{minutes=30,stint=300,lobby=45,ads=false}={}){
  const {club}=w,start=w.now,left=()=>minutes*60-(w.now-start)/1000;
  const take=(key,f)=>{const before=club.coins;f();log[key]+=club.coins-before;};
  // 看一个广告；多出来的金币记到 ads（base 是不看广告也会到手的那部分，记到 key）。
  const watch=async(id,arg,key,base=0)=>{
    const before=club.coins,r=await club.watch(id,arg);
    if(!r.ok)return false;
    log.watched[id]=(log.watched[id]||0)+1;
    if(key)log[key]+=base;
    log.ads+=club.coins-before-base;log.by[id]=(log.by[id]||0)+club.coins-before-base;
    return true;
  };
  const signin=async()=>{
    const g=club.signin();
    if(!g.canSign)return;
    const base=g.days.find(x=>x.today).reward.coins||0;
    if(!(ads&&await watch('signin_double',{},'signin',base)))take('signin',()=>club.signIn());
  };
  const claims=async()=>{
    await signin();
    // 成就一键全领（看广告时金币双倍）。
    const owed=due(club);
    if(owed&&!(ads&&await watch('achievement_double',{all:true},'achievements',owed)))take('achievements',()=>club.claimAchievements());
    for(const kind of ['weekly','daily']){
      const todo=club.tasks()[kind].filter(x=>x.done&&!x.claimed).sort((a,b)=>b.reward.coins-a.reward.coins);
      for(const x of todo)if(!(ads&&await watch('task_double',{kind,slot:x.slot},'tasks',x.reward.coins)))take('tasks',()=>club.claimTask(kind,x.slot));
    }
    for(const c of club.tasks().chests.filter(c=>c.open&&!c.claimed).reverse())
      if(!(ads&&await watch('task_double',{at:c.at},'tasks',c.reward.coins||0)))take('tasks',()=>club.claimChest(c.at));
    take('level',()=>club.claimLevel());
    take('achievements',()=>club.claimAchievements());
    if(ads)await watch('free_chest');
  };
  await claims();
  while(left()>stint/3){
    const open=club.venues().filter(v=>v.entry==='ok');
    if(!open.length){
      if(ads&&await watch('tickets'))continue;
      break;
    }
    if(ads)await watch('swim_boost');
    const v=open[open.length-1];
    const out=swim(w,v.id,plan,{seconds:Math.min(stint,left())});
    if(!out)break;
    log.visits++;log.swum+=out.seconds;
    const paid=out.settlement.coins,plain=out.settlement.mileage-out.settlement.boostCoins;
    log.mileage+=plain;log.ads+=paid-plain;if(paid>plain)log.by.swim_boost=(log.by.swim_boost||0)+paid-plain;
    const tier=id=>club.achievements().find(a=>a.id===id).tier;
    log.steps.push(v.id+' '+tier('speed')+'/'+tier('cadence'));
    if(ads)await watch('swim_sponsor');
    club.dismiss();
    await claims();
    w.wait(Math.min(lobby,Math.max(0,left())));
  }
}
const newLog=()=>({visits:0,swum:0,mileage:0,level:0,tasks:0,signin:0,achievements:0,ads:0,watched:{},by:{},steps:[]});
// 新号前 minutes 分钟。
async function session(kind,{minutes=30,stint=300,lobby=45,ads=false,seed=1}={}){
  const w=fresh({ads}),{club}=w,plan=PLAYERS[kind](rng(seed)),log=newLog(),from=club.coins;
  await sitting(w,plan,log,{minutes,stint,lobby,ads});
  const l=club.level(),t=club.totals(),n=Object.values(log.watched).reduce((a,b)=>a+b,0);
  return {kind,ads,visits:log.visits,minutesInWater:+(log.swum/60).toFixed(1),meters:Math.round(t.meters),
    coins:club.coins-from,xp:l.xp,level:l.level,venues:club.venues().filter(v=>v.unlocked).length,
    from:{mileage:log.mileage,level:log.level,tasks:log.tasks,signin:log.signin,achievements:log.achievements,ads:log.ads},
    watched:log.watched,by:log.by,adCount:n,perAd:n?Math.round(log.ads/n):0,
    tiers:club.achievements().reduce((n,a)=>n+a.tier,0),
    // 每次入馆后「破水而出 / 双桨如飞」到了第几档。
    steps:log.steps,reached:Object.fromEntries(club.achievements().filter(a=>a.tier).map(a=>[a.id,a.tier]))};
}
// 新号连着玩 days 天，每天中午坐下来玩 minutes 分钟，不花金币。返回逐日的金币、累计、等级和已开的馆，
// 以及累计金币第一次够买各稀有度里最贵那件（按标价）是第几天。
const DEAREST=[3,4,5].map(r=>({rarity:r,price:Math.max(...P.CATALOG.filter(i=>i.rarity===r&&i.price!=null).map(i=>i.price))}));
async function week(kind,{days=7,minutes=25,stint=300,lobby=45,ads=false,seed=1}={}){
  const w=fresh({ads}),{club}=w,plan=PLAYERS[kind](rng(seed)),rows=[],from=club.coins,afford={};
  let watched=0;
  const by={},count={};
  for(let day=1;day<=days;day++){
    const log=newLog(),before=club.coins,t0=w.now;
    await sitting(w,plan,log,{minutes,stint,lobby,ads});
    const n=Object.values(log.watched).reduce((a,b)=>a+b,0);watched+=n;
    for(const k in log.watched){count[k]=(count[k]||0)+log.watched[k];by[k]=(by[k]||0)+(log.by[k]||0);}
    const total=club.coins-from;
    for(const d of DEAREST)if(!afford[d.rarity]&&total>=d.price)afford[d.rarity]=day;
    rows.push({day,coins:club.coins-before,total,ads:log.ads,watched:n,level:club.level().level,
      venues:club.venues().filter(v=>v.unlocked).length,vip:club.vip});
    w.wait(86400-(w.now-t0)/1000);
  }
  return {kind,ads,rows,afford,watched,by,count,total:club.coins-from};
}
module.exports={PLAYERS,NOVICES,rng,pacer,trial,fresh,swim,swimSteps,firstLength,session,week,sitting,due,DEAREST};

if(require.main===module)(async()=>{
  if(process.argv.includes('--first')){
    for(const kind of NOVICES)for(const seed of [1,2,3])console.log(firstLength(kind,seed));
    return;
  }
  const KINDS=['slow','uneven','mashpull','casual','skilled','expert'];
  console.log('== 新号 30 分钟等量玩法对照（不计观看时长）==');
  const rows=[];
  for(const ads of [false,true])for(const kind of KINDS)rows.push(await session(kind,{ads}));
  console.table(rows.map(({from,steps,reached,watched,by,...r})=>({...r,...Object.fromEntries(Object.entries(from).map(([k,v])=>['￥'+k,v]))})));
  // 不看广告 / 看满广告：金币、倍率、经验、等级。
  console.table(rows.filter(r=>!r.ads).map(r=>{
    const w=rows.find(x=>x.ads&&x.kind===r.kind);
    return {kind:r.kind,coins:r.coins,'coins+ads':w.coins,'×':+(w.coins/r.coins).toFixed(2),ads:w.adCount,'coins/ad':w.perAd,xp:r.xp,'xp+ads':w.xp,level:r.level,'level+ads':w.level};
  }));
  // 一分钟游泳值多少金币：上手打法不看广告的里程金币 ÷ 水里的分钟数。各广告位的单次回报按它折成「相当于游几分钟」。
  const base=rows.find(r=>!r.ads&&r.kind==='casual'),perMinute=base.from.mileage/base.minutesInWater;
  console.log('== 连玩 7 天（每天 25 分钟，不花金币）==');
  const weeks=[];
  for(const kind of process.argv.includes('--all')?KINDS:['slow','casual','skilled'])for(const ads of [false,true])weeks.push(await week(kind,{ads}));
  for(const w of weeks){
    console.log(w.kind,w.ads?'看满广告':'不看广告','累计',w.total,'| 买得起最贵的稀有 / 史诗 / 传说（标价 '+DEAREST.map(d=>d.price).join(' / ')+'）是第',
      DEAREST.map(d=>w.afford[d.rarity]||'>7').join(' / '),'天');
    console.table(w.rows);
  }
  for(const kind of new Set(weeks.map(w=>w.kind))){
    const [a,b]=[false,true].map(ads=>weeks.find(w=>w.kind===kind&&w.ads===ads));
    const steady=w=>w.rows.slice(1).reduce((n,r)=>n+r.coins,0)/(w.rows.length-1);
    console.log(kind,'第 2–7 天日均：不看',Math.round(steady(a)),'看满',Math.round(steady(b)),'倍率',(steady(b)/steady(a)).toFixed(2),
      '| 按日均推传说（'+DEAREST[2].price+'）：不看约第',Math.ceil(DEAREST[2].price/steady(a)),'天，看满约第',Math.ceil(DEAREST[2].price/steady(b)),'天');
  }
  console.log('== 广告位（单次回报取上手打法 7 天里的平均；一分钟游泳 ≈ '+perMinute.toFixed(1)+' 金币）==');
  const w=weeks.find(x=>x.ads&&x.kind==='casual');
  console.table(D.PLACEMENTS.map(p=>{
    const n=w.count[p.id]||0,each=n?w.by[p.id]/n:0;
    return {id:p.id,type:p.type,daily:p.daily,cooldown:p.cooldown,reward:JSON.stringify(p.reward),'看了几次/7天':n,'单次金币':Math.round(each),'≈游几分钟':each?+(each/perMinute).toFixed(1):''};
  }));
  for(const r of rows)if(!r.ads)console.log(r.kind,'速度/划频档位逐次入馆',r.steps.join('  '),process.argv.includes('--detail')?JSON.stringify(r.reached):'');
  console.log('成就总档数',A.TOTAL_TIERS,'全部领完的金币',A.ACHIEVEMENTS.reduce((n,a)=>n+a.tiers.reduce((m,t)=>m+t.reward.coins,0),0));
})();
