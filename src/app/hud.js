'use strict';
// 泳中 HUD 的逐帧驱动：每帧算一次显示数据，和上一帧比，变了才动界面，不每帧重建 DOM。
//   数字和表针（里程、速度、划频、连划、体力）→ screens.updateHud(node, d)
//   挡位、趟次、金币、任务进度                 → screens.patchHud(node, d)；界面层不能就地改时限速重建节点
//   场馆、任务条换了一条、操作提示出现或消失     → 重建节点（等正在播放的即时反馈播完）
// 一次性事件（节奏完美、进入冲刺、岔气、水景、新纪录、金币入袋）靠计数和时间戳的变化检测，入水时取基准。
// 新纪录要有上一次的成绩可比：一个馆头一趟的用时不算。
// 不碰 DOM：节点只在 screens 和 ui 之间传递。
const {raceHud,marker,feedback}=require('./race-hud.js');
const {hint:reefHint,FAUNA}=require('../reef-route.js');
const HINT='左右交替轻点，或向下划水';
// 各类反馈的大致时长（秒）：同一类排队，一条播完再播下一条（界面层的反馈是往同一个位置叠的）；金币飘字不排队。
// 也用来推迟重建：节点重建会把正在播的反馈一起带走。
const LIFE={achievement:3.2,record:2.6,coin:1.3,combo:1.35};
function createHud({club,ui,screens,host={},sound={},model:M}){
  let lastCue=-1,hint='';
  let node=null,shape='',coarse='',fine='',base=null,busyUntil=0,rebuildAt=0,task=null,taskAt=-1,rushedAt=0;
  const lanes={achievement:[],record:[],combo:[]},free={achievement:0,record:0,combo:0};
  const buzz=type=>{if(host.vibrate&&club.settings.vibrate)host.vibrate(type);};
  function reset(){
    node=null;lastCue=-1;shape=coarse=fine='';base=null;busyUntil=rebuildAt=0;task=null;taskAt=-1;
    for(const k in lanes){lanes[k].length=0;free[k]=0;}
  }
  function mount(s,d){
    node=screens.renderHud(d);hint=d.hint;
    ui.show('base',node);
    screens.updateHud(node,d);
    rebuildAt=s.clock+.5;
  }
  function play(s,f){
    if(!node)return;
    screens.hudFeedback(node,f);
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
      if(f){fx(s,f);if(s.ambient&&sound.play)sound.play('award',.54);}
    }else if(n.type==='level')praise('泳社升到 '+n.level+' 级');
    else if(n.type==='unlock'||n.type==='task')praise(club.describe(n).replace(/\s+/g,' '));
  }
  function events(s,session){
    const p=s.pace,v=s.venue,b=base;
    if(p.perfects!==b.perfects){b.perfects=p.perfects;praise('节奏完美');}
    if(p.sprints!==b.sprints){b.sprints=p.sprints;praise('冲刺！');buzz('medium');}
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
    if(gliding&&!b.gliding){praise('蹬壁滑行');buzz('medium');}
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
    for(let i=0;i<2;i++)if(s.arms[i].serial!==b.serial[i]){
      b.serial[i]=s.arms[i].serial;
      if(!s.scull||i===0)buzz('light');
    }
    pump(s);
  }
  // 每帧调用一次（只在泳中）。
  function frame(s){
    const session=club.session();
    if(!session)return;
    if(club.ledger.zen&&!s.race&&!club.preview){
      if(!node){node=screens.renderZen();ui.show('base',node);}
      return;
    }
    const cue=s.race?.cue||(s.mode==='swim'&&s.scull?s.scull.cue:s.entry?.tap);
    if(cue&&cue.at!==lastCue){
      lastCue=cue.at;
      if(cue.kind!=='miss')buzz(cue.perfect||cue.grade===2?'heavy':'medium');
    }
    if(s.race){
      const data=raceHud(s,session);
      if(!node){node=screens.renderRaceHud(data);ui.show('base',node);}
      screens.updateRaceHud?.(node,data);return;
    }
    if(!base){
      const p=s.pace;
      base={perfects:p.perfects,sprints:p.sprints,windedAt:p.windedAt,rushedAt:p.rushedAt,sceneAt:s.sceneAt,gliding:false,
        lengths:session.lengths,coins:session.coins,fastest:club.read('all.fastest:'+s.venue.id)??null,serial:s.arms.map(a=>a.serial)};
    }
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
    const help=s.scull?'按住划水 · 双圈重合时松手蹬腿':HINT;
    const d=M.hud(s,club,{session,task,hint:s.time-s.styleAt<2.3?help:s.reef?reefHint(s):s.mode==='idle'?help:''});
    // A diving instruction must go away as soon as the finger moves, even during a long achievement cue.
    if(node&&hint!==d.hint&&screens.updateHint)screens.updateHint(node,hint=d.hint);
    const sig=[d.venue.id,d.task?d.task.name:'',s.mode==='idle'||!screens.updateHint?d.hint:''].join('|');
    const steps=[d.speed.zone,d.pace.gearName,d.pace.winded,d.lap.index,Math.floor(d.lap.value),d.coins,d.task?d.task.value:''].join('|');
    if(!node||(sig!==shape&&(s.clock>=busyUntil||!shape))){
      mount(s,d);shape=sig;coarse=steps;fine='';
    }else if(steps!==coarse){
      if(screens.patchHud&&screens.patchHud(node,d))coarse=steps;
      else if(s.clock>=rebuildAt&&s.clock>=busyUntil){mount(s,d);coarse=steps;fine='';}
    }
    const value=[d.distance,d.lap.value.toFixed(1),d.speed.value.toFixed(1),d.speed.best.toFixed(1),d.speed.spm,d.combo,d.pace.stamina.toFixed(2)].join('|');
    if(value!==fine){fine=value;screens.updateHud(node,d);}
    if(!club.preview&&screens.updateGuide){
      const mark=marker(s);
      // On the reef a long press deliberately skips the release beat to dive.
      screens.updateGuide(node,mark?.stroke&&s.reef&&d.hint?null:mark,feedback(s));
    }
    events(s,session);
  }
  return {frame,notice,reset,get mounted(){return !!node;}};
}
module.exports={createHud,HINT};
