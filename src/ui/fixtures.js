// Only the standalone preview imports these examples. Source prices, unlocks,
// rewards and competition rules from the real view models.
import {createClub} from '../meta/index.js';
import {VERSION} from '../meta/profile.js';
import {dayOf} from '../meta/calendar.js';
import * as M from '../app/model.js';
import * as Cup from '../app/competition.js';
import {course,medalTarget} from '../race.js';
import * as House from '../app/clubhouse.js';
import {operations} from '../app/business.js';
import {expeditions} from '../app/voyages.js';
import {guidePage,speciesCard} from '../app/nature.js';
import {FAUNA} from '../reef-route.js';
import {logPage,souvenir} from '../app/logbook.js';
import {letterPanel} from '../app/letters.js';
import {LETTERS} from '../meta/letters.js';

const now=Date.UTC(2026,10,20,5),day=dayOf(now);
const thumb=id=>'venues/thumbs/'+id+'.webp';
const photo=c=>'venues/card_'+c.id+'.webp';
const mock=createClub({now:()=>now,random:()=>.42,showAd:()=>false,load:()=>({
  v:VERSION,hand:'female',day,tickets:3,coins:1280,level:{xp:2100,claimed:4},
  stats:{all:{meters:4312,visits:12,'sessionMeters:sunset':1250,'sessionMeters:rain':480},day:{meters:512,visits:3}},
  shop:{owned:{coral_cord:1,jade_ring:1,nail_tea:1},equipped:{band:'coral_cord',nail:'nail_nude'}},
  competition:{stamps:2,records:{sprint:{score:28670,bestDay:day,runs:2,splits:Array.from({length:10},(_,i)=>2867*(i+1))},daily:{score:2360,bestDay:day,runs:3}}}
})});
export const lobby=M.lobby(mock,{now,thumb,player:{name:'阿澈'}});
export const {venues,player,wallet:walletData,topup:topupOn}=lobby;
mock.setWish('tide_tourbillon');
export const wish=mock.wish();
mock.setWish('');
export const wardrobe=M.wardrobe(mock,{selected:'aurora_trail'});
export const gear=wardrobe.items;
const gearById=id=>gear.find(g=>g.id===id);

// ——— 2. 泳中 HUD ———
export const hud={
  venue:{id:'sunset',name:'落日湾',length:25,loop:false},
  distance:128,                 // 本次累计里程 m
  lap:{index:6,value:3,length:25},   // 第几趟、这一趟游了多少
  coins:26,                     // 本次已得金币
  combo:12,                     // 连划数，<3 不显示
  // 速度：value 当前速度，max 表盘上限，best 本次最高，spm 划频（次/分），zone 'glide' | 'cruise' | 'sprint'
  speed:{value:1.8,max:3.3,best:2.4,spm:46,zone:'cruise'},
  // 挡位 0 滑行 1 巡航 2 加速 3 冲刺；gearName 是挡位的叫法（岔气时是「岔气」）；stamina 冲刺体力 0–1；rhythm 节奏 0–1；winded 岔气中
  pace:{gear:1,gearName:'巡航',stamina:1,winded:false,rhythm:.5},
  task:{name:'每日 · 游满 200 m',value:128,goal:200},
  hint:'',                      // 操作提示（顶部速度表下方），空则不显示
  // 即时反馈（界面只负责样式，何时弹、排不排队由驱动层决定）。正中的一行话同一时刻只留一条
  feedback:[
    {kind:'achievement',name:'左右开弓 Ⅲ',text:'连划 32 次',reward:{kind:'coin',amount:10}},
    {kind:'coin',amount:1},
    {kind:'combo',text:'节奏完美'},
    {kind:'record',text:'本馆新纪录'}
  ]
};

// ——— 3. 离馆结算 ———
export const result={
  venue:{id:'sunset',name:'落日湾',thumb:'venues/thumbs/sunset.webp'},
  distance:1312,laps:52,topSpeed:2.4,seconds:1148,
  records:{distance:true,topSpeed:false},   // 哪几项破了个人纪录
  previousBest:1250,
  coins:262,xp:180,
  level:{level:12,from:12,xp:520,xpNext:4050,start:340},
  sponsor:65,boostCoins:20,letter:'beam',goal:mock.logbook().today
};

// ——— 5. 成就 ———
// 每行是一个成就「当前这一档」的快照。tier 当前档（从 1 起），tiers 总档数。
// state: 'claim' 可领取 | 'doing' 进行中 | 'done' 全部完成；hidden 的在达成前只显示问号。
const ACH=[
  ['first','swim','初次入水','完成第一趟','drop',[1],'趟',1],
  ['total','swim','逐浪','累计游程','dist',[25,100,500,1500,5000,15000],'m',1312],
  ['seconds','swim','水中时光','累计游泳时长','time',[1,5,15,30,60,180],'分钟',31],
  ['longest','swim','一气呵成','单次不停歇时长','time',[30,90,180,360,600,1200],'秒',195],
  ['single','swim','长距离会员','单次入馆游程','dist',[50,150,400,800,1500,3000],'m',1312],
  ['days','swim','风雨无阻','累计入馆天数','checkin',[1,3,7,14,30,100],'天',9],
  ['streak','swim','连续打卡','连续入馆天数','flame',[2,3,5,7,14,30],'天',4],
  ['chain','skill','左右开弓','最佳交替连划','stroke',[8,16,32,64,128,256],'划',32],
  ['turns','skill','破浪折返','蹬壁转身','laps',[1,5,12,30,60,150],'次',52],
  ['speed','skill','追风','最高速度','speed',[1,1.5,2,2.4,2.8,3.2],'m/s',2.4],
  ['fastest_sunset','skill','追日','落日湾最快单趟用时','speed',[26,22,19,17,15,13.5,12],'s',19.4,'min'],
  ['fastest_rain','skill','疾雨穿庭','听雨庭最快单趟用时','speed',[16,13.5,12,11,10,9.2,8.6],'s',null,'min'],
  ['fastest_baths','skill','流星过穹','蓝穹浴场最快单趟用时','speed',[36,31,27,24,22,20.5,19],'s',38.2,'min'],
  ['glide','skill','借力滑行','单次蹬壁滑行距离','drop',[3,5,7,9,11,13],'m',7.5],
  ['perfect','skill','节拍大师','完美节奏划水','bolt',[10,50,200,500,1500,5000],'次',214],
  ['breath','skill','从容换气','一趟内标准换气','buoy',[3,5,8,12,16,20],'次',8],
  ['places','explore','巡游六境','游过的场馆','medal',[1,2,3,4,5,6],'馆',3],
  ['moments','explore','水光收藏','发现的水景','eye',[1,2,3,4,5,6],'景',2],
  ['laps','explore','越过星门','极光环湖圈数','laps',[1,2,4,8,16,32],'圈',0],
  ['sunset','explore','追日的人','落日湾累计游程','dist',[100,500,1500,4000,8000,20000],'m',2140],
  ['rain','explore','檐下常客','听雨庭累计游程','dist',[100,500,1500,4000,8000,20000],'m',480],
  ['baths','explore','穹顶之下','蓝穹浴场累计游程','dist',[100,500,1500,4000,8000,20000],'m',0],
  ['styles','collect','腕间藏家','拥有的腕饰','band',[1,2,3,5,8,12],'件',4],
  ['watches','collect','守时','拥有的手表','watch',[1,2,3,4,5,6],'块',1],
  ['coins','collect','小金库','累计获得金币','coin',[100,500,2000,5000,20000,50000],'枚',3460],
  ['chests','collect','开箱手气','开启的宝箱','chest',[1,5,20,50,150,400],'个',22],
  ['tasks','club','有求必应','完成的每日任务','tasks',[3,10,30,80,200,500],'个',31],
  ['level','club','资深会员','泳社等级','crown',[3,6,10,15,20,30],'级',12],
  ['secret1','secret','雨中静止','在听雨庭的雨帘下漂浮 30 秒','drop',[1],'次',1],
  ['secret2','secret','？？？','？？？','question',[1],'次',0],
  ['secret3','secret','？？？','？？？','question',[1],'次',0],
  ['secret4','secret','？？？','？？？','question',[1],'次',0]
];
const ROMAN=['Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ','Ⅵ','Ⅶ'];
// 已达到但还没领的档数；其余成就默认「达到几档就领了几档」
const PENDING={seconds:1,chain:1,single:1,coins:1,secret1:1,fastest_sunset:1};
// order 'min' 是用时类（越小越好）：没达成时 value 恒为 0，成绩在 best（还没有成绩是 null），说明是原话，「最好 … / ≤ 目标」由界面写。
// rewards 是可领取时这一次到手的全部（金币和经验）。
const achRows=ACH.map(([id,cat,name,desc,icon,goals,unit,value,order='max'])=>{
  const min=order==='min',hit=g=>value!=null&&(min?value<=g:value>=g);
  const reached=goals.filter(hit).length,claimed=Math.max(0,reached-(PENDING[id]||0)),all=claimed>=goals.length;
  const tier=Math.min(goals.length,claimed+1),goal=goals[tier-1];
  const hidden=cat==='secret'&&!hit(goal)&&name==='？？？';
  const state=all?'done':hit(goal)?'claim':'doing',coins=cat==='secret'?100:10+tier*10;
  return {
    id,cat,name,desc,icon,hidden,
    tier,tiers:goals.length,tierName:goals.length>1?ROMAN[tier-1]:'',
    value:state!=='doing'?goal:min?0:value,goal,unit,
    reward:{kind:'coin',amount:coins},
    state,order,best:value,
    rewards:state==='claim'?[{kind:'coin',amount:coins},{kind:'xp',amount:coins*2}]:[]
  };
});
export const achievements={
  // 页签；badge 是该类里可领取的数量
  tabs:[
    {id:'all',name:'全部',icon:'trophy'},
    {id:'swim',name:'游程',icon:'dist'},
    {id:'skill',name:'技巧',icon:'stroke'},
    {id:'explore',name:'探索',icon:'eye'},
    {id:'collect',name:'收藏',icon:'band'},
    {id:'club',name:'泳社',icon:'checkin'},
    {id:'secret',name:'隐藏',icon:'question'}
  ].map(t=>({...t,badge:achRows.filter(r=>(t.id==='all'||r.cat===t.id)&&r.state==='claim').length})),
  tab:'all',
  done:ACH.reduce((a,r)=>a+Math.max(0,r[5].filter(g=>r[7]>=g).length-(PENDING[r[0]]||0)),0),
  total:ACH.reduce((a,r)=>a+r[5].length,0),
  claimTotal:{kind:'coin',amount:achRows.filter(r=>r.state==='claim').reduce((a,r)=>a+r.reward.amount,0)},
  rows:achRows
};

// ——— 6. 每日 / 每周任务 ———
// Include the longest venue and activity goals using real rewards, swaps and units.
const errandClub=createClub({now:()=>now,showAd:()=>false,load:()=>({
  v:VERSION,day,week:Math.floor((day+3)/7),hand:'female',tickets:3,level:{xp:3900,claimed:5},
  stats:{all:{visits:8,meters:3500},day:{sightings:1,'sightings:reef':1,swift0:7},week:{glides:15,hits:11}},
  tasks:{activity:50,chests:{20:true},daily:[
    {id:'island_pair'},{id:'swift_10'},{id:'swim_meet',done:true},{id:'glide_3',done:true,claimed:true}
  ],weekly:[{id:'w_light'},{id:'w_glide'},{id:'w_time',done:true}]}
})});
export const tasks=M.tasks(errandClub,{now});
export const weeklyTasks=M.tasks(errandClub,{now,tab:'weekly'}).list;

const diary=createClub({now:()=>now,load:()=>({v:VERSION,day,hand:'female',
  stats:{all:{meters:10657},day:{meters:1252,'meters:baths':901,seconds:617,strokes:938,chain:66}},
  log:{goal:1000,past:[723,0,3502,622,44,4514].map((metres,i)=>({day:day-6+i,metres,seconds:Math.ceil(metres*.46),
    strokes:Math.ceil(metres*.91),chain:18,venue:'aurora',goal:600,claimed:i<2}))}
})});
const scenic=id=>photo({id:id+'_0'});
export const logbook={
  today:logPage(diary,{},scenic),past:logPage(diary,{day:day-1},scenic),
  empty:logPage(createClub({now:()=>now}),{},scenic),done:logPage(diary,{day:day-6},scenic),
  photo:logPage(diary,{frame:1},scenic,[{at:now,venue:'baths',src:photo({id:'baths_1'})}])
};
export const logCard={...souvenir(logbook.photo,player),canSave:true};
export const checkin={...M.checkin(mock),island:thumb('reef'),progress:diary.logbook().due};

// ——— 8. 选手 ———
// first: 首次进入（不能关闭，只能确认）。options 跟 club.hands() 一致，desc 可选。
// nails 是这里能直接换的甲色（本色加已经拥有的），nail 是现在选中的。
// ——— 头像 ———
// photo 可选：账号头像地址，有才多出第一格；selected 是 'host' 或预设 id；locked 的预设写 level 几级解锁
export const avatar={
  photo:'',selected:'whitecap',
  items:[['goggles',0],['whitecap',0],['bob',0],['beam',0],['ponytail',0],['curls',0],['freckles',0],['veteran',0],['dawn',0],
    ['racer',10],['lifeguard',20],['medal',30]].map(([id,level])=>({id,level,locked:level>12}))
};

export const swimmer={
  first:true,
  selected:'female',
  options:[{id:'male',name:'男选手',desc:'指节分明，手臂结实'},{id:'female',name:'女选手',desc:'手指修长，可以配美甲'}],
  nail:'nail_nude',
  nails:[{id:'nail_none',color:'',name:'本色',locked:false},{id:'nail_nude',color:'#e9a3a6',name:'裸粉',locked:false},{id:'nail_tea',color:'#b08b7e',name:'奶茶',locked:false}]
};

// ——— 9. 暂停 / 设置 / 弹出 ———
export const pause={
  venue:{id:'sunset',name:'落日湾'},
  canSwitch:true,camera:true,distance:128,laps:5,coins:26,seconds:214,
  task:{name:'每日 · 游满 200 m',value:128,goal:200},
  trial:false                    // 试游中不显示离馆结算
};
// music / ambient 是音量 0–100，但只有开和关两态（界面画成开关）；canVibrate 设备支不支持震动；
// qualities 为空没有画质行；version / playerId 为空不写；links 可选（模型现在不给）
export const settings={
  music:100,ambient:100,calm:false,zen:false,
  vibrate:true,canVibrate:true,
  quality:'auto',qualities:M.settings(mock).qualities,
  version:'0.6.0',playerId:'SW-204815',
  links:[{id:'privacy',name:'隐私政策'},{id:'support',name:'联系客服'}]
};
// 领奖演出。kind: 'reward' 普通获得 | 'gear' 获得腕饰或美甲 | 'levelup' 升级 | 'unlock' 新场馆开放 | 'vip' 永久畅游
// canDouble 可选：现在能不能看广告双倍
export const popReward={kind:'reward',title:'领取成功',rewards:[{kind:'coin',amount:120},{kind:'ticket',amount:1},{kind:'xp',amount:60}],canDouble:true};
export const popChest={kind:'reward',title:'活跃宝箱',rewards:[{kind:'coin',amount:50}]};
export const popGear={kind:'gear',title:'获得腕饰',gear:gearById('moon_well'),rewards:[]};
export const popNail={kind:'gear',title:'获得美甲',gear:gearById('nail_mermaid'),rewards:[]};
export const popLevel={kind:'levelup',title:'泳社升级',level:6,from:5,rewards:[{kind:'coin',amount:30},{kind:'ticket',amount:2}],
  unlocks:['新场馆开放 · 悬海站'],venue:{id:'station',name:'悬海站',thumb:photo({id:'station_0'})}};
export const popUnlock={kind:'unlock',title:'新场馆开放',venue:{id:'station',name:'悬海站',thumb:'venues/thumbs/station.webp'},rewards:[]};
export const popVip={kind:'vip',title:'永久畅游',text:'以后入水不再用泳券',rewards:[]};
// 等待（广告加载中）
export const busy={text:'广告加载中'};
// 确认框。tone: 'normal' | 'danger'
export const confirm={title:'现在离馆？',text:'已游 128 m。再入馆要用 1 张泳券。',ok:'离馆结算',cancel:'继续游',tone:'normal',act:'leave-now'};
export const confirmBuy={title:'确认购买',text:'',ok:'购买',cancel:'再看看',tone:'normal',act:'buy-now',cost:{kind:'coin',amount:360},gear:gearById('tide_chain')};
// 金币 / 泳券的「+」入口。只列真能领到的途径；ad 为 true 的是看广告领取；left/max 是今日剩余次数；note 一句说明（有它就不写次数）
export const refill=M.topup(createClub({now:()=>now,showAd:()=>false,load:()=>({v:VERSION,day,tickets:0,hand:'male',
  stats:{all:{meters:250}}})}),'ticket');
export const topup={
  kind:'coin',
  offers:[
    {id:'free_chest',ad:true,reward:{kind:'coin',amount:20},left:3,max:4,note:'今天还可以领 3 次 · 随机 100–140 枚'},
    {id:'tickets',ad:true,reward:{kind:'ticket',amount:3},left:1,max:6,note:'今天还可以领 1 次'}
  ]
};
// 加载中（progress 可选，0–1）和载入失败
export const loading={text:'准备中 · 落日湾'};
export const loadFail={title:'载入失败',text:'场馆没有取到，检查网络后再试一次。',ok:'重试',cancel:'取消',act:'retry'};
// 飘字提示。tone: '' | 'good' | 'warn'
// 运营层的通知里，任务完成、宝箱可开、成就升档这类不打断的走提示条；升级、新场馆、获得物品、VIP 走领奖演出
export const toasts=[{text:'金币不够，还差 520',tone:'warn',icon:'coin'},{text:'每日任务完成，可领取',tone:'good',icon:'tasks'},{text:'广告还没准备好，稍后再试'}];

// The rows below exercise the online layout only in this isolated preview.
const board=(tab,v,step)=>Cup.rank(mock,{tab,data:{
  state:'online',canSwitch:true,me:{rank:128,value:v+12*step},
  rows:['泳池里的鲸','晨雾','K.Lane','小满','蹬壁一米八','不换气','听雨的人','Mika','老周','泡泡','浮标','七月']
    .map((name,i)=>({name,rank:i+1,value:v+i*step}))
}},thumb);
export const rank=board('daily',4380,-140);
export const sprint=board('sprint',22500,450);
function centered(tab,rank,value,step){
  return Cup.rank(mock,{tab,data:{state:'online',near:true,canSwitch:true,me:{rank,value},
    rows:[-4,-3,-2,-1,1,2,3,4].map(i=>({rank:rank+i,value:value+i*step,name:i===-1?'小满':'海边散步的白鹭'}))}},thumb);
}
export const neighbours={near:centered('daily',138,3412,-60),wide:centered('lake',102418,58270,37),week:centered('week',1222,4320,-20),
  turnover:centered('turnover',103,480,-20),praise:centered('praise',85,120,-5)};
function counter(ads,returning=false){
  const data={v:VERSION,hand:'female',day,coins:92,tickets:5,house:{cash:returning?180:0},
    stats:{all:{meters:544},day:{meters:returning?0:175}},business:returning?{stamps:1}:{served:3,likes:6,sales:39}};
  const club=createClub({now:()=>now,load:()=>data,showAd:ads?()=>false:null});
  club.setWish('tide_tourbillon');
  const desk=operations({club,scenic:thumb}),tour=expeditions({club,scenic:thumb});
  return {orders:desk.screen({tab:'orders'})[1],gifts:desk.screen({tab:'gifts'})[1],wish:desk.screen({tab:'wish'})[1],
    voyages:tour.screen()[1],house:House.clubhouse(club,{tab:'build'},thumb,photo)};
}
export const business=counter(true),quietDesk=counter(false),returnee=counter(true,true);
export const personal=Cup.rank(mock,{tab:'sprint'},thumb);
export const events=['daily','sprint','lake'].map(id=>Cup.menu(mock,id,thumb));
export const pacer=Cup.menu(mock,'sprint',thumb,medalTarget(course('sprint',day),3));
const finish={venue:'sunset',meters:50,strokes:46,speed:3.02,chain:23,coins:43,xp:50,sponsor:85,
  event:{id:'sprint',name:events[1].selected.name,day,score:28670,previous:29813,valid:true,tier:2,record:true,
    first:true,prize:38,stamps:2,kicks:1,form:{kick:2,strong:37,winded:0,rushed:3}}};
export const podium={...Cup.podium(mock,finish,thumb),sponsor:85};
export const report={...Cup.report(mock,'sprint',thumb,player,finish),canSave:true};
const mailbox=createClub({now:()=>now,load:()=>({v:VERSION,day,hand:'male',tickets:5,coins:12540,
  letters:Object.fromEntries(LETTERS.map(({face},i)=>[face,{day:i===1?day+1:day-1,done:i>=3?day:null,claimed:i>=4}]))})});
const mail=letterPanel({club:mailbox,image:photo});
export const letters=['beam','bob','goggles','lifeguard'].map(face=>mail.screen({face})[1]);
const island=(n,tide=false)=>createClub({now:()=>now,load:()=>({v:VERSION,day,hand:'male',tickets:4,level:{xp:4450,claimed:5},
  nature:{first:Object.fromEntries(FAUNA.slice(0,n).map((f,i)=>[f.id,day-6+i])),unread:{turtle:true,dolphin:true},tide}
})});
export const nature={
  locked:guidePage(createClub({now:()=>now}),{},photo),
  trial:guidePage(mock,{animal:'dolphin'},photo),
  part:guidePage(island(4),{animal:'jelly'},photo,[{subject:'jelly',src:photo({id:'guide_jelly'}),venue:'reef'}]),
  full:guidePage(island(6),{animal:'whale'},photo),
  active:{...guidePage(island(6,true),{animal:'school'},photo),active:true}
};
export const wildlife={...speciesCard(nature.part,player),canSave:true};
export const club={...House.clubhouse(mock,{},thumb,photo),album:true,observed:4,unread:2,letters:letters.length,mail:'beam'};
export const postcards=House.postcards(mock,{card:'reef_0'},photo);
mock.serve('beam');
export const drink={order:mock.order('beam')};
mock.pour('beam',day,drink.order.target);
export const served={order:mock.order('beam')};
