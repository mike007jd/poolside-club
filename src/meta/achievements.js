'use strict';
// Data-driven achievements. Each points at one stat key read through ctx.read(key),
// has ascending goals (descending for `order:'min'`), and pays per tier on claim.
// A goal written {goal,stat,desc} reads a stat of its own: the kept-up speed and stroke rate ladders
// raise the pace as well as the distance.
//
// They are long goals, not a welcome gift (tools/economy.cjs plays new accounts against these tables):
// - A first length shows three banners at most. Only a venue's water moment, its first timed length
//   and one kept-up pace can come that early; every counter starts beyond the first length.
// - Speed and stroke rate are what was kept up (`swift`, `brisk` in stats.js), never a peak.
// - A tier pays in the order of a few lengths of mileage coins (10 m a coin), and half an hour of a new
//   account reaches about thirty tiers.
const {VENUES}=require('../venues.js');
const {obj,int}=require('./profile.js');
const {SWIFT,BRISK,LENGTH_TIMES,QUICK}=require('./stats.js');
// Coins and experience per tier: the experience keeps the levels moving, the coins leave room for the ads
// (an ad doubles the coins of a claim).
const PAY=[5,5,5,5,10,10,15,20,30,40,50,60,80,100,150],XP=[5,5,5,10,10,15,20,30,40,60,80,100,150,200,300];
const EPS=1e-7;
const defs=[];
function def(id,name,desc,group,stat,unit,goals,o={}){
  const weight=o.weight||1;
  defs.push({id,name,desc,group,stat,unit,order:o.order||'max',hidden:!!o.hidden,
    tiers:goals.map((g,i)=>{
      const step=typeof g==='number'?{goal:g}:g;
      const at=Math.min(i+(o.shift||0),PAY.length-1),coins=Math.round(PAY[at]*weight/5)*5;
      const reward={coins,xp:Math.round(XP[at]*weight/5)*5};
      if(o.items&&o.items[i])reward.item=o.items[i];
      return {goal:step.goal,stat:step.stat||stat,desc:step.desc||desc,order:step.order||o.order||'max',unit:step.unit||unit,reward};
    })});
}
// Venue-themed names: [metres, turns or laps, fastest length, water moment].
const THEMES={
  sunset:['碎金拾浪','落日折返','追日','拾光者'],
  rain:['檐雨听涟','庭中回身','疾雨穿庭','檐下客'],
  baths:['穹下星游','拱下翻滚','流星过穹','穹顶观星'],
  station:['舷窗夜航','深站蹬壁','深流疾行','深海回声'],
  aurora:['极光巡湖','绕岛环光','极光一瞬','极昼守望'],
  canyon:['霞谷温汤','赤壁回旋','霞光掠谷','流霞知音'],
  reef:['海风来信','浅湾回游','逐潮而去','深蓝之歌']
};
// The fastest length (times in stats.js): a time is first swum once and then swum often. Two times for a
// first length; then 1000 m of lengths inside the third time, which is more than a first visit holds; the
// fourth time once and for 1000 m; the last once and, for the top, for 250 m of lengths.
function lengthGoals(v){
  const times=LENGTH_TIMES[v.id],word=v.loop?'圈':'趟',n=Math.max(5,Math.round(1000/v.length/5)*5),top=Math.max(3,Math.round(250/v.length));
  const often=(i,goal)=>({goal,stat:'all.quick'+i+':'+v.id,order:'max',unit:word,
    desc:'在'+v.name+'用时不超过 '+times[QUICK[i]]+' 秒的'+word+'数'});
  return [times[0],times[1],often(0,n),times[3],often(1,n),times[4],often(2,top)];
}
// Distance and venues.
def('distance','逐浪千里','累计游泳里程','distance','all.meters','m',
  [100,500,1500,3000,5000,7500,10000,15000,20000,30000,42195,60000,80000,100000],{items:{6:'lighthouse'}});
for(const v of VENUES){
  const [meters,turns,fast,note]=THEMES[v.id];
  def('meters_'+v.id,meters,'在'+v.name+'累计游泳里程','venue','all.meters:'+v.id,'m',[200,600,1500,3000,5000,8000,12000]);
  if(v.loop)def('laps_'+v.id,turns,'在'+v.name+'环岛游完的圈数','lengths','all.laps:'+v.id,'圈',[2,5,10,25,50,100],{weight:1.5});
  else{
    // The same metres in every pool: 125, 500, 1500, 3750, 7500 and 12500 m of lengths.
    const k=25/v.length;
    def('turns_'+v.id,turns,'在'+v.name+'蹬壁折返的次数','lengths','all.turns:'+v.id,'次',
      [5,20,60,150,300,500].map(n=>Math.max(3,Math.round(n*k/5)*5)));
  }
  def('fastest_'+v.id,fast,v.name+'最快单'+(v.loop?'圈':'趟')+'用时','speed','all.fastest:'+v.id,'s',lengthGoals(v),{order:'min'});
  def('notes_'+v.id,note,'在'+v.name+'触发「'+v.note+'」的次数','explore','all.notes:'+v.id,'次',[1,10,30,80,200]);
}
def('reef_guide','逐浪寻踪','在鲸歌岛的同一圈遇见不同的海洋生物','explore','all.sightings:reef','种',[4,5,6],{weight:2});
def('session_lengths','往返不息','单次入馆完成的趟数','lengths','all.sessionLengths','趟',[8,16,30,50,80,120]);
// Speed and rhythm, as kept up: metres swum in one go at a pace or above, strokes in one even run at
// a rate or above (stats.js). Cruise pulls keep 1.8 m/s, so the first speed goal is there for the
// asking; quick steady taps make the first rate goal. 2.15 m/s and 112 a minute need the boost tempo in
// rhythm. 2.4 m/s and 124 a minute are a sprint, which is stamina: easing the tempo to just inside
// the sprint stretches a full tank to 38 m and 32 strokes. Speed is also a matter of room: a length of
// the 25 m pool has 20 m of it for the 18 m goal, the 40 and 50 m ones 34 to 36 m for the 33 m goal, and
// the last, at 94% of the tank, takes the lake. The last rate goal is 94% of the tank too (check.cjs
// holds all of this to simulated swimmers).
// Being able to is one goal, having done it for long the next: each pace is first held once in one go
// and then added up over many lengths (`fleet`, `pulse`), so even a swimmer who arrives with the rhythm
// climbs these over several visits, not in a first length.
const kept=(table,text,total,goals)=>goals.map(([i,goal,sum])=>({goal,stat:'all.'+(sum||text[0])+i,desc:(sum?total:text[1])(table[i])}));
def('speed','破水而出','保持高速游过的距离','speed','all.swift0','m',
  kept(SWIFT,['swift',v=>'保持 '+v+' m/s 以上一口气游过的最远距离'],v=>'保持 '+v+' m/s 以上累计游过的距离',
    [[0,15],[0,500,'fleet'],[1,12],[1,1000,'fleet'],[2,18],[2,1500,'fleet'],[2,33],[2,36]]));
def('cadence','双桨如飞','保持快频均匀交替划水的划数','speed','all.brisk0','划',
  kept(BRISK,['brisk',v=>'每分钟 '+v+' 划以上均匀交替连划的最多划数'],v=>'每分钟 '+v+' 划以上均匀交替累计划水的划数',
    [[0,12],[0,400,'pulse'],[1,16],[1,1000,'pulse'],[2,14],[2,1500,'pulse'],[2,26],[2,30]]));
// A turn resets the chain: 30 takes the 35 m pool, 45 the 50 m one, the rest the lake.
def('chain','左右开弓','最长左右交替连划','endurance','all.chain','划',[30,45,100,200,400,800]);
def('glides','一蹬一滑','蛙泳时，在双圈重合时松手完成完美蹬腿','endurance','all.glides','次',[8,30,100,300,600,1200],{shift:2});
def('streak','一气呵成','最长连续游泳时间','endurance','all.streak','s',[60,180,360,600,1200,1800,3600]);
def('session_meters','长泳不歇','单次入馆游泳里程','endurance','all.sessionMeters','m',[200,500,1000,1500,2500,4000]);
def('seconds','水中时光','累计游泳时间','endurance','all.seconds','s',[300,1800,3600,7200,14400,28800,57600,100000]);
def('strokes','千臂划水','累计划水次数','endurance','all.strokes','划',[500,2000,5000,10000,20000,50000,100000]);
def('breaths','吐纳之间','累计换气次数','endurance','all.breaths','次',[100,500,1500,4000,8000,15000]);
// Exploration.
def('venues','环游七境','游过的场馆','explore','meta.venues','馆',[2,3,4,5,6,7]);
def('notes','水光收藏','发现的水景','explore','meta.notes','景',[2,3,4,5,6,7],{weight:1.5});
// Collection. Goals track items that can be worn today.
def('owned','腕间藏家','拥有的腕饰件数','collect','shop.owned','件',[2,3,4,5,6]);
def('rare','珍藏一抹霞','拥有稀有及以上腕饰','collect','shop.rare','件',[1,2],{weight:2,shift:4});
def('band_set','六环收藏家','收藏六件不同的手环','collect','shop.band','件',[6],{weight:2,shift:8});
// Club life.
def('signin_total','晨泳打卡','累计签到天数','club','signin.total','天',[3,7,14,30,60,100,180,365]);
def('signin_streak','风雨无阻','最长连续签到','club','signin.best','天',[3,7,14,30,60]);
def('daily_tasks','泳社日课','完成的每日任务','club','all.dailyTasks','条',[4,12,28,60,120,240,400]);
def('level','泳社之星','泳社等级','club','level','级',[5,10,15,20,25,30],{shift:2,items:{5:'aurora_compass'}});
// Secrets show as ？？？ until reached.
def('rain_float','听雨入定','在听雨庭檐下静浮满 60 秒','secret','all.float:rain','s',[60],{hidden:true,weight:2,shift:5});
def('kilometre','千米一游','单次入馆游满 1000 米','secret','all.sessionMeters','m',[1000],{hidden:true,weight:2,shift:5});
def('night','星夜独泳','凌晨 0–5 点游满 50 米','secret','all.nightMeters','m',[50],{hidden:true,weight:2,shift:5});
// Turns reset the chain, so long chains only happen on the lake.
def('aurora_chain','环湖百划','在极光环湖一口气交替连划 100 次','secret','all.chain:aurora','划',[100],{hidden:true,weight:2,shift:5});
const ACHIEVEMENTS=defs;
const BY_STAT={};
for(const a of defs)for(const stat of new Set(a.tiers.map(t=>t.stat)))(BY_STAT[stat]||(BY_STAT[stat]=[])).push(a);
const BY_ID_A=Object.fromEntries(defs.map(a=>[a.id,a]));
// Tiers reached, reading each tier's stat through `read`. Unset `min` stats reach nothing.
function tierOf(a,read){
  let n=0;
  for(const t of a.tiers){
    const value=read(t.stat);
    const ok=t.order==='min'?Number.isFinite(value)&&value>0&&value<=t.goal+EPS:value+EPS>=t.goal;
    if(!ok)break;n++;
  }
  return n;
}
function normalize(raw){
  const o=obj(raw),out={};
  for(const a of defs){
    const s=obj(o[a.id]),reached=Math.min(a.tiers.length,int(s.reached)),claimed=Math.min(reached,int(s.claimed));
    if(reached)out[a.id]={reached,claimed};
  }
  return out;
}
function createAchievements(state,ctx){
  const rec=id=>state[id]||(state[id]={reached:0,claimed:0});
  // Re-evaluate the given stat keys (or all). Returns [{id,from,to}] for new tiers.
  function refresh(keys){
    let list=defs;
    if(keys){
      list=new Set();
      for(const k of keys){
        const hit=BY_STAT[k];
        if(hit)for(const a of hit)list.add(a);
      }
    }
    const out=[];
    for(const a of list){
      const r=state[a.id],from=r?r.reached:0,to=tierOf(a,ctx.read);
      if(to>from){rec(a.id).reached=to;out.push({id:a.id,from,to});}
    }
    return out;
  }
  // Claim every reached tier of one achievement. Returns {id,from,to,rewards} or null.
  function claim(id){
    const a=BY_ID_A[id],r=state[id];
    if(!a||!r||r.claimed>=r.reached)return null;
    const from=r.claimed;r.claimed=r.reached;
    return {id,from,to:r.reached,rewards:a.tiers.slice(from,r.reached).map(t=>t.reward)};
  }
  const pending=id=>{const r=state[id];return r?r.reached-r.claimed:0;};
  function pendingRewards(arg){
    const out=[];
    const list=arg?.all?defs:BY_ID_A[arg?.id]?[BY_ID_A[arg.id]]:[];
    for(const a of list){
      const r=state[a.id];
      if(r&&r.claimed<r.reached)for(let i=r.claimed;i<r.reached;i++)out.push(a.tiers[i].reward);
    }
    return out;
  }
  function list(){
    return defs.map(a=>{
      const r=state[a.id]||{reached:0,claimed:0},secret=a.hidden&&!r.reached;
      const next=a.tiers[Math.min(r.reached,a.tiers.length-1)],v=ctx.read(next.stat);
      // `desc`, `value`, `goal`, `unit` and `order` are the next tier's; `descs` and `goals` list every tier's.
      return {id:a.id,group:a.group,name:secret?'？？？':a.name,desc:secret?'？？？':next.desc,unit:next.unit,order:next.order,
        descs:a.tiers.map(t=>secret?'？？？':t.desc),orders:a.tiers.map(t=>t.order),units:a.tiers.map(t=>t.unit),
        hidden:a.hidden,secret,tier:r.reached,claimed:r.claimed,tiers:a.tiers.length,
        value:Number.isFinite(v)?v:null,goal:next.goal,goals:a.tiers.map(t=>t.goal),
        claimable:r.reached-r.claimed,done:r.reached===a.tiers.length,
        pending:a.tiers.slice(r.claimed,r.reached).map(t=>({...t.reward})),
        reward:r.reached<a.tiers.length?{...next.reward}:null};
    });
  }
  return {refresh,claim,pendingRewards,list,ids:()=>defs.filter(a=>pending(a.id)>0).map(a=>a.id)};
}
const TOTAL_TIERS=defs.reduce((n,a)=>n+a.tiers.length,0);
module.exports={createAchievements,normalize,ACHIEVEMENTS,BY_ID:BY_ID_A,TOTAL_TIERS};
