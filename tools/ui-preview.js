// 界面预览页：不启动 3D，用场馆图垫底逐个看界面。
// 地址参数：?screen=shop&state=legend&venue=rain&inset=44&capsule=1&hands=1&chrome=0
//   screen 界面；state 该界面的变体；venue 垫底的馆；
//   inset 模拟左右刘海安全区（px）；bottom 模拟底部横条安全区（px）；capsule=1 画出宿主右上角的菜单胶囊（88×34，离安全区 16）；capsule=0 按没有胶囊排版；
//   hands=1 叠一层泳中双手和拇指落点的示意（只为检查 HUD 让位）；chrome=0 隐藏顶部切换器；
//   still=1 关掉动画（截图用）；t=毫秒 把所有动画暂停在这一刻（逐帧看动效）；press=选择器 给匹配的元素加按下态。
// 点击任何按钮都会飘出它上报的动作名，部分动作在这里做了最小的串联，方便走查。
import * as UI from './ui/index.js';
import {progressMotion} from './ui/progress-motion.js';
import * as FX from './ui/fixtures.js';

const q=new URLSearchParams(location.search);
const S={screen:q.get('screen')||'lobby',state:q.get('state')||'',venue:q.get('venue')||'sunset',inset:+q.get('inset')||0,bottom:+q.get('bottom')||0,chrome:q.get('chrome')!=='0',still:q.get('still')==='1',
  capsule:q.get('capsule')||'',hands:q.get('hands')==='1',t:q.has('t')?+q.get('t'):null,press:q.get('press')||''};
// 截静帧和逐帧看的时候，跳动的数字不自己跑：still 直接是终值，t= 由 freeze() 摆到那一刻
if(S.still||S.t!=null)UI.motion.on=false;
let F;
const reset=()=>{F=JSON.parse(JSON.stringify({...FX}));};
reset();

const stage=document.getElementById('stage'),bgEl=document.getElementById('bg');
const ui=UI.createUI(document.getElementById('ui'),onAct);
ui.useProgressMotion(progressMotion);
const venueOf=id=>F.venues.find(v=>v.id===id)||F.venues[0];
const lobbyData=()=>{const d=F.lobby;d.selected=S.venue;return d;};
const hudData=()=>{const d=F.hud,v=venueOf(S.venue);d.venue={id:v.id,name:v.name,length:v.length,loop:v.loop};d.lap.length=v.length;d.lap.value=Math.min(d.lap.value,v.length);return d;};

// 广告不可用时各界面拿到的数据：所有「看广告」的入口都靠各自的数据标志关掉，界面不会留下点了没反应的按钮
function noAds(){
  F.wardrobe.earnCoins=false;
  [F.lobby,F.wardrobe].forEach(d=>{d.topup={coin:false,ticket:false};});
  F.lobby.tickets=0;F.lobby.chest=null;F.lobby.venues.forEach(v=>{if(v.state==='trial')v.state='locked';});
  F.result.sponsor=0;F.lobby.boost=null;F.checkin.canDouble=false;F.tasks.swapsLeft=0;F.popReward.canDouble=false;
  F.gear.forEach(g=>g.trial=false);F.wardrobe.items.forEach(g=>{g.trial=false;g.discount=false;g.cover='';});
  F.topup.offers=F.topup.offers.filter(o=>!o.ad);F.tasks.list.forEach(t=>t.swap=false);
}
// 没有宿主昵称和设置链接时，仍可参加本地泳赛。
function launch(){
  F.lobby.player.name='';F.lobby.learn=true;
  F.lobby.rewards={slots:[{label:'签到',icon:'gift',coins:30,count:1,id:'sign'}],count:1};
  F.lobby.feature.rank={state:'local'};
  F.lobby.wallet={tickets:3,coins:0};
  Object.assign(F.settings,{playerId:'',links:[],version:'1.0'});
}
const lobbyBase=()=>UI.renderLobby(lobbyData());

// 每个界面：name 显示名；states 变体；view() 返回各层节点 {base, panel, pop}
const SCREENS={
  lobby:{name:'主界面',states:['','escort','asis','trial','free','locked','noticket','vip','wait','launch','two','mail','none','noads','noads-noticket','launch-locked'],view(st){
    if(/^launch/.test(st))launch();
    if(/^noads/.test(st)){launch();noAds();}
    const d=lobbyData(),v=d.venues.find(x=>x.id===S.venue)||d.venues[0];   // 改的是大厅自己那份场馆数据
    if(st!=='asis'){v.state=st==='trial'?'trial':/locked/.test(st)?'locked':'open';if(v.state!=='open'&&!v.unlock)v.unlock='泳社 14 级解锁';if(v.state==='open'&&!v.best&&st==='')v.best=860;}
    if(/noticket/.test(st))d.wallet.tickets=0;
    if(st==='escort'){d.escort=true;v.best=50;}
    if(st==='two'){d.rewards.slots=d.rewards.slots.slice(0,2);d.rewards.count=2;}
    if(st==='none')d.rewards={slots:[],goal:{left:287,coins:200}};
    if(st==='mail'){
      d.banner={text:'小满的姐姐的回礼',mail:'lily'};d.wallet.coins=12500;d.player.name='一位游泳运动员';
      d.feature.rank={state:'online',place:'1000+'};
    }
    if(st==='vip'){d.vip=d.freeEntry=true;d.tickets=0;}
    if(st==='wait')d.chest={state:'wait',coins:'20–60',seconds:5025,left:2};
    if(st==='free'){v.free=true;d.ticketCost=0;}
    return {base:UI.renderLobby(d)};
  }},
  // 默认态只看常驻的东西；intro 是刚划起来（任务条亮几秒）；feedback 把几种偶发反馈一次全摆出来；
  // glide / boost / sprint / winded 是四个挡位和岔气；fx-* 是正中的一行话（驱动层都用 combo 发，短的是喝彩、长的是说明）；
  // bare 是数据里没有 pace；live 用 updateHud 把一份数据改成另一份，核对就地更新
  hud:{name:'泳中 HUD',states:['','feedback','find','mile','intro','hint','glide','boost','sprint','winded','fx-sprint','fx-winded','fx-rushed','fx-long','bare','live'],view(st){
    const d=hudData(),sp=(o,p)=>{d.speed={...d.speed,...o};d.pace={...d.pace,...p};};
    if(st==='hint'){d.hint='左右交替轻点，或向下划水';d.combo=0;sp({value:0,spm:0,zone:'glide'},{gear:0,gearName:'滑行',rhythm:0});}
    if(st==='glide'){d.combo=0;sp({value:.9,spm:0,zone:'glide'},{gear:0,gearName:'滑行',rhythm:.17});}
    if(st==='boost'){d.combo=21;sp({value:2.5,spm:58,zone:'cruise',best:2.5},{gear:2,gearName:'加速',rhythm:.83,stamina:.9});}
    if(/sprint$/.test(st)){d.combo=38;sp({value:3.1,spm:74,zone:'sprint',best:3.1},{gear:3,gearName:'冲刺',rhythm:1,stamina:.62});}
    if(/winded$/.test(st)){d.combo=0;sp({value:1.4,spm:30,zone:'cruise',best:3.1},{gear:1,gearName:'岔气',rhythm:0,stamina:.08,winded:true});}
    if(/rushed$/.test(st)){d.combo=0;sp({value:1.5,spm:96,zone:'cruise'},{rhythm:0});}
    if(st==='bare')delete d.pace;
    let base;
    if(st==='live'){
      // 先按另一份数据画出来，再只用就地更新改成这一份：两条路的结果应该一样
      const from=JSON.parse(JSON.stringify(d));
      Object.assign(from,{distance:3,coins:0,combo:0,lap:{index:1,value:3,length:d.lap.length}});
      from.speed={...from.speed,value:.4,spm:0,zone:'glide',best:.4};from.pace={gear:0,gearName:'滑行',stamina:1,winded:false,rhythm:0};
      base=UI.renderHud(from);
      d.combo=38;d.task={...d.task,value:164};sp({value:3.1,spm:74,zone:'sprint',best:3.1},{gear:3,gearName:'冲刺',rhythm:1,stamina:.62});
      base.querySelectorAll('.fx:not(.fx-task)').forEach(n=>n.remove());
      UI.updateHud(base,d);
      const t=base.querySelector('.fx-task');if(t)t.style.animation='none';
      return {base};
    }
    base=UI.renderHud(d);
    base.querySelectorAll('.fx').forEach(n=>n.remove());
    if(st==='find'||st==='mile'){
      const won=st==='mile';
      d.goal={at:25,left:won?0:7,coins:10};
      d.find={token:'sample',id:won?'swim_day':'swim_find',label:won?'25 米达成':'水中惊喜',coins:won?70:60,includesBase:won};
      UI.updateHud(base,d);
    }
    if(st==='intro')UI.hudFeedback(base,{kind:'task',...d.task},{sticky:true});
    if(st==='feedback')d.feedback.concat({kind:'task',...d.task}).forEach(f=>UI.hudFeedback(base,f,{sticky:true}));
    const SAY={'fx-sprint':'冲刺！','fx-winded':'岔气了，放慢缓一缓','fx-rushed':'太快了，手臂跟不上','fx-long':'每日任务完成 在落日湾触发一次水景'};
    if(SAY[st])UI.hudFeedback(base,{kind:'combo',text:SAY[st]},{sticky:true});
    return {base};
  }},
  rewards:{name:'奖励中心',states:['','cleared'],view(st){
    const d=F.rewards;
    if(st==='cleared'){d.rows=d.rows.filter(r=>!r.take);d.count=0;d.receipt='+120 金币 · +20 经验';}
    return {panel:UI.renderRewards(d)};
  }},
  result:{name:'离馆结算',states:['','escort','escorted','practice','plain','levelup','noads','wish','wish-ready','first','today'],view(st){
    if(st==='noads')noAds();
    const d=F.result,v=venueOf(S.venue);d.venue={id:v.id,name:v.name,thumb:v.thumb};
    if(['escort','escorted','practice'].includes(st))d.letter=null;
    if(st==='escort')d.escort=true;
    if(st==='escorted')Object.assign(d,{escorted:{coins:35,together:23},distance:25,xp:25,laps:1,coins:2,island:'first',records:{}});
    if(st==='practice')d.practice={flips:12,pulls:120,grips:115};
    d.rewards={count:12,goal:{left:257,coins:200}};d.wallDuos=st==='escorted'?0:12;
    if(['first','today'].includes(st))d.island=st;
    if(st.startsWith('wish'))d.wish={...F.wish,need:st==='wish'?F.wish.need:0};
    if(st==='plain'){d.records={distance:false,topSpeed:false};d.distance=310;d.laps=12;d.coins=62;d.xp=40;d.level.xp=380;}
    if(st==='levelup'){d.xp=260;d.level={from:4,level:5,start:0,xp:123,xpNext:1600};}
    return {panel:UI.renderResult(d)};
  }},
  shop:{name:'商店',states:['','legend','afford','source','owned','stamp','nail','nail-owned','nail-worn','nail-bare','nail-none','watch','trying','noads','poor','wish','cover'],view(st){
    if(st==='cover')return {base:lobbyBase(),panel:UI.renderWardrobe(F.gapShop)};
    if(st==='noads'||st==='poor')noAds();
    const d=F.wardrobe;d.mode='shop';
    const it=id=>d.items.find(g=>g.id===id);
    if(st==='legend'||st==='poor')d.selected='moon_well';
    if(st==='wish'){d.slot=F.wish.slot;d.selected=F.wish.id;it(d.selected).wished=true;}
    if(st==='watch'){d.slot='watch';d.selected='dive_basic';}
    if(st==='afford')d.selected='tide_chain';
    if(st==='source')d.selected='corona';
    if(st==='owned')d.selected='jade_ring';
    if(st==='stamp')d.selected='sea_glass';
    if(st==='trying'){Object.assign(it('aurora_trail'),{trial:false,trying:true,desc:'试戴中，下次入馆时戴上，离馆后归还'});}
    if(/^nail/.test(st)){d.slot='nail';d.selected=st==='nail-owned'?'nail_tea':st==='nail-worn'?'nail_nude':st==='nail-none'?'nail_none':'nail_mermaid';}
    if(st==='nail-bare'){it('nail_nude').equipped=false;it('nail_none').equipped=true;d.selected='';}
    return {base:lobbyBase(),panel:UI.renderWardrobe(d)};
  }},
  locker:{name:'更衣室',states:['','nail','nail-bare'],view(st){
    const d=F.wardrobe;d.mode='locker';
    if(/^nail/.test(st)){d.slot='nail';d.selected='';}
    if(st==='nail-bare'){d.items.find(g=>g.id==='nail_nude').equipped=false;d.items.find(g=>g.id==='nail_none').equipped=true;}
    if(!d.items.some(g=>g.id===d.selected&&g.owned&&g.slot===d.slot))d.selected=st===''?'jade_ring':'';
    return {base:lobbyBase(),panel:UI.renderWardrobe(d)};
  }},
  achievements:{name:'成就',states:['','secret','mid','skill','club','quiet'],view(st){
    const d=F.achievements;
    if(st==='secret')d.tab='secret';
    if(st==='skill')d.tab='skill';
    if(st==='club')d.tab='club';
    if(st==='quiet'){d.rows.forEach(r=>{if(r.state==='claim')r.state='doing';});d.claimTotal.amount=0;d.tabs.forEach(t=>t.badge=0);}
    const panel=UI.renderAchievements(d);
    if(st==='mid')requestAnimationFrame(()=>{const s=panel.querySelector('.scroll');if(s)s.scrollTop=s.scrollHeight*.45;});
    return {base:lobbyBase(),panel};
  }},
  tasks:{name:'任务',states:['','weekly','noads'],view(st){
    if(st==='noads')noAds();
    const d=F.tasks;
    if(st==='weekly'||d.tab==='weekly'){d.tab='weekly';d.resetSeconds=273600;d.swapsLeft=0;d.list=F.weeklyTasks;}
    return {base:lobbyBase(),panel:UI.renderTasks(d)};
  }},
  logbook:{name:'我的泳历',states:['','empty','past','done','photo'],view(st){
    return {base:lobbyBase(),panel:UI.renderLogbook(F.logbook[st]||F.logbook.today)};
  }},
  checkin:{name:'签到',states:['','claimed','day7','noads'],view(st){
    if(st==='noads')noAds();
    const d=F.checkin;
    if(st==='claimed')d.days.find(x=>x.state==='today').state='claimed';
    if(st==='day7')d.days.forEach((x,i)=>x.state=i<6?'done':'today');
    return {base:lobbyBase(),panel:UI.renderCheckin(d)};
  }},
  swimmer:{name:'选手',states:['','edit','male','bare','full'],view(st){
    const d=F.swimmer;if(st!=='keep')d.first=st!=='edit';
    if(st==='male'){d.selected='male';d.archive=true;}
    if(st==='bare')d.nails=[];
    if(st==='full'){d.first=false;d.nails=F.gear.filter(g=>g.slot==='nail');}
    return {panel:UI.renderSwimmer(d)};
  }},
  avatar:{name:'头像',states:['','photo','brokenphoto','low'],view(st){
    const d=F.avatar;
    if(st==='photo'){d.photo='venues/thumbs/rain.webp';d.selected='host';}
    if(st==='brokenphoto'){d.photo='nope.webp';d.selected='host';}
    if(st==='low')d.items.forEach(a=>{a.locked=a.level>1;});
    return {base:lobbyBase(),panel:UI.renderAvatar(d)};
  }},
  pause:{name:'暂停',states:['','trial','notask','reef','pc'],view(st){
    const d=F.pause,v=venueOf(S.venue);d.venue={id:v.id,name:v.name};d.trial=st==='trial';
    if(st==='notask')d.task=null;
    if(st==='pc')d.keyboard=true;
    if(st==='reef')Object.assign(d,{guide:true,camera:true,invite:'小满的姐姐',venue:{id:'reef',name:'鲸歌岛',loop:true}});
    return {base:UI.renderHud(hudData()),panel:UI.renderPause(d)};
  }},
  settings:{name:'设置',states:['','launch','mute','novibrate'],view(st){
    if(st==='launch'||st==='novibrate')launch();
    if(st==='mute')F.settings.music=0;
    if(st==='novibrate'){F.settings.canVibrate=false;F.settings.vibrate=false;F.settings.version='';}
    return {base:lobbyBase(),panel:UI.renderSettings(F.settings)};
  }},
  reward:{name:'领奖演出',states:['','single','paid','chest','gear','nail','levelup','unlock','vip','noads'],view(st){
    if(st==='noads')noAds();
    const d={gear:F.popGear,nail:F.popNail,levelup:F.popLevel,unlock:F.popUnlock,vip:F.popVip,chest:F.popChest}[st]||F.popReward;
    if(st==='single'){d.rewards=d.rewards.slice(0,1);d.canDouble=false;}
    if(st==='paid'){d.canDouble=false;d.totals={coin:12500,ticket:8,level:15,remain:1200};}
    return {base:lobbyBase(),pop:UI.renderReward(d)};
  }},
  confirm:{name:'确认框',states:['','escort','dive','buy','nail','danger','cover','funded'],view(st){
    if(st==='escort')return {pop:UI.renderConfirm({title:'小满 · 第一次游到对岸',face:'beam',text:'我刚学会用浮板打腿。你能陪我游完这 25 米吗？游快了，记得等我一下。',ok:'免券陪游',cancel:'稍后再来',act:'begin'})};
    if(st==='dive')return {pop:UI.renderConfirm({title:'落日湾 · 跳台训练',text:'按住蓄力，听到提示音松开起跳。入水后交替向内下划，接近池壁时快划翻转。使用 1 张泳券，不计竞速成绩。',ok:'上跳台',cancel:'返回',act:'begin'})};
    if(st==='cover')return {panel:UI.renderWardrobe(F.gapShop),pop:UI.renderConfirm(F.gapPrompt)};
    if(st==='funded')return {pop:UI.renderConfirm({...F.confirmBuy,receipt:'到账 +76 金币',text:'开业礼第 3 天也可领取',gear:F.gapPrompt.gear,cost:{kind:'coin',amount:F.gapPrompt.price}})};
    if(st==='buy'||st==='nail'){
      const d=F.confirmBuy;
      if(st==='nail'){d.gear=F.gear.find(g=>g.id==='nail_red');d.cost.amount=280;F.wardrobe.slot='nail';F.wardrobe.selected='nail_red';}
      return {base:lobbyBase(),panel:UI.renderWardrobe(F.wardrobe),pop:UI.renderConfirm(d)};
    }
    const d=F.confirm;if(st==='danger')d.tone='danger';
    return {base:UI.renderHud(hudData()),pop:UI.renderConfirm(d)};
  }},
  topup:{name:'领金币/泳券',states:['','ticket','empty','refill'],view(st){
    const d=st==='refill'?F.refill:F.topup;d.kind=st==='ticket'||st==='refill'?'ticket':'coin';
    if(st==='empty')d.offers=[];
    return {base:lobbyBase(),pop:UI.renderTopup(d)};
  }},
  busy:{name:'等待',states:[''],view(){return {base:lobbyBase(),pop:UI.renderBusy(F.busy)};}},
  rank:{name:'排行榜',states:['','sprint','local','near','wide','week','turnover','praise'],view(st){
    const d=F.neighbours[st]||(st==='local'?F.personal:st==='sprint'?F.sprint:F.rank);
    return {base:lobbyBase(),panel:UI.renderRank(d)};
  }},
  calendar:{name:'赛程',states:['','spring','won','gift'],view(st){
    const d=F.calendars[st==='spring'?0:3];
    if(st==='gift')Object.assign(d.season,{due:120,won:true,count:3});
    if(st==='won')Object.assign(d.season,{won:true,count:12});
    return {panel:UI.renderCalendar(d)};
  }},
  events:{name:'泳赛',states:['','sprint','lake','pacer','ranked'],view(st){
    const d=st==='pacer'?F.pacer:F.events[st==='lake'?2:st==='sprint'?1:0];
    if(st==='ranked')d.rank={state:'online',place:'1000+'};
    return {panel:UI.renderEvents(d)};
  }},
  podium:{name:'完赛',states:['','escort','noads','wish','wish-ready','wish-guest','first','tomorrow','today'],view(st){
    F.podium.island=['first','today','tomorrow'].includes(st)?st:'';
    if(st==='escort')Object.assign(F.podium,{escort:true,sponsor:90,island:'first',desk:F.firstDesk});
    if(st==='noads')F.podium.sponsor=0;
    if(st.startsWith('wish'))F.podium.wish={...F.wish,need:st==='wish'?F.wish.need:0};
    if(st==='wish-guest')Object.assign(F.podium,{coins:252,xp:100,milestone:200,ticket:true,wish:{...F.wish,need:82},welcome:'小满的姐姐',invitation:'接待 +80 金币'});
    return {panel:UI.renderPodium(F.podium)};
  }},
  nature:{name:'观海手记',states:['','trial','part','full','active'],view(st){return {panel:UI.renderNature(F.nature[st]||F.nature.locked)};}},
  report:{name:'战报',states:['','log','nature'],view(st){return {panel:UI.renderReport(st==='log'?F.logCard:st==='nature'?F.wildlife:F.report)};}},
  club:{name:'泳社',states:['','build','album','fund'],view(st){return {panel:UI.renderClubhouse(st==='fund'?F.business.house:{...F.club,tab:st||'guests'})};}},
  business:{name:'营业台',states:['','gifts','wish','return','noads','noads-gifts','noads-wish','cover'],view(st){
    if(st==='cover')return {panel:UI.renderBusiness(F.gapWindow)};
    const d=st.startsWith('noads')?F.quietDesk:st==='return'?F.returnee:F.business;
    return {panel:UI.renderBusiness(st.endsWith('gifts')||st==='return'?d.gifts:st.endsWith('wish')?d.wish:d.orders)};
  }},
  voyages:{name:'泳伴巡游',states:['','noads','start','gold'],view(st){
    const d=(st==='noads'?F.quietDesk:st==='start'?F.returnee:F.business).voyages;
    if(st==='gold'){d.stamps=d.total;d.routes.forEach(r=>{r.stamped=true;r.used=true;});}
    return {panel:UI.renderVoyages(d)};
  }},
  letters:{name:'泳友来信',states:['','tomorrow','gift','read'],view(st){return {panel:UI.renderLetters(F.letters[this.states.indexOf(st)])};}},
  postcards:{name:'水景册',states:[''],view(){return {panel:UI.renderPostcards(F.postcards)};}},
  drink:{name:'咖啡吧',states:['','served','opening'],view(st){return {panel:UI.renderBar(st==='opening'?{...F.served,next:'查看开张方案'}:st==='served'?F.served:F.drink)};}},
  camera:{name:'取景',states:[''],view(){return {panel:UI.renderCamera({zoom:1,hands:true})};}},
  fitting:{name:'上手预览',states:['','bought','wish','cover'],view(st){
    if(st==='cover')return {panel:UI.renderFitting({item:F.gapShop.items.find(g=>g.id===F.gapShop.selected),coins:F.gapShop.wallet.coins,many:true,zoom:1})};
    const item=F.gear.find(g=>g.id===(st==='wish'?F.wish.id:st==='bought'?'jade_ring':'tide_chain'));
    if(st==='wish')item.wished=true;
    return {panel:UI.renderFitting({item,coins:F.walletData.coins,many:true,zoom:1})};
  }},
  portrait:{name:'竖屏提示',states:[''],view(){return {portrait:true};}},
  loading:{name:'加载中',states:['','progress','fail','fail-only'],view(st){
    if(st==='fail'||st==='fail-only'){if(st==='fail-only')F.loadFail.cancel='';return {base:lobbyBase(),pop:UI.renderLoadFail(F.loadFail)};}
    return {base:lobbyBase(),pop:UI.renderLoading(st==='progress'?{text:'准备入水 · 落日湾',hint:'转身时，等双圈重合再轻点蹬壁',progress:.5}:F.loading)};
  }},
  // 飘字在三种场合的位置：大厅、开着面板、开着弹窗（确认框 / 领奖）
  toasts:{name:'飘字',states:['','panel','pop','reward'],view(st){
    setTimeout(()=>F.toasts.slice(0,st?1:3).forEach(t=>{const n=ui.toast(t.text,{tone:t.tone,ic:t.icon,hold:0});n.style.animationPlayState='paused';n.style.animationDelay='-.5s';}),30);
    return {base:lobbyBase(),panel:st==='panel'||st==='pop'?UI.renderWardrobe(F.wardrobe):null,pop:st==='pop'?UI.renderConfirm(F.confirmBuy):st==='reward'?UI.renderReward(F.popReward):null};
  }}
};

function render(){
  if(!SCREENS[S.screen])S.screen='lobby';
  const def=SCREENS[S.screen];
  let v;
  delete ui.root.dataset.error;
  try{v=def.view(S.state);}catch(e){console.error(e);ui.root.dataset.error=e.message;v={};}
  ui.root.querySelectorAll('.toast').forEach(n=>n.remove());
  ui.show('base',v.base||null);ui.show('panel',v.panel||null);ui.show('pop',v.pop||null);ui.portrait(!!v.portrait);
  bgEl.style.backgroundImage='url(venues/card_'+venueOf(S.venue).id+'_0.webp)';
  document.getElementById('ui').style.setProperty('--inset',S.inset+'px');
  S.bottom?document.getElementById('ui').style.setProperty('--sb',S.bottom+'px'):document.getElementById('ui').style.removeProperty('--sb');
  document.body.classList.toggle('pv-still',S.still);
  stage.querySelectorAll('.pv-notch,.pv-edge,.pv-capsule,.pv-hands').forEach(n=>n.remove());
  // 宿主胶囊：默认按界面层自己的估计值排版；capsule=1 再把它画出来，capsule=0 告诉界面没有胶囊
  ui.setCapsule(S.capsule==='0'?null:undefined);
  if(S.capsule==='1')stage.insertAdjacentHTML('beforeend',`<i class="pv-capsule" style="right:${S.inset+16}px"><b></b><b></b></i>`);
  if(S.hands)stage.insertAdjacentHTML('beforeend',HANDS);
  if(S.inset){
    stage.insertAdjacentHTML('beforeend',`<i class="pv-notch l"></i><i class="pv-edge" style="left:${S.inset}px"></i><i class="pv-edge" style="right:${S.inset}px"></i>`);
  }
  const p=new URLSearchParams();
  p.set('screen',S.screen);if(S.state)p.set('state',S.state);p.set('venue',S.venue);
  if(S.inset)p.set('inset',S.inset);if(S.bottom)p.set('bottom',S.bottom);if(S.capsule)p.set('capsule',S.capsule);if(S.hands)p.set('hands','1');
  if(!S.chrome)p.set('chrome','0');if(S.still)p.set('still','1');if(S.t!=null)p.set('t',S.t);if(S.press)p.set('press',S.press);
  history.replaceState(null,'','?'+p);
  drawer();
  freeze();
}
// 泳中画面里的双手（底部正中向前伸）和两只拇指的落点，按真实画面的大致位置画
const HANDS=`<svg class="pv-hands" viewBox="0 0 640 360" preserveAspectRatio="none"><g fill="rgba(255,120,90,.28)" stroke="rgba(255,120,90,.9)" stroke-width="1.5" stroke-dasharray="5 4"><path d="M250 360C250 300 262 235 292 178c8-14 24-12 26 4 4 44-4 118-10 178z"/><path d="M390 360c0-60-12-125-42-182-8-14-24-12-26 4-4 44 4 118 10 178z"/><ellipse cx="70" cy="282" rx="74" ry="62"/><ellipse cx="570" cy="282" rx="74" ry="62"/></g><g fill="#fff" font-size="11" text-anchor="middle"><text x="320" y="340">双手</text><text x="70" y="286">左拇指</text><text x="570" y="286">右拇指</text></g></svg>`;
// t=毫秒：等这一帧画完后把所有动画暂停并拨到同一时刻；press=选择器：加按下态
function freeze(){
  if(S.press)document.querySelectorAll(S.press).forEach(n=>n.classList.add('is-press'));
  if(S.t==null)return;
  UI.countFrame(document.getElementById('ui'),S.t);
  requestAnimationFrame(()=>document.getAnimations().forEach(a=>{try{a.pause();a.currentTime=S.t;}catch(e){}}));
}
function go(screen,state=''){if(SCREENS[screen]){S.screen=screen;S.state=state;reset();render();}}

// 最小串联：让预览能点着走一圈。真正的规则在运营层，这里只是演示数据变了界面跟着变。
const OPEN={club:'club',events:'events',shop:'shop',locker:'locker',achievements:'achievements',tasks:'tasks',checkin:'checkin',rank:'rank',settings:'settings',swimmer:'swimmer'};
function onAct(act,arg){
  ui.toast(arg?act+' · '+arg:act);
  const w=F.wardrobe;
  if(act==='open'&&OPEN[arg])return go(OPEN[arg]);
  if(act==='business'||act==='desk'||act==='operate')return go('business');
  if(act==='voyages')return go('voyages');
  if(act==='tab'&&S.screen==='business')return go('business',arg==='orders'?'':arg);
  if(act==='rank')return go('rank',arg);
  if(act==='shop')return go('shop');
  if(act==='club')return go('club',arg);
  if(act==='close'||act==='cancel')return go(['pause'].includes(S.screen)||S.screen==='confirm'&&!S.state?'hud':S.screen==='confirm'?'shop':'lobby');
  if(act==='venue'){S.venue=arg;return S.screen==='lobby'?(S.state='asis',render()):render();}
  if(act==='nature')return go('nature','part');
  if(act==='card'&&S.screen==='nature')return go('report','nature');
  if(act==='logbook')return go('logbook');
  if(act==='card'&&S.screen==='logbook')return go('report','log');
  if(act==='style'){F.lobby.breast=!F.lobby.breast;return rerender();}
  if(act==='calendar')return go('calendar');
  if(act==='quarter'){F.calendars[3]=FX.calendars[+arg];return rerender();}
  if(act==='standings')return go('rank',arg);
  if(act==='rewards')return go(arg==='sign'?'checkin':'rewards');
  if(act==='banner'||act==='feature'||act==='event')return go('events',arg);
  if(act==='join'||act==='resume'||act==='trial'||act==='first-swim')return go('hud');
  if(act==='pause')return go('pause');
  if(act==='leave')return go(S.screen==='pause'?'confirm':'result');
  if(act==='claim-result'||act==='swim-sponsor'||act==='confirm-swimmer')return go('lobby');
  if(act==='topup')return go('topup',arg==='ticket'?'ticket':'');
  if(act==='slot'){w.slot=arg;w.selected='';return rerender();}
  if(act==='preview'){w.selected=arg;return rerender();}
  if(act==='equip'){const g=w.items.find(x=>x.id===arg);w.items.forEach(x=>{if(x.slot===g.slot)x.equipped=false;});g.equipped=true;return rerender();}
  if(act==='buy')return go('confirm','buy');
  if(act==='tab'){const d=F[S.screen];if(d&&d.tabs){d.tab=arg;return rerender();}}
  if(act==='pick'){F.swimmer.selected=arg;return rerender();}
  if(act==='profile')return go('avatar');
  if(act==='avatar'){F.avatar.selected=arg;if(arg!=='host')F.lobby.player.face=arg;return rerender();}
  if(act==='nail'){F.swimmer.nail=arg;return rerender();}
  if(act==='volume'){const [k,v]=arg.split(':');F.settings[k]=+v;return rerender();}
  if(act==='toggle'){F.settings[arg]=!F.settings[arg];return rerender();}
  if(act==='quality'){F.settings.quality=arg;return rerender();}
  if(act==='fps'){F.settings.fps=+arg;return rerender();}
  if(/^claim/.test(act)||act==='chest'||act==='checkin')return ui.show('pop',UI.renderReward(F.popReward));
  if(act==='ok'||act==='double'||act==='offer')return ui.show('pop',null);
  function rerender(){
    // 保持当前变体之外的数据改动：直接用现有 F 重画，不走 reset
    // 跟控制器一样：同一个界面换了数据重画，第三个参数给 true（不重播入场动画）
    const def=SCREENS[S.screen],v=def.view('keep');
    ui.show('base',v.base||null);ui.show('panel',v.panel||null,true);ui.show('pop',v.pop||null,true);
  }
}

// 顶部切换器
const pv=document.getElementById('pv'),drawerEl=document.getElementById('pv-drawer');
function drawer(){
  pv.style.display=S.chrome?'':'none';
  const b=(label,on,fn)=>`<button class="${on?'on':''}" data-fn="${fn}">${label}</button>`;
  drawerEl.innerHTML=`<h4>界面</h4><div class="row">${Object.entries(SCREENS).map(([k,v])=>b(v.name,k===S.screen,'screen:'+k)).join('')}</div>
<h4>变体</h4><div class="row">${(SCREENS[S.screen].states||['']).map(s=>b(s||'默认',s===S.state,'state:'+s)).join('')}</div>
<h4>场馆底图</h4><div class="row">${F.venues.map(v=>b(v.name,v.id===S.venue,'venue:'+v.id)).join('')}</div>
<h4>安全区</h4><div class="row">${[0,44,59].map(n=>b(n?n+'px 刘海':'无',S.inset===n,'inset:'+n)).join('')}${b('画出宿主胶囊',S.capsule==='1','capsule:'+(S.capsule==='1'?'':'1'))}${b('按无胶囊排版',S.capsule==='0','capsule:'+(S.capsule==='0'?'':'0'))}${b('双手示意',S.hands,'hands:'+(S.hands?'':'1'))}${b('隐藏切换器（chrome=0）',false,'chrome:0')}</div>`;
}
drawerEl.addEventListener('click',e=>{
  const t=e.target.closest('[data-fn]');if(!t)return;
  const [k,v]=t.dataset.fn.split(':');
  if(k==='screen')return go(v);
  if(k==='state'){S.state=v;reset();return render();}
  if(k==='inset')S.inset=+v;else if(k==='chrome')S.chrome=false;else if(k==='hands')S.hands=v==='1';else S[k]=v;
  if(k==='venue')reset();
  render();
});
document.getElementById('pv-toggle').onclick=()=>pv.classList.toggle('open');
render();
