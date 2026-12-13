'use strict';
// Data-driven achievements. Each points at one stat key read through ctx.read(key),
// has ascending goals (descending for `order:'min'`), and pays per tier on claim.
const {VENUES}=require('../venues.js');
const {obj,int}=require('./profile.js');
const PAY=[10,20,30,40,60,80,100,130,160,200,250,300,360,420,500];
const EPS=1e-7;
const defs=[];
function def(id,name,desc,group,stat,unit,goals,o={}){
  const weight=o.weight||1;
  defs.push({id,name,desc,group,stat,unit,order:o.order||'max',hidden:!!o.hidden,
    tiers:goals.map((goal,i)=>{
      const coins=Math.round(PAY[Math.min(i+(o.shift||0),PAY.length-1)]*weight/5)*5;
      const reward={coins,xp:coins};
      if(o.items&&o.items[i])reward.item=o.items[i];
      return {goal,reward};
    })});
}
// Venue-themed names: [metres, turns or laps, fastest length, water moment], then fastest-length
// goals in seconds, set from simulated swimmers (check.cjs holds them to it). Unhurried taps reach
// the first two, quick taps or steady pulls the third, strong cruise pulls the fourth. The fifth
// is out of reach of mashing and needs the boost tempo held in rhythm, and the last a sprint
// spent well: it sits about 2% above a simulated swimmer who sprints evenly and eases off in time.
// The lake's laps after the first start at speed, so its goals are set from those.
const THEMES={
  sunset:['碎金拾浪','落日折返','追日','拾光者',[26,22,18.5,15,13.4,12.8,12.2]],
  rain:['檐雨听涟','庭中回身','疾雨穿庭','檐下客',[16,13.5,12,9.8,8.85,8.5,8.3]],
  baths:['穹下星游','拱下翻滚','流星过穹','穹顶观星',[36,30,25,20.4,18,17.1,16.65]],
  station:['舷窗夜航','深站蹬壁','深流疾行','深海回声',[52,44,35,28.4,25,23.7,23.4]],
  aurora:['极光巡湖','绕岛环光','极光一瞬','极昼守望',[100,85,67,53.5,47,44.6,43.6]],
  canyon:['霞谷温汤','赤壁回旋','霞光掠谷','流霞知音',[42,35,28.5,23,20.4,19.3,18.9]]
};
// Distance and venues.
def('distance','逐浪千里','累计游泳里程','distance','all.meters','m',
  [25,100,250,500,1000,2000,3500,5000,7500,10000,15000,20000,30000,42195,60000],{items:{9:'lighthouse'}});
for(const v of VENUES){
  const [meters,turns,fast,note,times]=THEMES[v.id];
  def('meters_'+v.id,meters,'在'+v.name+'累计游泳里程','venue','all.meters:'+v.id,'m',[50,150,400,800,1500,3000,5000,8000]);
  if(v.loop)def('laps_'+v.id,turns,'在'+v.name+'环岛游完的圈数','lengths','all.laps:'+v.id,'圈',[1,3,10,25,50,100],{weight:1.5});
  else{
    const k=25/v.length;
    def('turns_'+v.id,turns,'在'+v.name+'蹬壁折返的次数','lengths','all.turns:'+v.id,'次',
      [1,10,40,100,250,500].map((n,i)=>i?Math.max(i+1,Math.round(n*k/5)*5||n):1));
  }
  def('fastest_'+v.id,fast,v.name+'最快单'+(v.loop?'圈':'趟')+'用时','speed','all.fastest:'+v.id,'s',
    times,{order:'min',weight:1.5});
  def('notes_'+v.id,note,'在'+v.name+'触发「'+v.note+'」的次数','explore','all.notes:'+v.id,'次',[1,5,15,40,100]);
}
def('session_lengths','往返不息','单次入馆完成的趟数','lengths','all.sessionLengths','趟',[2,4,8,16,30,50]);
// Speed and rhythm. Cruise strokes top out at 2.24 m/s and about 100 strokes a minute. Beyond
// that the speed goals need the boost tempo in rhythm (2.5), a sprint (2.8), a full sprint with
// strong pulls (3) and one at close to the fastest even beat (3.2); the rate goals count only
// unrushed beats, and the last two need a sprint tempo held for four strokes.
def('speed','破水而出','最高瞬时速度','speed','all.speed','m/s',[1,1.4,1.8,2.2,2.5,2.8,3,3.2],{weight:1.5});
def('cadence','双桨如飞','最高划频（连续交替划水）','speed','all.cadence','划/分',[40,60,80,100,120,135,148,156],{weight:1.5});
def('chain','左右开弓','最长左右交替连划','endurance','all.chain','划',[8,16,32,64,128,256,512]);
def('streak','一气呵成','最长连续游泳时间','endurance','all.streak','s',[30,90,180,360,600,1200,1800]);
def('session_meters','长泳不歇','单次入馆游泳里程','endurance','all.sessionMeters','m',[50,150,300,500,800,1500,2500]);
def('seconds','水中时光','累计游泳时间','endurance','all.seconds','s',[60,300,900,1800,3600,7200,14400,28800,57600]);
def('strokes','千臂划水','累计划水次数','endurance','all.strokes','划',[50,300,1000,3000,8000,20000,50000]);
def('breaths','吐纳之间','累计换气次数','endurance','all.breaths','次',[10,60,200,800,2000,5000,12000]);
// Exploration.
def('venues','巡游六境','游过的场馆','explore','meta.venues','馆',[1,2,3,4,5,6]);
def('notes','水光收藏','发现的水景','explore','meta.notes','景',[1,2,3,4,5,6],{weight:1.5});
// Collection. Goals track items that can be worn today.
def('owned','腕间藏家','拥有的腕饰件数','collect','shop.owned','件',[2,3,4,5,6]);
def('rare','珍藏一抹霞','拥有稀有及以上腕饰','collect','shop.rare','件',[1,2],{weight:2});
def('band_set','六环俱全','集齐全部可佩戴手环','collect','shop.band','件',[6],{weight:3,shift:4});
// Club life.
def('signin_total','晨泳打卡','累计签到天数','club','signin.total','天',[1,3,7,14,30,60,100,180,365]);
def('signin_streak','风雨无阻','最长连续签到','club','signin.best','天',[2,3,7,14,30,60]);
def('daily_tasks','泳社日课','完成的每日任务','club','all.dailyTasks','条',[1,4,12,28,60,120,240,400]);
def('level','泳社之星','泳社等级','club','level','级',[2,5,10,15,20,25,30],{items:{6:'aurora_compass'}});
// Secrets show as ？？？ until reached.
def('rain_float','听雨入定','在听雨庭檐下静浮满 60 秒','secret','all.float:rain','s',[60],{hidden:true,weight:4,shift:3});
def('kilometre','千米一游','单次入馆游满 1000 米','secret','all.sessionMeters','m',[1000],{hidden:true,weight:4,shift:3});
def('night','星夜独泳','凌晨 0–5 点游满 50 米','secret','all.nightMeters','m',[50],{hidden:true,weight:4,shift:3});
// Turns reset the chain, so long chains only happen on the lake.
def('aurora_chain','环湖百划','在极光环湖一口气交替连划 100 次','secret','all.chain:aurora','划',[100],{hidden:true,weight:4,shift:3});
const ACHIEVEMENTS=defs;
const BY_STAT={};
for(const a of defs)(BY_STAT[a.stat]||(BY_STAT[a.stat]=[])).push(a);
const BY_ID_A=Object.fromEntries(defs.map(a=>[a.id,a]));
// Tiers reached by `value`. Unset `min` stats reach nothing.
function tierOf(a,value){
  let n=0;
  for(const t of a.tiers){
    const ok=a.order==='min'?Number.isFinite(value)&&value>0&&value<=t.goal+EPS:value+EPS>=t.goal;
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
    const out=[],list=keys?keys.flatMap(k=>BY_STAT[k]||[]):defs;
    for(const a of list){
      const r=state[a.id],from=r?r.reached:0,to=tierOf(a,ctx.read(a.stat));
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
  function list(){
    return defs.map(a=>{
      const r=state[a.id]||{reached:0,claimed:0},secret=a.hidden&&!r.reached,v=ctx.read(a.stat);
      const next=a.tiers[Math.min(r.reached,a.tiers.length-1)];
      return {id:a.id,group:a.group,name:secret?'？？？':a.name,desc:secret?'？？？':a.desc,unit:a.unit,order:a.order,
        hidden:a.hidden,secret,tier:r.reached,claimed:r.claimed,tiers:a.tiers.length,
        value:Number.isFinite(v)?v:null,goal:next.goal,goals:a.tiers.map(t=>t.goal),
        claimable:r.reached-r.claimed,done:r.reached===a.tiers.length,
        pending:a.tiers.slice(r.claimed,r.reached).map(t=>({...t.reward})),
        reward:r.reached<a.tiers.length?{...next.reward}:null};
    });
  }
  return {refresh,claim,list,pending,
    claimable:()=>defs.reduce((n,a)=>n+pending(a.id),0),
    ids:()=>defs.filter(a=>pending(a.id)>0).map(a=>a.id)};
}
const TOTAL_TIERS=defs.reduce((n,a)=>n+a.tiers.length,0);
module.exports={createAchievements,normalize,tierOf,ACHIEVEMENTS,BY_STAT,BY_ID:BY_ID_A,TOTAL_TIERS};
