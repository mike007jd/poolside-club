'use strict';
// A small staffed pool. Visits, books and the cash drawer are all local game data,
// distinct from the real swimmers on the TapTap boards.
const {int,whole,obj,counters}=require('./profile.js');
const {hash}=require('./calendar.js');
const cafe=require('./cafe.js');
const {VENUES}=require('../venues.js');
const FISH=['独游','丹顶锦鲤','蓝斑鳐','月光鱼群'];
const INCOME=[35,60,100,160];
const FACILITIES=[
  {id:'desk',name:'接待台',icon:'user',costs:[110,480],benefit:n=>'每天接待 '+(n+1)+' 位泳友'},
  {id:'cafe',name:'海风咖啡吧',icon:'coffee',costs:[90,330,940],benefit:n=>'次日营收 '+INCOME[n]+' 起 · 小费 '+cafe.tipOf(n)+' 起'},
  {id:'tank',name:'水族廊',icon:'drop',costs:[120,560,1680],benefit:n=>n?'泳伴 · '+FISH[n]:'休闲游时有小鱼陪伴'}
];
const MAX_DRINK_PAY=cafe.maxPay(FACILITIES[1].costs.length);
const GUESTS=[
  ['beam','小满','刚学会漂，今天想试试游远些。','meters',50,'游满 50 米',35,'从池边回头看，原来我也能游这么远。'],
  ['bob','阿澄','帮我找找，水里藏了什么颜色？','notes',1,'发现 1 次水景',30,'装进信封里，寄给没来过海边的人。'],
  ['veteran','周叔','老搭档住院了，今天陪我慢慢游吧。','seconds',75,'游满 75 秒',45,'下周他也能来了，咱们换大一点的桌。'],
  ['goggles','阿渡','明天参加接力，转身总慢半拍。','turns',4,'完成 4 次折返',55,'脚底碰到墙的那一刻，我听见了掌声。'],
  ['ponytail','小乔','试镜前想在水里练练呼吸。','breaths',12,'换气 12 次',45,'原来台词也有自己的浪。'],
  ['whitecap','苏禾','一左一右，和我的节拍器比一比。','chain',14,'交替连划 14 次',45,'把这段拍子录进下一首歌里。'],
  ['curls','南夏','工作室停电了，今天就泡在这里。','meters',180,'游满 180 米',65,'来电了。可我已经不急着回去了。'],
  ['dawn','宁姨','我起了个大早，就为再看一次水景。','notes',3,'发现 3 次水景',55,'相册里最喜欢的还是有水花的那张。'],
  ['freckles','小满的姐姐','弟弟说他能一口气游上一分钟。','streak',60,'连续游 60 秒',50,'这回我们打成平手了。'],
  ['lifeguard','海风教练','想练练手臂的耐力吗？','strokes',120,'划水 120 次',70,'不追秒表的那一趟，反而最稳。'],
  ['racer','子昂','这条水道有人破过纪录吗？','swift0',12,'保持 1.8 m/s 游 12 米',60,'下次在落日湾碰面，输的人请咖啡。'],
  ['medal','嘉树','最后一场了，再陪我游一程吧。','meters',300,'游满 300 米',100,'以后不为奖牌，也想每天来这里。']
].map(([face,name,request,stat,goal,task,pay,reply])=>({face,name,request,stat,goal,task,pay,reply}));
const MAX_VISIT_PAY=Math.max(...GUESTS.map(g=>g.pay))+30+MAX_DRINK_PAY;
const THEMES={
  sunset:['海面碎金','云层豁开一条缝。今天的最后一点阳光，落在你摊开的手心。','翻过黄昏','脚尖轻轻一蹬，身后的太阳便沉进了水里。','在落日湾完成 1 次完美蹬壁','kicks',1,'远岸的灯','月亮升起时，对岸的灯一盏盏飘进了夜空。',250],
  rain:['一场檐雨','没人催你出发。屋檐的最后一滴水，刚好落在耳边。','听见庭院','手指不动了。细听，雨从瓦檐落到石阶，最后才落进池心。','在庭中松手静浮 6 秒','float',6,'雨后青苔','雨停后，连石阶都比来时绿了一点。',180],
  baths:['星落拱顶','有人把星图铺上屋顶，有人把它拆成一池波纹。','蓝金回声','每一划，都有一条金线从掌心游过去。','在浴场交替连划 18 次','chain',18,'旧城的潮','这座城的第一场潮水，今天还在石缝里回响。',350],
  station:['深海回电','水下站只收得到短促的回声。隔着舷窗，有谁回答了你。','信号往返','去时灯光一盏一盏亮起，回程它们认出了你。','在悬海站完成 3 次折返','turns',3,'远洋来客','那道影子已经游了几千里，恰好与你共用这一段航路。',450],
  aurora:['极光入水','第一次抬头看见雪，第二次看见山，第三次，天空自己亮了。','绕岛长歌','绕过背风的雪松，熟悉的山峰又回到眼前。','在环湖水道交替连划 50 次','chain',50,'不落的星','游到月亮另一边，那颗星仍在原处等你。',600],
  canyon:['赤岩余晖','最后一线霞光滑过石壁，温热的雾气贴着水面散开。','穿过峡谷','太阳钻过石门的那一刻，你正好追上它。','在温泉保持 1.8 m/s 游 20 米','swift0',20,'地心的信','水从岩层深处赶来，把一封温暖的信交给你。',400],
  reef:['海下初见','把耳朵浸进海里，远处的鲸正唱着一首很慢的歌。','同路的旅伴','海龟认得这条路。我们曾在同一片海草旁歇脚。','鲸歌岛同一圈邂逅 3 种海洋生物','sightings',3,'跃过石门','游到第三圈，我也记住了它们跃出水面的节拍。',450]
};
const CARDS=VENUES.flatMap(v=>{
  const [title,line,detail,moment,task,stat,n,final,story,meters]=THEMES[v.id];
  return [
    [title,line,v.hint,'notes',1,30],
    [detail,moment,task,stat,n,50],
    [final,story,'在'+v.name+'累计游满 '+meters+' 米','meters',meters,90]
  ].map(([name,text,hint,key,goal,coins],j)=>({id:v.id+'_'+j,venue:v.id,index:j,name,text,hint,key:'all.'+key+':'+v.id,goal,coins}));
});
const NIGHT_STAMPS=3;
const hasOwn=(o,k)=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k);
function normalize(raw){
  const o=obj(raw),levels={},served={},cards={},drinks={};
  for(const f of FACILITIES)levels[f.id]=Math.min(f.costs.length,int(obj(o.levels)[f.id]));
  for(const g of GUESTS)if(obj(o.served)[g.face])served[g.face]=1;
  for(const face in served){
    const receipt=obj(obj(o.drinks)[face]);
    if(receipt.coins)drinks[face]={coins:Math.min(MAX_DRINK_PAY,int(receipt.coins)),perfect:!!receipt.perfect,extra:!!receipt.extra};
  }
  for(const c of CARDS)if(Number.isSafeInteger(obj(o.cards)[c.id]))cards[c.id]=o.cards[c.id];
  return {levels,served,cards,drinks,cups:int(o.cups),perfect:int(o.perfect),friends:counters(o.friends),cash:int(o.cash),visits:int(o.visits),
    firstDay:Number.isSafeInteger(o.firstDay)&&Math.abs(o.firstDay)<1e8?o.firstDay:null,fish:Math.min(int(o.fish),levels.tank),
    night:!!o.night&&Object.keys(cards).length>=NIGHT_STAMPS,cover:hasOwn(cards,o.cover)?o.cover:''};
}
function createHouse(state,read){
  const count=()=>Object.keys(state.cards).length;
  const seats=()=>1+state.levels.desk;
  const occupied=()=>Object.keys(state.served).length;
  const returns=()=>read('day.meters')>=25-1e-7?INCOME[state.levels.cafe]+10*(occupied()+Object.keys(state.drinks).length):0;
  function nextDay(day){
    const oldCash=state.cash;
    state.cash=returns();
    state.served={};state.drinks={};
    if(state.firstDay==null)state.firstDay=day;
    return oldCash;
  }
  function visitors(day){
    // One easy, one medium and one demanding request. The first swim always
    // qualifies for a booking, whichever venue the swimmer chose.
    const groups=[GUESTS.slice(0,2),GUESTS.slice(2,6),GUESTS.slice(6)];
    return groups.map((group,index)=>{
      const g=group[index===0&&state.firstDay===day?0:hash(day,'visitors',index)%group.length];
      const times=state.friends[g.face]||0,tier=times>=6?3:times>=3?2:times>=1?1:0;
      const value=Math.min(g.goal,whole(read('day.'+g.stat)));
      const served=!!state.served[g.face],full=occupied()>=seats();
      const drink=served?order(day,g.face):null;
      return {...g,value,served,drink,tier,times,full,ready:value>=g.goal&&!served&&!full,reward:g.pay+tier*10};
    });
  }
  function serve(day,face){
    const guest=visitors(day).find(g=>g.face===face);
    if(!guest?.ready)return null;
    state.served[face]=1;
    state.friends[face]=guest.times+1;state.visits++;
    return {coins:guest.reward,name:guest.name,reply:guest.reply};
  }
  function order(day,face){
    if(!Object.prototype.hasOwnProperty.call(state.served,face))return null;
    return cafe.order(day,face,state.levels.cafe,state.drinks[face]);
  }
  function finishDrink(day,face,portion){
    const receipt=cafe.judge(order(day,face),portion);
    if(!receipt)return null;
    state.drinks[face]=receipt;
    state.cups++;
    if(receipt.perfect)state.perfect++;
    return {...receipt};
  }
  function extra(face,count,pay=false){
    const receipt=state.drinks[face];
    if(!receipt?.coins||receipt.extra)return 0;
    if(pay)receipt.extra=true;
    return count*receipt.coins;
  }
  function facilities(){
    return FACILITIES.map(f=>{
      const level=state.levels[f.id],cost=f.costs[level]||0;
      return {id:f.id,name:f.name,icon:f.icon,level,max:f.costs.length,cost,
        benefit:f.benefit(level),next:cost?f.benefit(level+1):''};
    });
  }
  function upgrade(id,coins,quoted){
    const f=facilities().find(x=>x.id===id);
    if(!f?.cost||coins<f.cost||quoted!==f.cost)return false;
    state.levels[id]++;
    if(id==='tank')state.fish=state.levels.tank;
    return true;
  }
  function album(){
    return CARDS.map(card=>{
      const value=Math.min(card.goal,whole(read(card.key)));
      return {...card,value,collected:state.cards[card.id]!=null,date:state.cards[card.id],ready:value>=card.goal&&state.cards[card.id]==null};
    });
  }
  function collect(id,day){
    const card=album().find(c=>c.id===id);
    if(!card?.ready)return null;
    state.cards[id]=day;
    if(!state.cover)state.cover=id;
    const unlocked=count()===NIGHT_STAMPS;
    if(unlocked)state.night=true;
    return {coins:card.coins,unlocked};
  }
  function select(kind,value){
    if(kind==='cover'&&hasOwn(state.cards,value))state.cover=value;
    else if(kind==='fish'&&Number.isInteger(value)&&value>=0&&value<=state.levels.tank)state.fish=value;
    else if(kind==='night'&&count()>=NIGHT_STAMPS)state.night=!!value;
    else return false;
    return true;
  }
  function info(day){
    const guests=visitors(day),today=returns();
    return {guests,facilities:facilities(),seats:seats(),occupied:occupied(),cash:state.cash,today,
      base:INCOME[state.levels.cafe],cups:state.cups,perfect:state.perfect,visits:state.visits,friends:Object.keys(state.friends).length,
      fish:state.fish,choices:FISH.slice(0,state.levels.tank+1),cover:state.cover,stamps:count(),
      night:state.night,nightNeed:NIGHT_STAMPS,canMix:guests.some(g=>g.drink&&!g.drink.receipt),canServe:guests.filter(g=>g.ready).length};
  }
  return {nextDay,visitors,serve,order,finishDrink,extra,facilities,upgrade,select,collect,album,info,
    withdraw(){const coins=state.cash;state.cash=0;return coins;},
    ready:day=>state.cash>0||visitors(day).some(g=>g.ready||g.drink&&!g.drink.receipt)||album().some(c=>c.ready)};
}
module.exports={normalize,createHouse,CARDS,GUESTS,FACILITIES,FISH,MAX_VISIT_PAY};
