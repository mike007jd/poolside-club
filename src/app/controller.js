'use strict';
// 控制器：决定现在显示哪个界面、面板和弹窗，把界面上报的动作（data-act / data-arg）翻译成对运营层 club 和玩法 game
// 的调用，再用视图模型（model.js）刷新界面。不碰 DOM：界面函数 screens 和容器 ui 由宿主注入，Node 里用桩就能测。
//
//   club     src/meta 的门面
//   game     src/game-core.js：s、standby / show / dive / pause / audio / input / cancel
//   ui       src/ui 的 createUI()：show(layer, node, again)、toast(text, opts)；again 为真表示同一个界面换了数据重画
//   screens  src/ui 的界面函数：renderLobby、renderHud、updateHud、hudFeedback、renderPause…
//            可选 updateLobby(node,d)、updateTopup(node,d)、updateLoading(node,d)、updateTaskClock(node,d)：就地更新，返回 false 表示做不到
//   view     {prepare(venue, swim, entering)}：按需加载，返回 Promise，已就绪时返回空
//   sound    {play(key, gain)}
//   host     {now(), thumb(venueId), vibrate(type), canVibrate, version, suspended(), player() → {name, avatar} 或 null}
//
// 三层：base 是大厅或泳中 HUD；panels 是面板栈（暂停 → 设置，关闭后回到上一层）；pops 是弹窗队列，逐个处理。
// 按需加载时弹窗层是「加载中」（不进队列，队列里有弹窗时让弹窗先）；取不到就排一张「载入失败」。
const M=require('./model.js');
const Cup=require('./competition.js');
const House=require('./clubhouse.js');
const {operations}=require('./business.js');
const {createPlacings}=require('./placings.js');
const {rewardsDesk}=require('./rewards.js');
const {expeditions}=require('./voyages.js');
const {createBar}=require('./cafe.js');
const {cameraPanels}=require('./camera.js');
const {BOARDS,course,activeTarget,medalTarget}=require('../race.js');
const {createFitting}=require('./fitting.js');
const {archivePanel}=require('./archive.js');
const {letterPanel}=require('./letters.js');
const {naturePanel}=require('./nature.js');
const {journalPanel}=require('./logbook.js');
const Tasks=require('./tasks.js');
const {ITEMS}=require('../meta/shop.js');
const {GALLERY,venue:findVenue,unlockHint}=require('../venues.js');
// 每一步能主动取消，超时后另给重试入口。
const LOAD_TIMEOUT=25000;
const FIT_WAIT_MS=240;
// 按日结算的双倍领取，和弹窗跨日作废时的提示。
const DAILY_CLAIMS={task_double:'任务已刷新',distance_double:'泳历已更新，请重新领取',house_double:'营收已更新，请重新领取'};

function createApp({club,game,ui,screens,view={},sound={},host={}}){
  const s=game.s,preview=!!club.preview;
  const now=()=>host.now?host.now():Date.now();
  // 宿主账号的头像地址，没有为空。
  const photo=()=>{const u=host.player&&host.player();return u&&u.avatar||'';};
  const thumb=id=>host.thumb?host.thumb(id):'';
  const image=c=>host.card?.(c.id)||thumb(c.venue);
  const scenic=id=>host.card?.(id+'_0')||thumb(id);
  const network=host.competition,shortcuts=host.shortcuts;
  const record=host.event||(()=>{});
  const perfNow=()=>typeof performance!=='undefined'&&performance.now?Math.round(performance.now()):0;
  const elapsed=()=>Math.max(0,Math.round(host.elapsedSeconds?.()??0));
  const shortErr=e=>String(e?.message||e||'').replace(/\s+/g,' ').trim().slice(0,80);
  const startedNew=!club.hand&&!club.active;
  const isMenuReported=()=>typeof host.menuReported==='function'?!!host.menuReported():!!host.menuReported;
  let menuSent=false,gameStartSent=!!host.gameStartSent,lessonReplay=false;
  let firstStrokeSent=club.read('all.strokes')>0;
  const sentMilestones=new Set();
  if(club.read('all.turns')>0)sentMilestones.add('first_turn');
  if(club.read('all.lengths')>0)sentMilestones.add('first_lap');
  if(club.read('all.kicks')>0)sentMilestones.add('first_wall_kick');
  if(club.read('all.notes')>0)sentMilestones.add('first_note');
  if(club.read('all.sightings')>0)sentMilestones.add('first_sighting');
  if(club.read('all.visits')>1||(club.read('all.visits')===1&&!club.active))sentMilestones.add('first_swim_finish');
  if(club.read('all.visits')>0&&club.lesson==='done')sentMilestones.add('first_duo');
  if(club.read('signin.total')>0)sentMilestones.add('first_day_settle');
  function emitMenu(){
    if(preview||!startedNew||menuSent||isMenuReported())return;
    menuSent=true;
    record('game_menu',{menu_ms:perfNow(),returning:false,screen:'lobby',video:M.adsOn(club)});
  }
  function emitStart(entry,venueId='',mode='free'){
    if(preview||gameStartSent)return;
    gameStartSent=true;
    record('game_start',{enter_ms:perfNow(),entry,venue:venueId||'',mode:mode||'free',returning:!startedNew});
  }
  function emitError(source,reason,venueId,stage,fatal,err){
    record('game_error',{source,reason,venue:venueId||'',stage:stage||'',fatal:!!fatal,err_msg:shortErr(err)});
  }
  let msWholeDist=-1,msLengths=-1,msSceneAt=-10,msSighting=null,msInTurn=false,msTap=null;
  let allSwimMilestones=false;
  const syncAllSwimMilestones=()=>{
    allSwimMilestones=sentMilestones.has('swim_25m')&&sentMilestones.has('swim_50m')&&
      sentMilestones.has('first_turn')&&sentMilestones.has('first_lap')&&
      sentMilestones.has('first_wall_kick')&&sentMilestones.has('first_duo')&&
      sentMilestones.has('first_note')&&sentMilestones.has('first_sighting');
  };
  syncAllSwimMilestones();
  function emitMilestone(name,venueId=s.venue.id,metres=Math.floor(club.read('all.meters'))){
    if(preview||sentMilestones.has(name))return;
    sentMilestones.add(name);
    syncAllSwimMilestones();
    record('milestone',{milestone:name,venue:venueId||'',level:club.level().level,metres:Math.max(0,Math.floor(metres||0)),elapsed_s:elapsed()});
  }
  function checkSwimMilestones(){
    if(preview||allSwimMilestones)return;
    const wholeDist=Math.floor(s.distance),lengths=s.lengths,inTurn=s.mode==='turn',tap=s.entry?.tap||null;
    const distChanged=wholeDist!==msWholeDist;
    const lenChanged=lengths!==msLengths;
    const turnChanged=inTurn!==msInTurn||tap!==msTap;
    const noteChanged=s.sceneAt!==msSceneAt;
    const sightChanged=s.sighting!==msSighting;
    if(!distChanged&&!lenChanged&&!turnChanged&&!noteChanged&&!sightChanged&&s.pace.duoAt<0)return;
    msWholeDist=wholeDist;msLengths=lengths;msInTurn=inTurn;msTap=tap;msSceneAt=s.sceneAt;msSighting=s.sighting;
    if(distChanged){
      if(s.distance>=25&&!sentMilestones.has('swim_25m'))emitMilestone('swim_25m');
      if(s.distance>=50&&!sentMilestones.has('swim_50m'))emitMilestone('swim_50m');
    }
    if(lenChanged){
      if(!sentMilestones.has('first_turn')&&club.read('all.turns')>=1)emitMilestone('first_turn');
      if(!sentMilestones.has('first_lap')&&club.read('all.lengths')>=1)emitMilestone('first_lap');
    }
    if(turnChanged&&!sentMilestones.has('first_wall_kick')&&(tap||club.read('all.kicks')>=1))emitMilestone('first_wall_kick');
    if(!sentMilestones.has('first_duo')&&s.pace.duoAt>=0)emitMilestone('first_duo');
    if(noteChanged&&!sentMilestones.has('first_note')&&club.read('all.notes')>=1)emitMilestone('first_note');
    if(sightChanged&&!sentMilestones.has('first_sighting')&&club.read('all.sightings')>=1)emitMilestone('first_sighting');
  }
  const LESSON_META={pull:['tap_done',1],pair:['pull_done',2],turn:['pair_done',3],shore:['turn_done',4]};
  s.onLesson=(from,to,meta)=>{
    const info=LESSON_META[to];
    if(!info)return;
    const props={step:info[0],step_index:info[1],elapsed_s:elapsed(),venue:s.venue.id,mode:s.race?.id||'free',is_replay:lessonReplay};
    if(meta?.skipped_ahead)props.skipped_ahead=true;
    record('tutorial_step',props);
  };
  let waitingStroke=false,focus=null;
  let day=club.today,lastFinish=null,invitation=null;
  let quietUntil=now()+1200,arrival=true;
  let hud;
  // A returning player can manage a paused visit before the swim renderer has loaded.
  const display=()=>hud??=screens.createHud({club,ui,screens,host,sound,model:M});
  const shown={},drawn={},nodes={},swipes=new Map(),held=[];
  let base='',panels=[],pops=[],selected=s.venue.id,loading=null,retry=null,serial=0,before=null,lobbyNode=null,lobbySeconds=-1,tickAt=Math.floor(now()/1000);

  // ——— 提示 ———
  const say=(text,tone='',ic='')=>{if(text)ui.toast(text,{tone,ic});};
  // Resolve an ad, a receipt and a possible level-up as one audible transaction.
  let prizeSound=null;
  const chime=(gain=.78,key='coins')=>{prizeSound={key,gain};};
  const taps=new Set(['open','calendar','quarter','feature','standings','close','pick','nail','style','tab','venue','event','goal','toggle','quality','scale','fps','pause','resume','rewards','skip-lesson','confirm-swimmer','rival','scope','slot','preview','avatar','zoom']);
  function click(name){
    if(s.ambient&&taps.has(name))sound.play?.('plip',.52,name==='close'||name==='pause'?.86:1.06);
  }
  const buzz=type=>{if(host.vibrate&&club.settings.vibrate)host.vibrate(type);};
  const plain=n=>club.describe(n).replace(/\s+/g,' ');

  // ——— 渲染：数据没变就不重建节点 ———
  // 只有几个数在变的界面（倒计时、进度）：界面层给了就地更新的函数就不重建节点。
  const PATCH={renderTopup:'updateTopup',renderLoading:'updateLoading'};
  function put(layer,name,data){
    if(layer==='panel'&&name&&!screens[name]&&host.library){
      const failed=host.library()==='failed';
      name=failed?'renderLoadFail':'renderLoading';
      data=failed?{title:'界面载入中断',act:'retry-panels',cancel:'返回',cancelAct:'close'}:{text:'正在打开',cancelAct:'close'};
    }
    // Keep the same buttons and scroll position throughout the countdown.
    // A real change to the day, tab or claim state still renders the panel.
    const taskClock=name==='renderTasks'&&screens.updateTaskClock;
    const key=name?name+'\n'+JSON.stringify(taskClock?{...data,resetSeconds:undefined}:data):'';
    if(shown[layer]===key){
      if(taskClock)taskClock(nodes[layer],data);
      return;
    }
    shown[layer]=key;
    const patch=name&&PATCH[name]&&drawn[layer]===name&&nodes[layer]&&screens[PATCH[name]];
    if(patch&&patch(nodes[layer],data))return;
    const node=name?screens[name](data):null;
    // 同一个界面只是数据变了（切页签、领了一项）：告诉容器这不是新打开的，别再播一遍入场动画。
    ui.show(layer,node,!!name&&drawn[layer]===name);
    drawn[layer]=name||'';nodes[layer]=node;
  }
  function drawLobby(){
    const d=M.lobby(club,{selected,thumb:host.tile||thumb,now:now(),player:host.player?host.player():null}),seconds=d.chest?d.chest.seconds:0;
    d.rewards=rewards.summary();d.learn=club.lesson==='tap'&&!club.ledger.zen;
    d.archive=!!host.archive;d.escort=club.canEscort();
    d.feature=Cup.spotlight(club);
    d.feature.rank=places.read(d.feature.event);
    if(focus?.venue===selected)d.breast=focus.breast??d.breast;
    // 宝箱倒计时每秒在变：能就地改就不重建整个大厅，做不到时十秒重建一次。
    const still={...d,feature:{...d.feature,rank:null},chest:d.chest?{...d.chest,seconds:0}:null};
    const key='renderLobby\n'+JSON.stringify(still);
    if(shown.base===key&&lobbyNode){
      screens.updatePlacing?.(lobbyNode,d.feature.rank);
      if(seconds===lobbySeconds)return;
      lobbySeconds=seconds;
      if(screens.updateLobby&&screens.updateLobby(lobbyNode,d))return;
      if(seconds%10)return;
    }
    shown.base=key;lobbySeconds=seconds;
    lobbyNode=screens.renderLobby(d);
    ui.show('base',lobbyNode);
    emitMenu();
  }
  const top=()=>panels[panels.length-1];
  const close=()=>{panels.pop();};
  const camera=cameraPanels({s,host,view,open,close,top,pop,ready,say,buzz,refresh,record});
  const nature=naturePanel({s,host,view,club,audio:game.audio,open,close,top,image,goFromClub,record,say,refresh});
  const logbook=journalPanel({club,open,close,top,scenic,host,claimOrDouble,refresh,record});
  const letters=letterPanel({club,top,open,close,join,record,image,claimOrDouble});
  const archive=archivePanel({cloud:host.archive,club,top,open,close,refresh,say,record,scenic});
  const fitting=createFitting({s,club,view,top,open,close,ready,record,motion:screens.motion});
  const submit=()=>network?.submit?.(club.standings(),club.today);
  const desk=operations({club,open,close,top,ad,say,buzz,chime,record,ranking,submit,scenic,now,race:startRace,
    award:r=>pop('renderReward',{...M.gearPop(club,r.items[0]),title:'开业礼',rewards:M.rewards(club,{coins:r.coins})},
      {ok(){},equip(id){wear(id);}})});
  const trips=expeditions({club,scenic,open,close,desk,ad,join,say,record,buzz});
  const bar=createBar({s,club,open,close,top,ad,buzz,say,sound,refresh,record,submit,
    paint:(...args)=>nodes.panel&&screens.updatePour?.(nodes.panel,...args)});
  const rewards=rewardsDesk({club,open,close,ad,top,say,record,view,chime,buzz,scenic,
    onShoreDone(){record('tutorial_step',{step:'shore_done',step_index:5,elapsed_s:elapsed(),is_replay:lessonReplay});lessonReplay=false;},
    onDaySettle(){emitMilestone('first_day_settle',s.venue.id);},
    go:{
    orders:()=>desk.enter('rewards'),voyage:trips.enter,serve:face=>PANEL.club.serve(face),
    mix:bar.serve,mail:letters.enter,nature:nature.enter,shop:()=>open('shop')
  }});
  const places=createPlacings(club,network,now,id=>{
    const p=top();
    if(base==='lobby'&&(!p||p.id==='events'&&p.event===id||p.id==='podium'&&p.result.mode===id))refresh();
  });
  function claimSeason(){
    const name=club.season().name||'season';
    const r=club.claimSeason();
    if(r){
      record('reward_claim',{source:'season',id:name,coins:Math.floor(r.coins||0),xp:Math.floor(r.xp||0),tickets:Math.floor(r.tickets||0),double:false,count:1});
      granted('赛季完赛礼',r);
    }
  }
  const PANELS={
    rewards:rewards.screen,
    business:desk.screen,
    voyages:trips.screen,
    archive:archive.screen,
    letters:letters.screen,
    nature:nature.screen,
    logbook:logbook.screen,
    fitting:fitting.screen,
    bar:bar.screen,
    ...camera.controls,
    club:p=>['renderClubhouse',{...House.clubhouse(club,p,scenic,image),album:!!host.photos}],
    postcards:p=>['renderPostcards',House.postcards(club,p,image)],
    photo:p=>['renderPhoto',p.data],
    events:p=>{
      const d=Cup.menu(club,p.event,scenic,p.target,s.keyboard);
      d.rank=places.read(d.selected.id);
      return ['renderEvents',d];
    },
    calendar:p=>{
      const d=Cup.programme(club,p.quarter),event=course(d.season.event,club.today);
      return ['renderCalendar',{...d,title:event.name,photo:scenic(event.venue)}];
    },
    rank:p=>['renderRank',Cup.rank(club,p,scenic,s.keyboard)],
    podium:p=>{
      const d=Cup.podium(club,p.result,scenic,s.keyboard);
      const rank=d.valid&&(d.id!=='daily'||d.day===club.today)?places.read(d.id):null;
      return ['renderPodium',{...d,bonus:p.bonus||0,rank,place:rank?.place,seasonDue:club.season().due,desk:desk.link(),escort:d.valid&&club.canEscort(),rewards:rewards.summary()}];
    },
    report:p=>['renderReport',{...p.data,canInvite:p.data.canInvite&&!!network?.canInvite&&(p.data.id!=='daily'||p.data.day===club.today),canSave:host.canSave,saving:p.saving}],
    swimmer:p=>['renderSwimmer',{...M.swimmer(club,p),keyboard:s.keyboard,archive:!!host.archive&&p.first,invited:p.first&&invitation?.event?course(invitation.event,club.today).name:'',goal:p.first&&invitation?.event?activeTarget(invitation.target,invitation.event,club.today)?.value:''}],
    avatar:()=>['renderAvatar',M.avatar(club,{photo:photo()})],
    settings:()=>['renderSettings',{renderSize:host.renderSize?.(),teach:!preview,...M.settings(club,{canVibrate:!!host.canVibrate,version:host.version||''}),
      links:[...(!preview&&club.hand?[{id:'redeem',name:'兑换码'}]:[]),...archive.links(shortcuts?.links())]}],
    shop:p=>['renderWardrobe',M.wardrobe(club,{mode:'shop',slot:p.slot,selected:p.selected})],
    locker:p=>['renderWardrobe',{...M.wardrobe(club,{mode:'locker',slot:p.slot,selected:p.selected}),zoom:s.fitting?.zoom||1}],
    achievements:p=>['renderAchievements',M.achievements(club,{tab:p.tab})],
    tasks:p=>['renderTasks',M.tasks(club,{tab:p.tab,now:now()})],
    checkin:()=>['renderCheckin',{...M.checkin(club),island:scenic('reef'),desktop:shortcuts?.desktop,progress:club.logbook().due}],
    pause:()=>['renderPause',{...M.pause(s,club),camera:!!host.photos&&!s.race}],
    // 离馆成绩定格。心愿差额、泳历、泳社红点和赞助资格随领取进度更新。
    result:p=>['renderResult',{...p.data,escort:club.canEscort(),...M.returnGoal(club),rewards:rewards.summary(),goal:club.logbook().today,desk:desk.link(),ready:club.houseReady(),sponsor:club.offer('swim_sponsor')?0:p.data.sponsor}]
  };
  function refresh(){
    if(s.fitting?.locker&&!panels.some(p=>p.id==='locker'))fitting.clear();
    // 广告播放中各个点位都答「正忙」，这时重画会把试游、双倍这些入口闪成不可用：等它结束（结束时必有一次刷新）。
    if(club.busy)return;
    if(base==='lobby'&&!top()&&!loading)drawLobby();
    const p=top(),q=pops[0];
    if(p)put('panel',...PANELS[p.id](p));else put('panel');
    if(q)put('pop',q.screen,dataOf(q));
    else if(loading&&!loading.revealAt)drawLoading();
    else put('pop');
  }
  function open(id,params={},{replace=false}={}){
    if(!PANELS[id])return;
    if(replace)panels.pop();
    if(id==='shop'&&!params.selected&&!params.slot){
      const wish=club.wish();
      if(wish)params={selected:wish.id,slot:wish.slot};
    }
    panels=panels.filter(p=>p.id!==id);
    panels.push({id,...params});
    if(id==='locker')fitting.locker(params.slot||'band');
    if(shortcuts&&(id==='checkin'||id==='settings'))shortcuts.probe().then(()=>{if(top()?.id===id)refresh();});
  }
  // 弹窗：on 是它认的动作，处理前先收起；返回 false 表示这次不收（比如广告没看完）。
  // data 给函数时每次刷新重算（带倒计时的弹窗），frame() 每秒替它刷新一次。
  function pop(screen,data,on={}){if(!data)return null;const q={screen,data,on};pops.push(q);return q;}
  function dismissPop(q){const i=pops.indexOf(q);if(i>=0)pops.splice(i,1);}
  const dataOf=q=>typeof q.data==='function'?q.data():q.data;
  function syncDay(){
    if(day===club.today)return false;
    day=club.today;focus=null;arrival=true;
    pops=pops.filter(q=>!q.calendar);
    return true;
  }

  // ——— 运营层通知 ———
  // 泳中给 HUD 做即时反馈；在大厅和面板里飘一行字（红点和升级弹窗从存档状态推，不依赖这条队列）。
  // 单馆预览不读写存档，成就和领奖都不出现。
  function drain(){
    while(club.notices.length){
      const n=club.notices.shift();
      if(preview||top()?.id==='rewards'&&!['vip','free'].includes(n.type))continue;
      if(s.stage==='swim'&&n.type!=='free'){display().notice(s,n);continue;}
      // level / unlock 由升级弹窗交代，item 由领奖弹窗交代。
      const ic={achievement:'trophy',task:'tasks',chest:'chest',vip:'ticket',free:'ticket'}[n.type];
      if(ic&&held.length<6)held.push([plain(n),ic]);
    }
    // 弹窗开着的时候先不飘字（会压在弹窗标题上），收起后再说。
    if(!pops.length&&top()?.id!=='business')for(const [text,ic] of held.splice(0))say(text,'good',ic);
  }
  // 升级奖励没有单独的入口：回到大厅（或在面板里领奖升了级）就发，并弹一次升级。
  function levelUp(){
    if(preview||base!=='lobby'||pops.length||panels.some(p=>['result','podium','report','rank','events','archive'].includes(p.id))||club.level().claimable<=0)return;
    const list=club.claimLevel();
    if(!list.length)return;
    const firstLv=list[0].level,topLv=list[list.length-1].level,sum=M.sumRewards(list.map(x=>x.reward));
    record('level_up',{level:topLv,from_level:firstLv-1,coins:Math.floor(sum.coins||0),tickets:Math.floor(sum.tickets||0)});
    for(const v of club.venues())if(!v.signedOpen&&v.unlockLevel>=firstLv&&v.unlockLevel<=topLv){
      record('venue_unlock',{venue:v.id,source:'level',level:v.unlockLevel});
    }
    chime(.84,'personal');buzz('medium');
    const level=M.levelPop(club,list,scenic);
    pop('renderReward',level,{ok(){},
      'view-venue'(){
        if(!level.venue||s.stage!=='gallery')return;
        panels=[];club.dismiss();choose(level.venue.id);
        record('discover',{source:'level',venue:level.venue.id});
      }
    });
    host.backup?.();
  }
  // 还没选过手型：进了大厅、面前没有别的面板和弹窗时才请玩家选。结算和升级奖励排在它前面，一样一样来。
  function firstRun(){
    if(preview||base!=='lobby'||club.hand||panels.length||pops.length||loading)return;
    const {selected='female',nail=''}=host.choice||{};
    if(host.choice)view.preselect?.(selected);
    open('swimmer',{first:true,selected,nail});
  }
  function settle(){
    levelUp();firstRun();
    if(invitation&&club.hand&&base==='lobby'&&!loading&&!panels.length&&!pops.length){
      if(invitation.board){arrival=false;ranking(invitation.board);}
      else open('events',invitation);
      invitation=null;
    }
    drain();refresh();
    if(prizeSound){
      if(s.ambient)sound.play?.(prizeSound.key,prizeSound.gain);
      prizeSound=null;
    }
  }
  function invited(id,target){
    if(preview)return;
    if(BOARDS.some(b=>b.business&&b.id===id)){
      invitation={board:id};record('invited',{mode:id,has_target:false});settle();return;
    }
    if(!course(id,club.today))return;
    const valid=activeTarget(target,id,club.today);
    invitation={event:id,target:valid};record('invited',{mode:id,has_target:!!valid});settle();
  }

  // ——— 广告 ———
  // 所有看广告的入口都走这里：先问 club.offer，不可用就说明原因，绝不发奖；只有 watch 明确成功才执行 done。
  function adPayout(out){
    if(!out)return {coins:0,tickets:0};
    if(Array.isArray(out)){
      const s=M.sumRewards(out.map(x=>x?.reward||x));
      return {coins:Math.floor(s.coins||0),tickets:Math.floor(s.tickets||0)};
    }
    const r=out.reward||out;
    return {coins:Math.floor(r.coins||0),tickets:Math.floor(r.tickets||0)};
  }
  async function ad(id,arg,done){
    const why=club.offer(id,arg);
    if(why){say(M.adReason(why),'warn');return false;}
    const wasVip=club.vip;
    const r=await club.watch(id,arg);
    if(r.ok||r.reason==='storage')host.backup?.(r.reason==='storage');
    if(r.reason==='storage'){
      say('奖励已记入本局，正在重试保存，请勿退出','warn');
      settle();return false;
    }
    if(!r.ok){
      say(r.reason==='incomplete'?'视频未完成，奖励未发放':r.reason==='timeout'?'视频超时，稍后可重试':'暂时没有视频，请稍后再试','warn');
      settle();return false;
    }
    const payout=adPayout(r.reward),wallet=club.wallet();
    record('ad_reward',{placement:id,coins:payout.coins,tickets:payout.tickets,vip_ads:wallet.vipAds});
    if(!wasVip&&club.vip)record('vip_unlock',{vip_ads:wallet.vipAds,level:club.level().level});
    chime(.84,r.reward?.coins?'coins':'award');
    done(r.reward);settle();
    return true;
  }

  // ——— 按需加载 ———
  // steps: [[venue, swim], …] 依次备好后执行 then。同一个请求重复点不叠加；换了别的请求，旧的作废。
  // 页面进后台不取消加载：回来时已经接上。后台里失败的，回到前台自动再试；前台失败给「载入失败」，可以重试或取消。
  // 等待期间整屏是「加载中」：一行字加进度（几步里做完了几步；只有一步时是不定进度）。
  function endLoading(action){
    if(loading)record('wait',{stage:loading.what.split(':')[0],venue:loading.venue,action,wait_ms:Math.max(0,Math.round(now()-loading.start))});
    loading=null;
  }
  function drawLoading(){
    const l=loading;
    const progress=l.read?.()||(l.total>1?{progress:l.done/l.total}:{});
    put('pop','renderLoading',{...l.message,...progress});
  }
  function loadMessage(what,v){
    const [kind,id]=what.split(':');
    if(kind==='venue')return {text:'正在前往 · '+v.name,hint:s.keyboard&&v.id==='reef'?'按住 S 下潜，松开上浮':v.hint};
    const race=kind==='race'?id:s.race?.id;
    const breast=focus?.breast??club.ledger.breast;
    const keys=race==='daily'?'光圈变亮时按同侧 A / D':!race&&breast?'按住空格划臂，双圈重合时松开':
      '交替按 A / D'+(!v.loop?' · 空格蹬壁':v.id==='reef'?' · 按住 S 下潜':' · 同时按住双划');
    const hint=s.keyboard?keys:race?course(race,club.today).rule:breast?'按住划水，双圈重合时松手蹬腿':
      !v.loop&&!club.read('all.turns')?'双圈重合时轻点蹬壁，接双手下划':v.hint;
    return {text:'准备入水 · '+v.name,hint};
  }
  // message：调用方自带的加载提示（取景、试衣镜），没有就按场馆和泳姿给。
  function ready(what,steps,then,message){
    if(loading&&loading.what===what)return;
    const token=++serial,list=steps.slice();
    endLoading('replaced');retry=null;
    function failed(reason='error',error){
      const stage=what.split(':')[0],venueId=steps[0]?.[0]?.id||s.venue.id||'';
      const errReason=error?.needsWebGL?'webgl2':reason==='timeout'?'timeout':'network';
      endLoading(reason);
      emitError('ready',errReason,venueId,stage,!!error?.needsWebGL,error||reason);
      if(error?.needsWebGL){
        pop('renderLoadFail',{title:'无法开启 3D 画面',text:'游戏需要 WebGL 2。请尝试重新打开游戏，或更新系统和浏览器。',act:'cancel',ok:'返回'},
          {cancel:cancelPreparation});
        refresh();
        return;
      }
      const again=()=>ready(what,steps,then,message);
      if(host.suspended&&host.suspended()){retry=again;refresh();return;}
      const text=what.startsWith('fitting:')||what==='camera'?'资源没有取到，检查网络后再试一次。':'场馆没有取到，检查网络后再试一次。';
      pop('renderLoadFail',{title:'载入失败',text,ok:'重试',cancel:'取消',act:'retry'},
        {retry(){emitError('ready','retry',venueId,stage,false,'');again();},cancel:cancelPreparation});
      refresh();
    }
    (function next(){
      while(list.length){
        const [v,swim]=list[0],entering=list[1]?.[1]===true;
        const work=view.prepare?.(v,swim,entering);
        if(work){
          const fresh=!loading,at=now();
          if(fresh){
            // Keep the current mirror and selection visible until the replacement is ready.
            const swap=s.fitting&&what.startsWith('fitting:');
            const read=message?null:view.progress?.(v,entering||swim);
            loading={what,token,start:at,venue:v.id,total:steps.length,revealAt:swap?at+FIT_WAIT_MS:0,read,
              message:message||{...loadMessage(what,v),...(read?{venue:v.name,photo:scenic(v.id),firstAt:host.firstArrival?.()}:{})}};
          }
          loading.done=steps.length-list.length;loading.at=at;
          loading.expire=()=>{if(serial===token){serial++;failed('timeout');}};
          // 第一步由发起它的那次操作收尾时画出来；之后每做完一步在这里推进度。
          if(!fresh)refresh();
          work.then(()=>{if(serial===token){list.shift();next();}},error=>{if(serial===token)failed('error',error);});
          // 超时后 serial 已经换了：迟到的结果不再接。
          return;
        }
        list.shift();
      }
      const waited=!!loading;
      endLoading('ready');then();
      if(waited)settle();
    })();
  }
  function cancelPreparation(){
    selected=s.venue.id;
    view.cancelPrepare?.(s.venue);
  }
  function abandon(){
    if(!loading&&!retry)return;
    serial++;endLoading('cancel');retry=null;cancelPreparation();
  }

  // ——— 选馆、入馆、暂停、离馆 ———
  function choose(id){
    const v=findVenue(id);
    if(!v||s.stage!=='gallery')return;
    if(focus?.venue!==id)focus=null;
    selected=v.id;
    if(v===s.venue&&!loading)return;
    ready('venue:'+v.id,[[v,false]],()=>{if(s.stage==='gallery')game.show(v);});
  }
  function browse(step){
    const i=GALLERY.indexOf(findVenue(selected));
    choose(GALLERY[(i+step+GALLERY.length)%GALLERY.length].id);
  }
  function locked(id){
    const v=findVenue(id);
    if(v)say(unlockHint(v)+' · '+v.name);
  }
  function snapshot(){
    before=preview?null:{level:club.level(),speed:club.read('all.speed'),meters:club.read('all.sessionMeters')};
  }
  function startRace(id,target=top()?.target||top()?.result?.event?.target){
    const event=course(id,club.today);
    if(event)join(event.venue,{event:id,target});
  }
  function training(kind){
    const escort=kind==='escort';
    if(escort&&!club.canEscort()){say('小满今天已经上岸了');return;}
    if(!escort&&club.entry('sunset','','',kind)==='tickets'){topup('ticket');return;}
    const cost=club.venues().find(v=>v.id==='sunset').pass?'使用本次入馆资格':club.freeEntry?'永久免券':'使用 1 张泳券';
    pop('renderConfirm',escort?{
      title:'小满 · 第一次游到对岸',face:'beam',text:'我刚学会用浮板打腿。你能陪我游完这 25 米吗？游快了，记得等我一下。',cancel:'稍后再来',ok:'免券陪游',act:'begin'
    }:{
      title:'落日湾 · 跳台训练',text:'按住蓄力，听到提示音松开起跳。入水后交替向内下划，接近池壁时快划翻转。'+cost+'，不计竞速成绩。',
      cancel:'返回',ok:'上跳台',act:'begin'
    },{cancel(){},begin:()=>join('sunset',{drill:kind})});
  }
  const swimMode=()=>s.race?.id||s.drill?.kind||'free';
  function recordEntry(resumed){
    const target=s.race?.target;
    record('enter',{venue:s.venue.id,mode:swimMode(),style:s.scull?'breast':'crawl',seek:!!s.seek,
      goal:target?(target.tier?'medal':target.rank?'rank':'invite'):'none',level:club.level().level,
      resumed,first_swim:club.read('all.visits')===0});
  }
  function join(id,{event='',seek='',target,letter='',onAdmit,drill=''}={}){
    const v=findVenue(id)||findVenue(selected),state=club.entry(v.id,event,letter,drill);
    if(s.stage!=='gallery'||state==='elsewhere'||state==='busy'||state==='unknown')return;
    selected=v.id;
    if(state==='locked'){
      if(club.offer('venue_trial',{venue:v.id}))locked(v.id);
      else ad('venue_trial',{venue:v.id},()=>join(v.id,{seek}));
      return;
    }
    if(state==='tickets'){topup('ticket');return;}
    ready((event?'race:'+event+':':'join:')+v.id,[[v,false],[v,true]],()=>{
      if(s.stage!=='gallery')return;
      if(s.venue!==v)game.show(v);
      // 扣券在这里：资源备好之后、入水之前。
      if(!club.admit(v.id,event,letter,seek||drill?null:focus,drill)){say(event?'赛道已更新，请重新入水':'现在进不了这个馆','warn');return;}
      focus=null;lastFinish=null;snapshot();
      panels=[];base='hud';shown.base='';hud?.reset();
      game.dive();s.seek=seek;buzz('medium');
      if(s.race){
        s.race.target=activeTarget(target,s.race.id,s.race.day);
        s.race.featured=club.season().event===s.race.id;
      }
      waitingStroke=true;
      emitStart(event?'race':'join',v.id,swimMode());
      onAdmit?.();
      if(drill)emitMilestone(drill+'_enter');
      if(letter)record('letter',{guest:letter,action:'accept'});
      recordEntry(false);
    });
  }
  function resume(){
    if(s.stage!=='paused')return;
    ready('resume',[[s.venue,false],[s.venue,true]],()=>{
      if(s.stage!=='paused')return;
      if(!before)snapshot();
      panels=[];base='hud';
      game.dive();
      emitStart('resume',s.venue.id,swimMode());
      recordEntry(true);
    });
  }
  function pause(){
    if(s.race?.done||!game.pause())return;
    club.flush();
    const visit=club.session();
    record('swim_pause',{venue:s.venue.id,mode:swimMode(),metres:Math.floor(visit?.meters||0),seconds:Math.floor(visit?.seconds||0)});
    if(!preview&&!s.race&&s.distance>=1)submit();
    open('pause');
  }
  function leave(){
    if(!club.active)return;
    const v=s.venue;
    if(preview){
      // 预览没有结算：回到池边重新开始。
      club.leave();game.standby();panels=[];hud?.reset();shown.base='';
      return;
    }
    const drill=s.drill;
    const r=club.leave();
    if(r?.voyage)record('voyage',{action:'land',venue:r.venue,finished:r.voyage.done,count:r.voyage.stamps,metres:Math.floor(r.meters)});
    if(r?.started){
      arrival=true;
      if(club.lesson!=='done'&&club.lesson!=='shore'&&r.meters>=25){
        const jumped=club.lesson!=='turn';
        club.setLesson('shore');
        record('tutorial_step',{step:'turn_done',step_index:4,elapsed_s:elapsed(),venue:v.id,mode:r.mode||'free',is_replay:lessonReplay,...(jumped?{skipped_ahead:true}:{})});
      }
    }
    waitingStroke=false;
    if(r){
      record('leave',{venue:v.id,mode:r.mode||r.drill||'free',metres:Math.floor(r.meters),seconds:Math.floor(r.seconds),
        strokes:r.strokes,finished:!!r.event?.valid,medal:r.event?.tier||0,personal_best:!!r.event?.record,
        abandoned_race:!!r.mode&&!r.event,coins:Math.floor(r.coins||0)});
      if(r.meters>=1)emitMilestone('first_swim_finish',v.id,Math.floor(r.meters));
    }
    if(r?.letter)record('letter',{guest:r.letter,action:r.delivered?'finish':'leave'});
    game.show(v);
    selected=v.id;base='lobby';panels=[];hud?.reset();shown.base='';
    // 没游出去就不弹结算。
    if(r?.event){
      open('podium',{result:r});
      if(r.event.valid)chime(.86,r.event.record&&r.event.previous?'personal':'touch');
      buzz('heavy');
    }else if(r&&(r.meters>=1||r.delivered)){
      const data=M.result(club,{before,thumb:scenic});
      if(drill?.kind==='escort'&&drill.done!=null){
        const guest=r.day===club.today&&club.serve('beam');
        if(guest){
          data.escorted={coins:guest.coins,together:Math.round(drill.together)};
          record('club',{action:'serve',guest:'beam',coins:guest.coins});
          emitMilestone('escort_finish');
          arrival=false;
        }
      }
      if(drill?.kind==='dive'){
        data.practice={grips:drill.grips,pulls:drill.pulls,flips:drill.flips};
        record('club',{action:'dive_training',count:drill.flips,venue:v.id});
      }
      open('result',{data});
      if(data.records.distance||data.records.topSpeed)chime(.8,'personal');
      else if(data.coins)chime(.73);
    }
    if(r?.meters>=1)submit();
    if(r?.event?.valid)places.reset(r.mode);
    before=null;
    if(r?.started)host.backup?.();
    // 游满三分钟的离馆插屏：先把大厅和结算画出来再播，播完再刷新，结算上的「翻倍」这时才可用。
    if(r&&r.interstitial){settle();club.watch('leave_break').then(settle);}
  }

  // Score requests can outlive tab changes. A late response must never repopulate a different table.
  function loadRank(tab,near){
    const p=top();
    if(p?.id!=='rank'||!BOARDS.some(b=>b.id===tab))return;
    const standings=club.standings(),day=club.today,online=!!network?.available(tab);
    near??=false;
    p.tab=tab;p.rival=null;
    record('board',{board:tab,board_online:online,near:online&&near});
    if(!online){p.data={state:'local',rows:[],inTap:!!network?.inTap?.(),canOpen:!!network?.canOpen?.(tab)};return;}
    const request=p.data={state:'loading',rows:[]};
    network.submit?.(standings,day);
    network.load(tab,near).catch(()=>({state:'error',rows:[]})).then(data=>{
      if(request!==p.data)return;
      if(panels.includes(p)&&course(tab,day))places.remember(tab,day,data);
      p.data={...data,day,canOpen:!!network.canOpen?.(tab)};
      if(top()===p)refresh();
    });
  }
  function ranking(tab='daily'){
    open('rank');loadRank(tab);
  }
  function report(id,result){
    open('report',{data:Cup.report(club,id,scenic,host.player?.(),result)});
  }

  // ——— 领奖 ———
  // 领到的东西统一弹一次；其中的新物品再各弹一张，可以马上戴上。
  function granted(title,reward){
    if(!reward)return;
    const items=reward.items||[];
    chime(.8,items.length||!reward.coins?'award':'coins');buzz('light');
    if(reward.coins||reward.xp||reward.tickets||!items.length)pop('renderReward',M.rewardPop(club,title,{...reward,items:[]}),{ok(){}});
    for(const id of items)gearPop(id);
  }
  function gearPop(id){
    pop('renderReward',M.gearPop(club,id),{ok(){},equip(arg){wear(arg);}});
  }
  function wear(id){
    const off=Object.keys(M.UNWORN).find(s=>M.UNWORN[s]===id);
    const ok=off?club.unequip(off):club.equip(id);
    if(ok){
      const i=ITEMS[id];
      record('gear',{action:'equip',item:id,slot:off||i?.slot||''});
      const msg=off==='watch'?'已摘下手表':off==='nail'?'已卸下美甲':(i?.slot==='nail'?'已涂上 ':'已佩戴 ')+(i?i.name:'本色');
      say(msg,'good','check');
    }
    return ok;
  }
  function fund(placement,token){
    const arg=M.funding(club,placement,token.split(':')[0]);
    if(!arg||arg.token!==token){say('补贴已更新，请重新查看','warn');return;}
    ad(placement,arg,r=>{
      record('business',{action:placement,coins:r.coins,...(placement==='wish_fund'?{item:arg.item}:{facility:arg.item})});
      const gap=placement==='wish_fund'?club.wish()?.need:club.clubhouse().facilities.find(f=>f.id===arg.item)?.cost-club.coins;
      say('补贴到账  +'+r.coins+' 金币'+(gap>0?'，还差 '+gap:''),'good','coin');
    });
  }
  // Quote again at the video tap. A completed video can lead only to a new
  // confirmation at the verified price, never to a debit or another video.
  function cover(i,build=false){
    const offer=M.checkout(club,i,build),price=build?i.cost:i.price;
    if(!offer)return say('还差 '+(price-club.coins)+' 金币','warn','coin');
    const lookup=()=>build?club.clubhouse().facilities.find(f=>f.id===i.id):club.shop().items.find(g=>g.id===i.id);
    const q=pop('renderConfirm',{
      title:'还差 '+offer.gap.toLocaleString('en-US')+' 金币',gear:build?null:M.gear(i),name:i.name,
      balance:club.coins,price,text:offer.text,hint:build?'':desk.giftHint(i.id),
      ok:'看视频',cancel:'再看看',act:'cover',placement:offer.id,token:offer.token
    },{
      cancel(){},
      cover(token){
        const fresh=M.checkout(club,lookup(),build);
        if(token!==offer.token||fresh?.token!==offer.token)return say('价格或补贴已更新，请重新选择','warn');
        ad(fresh.id,fresh.arg,r=>{
          dismissPop(q);
          const receipt=r.discount?'八折已生效':'到账 +'+r.coins+' 金币';
          const item=lookup(),cost=build?item?.cost:item?.price;
          if(r.coins)record('business',{action:fresh.id,coins:r.coins,...(build?{facility:i.id}:{item:i.id})});
          if(cost!==fresh.paid||club.coins<cost||item?.owned){
            say(receipt+'，请重新确认价格','good','coin');return;
          }
          if(build)PANEL.club.upgrade(i.id,receipt);
          else PANEL.wardrobe.buy(i.id,receipt);
        });
        return false;
      }
    });
    q.calendar=true;
  }
  // 能看广告把金币翻倍的领取（成就、每周任务、活跃宝箱；小额的不问，见 ads.js 的 min）。双倍是发奖本身：要在领取之前问。
  // due 是不看广告会到手的奖励，claim() 照常领并返回到手的；of 把看完广告的返回值换成到手的奖励。
  function claimOrDouble(title,due,id,arg,claim,of=r=>r,meta=null){
    const claimDay=club.today,calendar=DAILY_CLAIMS[id];
    function stale(){
      if(!calendar||claimDay===club.today)return false;
      say(calendar,'warn');return true;
    }
    function logClaim(r,double){
      if(!meta||!r)return;
      record('reward_claim',{source:meta.source,id:String(meta.id||''),coins:Math.floor(r.coins||0),
        xp:Math.floor(r.xp||0),tickets:Math.floor(r.tickets||0),double:!!double,count:meta.count||1});
      meta.onClaim?.(r,double);
    }
    const take=()=>{if(stale())return;const r=claim();if(r){logClaim(r,false);granted(title,r);}};
    if(club.offer(id,arg)){take();return;}
    const q=pop('renderReward',{...M.rewardPop(club,title,due,{canDouble:true,doubleText:'金币双倍'}),placement:id},{
      ok:take,
      double(){
        if(stale())return;
        ad(id,arg,r=>{dismissPop(q);if(r){const out=of(r);logClaim(out,true);granted(title+' · 金币双倍',out);}});return false;
      }
    });
    if(q&&calendar)q.calendar=true;
  }
  function claimAchievement(id){
    const a=club.achievements().find(x=>x.id===id);
    if(!a||!a.claimable)return;
    claimOrDouble(a.name,a.due,'achievement_double',{id},()=>{const c=club.claimAchievement(id);return c&&c.reward;},c=>c.reward,{source:'achievement',id,count:1});
  }
  function topup(kind){
    const d=M.topup(club,kind);
    if(!d.offers.length){
      say(kind==='ticket'?'泳券每天打开时补到 '+club.wallet().ticketCap+' 张':'游泳、任务、签到和成就都能得到金币');
      return;
    }
    const race=()=>open('events',{event:'sprint'});
    const live=d.offers.filter(o=>!o.disabled);
    if(live.length===1&&live[0].id==='race'){race();return;}
    const q=pop('renderTopup',()=>M.topup(club,kind),{
      cancel(){},
      offer(id){
        // 冷却中、满了、领完了的条目界面上是灰的，点不到；万一到了这里也不发起广告。
        const o=M.topup(club,kind).offers.find(x=>x.id===id);
        if(!o||o.disabled)return false;
        if(id==='race'){race();return;}
        if(id==='tickets')ad('tickets',{},r=>{dismissPop(q);granted('泳券到手',r);});
        else if(id==='free_chest')ad('free_chest',{},r=>{dismissPop(q);granted('免费宝箱',r);});
        return false;
      }
    });
  }

  // ——— 动作表 ———
  const OPEN=new Set(['club','rank','events','checkin','tasks','settings','achievements','shop','locker','swimmer','avatar']);
  function openPanel(arg,opts){
    if(!OPEN.has(arg))return;
    if(arg==='rank'){ranking(club.season().event);return;}
    if(arg==='events'){open('events',{event:club.season().event},opts);return;}
    if(arg==='tasks'){
      const t=club.tasks(),due=x=>x.done&&!x.claimed;
      const weekly=t.weekly.some(due)&&!t.daily.some(due)&&!t.chests.some(x=>x.open&&!x.claimed);
      open('tasks',{tab:weekly?'weekly':'daily'},opts);return;
    }
    if(arg==='club'){
      const h=club.clubhouse();
      if(!h.cash&&!h.canServe&&!h.canMix){
        const mail=club.mailbox().alert;
        if(mail){open('club',{},opts);return letters.enter(mail.face);}
        if(club.album().some(x=>x.ready))return open('club',{tab:'album'},opts);
        if(club.nature().unread){open('club',{},opts);return nature.enter();}
      }
    }
    if(arg==='swimmer')open('swimmer',{first:false,selected:club.hand||'female',nail:''},opts);
    else open(arg,{},opts);
  }
  const openSettings=arg=>{if(arg==='settings')open('settings');};
  const common={
    open:arg=>openPanel(arg),
    topup:arg=>topup(arg==='ticket'?'ticket':'coin')
  };
  function waterOffer(token){
    const paused=s.stage==='paused';
    if(!paused&&(s.mode!=='swim'||s.depth>=.1))return;
    const offer=club.waterReward(paused);
    if(!offer||offer.token!==token)return;
    ad(offer.id,offer.arg,r=>say(offer.label+'  +'+r.coins+' 金币','good','coin'));
  }
  const BASE={
    lobby:{
      ...common,rewards:rewards.enter,training,archive:archive.enter,
      business(){desk.enter('lobby');},
      calendar(){open('calendar');},
      standings:ranking,
      profile:()=>openPanel('avatar'),
      banner(face){if(face)letters.enter(face);else openPanel('events');},
      venue:choose,
      style(){
        club.setSetting('breast',!(focus?.breast??club.ledger.breast));
        focus=null;
        if(s.keyboard)say(club.ledger.breast?'蛙泳 · 按住空格划臂，松开蹬腿':'自由泳 · 交替按 A / D，同时按住双划');
        else say(club.ledger.breast?'蛙泳 · 按住划水，松手蹬腿':'自由泳 · 交替轻点或双手下划');
      },
      join,
      trial:join,
      locked,
      tickets(){ad('tickets',{},r=>granted('泳券到手',r));},
      chest(){
        const d=M.chest(club,now());
        if(!d)return;
        if(d.state==='wait'){say(M.clock(d.seconds)+' 后可以再开');return;}
        ad('free_chest',{},r=>granted('免费宝箱',r));
      },
      boost(){
        if(club.boostLeft){say('里程金币加倍还剩 '+club.boostLeft+' 米，换馆也保留');return;}
        ad('swim_boost',{},r=>say('接下来 '+r.meters+' 米，里程金币 ×'+r.boost,'good','coin'));
      }
    },
    hud:{pause,find:waterOffer,'skip-lesson'(){
      const from=club.lesson;
      club.setLesson('done');
      if(from!=='done')record('tutorial_step',{step:'skipped',step_index:99,from_step:from,elapsed_s:elapsed(),venue:s.venue.id,is_replay:lessonReplay});
      lessonReplay=false;
    }}
  };
  function signed(result,double){
    if(!result)return;
    if(result.extra){
      record('checkin',{stamp:result.day,double:true,extra:true,island_unlocked:false});
      granted('签到加赠',result.reward);return;
    }
    record('checkin',{stamp:result.day,double:!!double,extra:false,island_unlocked:!!result.island});
    if(result.island)record('venue_unlock',{venue:'reef',source:'signin',level:club.level().level});
    emitMilestone('first_day_settle',s.venue.id);
    host.backup?.();
    const title='第 '+result.day+' 天签到'+(double?(result.reward.tickets?' · 金币和泳券双倍':' · 金币双倍'):'');
    const reward=result.reward;
    if(!result.island||!reward.items.includes('sea_glass')){granted(title,reward);return;}
    chime(.84,'personal');buzz('medium');
    const data={...M.gearPop(club,'sea_glass'),title:'鲸歌岛开放',island:true,
      rewards:M.rewards(club,{...reward,items:[]})};
    pop('renderReward',data,{ok(){},equip(){
      wear('sea_glass');
      // Take the player to the scenic preview. Only an explicit swim spends a ticket.
      panels=[];club.dismiss();choose('reef');
    }});
  }
  const returnLinks={
    'see-wish'(){if(club.wish())open('shop');},
    'see-island'(){
      const {island}=M.returnGoal(club);
      if(!island)return;
      record('island',{from:top().id,stage:island});
      open('checkin');
    }
  };
  function goFromClub(id){
    join(id,{seek:top()?.card||''});
  }
  function openRedeem(){
    if(preview||!club.hand)return;
    const state={code:'',error:''};
    pop('renderRedeem',()=>({...state}),{
      cancel(){},
      redeem(arg){
        state.code=String(arg||'').trim();
        if(!state.code){state.error='请输入兑换码';return false;}
        const res=club.redeem(state.code);
        record('redeem',{batch:res.batch!=null?String(res.batch):'',ok:!!res.ok,reason:res.ok?'':String(res.reason||'invalid')});
        if(!res.ok){
          state.error=res.reason==='used'?'这类兑换码已经领过了':'兑换码无效，请核对后重试';
          return false;
        }
        granted('兑换奖励',res.reward);
        host.backup?.();
      }
    });
  }
  async function openShortcut(id){
    if(id==='redeem'){openRedeem();return;}
    if(id==='archive'){archive.enter();return;}
    if(!shortcuts)return;
    const panel=top(),message=await shortcuts.open(id);
    const ok=id==='review'?message==='':!shortcuts.desktop&&!/不支持|没有添加|暂时无法/.test(message);
    record('shortcut',{id,ok});
    if(top()===panel){if(message)say(message);refresh();}
  }
  const PANEL={
    rewards:rewards.actions,
    business:desk.actions,
    voyages:trips.actions,
    archive:archive.actions,
    nature:nature.actions,
    logbook:logbook.actions,
    letters:letters.actions,
    bar:{...bar.actions,
      next(){
        const p=top();
        if(!p.opening||!p.order.receipt||p.order.day!==club.today){close();return;}
        const cafe=bar.openingUpgrade();
        const farewell=()=>{
          panels=[];club.dismiss();arrival=false;host.backup?.();
          const waiting=club.business().available;
          const text='明天，换我在鲸歌岛的灯塔下等你。一起潜下去找海龟吧！';
          const invite={title:'小满 · 明天见',face:'beam',text};
          if(waiting){
            pop('renderConfirm',{...invite,text:'营业台还有 '+waiting+' 位客人等你。'+text,ok:'去营业台',cancel:'选馆游泳',act:'business'},
              {business(){desk.enter('cafe');},cancel(){}});
          }else pop('renderConfirm',{...invite,ok:'选馆游泳',cancel:'去营业台',act:'lobby'},
            {lobby(){},cancel(){desk.enter('result');}});
        };
        if(!cafe){farewell();return;}
        pop('renderConfirm',{title:'开张 · 海风咖啡吧',text:'修好饮品吧，明天就能营业。'+cafe.next+'。',cost:{kind:'coin',amount:cafe.cost},ok:'开张',cancel:'先攒着',act:'build'},
          {cancel:farewell,build(){
            if(!club.upgrade('cafe',cafe.cost)){say('设施状态已更新');return;}
            record('club',{action:'upgrade',facility:'cafe',level:1,coins:cafe.cost});
            chime();buzz('medium');farewell();
          }});
      }
    },
    ...camera.actions,
    club:{
      business(){desk.enter('club');},
      voyages:trips.enter,
      fund(token){fund('build_fund',token);},
      nature:nature.enter,photos:camera.photos,drink:bar.serve,mail:letters.enter,
      checkin(){open('checkin');},
      close,
      tab(value){if(['guests','build','album'].includes(value))top().tab=value;},
      serve(face){
        const guest=club.serve(face);
        if(!guest){say('接待状态已更新','warn');return;}
        submit();
        record('club',{action:'serve',guest:face,coins:Math.floor(guest.coins||0)});
        chime();buzz('light');say(guest.name+'  +'+guest.coins+' 金币'+(guest.writing?' · 明日来信':''),'good','coin');
      },
      upgrade(id,receipt){
        const f=club.clubhouse().facilities.find(x=>x.id===id);
        if(!f?.cost)return;
        if(f.cost>club.coins)return cover(f,true);
        pop('renderConfirm',{title:'升级'+f.name+'？',text:f.next,receipt,ok:'升级',cancel:'再想想',tone:'normal',act:'upgrade-now',
          cost:{kind:'coin',amount:f.cost}},{
          cancel(){},
          'upgrade-now'(){
            if(!club.upgrade(id,f.cost)){say('设施状态已更新','warn');return;}
            record('club',{action:'upgrade',facility:id,level:f.level+1,coins:f.cost});
            chime(.78,'award');buzz('medium');say(f.next,'good','check');
            host.backup?.();
          }
        });
      },
      collect(){
        const cash=club.clubhouse().cash;
        if(cash)claimOrDouble('咖啡吧营收',{coins:cash},'house_double',{},club.withdraw,undefined,
          {source:'cash',id:'cafe',count:1,onClaim:r=>{record('club',{action:'collect',coins:Math.floor(r.coins||0)});emitMilestone('first_day_settle',s.venue.id);}});
      },
      fish(id){if(club.decorate('fish',+id)){record('club',{action:'fish',count:+id});say(+id?'自由游时陪你游':'已切换为独游','good');}},
      night(){
        if(club.decorate('night',!club.ledger.night)){
          record('club',{action:'night',count:club.ledger.night?1:0});
          say(club.ledger.night?'落日湾已亮起夜灯':'落日湾已切回黄昏','good');
          view.invalidate?.();
        }
      },
      cards(id){open('postcards',{card:id});},
      swim(){goFromClub(club.entry(selected)==='ok'?selected:'sunset');}
    },
    postcards:{
      close,
      card(id){if(club.album().some(c=>c.id===id))top().card=id;},
      stamp(id){
        const reward=club.albumStamp(id);
        if(!reward)return;
        chime(.8,'award');buzz('medium');
        record('club',{action:'stamp',venue:id.split('_')[0],count:club.clubhouse().stamps});
        if(reward.unlocked)view.invalidate?.();
        say('已收录  +'+reward.coins+' 金币'+(reward.unlocked?'  ·  解锁落日湾夜泳':''),'good','coin');
      },
      swim:goFromClub,
      cover(id){if(club.decorate('cover',id))say('已设为泳社封面','good','check');},
      photo(){
        const d=House.postcards(club,top(),image);
        if(d.selected.collected)open('photo',{data:{...d.selected,place:d.venue}});
      }
    },
    photo:{close},
    calendar:{
      close,
      quarter(value){
        const n=Number(value);
        if(Number.isInteger(n)&&n>=0&&n<4)top().quarter=n;
      },
      feature(){startRace(club.season().event,null);},
      standings(){ranking(club.season().event);},
      'claim-season':claimSeason
    },
    events:{
      close,
      calendar(){open('calendar');},
      event(id){if(course(id,club.today))top().event=id;},
      goal(tier){
        const p=top(),id=p.event||'daily',event=course(id,club.today);
        const target=medalTarget(event,Number(tier));
        if(!target)return;
        const current=activeTarget(p.target,id,club.today);
        p.target=current?.tier===target.tier?null:target;
        record('goal',{mode:id,medal:p.target?.tier||0});
      },
      race:startRace,
      standings:ranking
    },
    rank:{
      close,tab:loadRank,
      operate(){
        const goal=Cup.rank(club,top(),scenic).storeTarget;
        close();desk.enter('rank',goal);
      },
      scope(){
        const p=top();
        if(p.data?.canSwitch)loadRank(p.tab,!p.data.near);
      },
      rival(arg){
        const p=top(),i=Number(arg);
        if(!Number.isInteger(i)||!Cup.rank(club,p,scenic).rows[i]?.candidate)return;
        p.rival=i;
        record('rival',{mode:p.tab,near:!!p.data.near});
      },
      retry(){loadRank(top().tab);},
      full(){
        const p=top();
        if(p.opening||!network?.open)return;
        p.opening=true;
        network.open(p.tab).then(ok=>{p.opening=false;record('report_action',{action:'full_board',mode:p.tab,ok:!!ok});if(!ok)say('暂时无法打开完整榜单','warn');},()=>{p.opening=false;record('report_action',{action:'full_board',mode:p.tab,ok:false});});
      },
      compete(id){
        const tab=top();
        if(tab.tab==='chain'||tab.tab==='week'){
          const v=club.entry(selected)==='ok'?selected:'sunset';
          return join(v);
        }
        const goal=activeTarget(Cup.rank(club,tab,scenic).target,id,club.today);
        open('events',{event:id,target:goal});
      },
      report(){report(top().tab);}
    },
    podium:{
      training,
      ...returnLinks,rewards:rewards.enter,
      'claim-season':claimSeason,
      business(){desk.enter('podium');},
      club(){openPanel('club');},
      close(){club.dismiss();close();},
      race:startRace,
      standings:ranking,
      report(){const {result}=top();report(result.mode,result);},
      sponsor(){
        const p=top();
        ad('race_sponsor',{},r=>{p.bonus=r.coins;say('赞助到账  +'+r.coins+' 金币','good','coin');});
      }
    },
    report:{
      close,
      async 'save-report'(){
        const p=top();
        if(p.saving||!host.canSave)return;
        p.saving=true;
        let saved=false;
        try{saved=await host.saveReport(p.data);}catch(_){}
        p.saving=false;
        record('report_action',{action:'save',mode:p.data.id,ok:saved===true});
        if(top()===p){
          if(saved!==null)say(saved?(p.data.id==='log'?'已导出泳历卡':p.data.id==='nature'?'已导出纪念卡':'已导出战报'):'未能保存，可以截屏留念',saved?'good':'warn');
          refresh();
        }
      },
      copy(){
        const mode=top().data?.id||'';
        if(!network?.copy){record('report_action',{action:'copy',mode,ok:false});say('可截屏保存');return;}
        network.copy(top().data.message).then(ok=>{record('report_action',{action:'copy',mode,ok:!!ok});say(ok?'已复制':'可截屏保存');});
      },
      invite(){
        const p=top(),{id:mode,value,day}=p.data;
        if(!p.data.canInvite||p.inviting)return;
        if(mode==='daily'&&club.today!==day){say('今日追光已换场，请使用今天的战报','warn');return;}
        if(!network?.invite)return;
        p.inviting=true;
        network.invite(mode,value,day).then(ok=>{
          p.inviting=false;
          record('share_panel',{mode,opened:ok});
          if(!ok)say('暂时无法分享，可截屏保存战报','warn');
        },()=>{p.inviting=false;});
      }
    },
    pause:{
      archive:archive.enter,nature:nature.enter,camera:camera.start,
      resume,find:waterOffer,boost:BASE.lobby.boost,
      style(){
        if(!game.switchStroke())return;
        record('style',{style:s.scull?'breast':'crawl',venue:s.venue.id});
        hud?.reset();resume();
      },
      zen(){club.setSetting('zen',!club.settings.zen);hud?.reset();resume();},
      open:openSettings,
      leave(){
        if(preview){leave();return;}
        const visit=club.session(),w=club.wallet(),trial=visit.paid==='pass';
        const mail=club.invitation(),voyage=club.voyageGoal();
        const note=mail?(mail.progress>=mail.goal?'邀约达成，离馆后可读回信。':'邀约未完成，下次可免券重试。'):visit.event?'中途离开保留里程，不计比赛成绩。':!visit.started?'还没划水，本次不消耗泳券或试游资格。':
          voyage?(voyage.value<voyage.goal?'巡游未满 '+voyage.goal+' 米，保留免券资格。':'巡游已完成，离馆后结算。'):
          trial?'试游只有这一次。':w.freeEntry?'':'再入馆要用 1 张泳券。';
        pop('renderConfirm',{title:visit.event?'结束本场挑战？':'现在离馆？',text:'已游 '+Math.floor(visit.meters)+' m。'+note,
          ok:visit.event?'退出挑战':!visit.started?'离开':'离馆结算',cancel:'继续游',tone:'normal',act:'leave-now'},{'leave-now':leave,cancel:resume});
      }
    },
    settings:{
      close,link:openShortcut,
      teach(){
        if(preview)return;
        lessonReplay=true;
        club.setLesson('tap');
        record('tutorial_step',{step:'replayed',step_index:100,elapsed_s:elapsed(),is_replay:true});
        if(club.ledger.zen)club.setSetting('zen',false);
        hud?.reset();close();
        if(s.stage==='paused'&&!s.reef&&s.race?.id!=='daily'){
          s.lessonStart={distance:s.distance,lengths:s.lengths,serial:s.arms.map(a=>a.serial),time:s.time};
          resume();
        }
        else say('下次进入普通泳池时跟随教学提示练习');
      },
      quality(id){club.setSetting('quality',id);},
      scale(value){club.setSetting('scale',Number(value));},
      fps(value){club.setSetting('fps',Number(value));},
      volume(arg){
        const [key,level]=String(arg).split(':');
        if(key!=='music'&&key!=='ambient')return;
        club.setSetting(key,+level>0);game.audio();
      },
      toggle(arg){
        if(!['calm','vibrate','zen','quiet','analytics'].includes(arg))return;
        if(arg==='zen')hud?.reset();
        club.setSetting(arg,!club.settings[arg]);
        if(arg==='analytics')host.setAnalytics?.(club.settings.analytics);
        if(arg==='vibrate')buzz('medium');
      }
    },
    result:{
      training,
      lemonade(){
        if(!top().data.escorted||!club.order('beam')){say('小满已经回家了，明天见');return;}
        bar.serve('beam',true);
      },
      ...returnLinks,rewards:rewards.enter,
      voyages:trips.enter,
      business(){desk.enter('result');},
      nature:nature.enter,logbook:logbook.enter,
      mail:letters.enter,
      club(){openPanel('club');},
      'claim-result'(){club.dismiss();close();},
      'swim-sponsor'(){ad('swim_sponsor',{},r=>{
        say('赞助金  +'+r.coins,'good','coin');
        if(!club.wish())close();
      });}
    },
    wardrobe:{
      ...common,close,
      fund(token){fund('wish_fund',token);},
      inspect:fitting.inspect,
      open(arg){openPanel(arg,{replace:arg!=='swimmer'});},
      slot(arg){
        const p=top(),w=p.id==='shop'&&club.wish();
        p.slot=arg;p.selected=w&&w.slot===arg?w.id:'';
      },
      wish(id){
        const next=club.wish()?.id===id?'':id;
        if(!club.setWish(next))return;
        record('wish',{item:id,selected:!!next});
        say(next?'心愿已设为'+club.wish().name:'已取消心愿','good','heart');
      },
      preview(arg){top().selected=arg;},
      equip(arg){if(wear(arg)){const p=top();if(p)(p.owner||p).selected=arg;}},
      buy(arg,receipt){
        const i=club.shop().items.find(x=>x.id===arg);
        if(!i||!i.onSale||i.owned)return;
        if(i.price>club.coins)return cover(i);
        pop('renderConfirm',{title:'买下'+i.name+'？',text:desk.giftHint(i.id),receipt,ok:'购买',cancel:'再看看',tone:'normal',act:'buy-now',
          cost:{kind:'coin',amount:i.price},gear:M.gear(i)},{
          cancel(){},
          'buy-now'(){
            if(!club.buy(i.id,i.price)){say('价格或余额有变化，请重新确认','warn');return;}
            record('gear',{action:'buy',item:i.id,slot:i.slot,rarity:i.rarity,wish:!!i.wished,coins:i.price,discounted:!!i.was});chime(.8,'award');buzz('light');
            const p=top();if(p)(p.owner||p).selected=i.id;
            gearPop(i.id);
            host.backup?.();
          }
        });
      },
      discount(){ad('shop_discount',{},()=>say('今天买的下一件八折','good','coin'));},
      tryon(arg){ad('try_on',{item:arg},()=>say('试戴成功，下次入馆时戴上','good','check'));}
    },
    achievements:{
      close,
      tab(arg){top().tab=arg;},
      'claim-ach':claimAchievement,
      'claim-all'(){
        const list=club.achievements().filter(a=>a.claimable);
        if(!list.length)return;
        const title='领取 '+list.length+' 项成就';
        claimOrDouble(title,M.sumRewards(list.map(a=>a.due)),'achievement_double',{all:true},
          ()=>M.sumRewards(club.claimAchievements().map(x=>x.reward)),got=>M.sumRewards(got.map(x=>x.reward)),{source:'achievement',id:'all',count:list.length});
      }
    },
    tasks:{
      close,
      tab(arg){top().tab=arg;},
      'claim-task'(arg){
        if(syncDay())return say('今日任务已刷新，请重新选择','warn');
        const [kind,slot]=String(arg).split(':'),t=(club.tasks()[kind]||[])[+slot];
        if(!t||!t.done||t.claimed)return;
        claimOrDouble('任务奖励',t.reward,'task_double',{kind,slot:+slot},()=>club.claimTask(kind,+slot),undefined,{source:kind,id:t.id,count:1});
      },
      'claim-node'(arg){
        if(syncDay())return say('今日任务已刷新，请重新选择','warn');
        const c=club.tasks().chests.find(x=>x.at===+arg);
        if(!c||!c.open||c.claimed)return;
        claimOrDouble('活跃宝箱',c.reward,'task_double',{at:+arg},()=>club.claimChest(+arg),undefined,{source:'chest',id:String(c.at),count:1});
      },
      swap(arg){
        if(syncDay())return say('今日任务已刷新，请重新选择','warn');
        const [kind,slot]=String(arg).split(':');
        if(kind==='daily')ad('task_swap',{slot:+slot},r=>say(r&&r.swapped?'换了一条新任务':'没有别的任务可换',r&&r.swapped?'good':''));
      },
      go(arg){
        if(arg==='shop'||arg==='locker'){openPanel(arg,{replace:true});return;}
        if(arg==='daily'){top().tab='daily';return;}
        const task=Tasks.find(club.tasks(),arg);
        if(!task||task.done)return;
        const plan=Tasks.route(task,selected,club,s.keyboard);
        record('task_goal',{task:task.id});
        if(plan.race){open('events',{event:plan.race},{replace:true});return;}
        panels=[];focus=plan;choose(plan.venue);
        say(plan.hint,'','tasks');
      }
    },
    checkin:{
      close,logbook:logbook.enter,
      desktop(){openShortcut('desktop');},
      checkin(){signed(club.signIn(),false);},
      'checkin-double'(){ad('signin_double',{},c=>signed(c,true));}
    },
    avatar:{
      close,
      // 账号头像那一格只在真有账号头像时出现，也只在那时认。
      avatar(arg){if(arg!=='host'||photo())club.setAvatar(arg);},
      locked(arg){const a=club.avatars().find(x=>x.id===arg);if(a)say('泳社 '+a.level+' 级解锁这个头像');}
    },
    swimmer:{
      open:openSettings,archive:archive.enter,
      close(){if(!top().first)close();},
      pick(arg){
        const p=top();
        if(!club.hands().some(h=>h.id===arg))return;
        p.selected=arg;
        if(p.first)view.preselect?.(arg);
      },
      nail(arg){top().nail=arg;},
      'first-swim'(){
        const p=top();
        if(!p.first)return;
        const event=invitation?.event||'sprint',target=invitation?.target;
        emitStart('first_swim',course(event,club.today)?.venue||s.venue.id,event);
        if(!confirmSwimmer(p,p.selected,'first_swim'))return;
        if(!invitation?.board)invitation=null;
        startRace(event,target);
      },
      'confirm-swimmer'(arg){
        const p=top(),id=arg||p.selected;
        // Cancelling a gallery transition returns to the original selection.
        if(p.first){
          emitStart('confirm_swimmer',s.venue.id,'free');
          ready('venue:'+s.venue.id,[[s.venue,false]],()=>{
            if(top()===p)confirmSwimmer(p,id,'confirm_swimmer');
          });
        }else confirmSwimmer(p,id,'confirm_swimmer');
      }
    }
  };
  function confirmSwimmer(p,id,actionName='confirm_swimmer'){
    // Setting the hand can grant a starter nail. Apply the explicit choice last.
    if(!club.setHand(id))return false;
    if(p.nail===M.BARE)club.unequip('nail');
    else if(p.nail)club.equip(p.nail);
    if(p.first)record('tutorial_step',{step:'swimmer_confirm',step_index:0,elapsed_s:elapsed(),hand:id,action:actionName,is_replay:false});
    close();
    return true;
  }
  PANEL.shop=PANEL.wardrobe;
  PANEL.locker={
    close,
    open(arg){
      if(arg==='swimmer')openPanel(arg);
      if(arg==='shop')open('shop',{slot:top().slot||'band'},{replace:true});
    },
    slot(arg){fitting.locker(arg);},
    preview(id){fitting.locker(top().slot||'band',id);},
    zoom(){if(s.fitting?.locker)fitting.controls.zoom();},
    equip(id){
      if(s.fitting?.locker&&s.fitting.id===id&&wear(id)){
        chime(.58,'award');buzz('light');
      }
    }
  };
  const {buy,equip,tryon,wish}=PANEL.wardrobe;
  PANEL.fitting={...fitting.controls,buy,equip,tryon,wish};
  Object.assign(PANEL.business,{voyages:trips.enter,tryon,wish,buy,fund:PANEL.wardrobe.fund,collect:PANEL.club.collect});

  // 界面上报的动作。
  function act(name,arg=''){
    if(club.busy||s.portrait)return;                 // 广告播放中、竖屏：不接操作
    quietUntil=now()+1200;
    const q=pops[0];
    if(q){
      const f=q.on[name];
      if(!f)return;
      click(name);
      if(f(arg)!==false&&pops[0]===q)pops.shift();
      settle();return;
    }
    if(loading&&name==='cancel-load'){abandon();settle();return;}
    // A tap on another piece may supersede this load. Never buy or wear the previous selection by accident.
    if(loading?.revealAt&&name!=='preview'&&name!=='slot'&&name!=='change'&&name!=='close')return;
    const p=top(),table=p?PANEL[p.id]:BASE[base],f=table&&table[name];
    if(!f)return;
    click(name);
    if(!p&&base==='lobby')arrival=false;
    // 加载中再点同一个入口不叠加；做别的事就放弃还没完成的加载。
    const same=loading&&(
      (name==='join'||name==='trial')&&loading.what==='join:'+(arg||selected)||
      name==='race'&&loading.what.startsWith('race:'+arg+':')||
      name==='resume'&&loading.what==='resume'||
      name==='camera'&&loading.what==='camera'||
      name==='inspect'&&loading.what==='fitting:'+arg||
      name==='venue'&&loading.what==='venue:'+arg
    );
    if(loading&&!same)abandon();
    f(arg);
    settle();
  }
  // 画布上的指针：泳中是划水，大厅里左右滑是换馆。x、y 为 0–1。
  function pointer(type,x,y,id){
    if(club.busy||s.portrait)return;
    if(!pops.length&&(fitting.pointer(type,x,y,id)||camera.pointer(type,x,y,id)))return;
    if(s.stage==='swim'){game.input(type,x,y,id);return;}
    if(s.stage!=='gallery'||panels.length||pops.length){swipes.clear();return;}
    if(type==='down'){arrival=false;quietUntil=now()+1200;swipes.set(id,x);return;}
    if(!swipes.has(id)||type==='move')return;
    const from=swipes.get(id);
    swipes.delete(id);
    if(type==='up'&&Math.abs(x-from)>.08){browse(x<from?1:-1);settle();}
  }
  // 每帧一次，在 game.tick 之后。
  function frame(){
    drain();
    if(loading&&now()-loading.at>LOAD_TIMEOUT&&!(host.suspended&&host.suspended()))loading.expire();
    if(loading?.read&&!pops.length&&!loading.revealAt)drawLoading();
    if(loading?.revealAt&&now()>=loading.revealAt){loading.revealAt=0;refresh();}
    if(s.stage==='swim'&&base==='hud'&&!s.portrait){
      if(waitingStroke&&s.mode!=='idle'){
        waitingStroke=false;
        const firstEver=!firstStrokeSent;firstStrokeSent=true;
        record('start',{venue:s.venue.id,mode:swimMode(),first_ever:firstEver});
      }
      if(s.drill?.kind==='dive'){
        if(s.drill.air&&!sentMilestones.has('takeoff'))emitMilestone('takeoff');
        if(s.drill.flips&&!sentMilestones.has('manual_turn'))emitMilestone('manual_turn');
      }
      if(s.drill?.done!=null&&s.time-s.drill.done>.8){leave();settle();return;}
      if(s.race?.done){
        if(lastFinish==null)lastFinish=s.clock;
        if(s.clock-lastFinish>=.65){leave();settle();return;}
      }
      display().frame(s);
      checkSwimMilestones();
    }
    else if(!club.busy){
      if(top()?.id==='bar')bar.frame();
      const t=Math.floor(now()/1000);
      if(t===tickAt)return;
      tickAt=t;
      if(syncDay()){
        if(top()?.id==='rank')loadRank(top().tab);
        refresh();return;
      }
      // 每秒一次：任务倒计时、大厅的宝箱倒计时（仅在冷却中），和开着的领取弹窗里的冷却倒计时。
      const p=top();
      if(p?.id==='rank'&&p.data?.state==='local'&&network?.available(p.tab)){
        loadRank(p.tab);refresh();
      }else if(p?.id==='tasks'){
        if(screens.updateTaskClock&&nodes.panel){
          const tab=p.tab==='weekly'?'weekly':'daily',ms=now();
          screens.updateTaskClock(nodes.panel,{tab,resetSeconds:tab==='weekly'?M.untilNextWeek(ms):M.untilTomorrow(ms)});
        }else refresh();
      }else if(pops[0]&&typeof pops[0].data==='function')refresh();
      else if(network?.player&&(p?.id==='events'||p?.id==='podium')){
        // An account may become available after entering the activity.
        const id=p.event||p.result?.mode;
        if(id&&network.available(id))places.read(id);
      }
      else if(base==='lobby'&&!panels.length&&!pops.length){
        // A single quiet landing per Beijing day, after the first earned guest.
        // Never cover the swimmer selection, an invitation, a result, a loading panel or a live gesture.
        if(arrival&&club.lesson!=='shore'&&!preview&&!s.portrait&&club.hand&&!loading&&!invitation&&!swipes.size&&now()>=quietUntil&&
          !host.suspended?.()&&(!host.library||screens.renderBusiness)&&club.announceBusiness()){
          arrival=false;desk.enter('arrival');refresh();
        }else if(lobbySeconds>0)drawLobby();
        else if(lobbyNode&&network?.player)screens.updatePlacing?.(lobbyNode,places.read(club.season().event));
      }
    }
  }
  // 页面回到前台（或广告、竖屏结束）。
  function resumed(){
    // 后台里的时间不算在加载超时里。
    if(loading)loading.at=now();
    if(retry){const again=retry;retry=null;again();}
    settle();
  }
  function start(){
    panels=[];pops=[];selected=s.venue.id;
    if(s.stage==='gallery')base='lobby';
    else{
      base='hud';hud?.reset();shown.base='';
      // 存档里还在馆里（上次没离馆就关了页面）：停在暂停面板，继续不扣券。
      if(s.stage==='paused')open('pause');
    }
    if(host.openArchive){firstRun();arrival=false;archive.enter();}
    settle();
  }
  start();
  // 现在这个界面认不认这个动作（check.cjs 用它核对界面上每个可点元素都有着落）。
  function handles(name){
    if(loading&&!pops.length&&name==='cancel-load')return true;
    const q=pops[0],p=top(),table=q?q.on:p?PANEL[p.id]:BASE[base];
    return !!(table&&table[name]);
  }
  function interrupt(){bar.cancel();swipes.clear();fitting.cancel();camera.cancel();}
  return {act,pointer,frame,resumed,handles,invited,refresh:settle,interrupt,
    // 给测试和调试看的只读状态。
    get coversPool(){return !!top()?.first||top()?.id==='print'||top()?.id==='bar';},
    get shadesPool(){return !!panels.length&&top()?.id!=='camera'&&top()?.id!=='fitting'&&top()?.id!=='locker';},
    get view(){return {base,panel:top()?top().id:'',panels:panels.map(p=>p.id),pop:pops[0]?pops[0].screen:'',pops:pops.length,
      selected,loading:loading?loading.what:''};}};
}
module.exports={createApp};
