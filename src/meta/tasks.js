'use strict';
// Daily and weekly tasks drawn deterministically from the date, plus activity chests.
// Progress reads day/week stats; summed stats count from the value at assignment.
const {hash}=require('./calendar.js');
const {BY_ID:VENUE}=require('../venues.js');
const {obj,int,num}=require('./profile.js');
const DAILY_COUNT=4,WEEKLY_COUNT=3,ACTIVITY=25;
// id, name ({v} = venue name), stat, goal, coins, xp; `venue` tasks pick an unlocked venue.
// `unit` is what the goal is told in when it is not a plain count: the stat itself stays in seconds or metres.
// A day's four tasks and five chests come to about 95 coins and 140 xp, a week's three to about 240 coins and
// 400 xp: less than half an hour in the water pays in mileage (10 m a coin, 1 m a point). An ad doubles the coins of the
// weekly tasks and the last two chests (ads.js: claims of 20 coins or more).
// Long chains need a circuit without turns. Tasks with a fixed place only enter the draw once it opens.
const task=(id,name,stat,goal,coins,xp,o={})=>({id,name,stat,goal,reward:{coins,xp},...o});
const DAILY=[
  task('swim_300','今日游满 300 米','meters',300,5,15),
  task('swim_800','今日游满 800 米','meters',800,15,30),
  task('venue_meters','在{v}游满 150 米','meters',150,5,20,{venue:true}),
  task('venue_lengths','在{v}完成 4 趟','lengths',4,5,20,{venue:true}),
  task('lengths_10','今日完成 10 趟','lengths',10,5,20),
  task('turns_6','完成 6 次蹬壁转身','turns',6,5,15),
  task('chain_16','左右交替连划 16 次','chain',16,5,15),
  task('chain_40','左右交替连划 40 次','chain',40,15,30,{level:9}),
  task('breaths_40','今日换气 40 次','breaths',40,5,15),
  task('notes_2','触发 2 次水景','notes',2,5,20),
  task('venue_note','在{v}触发一次水景','notes',1,5,20,{venue:true}),
  task('time_5','今日游泳满 5 分钟','seconds',300,5,15,{unit:'min'}),
  task('streak_90','连续游 90 秒不停','streak',90,5,20,{unit:'s'}),
  task('strokes_200','今日划水 200 次','strokes',200,5,15),
  task('visits_2','今天入馆 2 次','visits',2,5,15),
  task('buy_1','在商店购买一件装扮','buys',1,5,10,{shop:true}),
  task('equip_1','更换一次腕饰或美甲','equips',1,5,10),
  task('swim_meet','完成一场泳赛','finishes',1,5,15),
  task('light_3','在追光赛中累计命中 3 次','hits',3,10,20),
  task('glide_3','蛙泳完美蹬腿 3 次','glides',3,10,15),
  task('perfect_wall','完美蹬壁 1 次','kicks',1,5,15),
  task('garden_rest','在听雨庭中央静浮 6 秒','float',6,5,15,{place:'rain',unit:'s'}),
  task('island_pair','在鲸歌岛一圈遇见两种动物','sightings',2,10,20,{place:'reef'}),
  task('swift_10','保持 1.8 m/s 以上一口气游 10 米','swift0',10,10,25),
  task('session_200','单次入馆游满 200 米','sessionMeters',200,5,20)
];
const WEEKLY=[
  task('w_meters','本周游满 5000 米','meters',5000,100,160),
  task('w_lengths','本周完成 120 趟','lengths',120,80,140),
  task('w_notes','本周触发 15 次水景','notes',15,70,120),
  task('w_visits','本周入馆 12 次','visits',12,60,100),
  task('w_tasks','本周完成 16 条每日任务','dailyTasks',16,100,160),
  task('w_time','本周累计游泳 60 分钟','seconds',3600,100,160,{unit:'min'}),
  task('w_chain','本周连划达到 64 次','chain',64,70,120,{level:9}),
  task('w_compete','本周完成 6 场泳赛','finishes',6,85,140),
  task('w_light','本周追光累计命中 20 次','hits',20,85,140),
  task('w_glide','蛙泳完美蹬腿 24 次','glides',24,80,140),
  task('w_strokes','本周划水 3000 次','strokes',3000,70,120)
];
const POOLS={daily:DAILY,weekly:WEEKLY};
const BY_ID={
  daily:Object.fromEntries(DAILY.map(d=>[d.id,d])),
  weekly:Object.fromEntries(WEEKLY.map(d=>[d.id,d]))
};
const CHESTS=[
  {at:20,reward:{coins:5}},
  {at:40,reward:{coins:5,xp:10}},
  {at:60,reward:{coins:10,tickets:1}},
  {at:80,reward:{coins:20,xp:20}},
  {at:100,reward:{coins:30,xp:30}}
];
// Full-activity chest openings that also carry a chest-only item.
const CHEST_ITEMS={3:'lantern_cord',7:'reef_chrono'};
const SUMMED=new Set(['meters','lengths','turns','breaths','notes','seconds','strokes','visits','buys','equips','dailyTasks','kicks','glides','hits','finishes']);
function normalize(raw){
  const o=obj(raw);
  const slot=(s,byId)=>{
    const t=obj(s),def=Object.prototype.hasOwnProperty.call(byId,t.id)?byId[t.id]:null;
    if(!def||(def.venue&&!VENUE[t.venue]))return null;
    const done=!!t.done;
    return {id:t.id,venue:def.venue?t.venue:def.place||null,base:num(t.base),done,claimed:done&&!!t.claimed};
  };
  const list=(a,byId)=>Array.isArray(a)?a.map(s=>slot(s,byId)).filter(Boolean):[];
  const chests={};
  for(const c of CHESTS)if(obj(o.chests)[c.at])chests[c.at]=1;
  return {day:Number.isSafeInteger(o.day)&&Math.abs(o.day)<1e8?o.day:null,
    daily:list(o.daily,BY_ID.daily),weekly:list(o.weekly,BY_ID.weekly),swaps:int(o.swaps),
    activity:int(o.activity),chests,full:int(o.full)};
}
// ctx: read(scopedKey), unlocked() -> venue ids, shopOpen() -> bool, level() -> club level.
function createTasks(state,ctx){
  const scope=kind=>kind==='daily'?'day':'week';
  const key=(kind,def,venue)=>scope(kind)+'.'+def.stat+(venue?':'+venue:'');
  const defOf=(kind,id)=>BY_ID[kind][id];
  function progress(kind,t){
    const def=defOf(kind,t.id),v=ctx.read(key(kind,def,t.venue))||0;
    return SUMMED.has(def.stat)?Math.max(0,v-t.base):v;
  }
  function assign(kind,def,seed){
    const unlocked=ctx.unlocked();
    const venue=def.venue?unlocked[hash(seed,def.id,'venue')%unlocked.length]:def.place||null;
    const t={id:def.id,venue,base:0,done:false,claimed:false};
    // Whole-unit baseline keeps target crossings aligned with stats.js integer change detection.
    if(SUMMED.has(def.stat))t.base=Math.floor((ctx.read(key(kind,def,venue))||0)+1e-7);
    return t;
  }
  // Candidates in seeded order, skipping ineligible tasks and repeated stats.
  function order(kind,seed){
    return POOLS[kind].filter(d=>(!d.place||ctx.unlocked().includes(d.place))&&(!d.shop||ctx.shopOpen())&&(!d.level||ctx.level()>=d.level))
      .map(d=>({d,h:hash(seed,d.id)})).sort((a,b)=>a.h-b.h||(a.d.id<b.d.id?-1:1)).map(x=>x.d);
  }
  function draw(kind,period,count){
    const seed=kind+period,out=[],stats=new Set();
    for(const d of order(kind,seed)){
      if(out.length>=count)break;
      if(stats.has(d.stat))continue;
      stats.add(d.stat);out.push(assign(kind,d,seed));
    }
    return out;
  }
  function rollDay(day){
    state.day=day;state.daily=draw('daily',day,DAILY_COUNT);
    state.swaps=0;state.activity=0;state.chests={};
  }
  function rollWeek(week){state.weekly=draw('weekly',week,WEEKLY_COUNT);}
  function swapCandidate(slot,day){
    const old=state.daily[slot],d=day??state.day;
    if(!old||old.done||d==null)return null;
    const taken=new Set(state.daily.map(t=>defOf('daily',t.id).stat));
    taken.delete(defOf('daily',old.id).stat);
    const seed='swap'+d+'/'+state.swaps;
    for(const def of order('daily',seed)){
      if(def.id===old.id||taken.has(def.stat))continue;
      const t=assign('daily',def,seed);
      if(progress('daily',t)+1e-7>=def.goal)continue;
      return t;
    }
    return null;
  }
  const canSwap=(slot,day)=>!!swapCandidate(slot,day);
  // Replace one unfinished daily task with a fresh one. Deterministic per day and swap count.
  function swap(slot,day){
    const t=swapCandidate(slot,day);
    if(!t)return false;
    state.daily[slot]=t;state.swaps++;return true;
  }
  // Mark finished tasks. Returns [{kind,slot,id}] newly done.
  function refresh(){
    const out=[];
    for(const kind of ['daily','weekly'])state[kind].forEach((t,slot)=>{
      if(!t.done&&progress(kind,t)+1e-7>=defOf(kind,t.id).goal){t.done=true;out.push({kind,slot,id:t.id});}
    });
    return out;
  }
  // Returns {reward,chests:[thresholds newly opened]} or null.
  function claim(kind,slot){
    const t=(state[kind]||[])[slot];
    if(!t||!t.done||t.claimed)return null;
    t.claimed=true;
    const before=state.activity;
    if(kind==='daily')state.activity=Math.min(100,state.activity+ACTIVITY);
    return {reward:{...defOf(kind,t.id).reward},activity:state.activity-before,chests:CHESTS.filter(c=>before<c.at&&state.activity>=c.at).map(c=>c.at)};
  }
  function claimChest(at){
    const c=CHESTS.find(c=>c.at===at);
    if(!c||state.activity<at||state.chests[at])return null;
    state.chests[at]=1;
    const reward={...c.reward};
    if(at===100){state.full++;if(CHEST_ITEMS[state.full])reward.item=CHEST_ITEMS[state.full];}
    return reward;
  }
  function view(kind){
    return state[kind].map((t,slot)=>{
      const def=defOf(kind,t.id),v=VENUE[t.venue];
      return {slot,kind,id:t.id,name:def.name.replace('{v}',v?v.name:''),venue:t.venue,stat:def.stat,unit:def.unit||'',
        goal:def.goal,progress:Math.min(def.goal,progress(kind,t)),done:t.done,claimed:t.claimed,
        reward:{...def.reward,...(kind==='daily'?{activity:ACTIVITY}:{})}};
    });
  }
  const openChests=()=>CHESTS.filter(c=>state.activity>=c.at&&!state.chests[c.at]).length;
  return {rollDay,rollWeek,canSwap,swap,refresh,claim,claimChest,
    list:()=>({daily:view('daily'),weekly:view('weekly'),activity:state.activity,swaps:state.swaps,
      chests:CHESTS.map(c=>{
        const claimed=!!state.chests[c.at],reward={...c.reward};
        if(c.at===100&&!claimed&&CHEST_ITEMS[state.full+1])reward.item=CHEST_ITEMS[state.full+1];
        return {at:c.at,open:state.activity>=c.at,claimed,reward};
      })}),
    claimable:()=>['daily','weekly'].reduce((n,k)=>n+state[k].filter(t=>t.done&&!t.claimed).length,0),
    openChests};
}
module.exports={createTasks,normalize,DAILY,WEEKLY,CHESTS,CHEST_ITEMS,ACTIVITY};
