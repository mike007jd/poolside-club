#!/usr/bin/env node
// 经济与成就节奏的模拟：用真实的玩法（src/game-core.js）和运营层（src/meta），让几种水平的「玩家」从新存档开始游。
//   node tools/economy.cjs            打印「新号前 30 分钟」各水平的金币 / 经验 / 等级 / 成就档数（不看广告、看广告两列）
//   node tools/economy.cjs --first    只打印各种新手第一趟（落日湾 25 米）弹出的成就
// check.cjs 的 testEconomy 用同一套函数钉住新手第一趟的成就数与金币上限、三十分钟的等级与金币上限。
// 输入都带种子，同一份代码两次运行结果相同。
'use strict';
const {createGame}=require('../src/game-core.js');
const {createClub}=require('../src/meta/index.js');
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
// 单馆预览里（六个馆都能进，不读写存档）让一种划法游 seconds 秒，返回保持住的速度和划频：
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
function fresh({ads=false,start=new Date(2026,0,5,12).getTime()}={}){
  let t=start,data=null;
  const host={now:()=>t,load:()=>data,save:v=>{data=v;}};
  if(ads)host.showAd=()=>true;
  const club=createClub(host),game=createGame(SOUND,club);
  // 水面波纹只给画面用，占模拟九成时间：这里不算。
  game.s.water.tick=()=>{};
  return {club,game,host,wait(sec){t+=sec*1000;},get now(){return t;}};
}
// 入馆游 seconds 秒（或游满 lengths 趟）再离馆。返回这段时间里达成的成就通知。
function swim(w,venue,plan,{seconds=Infinity,lengths=Infinity,hz=60}={}){
  const {club,game}=w,s=game.s,v=VENUES.find(x=>x.id===venue);
  game.show(v);
  if(!club.admit(venue))return null;
  game.dive();
  const mark=club.notices.length;
  let due=0,k=0,t=0;
  while(t<seconds&&s.lengths<lengths){
    if(t>=due-1e-9){
      const b=plan(s,k,t);
      if(!b.rest){
        const x=k++%2?.75:.25;
        game.input('down',x,.4,1);if(b.pull)game.input('move',x,.7,1);game.input('up',x,b.pull?.7:.4,1);
      }
      due+=Math.max(1/hz,b.gap);
    }
    game.tick(1/hz);w.wait(1/hz);t+=1/hz;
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

// 新号前 minutes 分钟：每次入馆游 stint 秒，离馆后把能领的都领了，在大厅停 lobby 秒再进下一趟。
// 泳券用完就停在大厅。馆选已解锁里最新的一个（新馆的首档成就和水景都在那里）。
function session(kind,{minutes=30,stint=300,lobby=45,ads=false,seed=1}={}){
  const w=fresh({ads}),{club}=w,r=rng(seed),plan=PLAYERS[kind](r);
  const steps=[],start=w.now,left=()=>minutes*60-(w.now-start)/1000;
  const from={coins:club.coins},log={visits:0,swum:0,mileage:0,level:0,tasks:0,signin:0,achievements:0,ads:0};
  const take=(key,f)=>{const before=club.coins;f();log[key]+=club.coins-before;};
  const claims=async()=>{
    if(ads){
      // 双倍留给最值钱的几项（每日次数在 ads.js）。
      const best=club.achievements().filter(a=>a.claimable).sort((a,b)=>b.due.coins-a.due.coins).slice(0,D.PLACEMENT.achievement_double.daily);
      for(const a of best){const before=club.coins;if((await club.watch('achievement_double',{id:a.id})).ok)log.achievements+=club.coins-before;}
    }
    take('achievements',()=>club.claimAchievements());
    take('tasks',()=>{
      const t=club.tasks();
      for(const kind of ['daily','weekly'])t[kind].forEach(x=>{if(x.done&&!x.claimed)club.claimTask(kind,x.slot);});
      for(const c of club.tasks().chests)if(c.open&&!c.claimed)club.claimChest(c.at);
    });
    take('level',()=>club.claimLevel());
    take('achievements',()=>club.claimAchievements());
  };
  return (async()=>{
    if(ads){const before=club.coins;await club.watch('signin_double');log.signin+=club.coins-before;}
    else take('signin',()=>club.signIn());
    while(left()>stint/3){
      const open=club.venues().filter(v=>v.entry==='ok');
      if(!open.length){
        if(ads&&(await club.watch('tickets')).ok)continue;
        break;
      }
      const v=open[open.length-1];
      const out=swim(w,v.id,plan,{seconds:Math.min(stint,left())});
      if(!out)break;
      log.visits++;log.swum+=out.seconds;log.mileage+=out.settlement.coins;
      const tier=id=>club.achievements().find(a=>a.id===id).tier;
      steps.push(v.id+' '+tier('speed')+'/'+tier('cadence'));
      if(ads){
        const before=club.coins;
        await club.watch('settle_double');await club.watch('free_chest');
        log.ads+=club.coins-before;
      }
      club.dismiss();
      await claims();
      w.wait(Math.min(lobby,Math.max(0,left())));
    }
    const l=club.level(),t=club.totals();
    return {kind,ads,visits:log.visits,minutesInWater:+(log.swum/60).toFixed(1),meters:Math.round(t.meters),
      coins:club.coins-from.coins,xp:l.xp,level:l.level,venues:club.venues().filter(v=>v.unlocked).length,
      from:{mileage:log.mileage,level:log.level,tasks:log.tasks,signin:log.signin,achievements:log.achievements,ads:log.ads},
      tiers:club.achievements().reduce((n,a)=>n+a.tier,0),
      // 每次入馆后「破水而出 / 双桨如飞」到了第几档。
      steps,reached:Object.fromEntries(club.achievements().filter(a=>a.tier).map(a=>[a.id,a.tier]))};
  })();
}
module.exports={PLAYERS,NOVICES,rng,pacer,trial,fresh,swim,firstLength,session,due};

if(require.main===module)(async()=>{
  if(process.argv.includes('--first')){
    for(const kind of NOVICES)for(const seed of [1,2,3])console.log(firstLength(kind,seed));
    return;
  }
  const rows=[];
  for(const ads of [false,true])for(const kind of ['slow','uneven','mashpull','casual','skilled','expert'])rows.push(await session(kind,{ads}));
  console.table(rows.map(({from,steps,reached,...r})=>({...r,...Object.fromEntries(Object.entries(from).map(([k,v])=>['￥'+k,v]))})));
  // 不看广告 / 看满广告：金币、经验、等级，以及看满广告多出来的金币占比。
  console.table(rows.filter(r=>!r.ads).map(r=>{
    const w=rows.find(x=>x.ads&&x.kind===r.kind);
    return {kind:r.kind,coins:r.coins,'coins+ads':w.coins,'+%':Math.round((w.coins/r.coins-1)*100),xp:r.xp,'xp+ads':w.xp,level:r.level,'level+ads':w.level};
  }));
  console.table(D.PLACEMENTS.map(p=>({id:p.id,type:p.type,daily:p.daily,cooldown:p.cooldown,reward:JSON.stringify(p.reward)})));
  for(const r of rows)if(!r.ads)console.log(r.kind,'速度/划频档位逐次入馆',r.steps.join('  '),process.argv.includes('--detail')?JSON.stringify(r.reached):'');
  console.log('成就总档数',A.TOTAL_TIERS,'全部领完的金币',A.ACHIEVEMENTS.reduce((n,a)=>n+a.tiers.reduce((m,t)=>m+t.reward.coins,0),0));
})();
