// 泳中 HUD。真实画面里玩家的双手从底部正中向前划、拇指落在底部两角，所以整套 HUD 只用顶上一条窄带，全部是压在画面上的字和细线，没有底板：
//   常驻  左上 暂停 + 里程 + 本趟进度；正中 速度（数字 + 一排刻度 + 档位 + 节奏格和体力线）；右上先让出宿主胶囊，本次金币在它下面；连划 ≥3 时出现在速度右侧
//   偶发  三个互不相撞的落点，出现后自己消失：左列（新纪录、任务进度）、正中速度下方（节奏、冲刺、岔气、乱点、操作提示，同一时刻只留一条）、右列（成就、金币入账）
// 底部正中和两个下角永远空着。只有暂停键与沿途发现接受触摸。
// 数据跟视图模型（src/app/model.js 的 hud）对应：
//   speed {value 当前速度, max 表盘上限, best 本次最高, spm 划频, zone 'glide'|'cruise'|'sprint'，可选 cruise 巡航的速度上限（默认 2.24，刻度从这里往后换色）}
//   pace  {gear 0 滑行 1 巡航 2 加速 3 冲刺, gearName 挡位的叫法（岔气时是「岔气」）, stamina 0–1 冲刺体力, rhythm 0–1 节奏, winded 岔气中}
//   pace 整个不给时不画节奏格和体力线，挡位名退回按 zone 的叫法。
// 动作：pause / find
// 就地更新，不重建节点：
//   updateHud(node, d) 单次遍历、缓存节点并按差量更新数字、刻度、节奏、体力、挡位、趟次、金币和亮着的任务进度
//   patchHud(node, d)  转发给 updateHud 并返回 true（兼容预览页与旧调用）
import {el,esc,num,pct,cx,setText,motion} from '../dom.js';
import {icon} from '../icons.js';
import {gain} from '../parts.js';
import {guide,pauseKey} from './race-hud.js';

const TICKS=24,PIPS=6;                 // 速度刻度格数；节奏格数（均匀的拍子一拍攒六分之一）
const ZONE={glide:'滑行',cruise:'巡航',sprint:'冲刺'};
const clamp01=(v,max)=>Math.max(0,Math.min(1,max?v/max:0));
const scaleX=(v,max)=>'scaleX('+clamp01(v,max).toFixed(4)+')';
const ratio=s=>clamp01(s.value,s.max);
const lit=s=>Math.round(ratio(s)*TICKS);
const bestAt=s=>s.best>0&&s.max>0?Math.max(0,Math.min(TICKS-1,Math.round(s.best/s.max*TICKS)-1)):-1;
const hotFrom=s=>Math.round((s.max?(s.cruise||2.24)/s.max:.68)*TICKS);
const pips=p=>Math.round(clamp01(p.rhythm||0,1)*PIPS);
const gearText=d=>d.pace&&d.pace.gearName||ZONE[d.speed.zone]||'';
const cls=d=>{const p=d.pace||{};return cx('spd','zone-'+d.speed.zone,p.gear!=null&&'gear-'+p.gear,p.winded&&'winded',pips(p)>=PIPS&&'flow');};
const lapText=d=>`第 ${d.lap.index} ${d.venue.loop?'圈':'趟'} ${Math.floor(d.lap.value)}/${d.lap.length}`;
const taskText=t=>`${Math.floor(t.value)}/${t.goal}${t.unit?' '+t.unit:''}`;

// 速度：大号数字 + 一排斜刻度（亮到当前速度，巡航上限以后的一段换色，头上顶一小格的是本次最高）+ 挡位和划频。
// 刻度下面一行细线：左边六格是节奏（攒满变强调色），右边一根是冲刺体力（冲刺时是强调色，岔气时变红）。
function gauge(d){
  const s=d.speed,p=d.pace,n=lit(s),b=bestAt(s),h=hotFrom(s),k=p?pips(p):0;
  let t='',r='';
  for(let i=0;i<TICKS;i++)t+=`<i class="${cx(i<n&&'on',i>=h&&'hot',i===b&&'best')}"></i>`;
  for(let i=0;i<PIPS;i++)r+=`<i class="${i<k?'on':''}"></i>`;
  return `<div class="${cls(d)}">
<div class="spd-read"><b class="spd-v n">${s.value.toFixed(1)}</b><span class="spd-u">m/s</span><span class="spd-side"><b class="spd-zone">${esc(gearText(d))}</b><span class="spd-spm n"><b>${s.spm}</b> 划/分</span></span></div>
<div class="spd-ticks">${t}</div>
${p?`<div class="spd-sub"><span class="spd-rhy">${r}</span><span class="spd-res"><i style="transform:${scaleX(p.stamina,1)}"></i></span></div>`:''}
</div>`;
}

export function renderHud(d){
  const node=el(`<div class="scr hud">
<div class="hud-tl">
  ${pauseKey}
  <div class="hud-dist"><div class="hud-m"><b class="hud-mv n">${num(d.distance)}</b><span>m</span></div>
    <div class="hud-lap"><span class="bar"><i class="bar-fill" style="transform:${scaleX(d.lap.value,d.lap.length)}"></i></span><span class="hud-lapt n">${lapText(d)}</span></div></div>
</div>
${gauge(d)}${guide}
<div class="${cx('hud-combo',d.combo>=3&&'show')}"><b class="n">${d.combo}</b><span>${d.pace?.breast?'连蹬':'连划'}</span></div>
<div class="hud-tr">${icon('coin')}<b class="hud-coins n">+${num(d.coins)}</b></div>
<div class="hud-fx"><div class="fx-l"><div class="hud-find"></div><div class="hud-goal"></div></div><div class="fx-c"><div class="hud-hint">${esc(d.hint||'')}</div></div><div class="fx-r"></div></div>
</div>`);
  // 任务进度不常驻：入水划起来以后亮几秒就收起（池边还挂着操作提示时先不出，免得一开场两样一起亮）；亮着的时候由 updateHud 跟进度
  if(d.task&&!d.hint)hudFeedback(node,{kind:'task',...d.task});
  return node;
}

const cache=new WeakMap();
function elements(node){
  let e=cache.get(node);
  if(!e){
    const q=s=>node.querySelector(s),ticks=q('.spd-ticks'),rhy=q('.spd-rhy'),combo=q('.hud-combo');
    e={spd:q('.spd'),zone:q('.spd-zone'),lapt:q('.hud-lapt'),coins:q('.hud-coins'),mv:q('.hud-mv'),
      lapFill:q('.hud-lap .bar-fill'),spdv:q('.spd-v'),spm:q('.spd-spm b'),
      ticks:ticks?[...ticks.children]:[],rhy:rhy?[...rhy.children]:[],res:q('.spd-res i'),
      combo,comboVal:combo?.querySelector('b'),comboLabel:combo?.querySelector('span'),
      goal:q('.hud-goal'),goalB:null,find:q('.hud-find'),hint:q('.hud-hint'),fxL:q('.fx-l'),
      taskEl:null,taskName:null,taskVal:null,taskFill:null,_taskW:'',_n:-1,_b:-2,_k:-1};
    cache.set(node,e);
  }
  return e;
}

export function updateHint(node,hint){
  const h=node&&elements(node).hint;
  if(h)setText(h,hint||'');
}

/** 高频单遍刷新：缓存引用并按差量更新，不重建节点、不触发布局回流。 */
export function updateHud(node,d){
  if(!node)return;
  const e=elements(node),s=d.speed,p=d.pace;
  if(e.spd){
    const c=cls(d);
    if(e._cls!==c){e._cls=c;e.spd.className=c;}
  }
  if(e.zone)setText(e.zone,gearText(d));
  if(e.lapt)setText(e.lapt,lapText(d));
  if(e.coins)setText(e.coins,'+'+num(d.coins));
  if(e.mv)setText(e.mv,num(d.distance));
  if(e.lapFill){
    const lap=scaleX(d.lap.value,d.lap.length);
    if(e._lap!==lap){e._lap=lap;e.lapFill.style.transform=lap;}
  }
  if(e.spdv)setText(e.spdv,s.value.toFixed(1));
  if(e.spm)setText(e.spm,s.spm);
  const n=lit(s),b=bestAt(s);
  if(n!==e._n||b!==e._b){
    e._n=n;e._b=b;
    for(let i=0;i<e.ticks.length;i++){e.ticks[i].classList.toggle('on',i<n);e.ticks[i].classList.toggle('best',i===b);}
  }
  if(p&&e.rhy.length){
    const k=pips(p);
    if(k!==e._k){e._k=k;for(let i=0;i<e.rhy.length;i++)e.rhy[i].classList.toggle('on',i<k);}
  }
  if(p&&e.res){
    const res=scaleX(p.stamina,1);
    if(e._res!==res){e._res=res;e.res.style.transform=res;}
  }
  if(e.combo){
    const show=d.combo>=3;
    if(e._show!==show){e._show=show;e.combo.classList.toggle('show',show);}
    setText(e.comboVal,d.combo);
    setText(e.comboLabel,p?.breast?'连蹬':'连划');
  }
  const found=d.find?.token||'',changed=e.find&&e._find!==found;
  if(changed){
    e._find=found;
    e.find.innerHTML=d.find?`<button class="tap find-go" data-act="find" data-arg="${esc(found)}" data-placement="${d.find.id}">${icon('gift')}${esc(d.find.label)}<span><i class="adtag"></i>${d.find.includesBase?'视频共领':'视频领'} ${icon('coin')}+${num(d.find.coins)}</span></button>`:'';
  }
  const g=d.goal;
  if(e.goal&&g!==e.lastGoal){
    e.lastGoal=g;
    if(!g){e.goal.textContent='';e.goalB=null;}
    else if(g.left&&e.goal.firstChild?.dataset.at===String(g.at)&&e.goalB)setText(e.goalB,g.left);
    else{
      e.goal.innerHTML=g.left?
        `<span data-at="${g.at}">${icon('gift')} 再游 <b class="n">${g.left}</b> 米 ${gain('coin',g.coins,'+')}</span>`:
        `<span class="earned">${icon('check')} ${g.at} 米 · 上岸免费领 ${gain('coin',g.coins,'+')}</span>`;
      e.goalB=g.left?e.goal.querySelector('b'):null;
    }
  }
  if(d.task&&e.taskEl){
    if(e.taskName)setText(e.taskName,d.task.name);
    if(e.taskVal)setText(e.taskVal,taskText(d.task));
    if(e.taskFill){
      const w=pct(d.task.value,d.task.goal);
      if(e._taskW!==w){e._taskW=w;e.taskFill.style.width=w;}
    }
  }
  return changed;
}

export const patchHud=(node,d)=>(updateHud(node,d),true);

/**
 * 即时反馈，飘出后自动移除。f.kind:
 *   achievement 成就达成 {name,text,reward}      → 右列
 *   coin        金币入账 {amount}                → 右列
 *   record      新纪录 {text}                    → 左列
 *   task        任务进度 {name,value,goal,unit?} → 左列（value、goal 已按任务的单位给，unit 如「分钟」）
 *   combo       一行话 {text}                    → 正中，速度下方。五个字以内的当喝彩（强调色大字），长的当一句说明（白字）
 * 三个落点各是一个稳定的槽位：正中同一时刻只留一条，新的顶掉旧的；左右两列里同一种也只留一条，
 * 不同种的（成就和金币、纪录和任务）在列里上下排开，不会压在一起。
 */
const SIDE={achievement:'r',coin:'r',record:'l',task:'l'};
const HOLD={achievement:3200,record:2600,task:4200,coin:1300};
export function hudFeedback(node,f,{sticky=false}={}){
  if(f.kind==='coin'&&motion.on)node.querySelector('.hud-tr')?.animate?.(
    [{transform:'scale(1)'},{transform:'scale(1.17)',color:'var(--acc)'},{transform:'scale(1)'}],{duration:460});
  const side=SIDE[f.kind]||'c',host=node.querySelector('.fx-'+side);
  if(!host)return null;
  host.querySelectorAll(side==='c'?'.fx':'.fx-k-'+f.kind).forEach(x=>x.remove());
  const say=String(f.text||'').length>5?'say':'praise';
  const n=el(f.kind==='achievement'?`<div class="fx fx-note fx-k-achievement"><small>成就达成</small><b>${esc(f.name)}</b>${f.reward?gain(f.reward.kind,f.reward.amount,'+'):''}</div>`
    :f.kind==='coin'?`<div class="fx fx-coin fx-k-coin n">${icon('coin')}+${num(f.amount)}</div>`
    :f.kind==='record'?`<div class="fx fx-note fx-rec fx-k-record"><b>${esc(f.text)}</b></div>`
    :f.kind==='task'?`<div class="fx fx-note fx-task fx-k-task"><b>${esc(f.name)}</b><span class="n">${taskText(f)}</span><i class="fx-line"><i style="width:${pct(f.value,f.goal)}"></i></i></div>`
    :`<div class="fx fx-mid fx-${say}">${esc(f.text)}</div>`);
  host.appendChild(n);
  const cached=f.kind==='task'?elements(node):null;
  if(cached){
    cached.taskEl=n;
    cached.taskName=n.querySelector('b');
    cached.taskVal=n.querySelector('span');
    cached.taskFill=n.querySelector('.fx-line i');
    cached._taskW=pct(f.value,f.goal);
  }
  if(!sticky){                         // sticky 只给预览截图用
    const done=()=>{
      n.remove();
      if(cached&&cached.taskEl===n)cached.taskEl=cached.taskName=cached.taskVal=cached.taskFill=null;
    },calm=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches;
    if(!calm)n.addEventListener('animationend',done);
    setTimeout(done,HOLD[f.kind]||1500);   // 略长于各自的动画，兼作减弱动效时的移除
  }
  return n;
}

export function renderZen(){
  return el(`<div class="scr hud zen"><div class="hud-tl">${pauseKey}</div></div>`);
}

// Animate only the side that actually caught water. Reuse the two edge lights,
// including in races, without reading the layout or scheduling work per frame.
export function strokeFx(node,{mask,hard,burst,level,calm}){
  if(!motion.on||!node?.animate)return;
  const e=elements(node);
  const jump=(item,size,ms)=>item?.animate(
    [{transform:'scale(1)'},{transform:'scale('+size+')',offset:.27},{transform:'scale(1)'}],
    {duration:ms,easing:'ease-out'});
  if(burst){
    const speed=e.spdv||node.querySelector('[data-read="speed"]');
    if(!calm)jump(speed,1.16,440);
    speed?.animate([{color:'var(--acc)'},{color:'var(--acc)',offset:.65},{}],{duration:660});
  }
  if(level)jump(e.comboVal,calm?1.06:1.24,360);
  if(calm)return;
  if(!e.wake){
    e.wake=el('<div class="stroke-wake" aria-hidden="true"><i></i><i></i></div>');
    node.appendChild(e.wake);
  }
  for(let i=0;i<2;i++){
    const bit=1<<i;
    if(!burst&&!((mask|hard)&bit))continue;
    const target=e.wake.children[i],loaded=!!(hard&bit),force=burst?1:loaded?.66:.29;
    const dir=i?1:-1;
    const pose=(x,y,k)=>'translate('+dir*x+'%,'+y+'%) scale('+dir*k+','+k+')';
    target.animate([
      {opacity:0,transform:pose(-8,-5,.65)},
      {opacity:force,offset:.23,transform:pose(0,0,.94)},
      {opacity:0,transform:pose(58,28,1.12)}
    ],{duration:burst?590:loaded?370:250,easing:'ease-out'});
  }
}
