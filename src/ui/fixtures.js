// 假数据。这里的每个导出就是对应界面函数的入参，也是对「运营层要给界面什么」的提议：
// 尽量扁平，状态用字符串枚举，数量/进度给原始数值，文案由界面拼。
// 资源路径（thumb）相对于宿主页面，接入时换成构建产物里的地址即可。

// ——— 公共片段 ———
export const player={
  name:'阿澈',
  hand:'female',          // 'male' | 'female'
  skin:'#f7cba4',         // 肤色（预留）
  nail:'',                // 甲色（预留，空 = 默认）
  band:'#ff7a59',         // 头像上的腕带色，取当前佩戴手环的主色
  level:12,xp:340,xpNext:500,
  title:'晨泳会员'
};
export const walletData={coins:1280,tickets:3};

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

// 腕饰。slot: 'band' 手环 | 'watch' 手表；rarity 1–5；shape/colors/charm 只影响插画。
// price 为金币价；source 非空表示不卖、只能从别处获得。
export const gear=[
  {id:'deep',    slot:'band', name:'深海织带',  rarity:1,price:0,   owned:true, equipped:false,isNew:false,trial:false,shape:'woven',colors:['#2f4a5e','#c5d9de'],charm:'none', source:'',desc:'入社时发的第一条手环，耐泡。'},
  {id:'coral',   slot:'band', name:'珊瑚红绳',  rarity:1,price:200, owned:true, equipped:true, isNew:false,trial:false,shape:'woven',colors:['#e2453a','#ffd176'],charm:'shell',source:'',desc:'系着一枚小贝壳，划水时会轻轻晃。'},
  {id:'jade',    slot:'band', name:'碧玉金环',  rarity:2,price:480, owned:true, equipped:false,isNew:false,trial:false,shape:'ring', colors:['#18a98f','#ffdb83'],charm:'gem',  source:'',desc:'温润的玉色，在水下偏青。'},
  {id:'tide',    slot:'band', name:'潮汐银链',  rarity:3,price:960, owned:false,equipped:false,isNew:false,trial:true, shape:'chain',colors:['#d3e2ee','#4a8fbd'],charm:'none', source:'',desc:'链节会把水面的光切成碎片。'},
  {id:'buoy',    slot:'band', name:'泳圈串珠',  rarity:3,price:1200,owned:false,equipped:false,isNew:true, trial:true, shape:'beads',colors:['#ffffff','#ff5a47'],charm:'buoy', source:'',desc:'红白相间，挂着一只迷你救生圈。'},
  {id:'corona',  slot:'band', name:'日冕腕甲',  rarity:4,price:1800,owned:false,equipped:false,isNew:false,trial:true, shape:'cuff', colors:['#e8921f','#fff0a8'],charm:'gem',  source:'',desc:'落日湾限定配色，出水时最亮。'},
  {id:'aurora',  slot:'band', name:'极光星轨',  rarity:5,price:3200,owned:false,equipped:false,isNew:true, trial:true, shape:'beads',colors:['#5a4fcf','#5bf9ea'],charm:'star', source:'',desc:'每颗珠子里都封着一小段极光。'},
  {id:'medalist',slot:'band', name:'千米纪念环',rarity:4,price:0,   owned:false,equipped:false,isNew:false,trial:false,shape:'ring', colors:['#c8d6e2','#ff5a47'],charm:'star', source:'成就「逐浪」Ⅳ 奖励',desc:'累计游满 1,500 m 的会员才有。'},
  {id:'lane',    slot:'watch',name:'泳道计时表',rarity:1,price:300, owned:true, equipped:true, isNew:false,trial:false,shape:'round', colors:['#35c2ee','#ffffff','#fffdf4'],charm:'',source:'',desc:'表盘只有一根秒针，够用了。'},
  {id:'guard',   slot:'watch',name:'救生潜水表',rarity:2,price:560,owned:false,equipped:false,isNew:false,trial:true,shape:'dive',  colors:['#ff5a47','#ffe37a','#fffdf4'],charm:'',source:'',desc:'救生椅同款配色。'},
  {id:'tile',    slot:'watch',name:'瓷砖方表',  rarity:3,price:1100,owned:false,equipped:false,isNew:false,trial:true, shape:'square',colors:['#ffffff','#35c2ee','#0d2f4f'],charm:'',source:'',desc:'屏幕上滚着今天的水温。'},
  {id:'abyss',   slot:'watch',name:'悬海深潜表',rarity:4,price:2000,owned:false,equipped:false,isNew:false,trial:true, shape:'dive',  colors:['#1b2f55','#7f98b3','#0d2f4f'],charm:'',source:'',desc:'夜光刻度，悬海站里看得最清。'},
  {id:'chaser',  slot:'watch',name:'逐日金表',  rarity:5,price:3600,owned:false,equipped:false,isNew:true, trial:true, shape:'round', colors:['#7a4a1c','#ffc526','#fff6c9'],charm:'',source:'',desc:'表壳会跟着场馆的光变色。'}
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
  // 免费宝箱。state: 'ready' 可直接领 | 'ad' 看广告领 | 'wait' 冷却中
  chest:{state:'ad',coins:60,seconds:0,left:3},
  // 顶部中间的活动横幅（可为空）
  banner:{text:'周末双倍经验',seconds:93600}
};

// ——— 2. 泳中 HUD ———
export const hud={
  venue:{id:'sunset',name:'落日湾',length:25,loop:false},
  distance:128,                 // 本次累计里程 m
  lap:{index:6,value:3,length:25},   // 第几趟、这一趟游了多少
  coins:26,                     // 本次已得金币
  combo:12,                     // 连划数，<3 不显示
  // 速度/划频表：value 当前速度，max 表盘上限，best 本次最高；spm 划频（次/分）
  // zone: 'glide' 滑行 | 'cruise' 巡航 | 'sprint' 冲刺
  speed:{value:1.8,max:3,best:2.4,spm:46,zone:'cruise'},
  task:{name:'每日 · 游满 200 m',value:128,goal:200},
  hint:'',                      // 底部操作提示，空则不显示
  // 即时反馈（界面只负责样式，何时弹由运营层决定）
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
  canDouble:true                 // 是否提供「看广告金币翻倍」
};

// ——— 4. 商店 / 更衣室 ———
// mode: 'shop' 显示全部并突出价格；'locker' 只看已拥有并多一个「选手」槽位
export const wardrobe={
  mode:'shop',
  wallet:walletData,
  player,
  slots:[
    {id:'band', name:'手环',icon:'band', badge:2},
    {id:'watch',name:'手表',icon:'watch',badge:1}
  ],
  slot:'band',
  items:gear,
  selected:'corona'              // 正在预览的商品（不等于佩戴中）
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
  ['tasks','collect','有求必应','完成的每日任务','tasks',[3,10,30,80,200,500],'个',31],
  ['level','collect','资深会员','泳社等级','crown',[3,6,10,15,20,30],'级',12],
  ['secret1','secret','雨中静止','在听雨庭的雨帘下漂浮 30 秒','drop',[1],'次',1],
  ['secret2','secret','？？？','？？？','question',[1],'次',0],
  ['secret3','secret','？？？','？？？','question',[1],'次',0],
  ['secret4','secret','？？？','？？？','question',[1],'次',0]
];
const ROMAN=['Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ','Ⅵ'];
// 已达到但还没领的档数；其余成就默认「达到几档就领了几档」
const PENDING={seconds:1,chain:1,single:1,coins:1,secret1:1};
const achRows=ACH.map(([id,cat,name,desc,icon,goals,unit,value])=>{
  const reached=goals.filter(g=>value>=g).length,claimed=Math.max(0,reached-(PENDING[id]||0)),all=claimed>=goals.length;
  const tier=Math.min(goals.length,claimed+1),goal=goals[tier-1];
  const hidden=cat==='secret'&&value<goal&&name==='？？？';
  return {
    id,cat,name,desc,icon,hidden,
    tier,tiers:goals.length,tierName:goals.length>1?ROMAN[tier-1]:'',
    value:all?goals[goals.length-1]:value,goal,unit,
    reward:{kind:'coin',amount:cat==='secret'?100:10+tier*10},
    state:all?'done':value>=goal?'claim':'doing'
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
    {id:'secret',name:'隐藏',icon:'question'}
  ].map(t=>({...t,badge:achRows.filter(r=>(t.id==='all'||r.cat===t.id)&&r.state==='claim').length})),
  tab:'all',
  done:ACH.reduce((a,r)=>a+Math.max(0,r[5].filter(g=>r[7]>=g).length-(PENDING[r[0]]||0)),0),
  total:ACH.reduce((a,r)=>a+r[5].length,0),
  claimTotal:{kind:'coin',amount:achRows.filter(r=>r.state==='claim').reduce((a,r)=>a+r.reward.amount,0)},
  rows:achRows
};

// ——— 6. 每日 / 每周任务 ———
// 任务 state: 'claim' | 'doing' | 'done'；points 为完成后加的活跃度；go 是「前往」跳转的动作名
// 活跃度宝箱 state: 'opened' | 'ready' | 'locked'；tier 决定宝箱外观（0 木 1 银 2 金 3 紫）
export const tasks={
  tabs:[{id:'daily',name:'每日',badge:2},{id:'weekly',name:'每周',badge:0}],
  tab:'daily',
  resetSeconds:18230,
  swapsLeft:2,                   // 今天还能看广告换几条
  activity:{
    value:60,max:100,
    nodes:[
      {at:20, tier:0,state:'opened',reward:{kind:'coin',amount:20}},
      {at:40, tier:0,state:'opened',reward:{kind:'coin',amount:30}},
      {at:60, tier:1,state:'ready', reward:{kind:'coin',amount:50}},
      {at:80, tier:1,state:'locked',reward:{kind:'ticket',amount:1}},
      {at:100,tier:2,state:'locked',reward:{kind:'coin',amount:120}}
    ]
  },
  list:[
    {id:'d1',name:'游满 200 m',icon:'dist',  value:200,goal:200,points:20,reward:{kind:'coin',amount:30},state:'claim',swap:false,go:''},
    {id:'d2',name:'完成 8 次蹬壁转身',icon:'laps',value:8,goal:8,points:20,reward:{kind:'coin',amount:30},state:'claim',swap:false,go:''},
    {id:'d3',name:'连划达到 24 次',icon:'stroke',value:12,goal:24,points:20,reward:{kind:'coin',amount:40},state:'doing',swap:true,go:'join'},
    {id:'d4',name:'在听雨庭游 100 m',icon:'drop',value:45,goal:100,points:20,reward:{kind:'coin',amount:40},state:'doing',swap:true,go:'join'},
    {id:'d5',name:'最高速度达到 2.5 m/s',icon:'speed',value:2.4,goal:2.5,points:20,reward:{kind:'xp',amount:60},state:'doing',swap:true,go:'join'},
    {id:'d6',name:'签到 1 次',icon:'checkin',value:1,goal:1,points:20,reward:{kind:'coin',amount:20},state:'done',swap:false,go:''},
    {id:'d7',name:'试戴 1 件腕饰',icon:'band',value:1,goal:1,points:20,reward:{kind:'coin',amount:20},state:'done',swap:false,go:''},
    {id:'d8',name:'开启 1 个免费宝箱',icon:'chest',value:0,goal:1,points:20,reward:{kind:'coin',amount:20},state:'doing',swap:true,go:'chest'}
  ]
};

// ——— 7. 七日签到 ———
// state: 'done' 已领 | 'today' 今日可领 | 'claimed' 今日已领 | 'future' 未到
export const checkin={
  streak:3,
  canDouble:true,
  days:[
    {day:1,state:'done',  reward:{kind:'coin',amount:50}},
    {day:2,state:'done',  reward:{kind:'ticket',amount:1}},
    {day:3,state:'done',  reward:{kind:'coin',amount:80}},
    {day:4,state:'today', reward:{kind:'coin',amount:120}},
    {day:5,state:'future',reward:{kind:'ticket',amount:2}},
    {day:6,state:'future',reward:{kind:'coin',amount:200}},
    {day:7,state:'future',reward:{kind:'gear',amount:0,gear:gearById('buoy')},big:true}
  ]
};

// ——— 8. 选手 ———
// first: 首次进入（不能关闭，只能确认）。肤色、美甲是预留位，locked 的显示为「敬请期待」。
export const swimmer={
  first:true,
  selected:'female',
  options:[
    {id:'male',  name:'男手',desc:'手掌宽，划水声更沉'},
    {id:'female',name:'女手',desc:'手指修长，入水更轻'}
  ],
  skin:'s2',
  skins:[{id:'s1',color:'#fde0c6',locked:false},{id:'s2',color:'#f7cba4',locked:false},{id:'s3',color:'#dba677',locked:true},{id:'s4',color:'#a9704a',locked:true},{id:'s5',color:'#6f4630',locked:true}],
  nail:'n0',
  nails:[{id:'n0',color:'',name:'素甲',locked:false},{id:'n1',color:'#ff5a7a',name:'珊瑚',locked:true},{id:'n2',color:'#35c2ee',name:'泳池',locked:true},{id:'n3',color:'#ffc526',name:'日光',locked:true}]
};

// ——— 9. 暂停 / 设置 / 弹出 ———
export const pause={
  venue:{id:'sunset',name:'落日湾'},
  distance:128,laps:5,coins:26,seconds:214,
  task:{name:'每日 · 游满 200 m',value:128,goal:200},
  trial:false                    // 试游中不显示离馆结算
};
export const settings={
  music:70,ambient:100,          // 0–100
  vibrate:true,calm:false,
  quality:'high',                // 'low' | 'mid' | 'high'
  qualities:[{id:'low',name:'流畅'},{id:'mid',name:'均衡'},{id:'high',name:'高清'}],
  version:'0.6.0',playerId:'SW-204815'
};
// 奖励弹出。kind: 'reward' 普通获得 | 'gear' 获得腕饰 | 'levelup' 升级
export const popReward={kind:'reward',title:'领取成功',rewards:[{kind:'coin',amount:120},{kind:'ticket',amount:1},{kind:'xp',amount:60}],canDouble:true};
export const popGear={kind:'gear',title:'新腕饰',gear:gearById('aurora'),rewards:[]};
export const popLevel={kind:'levelup',title:'泳社升级',level:13,rewards:[{kind:'coin',amount:200},{kind:'ticket',amount:2}],unlocks:['悬海站 离解锁还差 1 级']};
// 确认框。tone: 'normal' | 'danger'
export const confirm={title:'现在离馆？',text:'已游 128 m。再入馆要用 1 张泳券。',ok:'离馆结算',cancel:'继续游',tone:'normal',act:'leave'};
export const confirmBuy={title:'买下日冕腕甲？',text:'',ok:'购买',cancel:'再看看',tone:'normal',act:'buy',cost:{kind:'coin',amount:1800},gear:gearById('corona')};
// 金币 / 泳券的「+」入口。offers 里 ad 为 true 的是看广告领取，left/max 是今日剩余次数
export const topup={
  kind:'coin',
  offers:[
    {id:'ad_coin',  ad:true, reward:{kind:'coin',amount:60},  left:3,max:5,note:'今日还可领 3 次'},
    {id:'ad_coin_big',ad:true,reward:{kind:'coin',amount:200},left:0,max:1,note:'每天 1 次'},
    {id:'ad_ticket',ad:true, reward:{kind:'ticket',amount:3}, left:1,max:2,note:'今日还可领 1 次'},
    {id:'swap',     ad:false,reward:{kind:'ticket',amount:1}, cost:{kind:'coin',amount:300},left:0,max:0,note:'用金币换'}
  ]
};
// 飘字提示。tone: '' | 'good' | 'warn'
export const toasts=[{text:'金币不够，还差 520',tone:'warn',icon:'coin'},{text:'已佩戴 珊瑚红绳',tone:'good',icon:'check'},{text:'今天的广告看完了，明天再来'}];

// ——— 排行榜（主界面入口需要落点，先给最小形状） ———
export const rank={
  tabs:[{id:'week',name:'本周里程'},{id:'total',name:'总里程'},{id:'speed',name:'最高速度'}],
  tab:'week',unit:'m',resetSeconds:273600,
  me:{rank:128,name:'阿澈',hand:'female',level:12,value:4312},
  rows:[
    ['泳池里的鲸','male',31,28450],['晨雾','female',28,26120],['K.Lane','male',27,24980],['小满','female',25,21040],
    ['蹬壁一米八','male',24,19870],['不换气','male',22,18400],['听雨的人','female',22,17995],['Mika','female',21,16210],
    ['老周','male',20,15340],['泡泡','female',19,14980],['浮标','male',18,13760],['七月','female',18,12055]
  ].map(([name,hand,level,value],i)=>({rank:i+1,name,hand,level,value}))
};
