// 假数据，只给预览页用，不进游戏包。每个导出就是对应界面函数的入参，形状跟视图模型（src/app/model.js）给的一致；
// 模型现在给空值的东西（昵称、活动横幅、排行入口、画质、链接）这里填了演示值，预览页的 launch 状态再把它们清掉。
// 资源路径（thumb）相对于宿主页面，接入时换成构建产物里的地址即可。
// 标了「可选」的字段缺省（null / undefined）时，界面里对应的那一块整块不出，版面照样成立。

// ——— 公共片段 ———
export const player={
  name:'阿澈',            // 可选：没有昵称时头像旁只有等级和经验条
  face:'whitecap',        // 预设头像 id（src/avatars.js），账号头像取不到时垫底
  photo:'',               // 可选：账号头像地址
  level:12,xp:340,xpNext:500
};
export const walletData={coins:1280,tickets:3};
// 金币 / 泳券旁的「+」：现在有没有可领的途径（没有广告时都是 false），为假就不画「+」
export const topupOn={coin:true,ticket:true};

// 场馆 state: 'open' 已解锁 | 'trial' 可看广告试游 | 'locked' 未解锁
// best 为该馆单次最远里程（m），0 = 还没游过
export const venues=[
  {id:'sunset', name:'落日湾',  length:25, loop:false,state:'open',  best:1250,unlock:'',thumb:'venues/thumbs/sunset.webp', hint:'迎着夕阳换气，拾起海面碎金'},
  {id:'rain',   name:'听雨庭',  length:15, loop:false,state:'open',  best:480, unlock:'',thumb:'venues/thumbs/rain.webp',   hint:'游到庭中，松手听一场檐雨'},
  {id:'baths',  name:'蓝穹浴场',length:35, loop:false,state:'open',  best:0,   unlock:'',thumb:'venues/thumbs/baths.webp',  hint:'在中拱交替划水，点亮穹顶星纹'},
  {id:'station',name:'悬海站',  length:50, loop:false,state:'trial', best:0,   unlock:'泳社 14 级解锁',thumb:'venues/thumbs/station.webp',hint:'蹬壁后滑行，让灯带追上你'},
  {id:'aurora', name:'极光环湖',length:100,loop:true, state:'locked',best:0,   unlock:'泳社 18 级解锁',thumb:'venues/thumbs/aurora.webp', hint:'随水道绕岛，三次换气点亮极光'},
  {id:'canyon', name:'赤岩温泉',length:40, loop:false,state:'locked',best:0,   unlock:'累计游满 5,000 m',thumb:'venues/thumbs/canyon.webp',hint:'连划八次，让霞光穿过峡谷'}
];

// 腕饰与美甲，字段跟模型的 wardrobe().items 一致：
//   slot 'band' 手环 | 'watch' 手表 | 'nail' 美甲；rarity 1–5；ready 有没有模型（没有的只给剪影和「即将上架」）
//   price 金币价，0 表示不卖：这时 source 是一句来源，go 是「去看看」打开的界面
//   owned / equipped；trial 现在能看广告试戴；trying 已经试戴上了；color 美甲的甲色，finish 为 'pearl' 的是珠光；desc 一句说明；isNew 新品角标
// 美甲里的「本色」（nail_none，没有 color）就是卸下。
// 手环的图按 id 对应 src/ui/img/band-<id>.webp。月井玉镯在运营层里还没有模型，这里标成 ready 只为了演示传说级的质感。
const FROM={signin:['七日签到第七天赠送','checkin'],achievement:['成就奖励','achievements'],chest:['活跃宝箱掉落','tasks'],level:['泳社等级奖励','']};
const G=(id,slot,name,rarity,source,price,o={})=>{
  const g={id,slot,name,rarity,price:source==='shop'?price:0,ready:true,owned:false,equipped:false,isNew:false,was:0,discount:false,trial:true,trying:false,source:'',go:'',desc:'',color:'',finish:'',...o};
  if(g.owned||!g.ready)g.trial=false;
  if(!g.owned&&FROM[source])[g.source,g.go]=FROM[source];
  return g;
};
const SOON={ready:false};
const N=(id,name,rarity,source,price,nail,color,o={})=>G('nail_'+id,'nail',name,rarity,source,price,{color,...o});
export const gear=[
  G('deep_weave',  'band','深海织带',1,'starter',0,{owned:true,desc:'入社时发的第一条手环，尼龙织带，耐泡。'}),
  G('coral_cord',  'band','珊瑚红绳',1,'shop',60,  {owned:true,equipped:true,desc:'编绳上穿着一颗小金珠，划水时会轻轻晃。'}),
  G('jade_ring',   'band','碧玉金环',2,'shop',180, {owned:true,desc:'温润的玉色，在水下偏青。'}),
  G('tide_chain',  'band','潮汐银链',2,'shop',360, {desc:'链节会把水面的光切成碎片。'}),
  G('corona',      'band','日冕腕甲',3,'signin',660,{desc:'落日湾限定配色，出水时最亮。'}),
  G('aurora_trail','band','极光星轨',4,'shop',1400,{isNew:true,desc:'阳极紫的腕环上嵌着一道会发光的星轨。'}),
  G('moon_well',   'band','月井玉镯',5,'shop',3600,{isNew:true,desc:'白玉缠金丝，正中一颗月光石。'}),
  G('shell_braid', 'band','贝壳编绳',1,'shop',40,  SOON),
  G('sea_glass',   'band','海玻璃串',2,'shop',240, SOON),
  G('lantern_cord','band','渔火绳结',2,'chest',200,SOON),
  G('ember_thread','band','赤岩焰绳',3,'shop',820, SOON),
  G('lighthouse',  'band','灯塔铜环',3,'achievement',600,SOON),
  G('koi_scale',   'band','锦鲤鳞环',4,'level',1200,SOON),
  G('dive_basic',     'watch','浅滩潜水表',  1,'shop',80,  SOON),
  G('lap_timer',      'watch','计圈秒表',    2,'shop',260, SOON),
  G('rain_dial',      'watch','听雨表盘',    3,'shop',720, SOON),
  G('reef_chrono',    'watch','珊瑚计时码表',3,'chest',700,SOON),
  G('abyss_gauge',    'watch','深海压力表',  4,'shop',1800,SOON),
  G('aurora_compass', 'watch','极光罗盘表',  4,'achievement',1500,SOON),
  G('tide_tourbillon','watch','潮汐陀飞轮',  5,'shop',4800,SOON),
  G('dawn_regatta',   'watch','晨赛冠军表',  5,'level',3000,SOON),
  {...G('nail_none','nail','本色',1,'starter',0,{owned:true,desc:'不涂甲油'})},
  N('nude',   '裸粉',  1,'starter',0, 'nude',   '#e9a3a6',{owned:true,equipped:true}),
  N('tea',    '奶茶',  2,'shop',180,  'tea',    '#b08b7e',{owned:true}),
  N('red',    '正红',  2,'shop',280,  'red',    '#cc2a31'),
  N('haze',   '雾霾蓝',2,'shop',360,  'haze',   '#8fa3b8'),
  N('green',  '墨绿',  3,'shop',660,  'green',  '#1f5143'),
  N('cherry', '车厘子',3,'shop',780,  'cherry', '#7d1a2e'),
  N('pearl',  '珠光白',4,'shop',1400, 'pearl',  '#f1ece6',{isNew:true,finish:'pearl'}),
  N('mermaid','人鱼姬',4,'shop',1800, 'mermaid','#4fc4b4',{isNew:true,finish:'pearl'})
];
const gearById=id=>gear.find(g=>g.id===id);

// ——— 1. 主界面 ———
export const lobby={
  player,
  wallet:walletData,
  vip:false,
  ticketCost:1,                 // 入馆扣几张券
  venues,
  selected:'sunset',            // 当前选中的馆
  // 各入口的角标：true = 红点，数字 = 数字角标，字符串 = 文字小旗，0/false = 无
  badges:{checkin:true,tasks:3,achievements:5,rank:0,shop:'新品',locker:0,settings:0},
  // 免费宝箱（没有就不出）。state: 'ready' 可直接领 | 'ad' 看广告领 | 'wait' 冷却中；coins 是写在箱子旁的字（一个范围）
  chest:{state:'ad',coins:'100–140',seconds:0,left:3},
  // 入水前的里程加倍（没有就不出）。state: 'ad' 看广告拿 | 'ready' 已备好，下一次入馆生效
  boost:{state:'ad',mult:2},
  topup:topupOn,
  // 有数据才出的入口：排行榜现在没有数据，模型给的是 false
  entries:{rank:true},
  // 顶部中间的活动横幅（可选）
  banner:{text:'周末双倍经验',seconds:93600}
};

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
  level:{level:12,xp:340,xpNext:500,gained:180},  // 领取前的等级与经验，界面自己算是否升级
  canDouble:true,                // 现在能不能看广告翻倍
  double:25                      // 看完广告再发多少金币（翻倍封顶 25，不一定等于 coins）
};

// ——— 4. 商店 / 更衣室 ———
// mode: 'shop' 显示全部并突出价格；'locker' 只看已拥有并多一个「选手」入口
// 商店里一个槽位没有 ready 的商品就不出页签（手表现在就是这样）
export const wardrobe={
  mode:'shop',
  wallet:walletData,
  slots:[
    {id:'band', name:'手环',icon:'band',badge:2},
    {id:'watch',name:'手表',icon:'watch',badge:0},
    {id:'nail', name:'美甲',icon:'hand',badge:2}
  ],
  topup:topupOn,
  slot:'band',
  items:gear,
  selected:'aurora_trail'        // 正在预览的商品（不等于佩戴中）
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
// 任务 state: 'claim' | 'doing' | 'done'；points 为完成后加的活跃度（每周任务是 0）；go 是「前往」带的参数；
// rewards 是完成后到手的全部（金币、经验、泳券、物品都可能有），reward 是其中最主要的一样。
// 活跃度只来自每日任务：切到每周页签时模型照样给 activity，但界面不画。宝箱 state: 'opened' | 'ready' | 'locked'；tier 决定宝箱外观（0 木 1 青漆 2 金 3 紫）
const T=(id,name,icon,value,goal,coins,state,o={})=>({id,name,icon,value,goal,points:25,reward:{kind:'coin',amount:coins},rewards:[{kind:'coin',amount:coins},{kind:'xp',amount:coins-10}],state,swap:state==='doing',go:state==='doing'?'swim':'',...o});
export const tasks={
  tabs:[{id:'daily',name:'每日',badge:2},{id:'weekly',name:'每周',badge:0}],
  tab:'daily',
  resetSeconds:18230,
  swapsLeft:2,                   // 今天还能看广告换几条；广告不可用给 0
  activity:{
    value:60,max:100,
    // reward 是画在节点上的那一样，rewards 是开箱到手的全部
    nodes:[
      {at:20, tier:0,state:'opened',reward:{kind:'coin',amount:20}},
      {at:40, tier:0,state:'opened',reward:{kind:'coin',amount:30}},
      {at:60, tier:1,state:'ready', reward:{kind:'coin',amount:50}},
      {at:80, tier:1,state:'locked',reward:{kind:'ticket',amount:1}},
      {at:100,tier:2,state:'locked',reward:{kind:'coin',amount:120}}
    ]
  },
  list:[
    T('daily:0','游满 200 m','dist',200,200,50,'claim'),
    T('daily:1','完成 8 次蹬壁转身','laps',8,8,50,'claim',{rewards:[{kind:'coin',amount:50},{kind:'ticket',amount:1}]}),
    T('daily:2','连划达到 24 次','stroke',12,24,50,'doing'),
    T('daily:3','在听雨庭游 100 m','dist',45,100,60,'doing',{go:'venue:rain'}),
    T('daily:4','保持 1.8 m/s 以上一口气游 10 米','speed',6,10,50,'doing'),
    T('daily:5','签到 1 次','checkin',1,1,30,'done'),
    T('daily:6','佩戴 1 件腕饰','band',0,1,30,'doing',{go:'locker'}),
    T('daily:7','在商店买 1 件东西','shop',0,1,40,'doing',{go:'shop'})
  ]
};
// 每周任务（预览页切到每周页签时用这一组）
export const weeklyTasks=[
  T('weekly:0','本周完成 120 趟','laps',52,120,350,'doing',{points:0,swap:false}),
  T('weekly:1','本周累计游泳 60 分钟','time',60,60,400,'claim',{points:0,unit:'分钟'}),
  T('weekly:2','本周累计游 3,000 m','dist',1312,3000,400,'doing',{points:0,swap:false}),
  T('weekly:3','本周完成 20 条每日任务','tasks',9,20,300,'doing',{points:0,swap:false,rewards:[{kind:'coin',amount:300},{kind:'ticket',amount:2},{kind:'xp',amount:200}]})
];

// ——— 7. 七日签到 ———
// state: 'done' 已领 | 'today' 今日可领 | 'claimed' 今日已领 | 'future' 未到
export const checkin={
  streak:3,
  canDouble:true,                // 可选：今天能不能看广告双倍（物品不翻倍，界面自己会挡）
  days:[
    {day:1,state:'done',  reward:{kind:'coin',amount:50}},
    {day:2,state:'done',  reward:{kind:'ticket',amount:1}},
    {day:3,state:'done',  reward:{kind:'coin',amount:80}},
    {day:4,state:'today', reward:{kind:'coin',amount:120}},
    {day:5,state:'future',reward:{kind:'ticket',amount:2}},
    {day:6,state:'future',reward:{kind:'coin',amount:200}},
    {day:7,state:'future',reward:{kind:'gear',amount:0,gear:gearById('corona')},big:true}
  ]
};

// ——— 8. 选手 ———
// first: 首次进入（不能关闭，只能确认）。options 跟 club.hands() 一致，desc 可选。
// nails 是这里能直接换的甲色（本色加已经拥有的），nail 是现在选中的；skins 现在是空的（没有肤色可选），空的那一样不出。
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
  skin:'',skins:[],
  nail:'nail_nude',
  nails:[{id:'nail_none',color:'',name:'本色',locked:false},{id:'nail_nude',color:'#e9a3a6',name:'裸粉',locked:false},{id:'nail_tea',color:'#b08b7e',name:'奶茶',locked:false}]
};

// ——— 9. 暂停 / 设置 / 弹出 ———
export const pause={
  venue:{id:'sunset',name:'落日湾'},
  distance:128,laps:5,coins:26,seconds:214,
  task:{name:'每日 · 游满 200 m',value:128,goal:200},
  trial:false                    // 试游中不显示离馆结算
};
// music / ambient 是音量 0–100，但只有开和关两态（界面画成开关）；canVibrate 设备支不支持震动；
// qualities 为空没有画质行；version / playerId 为空不写；links 可选（模型现在不给）
export const settings={
  music:100,ambient:100,calm:false,
  vibrate:true,canVibrate:true,
  quality:'high',                // 'low' | 'mid' | 'high'
  qualities:[{id:'low',name:'流畅'},{id:'mid',name:'均衡'},{id:'high',name:'高清'}],
  version:'0.6.0',playerId:'SW-204815',
  links:[{id:'privacy',name:'隐私政策'},{id:'support',name:'联系客服'}]
};
// 领奖演出。kind: 'reward' 普通获得 | 'gear' 获得腕饰或美甲 | 'levelup' 升级 | 'unlock' 新场馆开放 | 'vip' 永久畅游
// canDouble 可选：现在能不能看广告双倍
export const popReward={kind:'reward',title:'领取成功',rewards:[{kind:'coin',amount:120},{kind:'ticket',amount:1},{kind:'xp',amount:60}],canDouble:true};
export const popChest={kind:'reward',title:'活跃宝箱',rewards:[{kind:'coin',amount:50}]};
export const popGear={kind:'gear',title:'获得腕饰',gear:gearById('moon_well'),rewards:[]};
export const popNail={kind:'gear',title:'获得美甲',gear:gearById('nail_mermaid'),rewards:[]};
export const popLevel={kind:'levelup',title:'泳社升级',level:13,rewards:[{kind:'coin',amount:200},{kind:'ticket',amount:2}],unlocks:['再升 1 级开放悬海站']};
export const popUnlock={kind:'unlock',title:'新场馆开放',venue:{id:'station',name:'悬海站',thumb:'venues/thumbs/station.webp'},rewards:[]};
export const popVip={kind:'vip',title:'永久畅游',text:'以后入水不再用泳券',rewards:[]};
// 等待（广告加载中）
export const busy={text:'广告加载中'};
// 确认框。tone: 'normal' | 'danger'
export const confirm={title:'现在离馆？',text:'已游 128 m。再入馆要用 1 张泳券。',ok:'离馆结算',cancel:'继续游',tone:'normal',act:'leave-now'};
export const confirmBuy={title:'确认购买',text:'',ok:'购买',cancel:'再看看',tone:'normal',act:'buy-now',cost:{kind:'coin',amount:360},gear:gearById('tide_chain')};
// 金币 / 泳券的「+」入口。只列真能领到的途径；ad 为 true 的是看广告领取；left/max 是今日剩余次数；note 一句说明（有它就不写次数）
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

// ——— 排行榜（暂不露出） ———
export const rank={
  tabs:[{id:'week',name:'本周里程'},{id:'total',name:'总里程'},{id:'speed',name:'最高速度'}],
  tab:'week',unit:'m',resetSeconds:273600,
  me:{rank:128,name:'阿澈',face:'whitecap',level:12,value:4312},
  rows:[
    ['泳池里的鲸','medal',31,28450],['晨雾','lifeguard',28,26120],['K.Lane','racer',27,24980],['小满','bob',25,21040],
    ['蹬壁一米八','beam',24,19870],['不换气','goggles',22,18400],['听雨的人','ponytail',22,17995],['Mika','freckles',21,16210],
    ['老周','veteran',20,15340],['泡泡','dawn',19,14980],['浮标','curls',18,13760],['七月','whitecap',18,12055]
  ].map(([name,face,level,value],i)=>({rank:i+1,name,face,level,value}))
};
