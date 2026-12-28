'use strict';
// 泳中 HUD 的逐帧驱动：每帧算一次显示数据，和上一帧比，变了才动界面，不每帧重建 DOM。
//   数字、刻度、挡位、趟次、金币、任务进度     → screens.updateHud(node, d) 单次就地更新
//   场馆、任务条换了一条、操作提示出现或消失     → 重建节点（等正在播放的即时反馈播完）
// 一次性事件（节奏完美、进入冲刺、岔气、水景、新纪录、金币入袋）靠计数和时间戳的变化检测，入水时取基准。
// 新纪录要有上一次的成绩可比：一个馆头一趟的用时不算。
// 不碰 DOM：节点只在 screens 和 ui 之间传递。
const {swimFeedback}=require('./swim-feedback.js');
const {lesson}=require('./lesson.js');
const {raceHud,marker,feedback}=require('./race-hud.js');
const {hint:reefHint,FAUNA}=require('../reef-route.js');
const HINT='左右交替轻点，或双手同时下划';
// 各类反馈的大致时长（秒）：同一类排队，一条播完再播下一条（界面层的反馈是往同一个位置叠的）；金币飘字不排队。
// 也用来推迟重建：节点重建会把正在播的反馈一起带走。
const LIFE={achievement:3.2,record:2.6,coin:1.3,combo:1.35};
function createHud({club,ui,screens,host={},sound={},model:M}){
  const respond=swimFeedback({club,host,sound,screens});
  let hint='',goal=null,goalMetres=-1;
  let node=null,hasShape=false,shVenue='',shTask='',shHint='',base=null,busyUntil=0,task=null,taskAt=-1,rushedAt=0;
  let findDist=-1,findCoins=-1,findActive=false,findAt=-1,cachedFind=null;
  let fFind='',fGoalAt=0,fDist=-1,fLapIdx=-1,fLapVal=-1,fSpdVal=-1,fSpdBest=-1,fSpm=-1,fZone='',fGear='',fWinded=false,fStam=-1,fRhy=-1,fCombo=-1,fCoins=-1,fTaskVal=-1;
  let sessionBuf={};
  const hudState={venue:{id:'',name:'',length:0,loop:false},distance:0,lap:{index:1,value:0,length:0},
    coins:0,combo:0,speed:{value:0,max:0,best:0,spm:0,zone:''},
    pace:{gear:0,gearName:'',breast:false,stamina:0,winded:false,rhythm:0},task:null,hint:'',find:null,goal:null};
  const hudOpts={session:null,task:null,hint:'',out:hudState};
  const lanes={achievement:[],record:[],combo:[]},free={achievement:0,record:0,combo:0};
  const buzz=type=>{if(host.vibrate&&club.settings.vibrate)host.vibrate(type);};
  function reset(){
    node=null;goal=null;goalMetres=-1;hasShape=false;shVenue=shTask=shHint='';base=null;busyUntil=0;task=null;taskAt=-1;rushedAt=0;
    findDist=-1;findCoins=-1;findActive=false;findAt=-1;cachedFind=null;sessionBuf={};
    fFind='';fGoalAt=0;fDist=-1;fLapIdx=-1;fLapVal=-1;fSpdVal=-1;fSpdBest=-1;fSpm=-1;fZone='';fGear='';fWinded=false;fStam=-1;fRhy=-1;fCombo=-1;fCoins=-1;fTaskVal=-1;
    for(const k in lanes){lanes[k].length=0;free[k]=0;}
  }
  function mount(s,d){
    node=screens.renderHud(d);hint=d.hint;
    screens.updateHud(node,d);
    ui.show('base',node);
  }
  function play(s,f){
    if(!node)return;
    screens.hudFeedback(node,f);
    if(s.ambient){
      if(f.kind==='record')sound.play?.('personal',.62);
      else if(f.kind==='achievement')sound.play?.('award',.46);
      else if(f.kind==='coin'&&f.amount<=2)sound.play?.('coins',.34,1.13);
    }
    busyUntil=Math.max(busyUntil,s.clock+LIFE[f.kind]);
  }
  function fx(s,f){
    if(f.kind==='coin')play(s,f);
    else if(lanes[f.kind].length<8)lanes[f.kind].push(f);
  }
  const praise=text=>{if(lanes.combo.length<4)lanes.combo.push({kind:'combo',text});};
  function pump(s){
    for(const k in lanes){
      const q=lanes[k];
      if(!q.length||s.clock<free[k])continue;
      let f=q.shift();
      // 新存档头一趟会连着达成好几项：攒了三条以上就并成一条，不让横幅排到半分钟以后。
      if(k==='achievement'&&q.length>=2){
        const all=[f,...q.splice(0)];
        f={kind:'achievement',name:all.length+' 项成就',text:all.map(x=>x.name).join('、'),
          reward:{kind:'coin',amount:all.reduce((n,x)=>n+(x.reward?x.reward.amount:0),0)}};
      }
      play(s,f);free[k]=s.clock+LIFE[k];
    }
  }
  // 运营层通知在泳中的即时反馈。
  function notice(s,n){
    if(s.race||club.ledger.zen)return;
    if(n.type==='achievement'){
      const f=M.achievementFx(club,n);
      if(f)fx(s,f);
    }else if(n.type==='level')praise('泳社升到 '+n.level+' 级');
    else if(n.type==='unlock'||n.type==='task')praise(club.describe(n).replace(/\s+/g,' '));
  }
  function events(s,session){
    const p=s.pace,v=s.venue,b=base;
    if(p.duoAt!==b.duoAt){
      b.duoAt=p.duoAt;
      if(club.lesson==='done'||club.lesson==='shore'){
        // A short burst needs immediate feedback, even with other tips waiting.
        play(s,{kind:'combo',text:p.duo});free.combo=s.clock+1.1;
      }
    }
    if(p.perfects!==b.perfects){b.perfects=p.perfects;praise('节奏完美');}
    if(p.sprints!==b.sprints){b.sprints=p.sprints;praise('冲刺！');}
    if(p.windedAt!==b.windedAt){b.windedAt=p.windedAt;praise('岔气了，放慢缓一缓');buzz('heavy');}
    // 乱点不提速：提醒一次，别刷屏。
    if(p.rushedAt!==b.rushedAt){b.rushedAt=p.rushedAt;if(s.clock>rushedAt){rushedAt=s.clock+4;praise('太快了，手臂跟不上');}}
    if(s.sceneAt!==b.sceneAt){b.sceneAt=s.sceneAt;if(!s.reef&&s.time-s.sceneAt<1)praise('发现 · '+v.note);}
    if(s.sighting&&b.sighting!==s.sighting.at){
      b.sighting=s.sighting.at;
      if(s.time-b.sighting<1){
        const {name,added}=s.sighting;
        praise(name+' · '+(added?'手记 '+added:'本圈 '+s.seen.length)+'/'+FAUNA.length);
        if(added===FAUNA.length)praise('星潮夜游已解锁 · 暂停打开手记');
        buzz('light');
      }
    }
    const gliding=s.mode==='turn'&&s.turn>2;
    if(gliding&&!b.gliding){
      if(s.entry.pullAt==null&&!s.arms.every(a=>a.queued)&&club.lesson==='done')praise(s.scull?'蹬壁滑行':s.keyboard?'蹬壁接 A + D 合划':'蹬壁后可双手下划');
      buzz('medium');
    }
    b.gliding=gliding;
    if(session.lengths!==b.lengths){
      b.lengths=session.lengths;
      const fastest=club.read('all.fastest:'+v.id);
      if(fastest>0&&(b.fastest==null||fastest<b.fastest-1e-9)){
        // 头一次在这个馆计时没有可比的成绩，不算破纪录。
        if(!club.preview&&b.fastest!=null)fx(s,{kind:'record',text:'本馆最快单'+(v.loop?'圈':'趟')+' '+fastest.toFixed(1)+' 秒'});
        b.fastest=fastest;
      }else if(v.loop)fx(s,{kind:'record',text:'环岛一圈 · '+session.lengths*v.length+' m'});
    }
    if(session.coins>b.coins&&!club.preview)fx(s,{kind:'coin',amount:session.coins-b.coins});
    b.coins=session.coins;
    pump(s);
  }
  function initBase(s,session){
    const p=s.pace;
    base={duoAt:p.duoAt,perfects:p.perfects,sprints:p.sprints,windedAt:p.windedAt,rushedAt:p.rushedAt,sceneAt:s.sceneAt,
      sighting:s.sighting?.at,gliding:s.mode==='turn'&&s.turn>2,
      lengths:session.lengths,coins:session.coins,fastest:club.read('all.fastest:'+s.venue.id)??null};
  }
  // Read the daily ledger once per metre. Show only the last ten metres of
  // an approach and the earned base gift, even if videos aren't available.
  function progress(d){
    if(club.preview||club.ledger.quiet)return;
    if(d.distance!==goalMetres||goal&&(goal.day!==club.today||base.coins!==d.coins)){
      goalMetres=d.distance;
      const {day,metres,stops}=club.milestones();
      const won=stops.find(m=>m.ready&&!m.claimed&&metres-m.metres<5);
      const next=stops.find(m=>!m.ready&&m.metres-metres<=10);
      const m=won||next;
      goal=m?{day,at:m.metres,left:Math.max(0,m.metres-metres),coins:m.coins}:null;
    }
    d.goal=goal;
  }
  // 每帧调用一次（只在泳中）。
  function frame(s){
    const session=club.session(sessionBuf);
    if(!session)return;
    if(club.ledger.zen&&!s.race&&!club.preview){
      if(!node){node=screens.renderZen();ui.show('base',node);}
      respond(s,node,true);
      return;
    }
    if(s.race){
      const data=raceHud(s,session);
      if(!node){node=screens.renderRaceHud(data);ui.show('base',node);}
      screens.updateRaceHud?.(node,data);screens.updateLesson?.(node,lesson(s,club),s.keyboard);respond(s,node);return;
    }
    if(!base)initBase(s,session);
    // 任务进度两秒看两次就够，换成下一条任务要等反馈播完再重建。
    if(!club.preview&&(s.clock-taskAt>.5||s.clock<taskAt)){
      taskAt=s.clock;
      const next=M.hudTask(club,s.seek,session.task);
      if(next&&next.value>=next.goal&&task&&task.value<task.goal){
        if(next.letter)praise('邀约达成，离馆后读回信');
        else if(next.voyage)praise('巡游达成，离馆后留印');
        else if(s.seek)praise('寻景成功，离馆后可收录');
      }
      if(!task||!next||next.name===task.name||s.clock>=busyUntil)task=next;
      else task={...task,value:task.goal};
    }
    const help=s.keyboard?(s.scull?'按住空格划臂 · 双圈重合时松开':'交替按 A / D · 同时按住双划'):
      s.scull?'按住划水 · 双圈重合时松手蹬腿':HINT;
    hudOpts.session=session;hudOpts.task=task;
    hudOpts.hint=s.time-s.styleAt<2.3?help:s.reef?reefHint(s):s.mode==='idle'?help:'';
    const d=M.hud(s,club,hudOpts);

    // A video is never started by distance alone. Keep the control away from turns and dives.
    if(s.drill)d.hint=require('../training.js').hint(s);
    if(!s.drill&&s.mode==='swim'&&s.depth<.1){
      if(!findActive||d.distance!==findDist||d.coins!==findCoins||s.clock-findAt>=1||s.clock<findAt){
        findActive=true;findDist=d.distance;findCoins=d.coins;findAt=s.clock;
        cachedFind=club.waterReward();
      }
      d.find=cachedFind;
    }else{
      findActive=false;cachedFind=null;d.find=null;
    }
    progress(d);
    // A diving instruction must go away as soon as the finger moves, even during a long achievement cue.
    if(node&&hint!==d.hint&&screens.updateHint)screens.updateHint(node,hint=d.hint);
    const nextVenue=d.venue.id,nextTask=d.task?d.task.name:'',nextHint=s.mode==='idle'||!screens.updateHint?d.hint:'';
    const shapeChanged=!hasShape||nextVenue!==shVenue||nextTask!==shTask||nextHint!==shHint;
    const nFind=d.find?d.find.token:'',nGoalAt=d.goal?d.goal.at:0,nDist=d.distance,nLapIdx=d.lap.index;
    const nLapVal=Math.round(d.lap.value*10),nSpdVal=Math.round(d.speed.value*10),nSpdBest=Math.round(d.speed.best*10);
    const nSpm=d.speed.spm,nZone=d.speed.zone,nGear=d.pace.gearName,nWinded=d.pace.winded;
    const nStam=Math.round(d.pace.stamina*100),nRhy=Math.round(d.pace.rhythm*100);
    const nCombo=d.combo,nCoins=d.coins,nTaskVal=d.task?d.task.value:-1;
    const fineChanged=nFind!==fFind||nGoalAt!==fGoalAt||nDist!==fDist||nLapIdx!==fLapIdx||nLapVal!==fLapVal||
      nSpdVal!==fSpdVal||nSpdBest!==fSpdBest||nSpm!==fSpm||nZone!==fZone||nGear!==fGear||nWinded!==fWinded||
      nStam!==fStam||nRhy!==fRhy||nCombo!==fCombo||nCoins!==fCoins||nTaskVal!==fTaskVal;
    if(!node||(shapeChanged&&(s.clock>=busyUntil||!hasShape))){
      mount(s,d);hasShape=true;shVenue=nextVenue;shTask=nextTask;shHint=nextHint;
      fFind=nFind;fGoalAt=nGoalAt;fDist=nDist;fLapIdx=nLapIdx;fLapVal=nLapVal;
      fSpdVal=nSpdVal;fSpdBest=nSpdBest;fSpm=nSpm;fZone=nZone;fGear=nGear;fWinded=nWinded;
      fStam=nStam;fRhy=nRhy;fCombo=nCombo;fCoins=nCoins;fTaskVal=nTaskVal;
    }else if(fineChanged){
      fFind=nFind;fGoalAt=nGoalAt;fDist=nDist;fLapIdx=nLapIdx;fLapVal=nLapVal;
      fSpdVal=nSpdVal;fSpdBest=nSpdBest;fSpm=nSpm;fZone=nZone;fGear=nGear;fWinded=nWinded;
      fStam=nStam;fRhy=nRhy;fCombo=nCombo;fCoins=nCoins;fTaskVal=nTaskVal;
      if(screens.updateHud(node,d))ui.offersChanged?.();
    }
    if(!club.preview&&screens.updateGuide){
      const mark=marker(s);
      // On the reef a long press deliberately skips the release beat to dive.
      screens.updateGuide(node,mark?.stroke&&s.reef&&d.hint?null:mark,feedback(s));
    }
    screens.updateLesson?.(node,lesson(s,club),s.keyboard);
    respond(s,node);events(s,session);
  }
  return {frame,notice,reset,get mounted(){return !!node;}};
}
module.exports={createHud};
