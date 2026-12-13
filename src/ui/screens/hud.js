// 泳中 HUD。真实画面里玩家的双手从底部正中向前划、拇指落在底部两角，所以整套 HUD 只用顶上一条窄带，全部是压在画面上的字和细线，没有底板：
//   常驻  左上 暂停 + 里程 + 本趟进度；正中 速度（数字 + 一排刻度 + 档位 + 节奏格和体力线）；右上先让出宿主胶囊，本次金币在它下面；连划 ≥3 时出现在速度右侧
//   偶发  三个互不相撞的落点，出现后自己消失：左列（新纪录、任务进度）、正中速度下方（节奏、冲刺、岔气、乱点、操作提示，同一时刻只留一条）、右列（成就、金币入账）
// 底部正中和两个下角永远空着。除暂停键外全部不接收触摸。
// 数据跟视图模型（src/app/model.js 的 hud）对应：
//   speed {value 当前速度, max 表盘上限, best 本次最高, spm 划频, zone 'glide'|'cruise'|'sprint'，可选 cruise 巡航的速度上限（默认 2.24，刻度从这里往后换色）}
//   pace  {gear 0 滑行 1 巡航 2 加速 3 冲刺, gearName 挡位的叫法（岔气时是「岔气」）, stamina 0–1 冲刺体力, rhythm 0–1 节奏, winded 岔气中}
//   pace 整个不给时不画节奏格和体力线，挡位名退回按 zone 的叫法。
// 动作：pause
// 就地更新，不重建节点：
//   updateHud(node, d) 每帧可调：数字、进度、刻度、节奏、体力，顺带把 patchHud 管的那几样也对上
//   patchHud(node, d)  挡位名和颜色、趟次文字、本次金币、正在亮着的任务进度；永远返回 true
import {el,esc,num,pct,cx} from '../dom.js';
import {icon} from '../icons.js';
import {bar,gain} from '../parts.js';
import {guide} from './race-hud.js';

const TICKS=24,PIPS=6;                 // 速度刻度格数；节奏格数（均匀的拍子一拍攒六分之一）
const ZONE={glide:'滑行',cruise:'巡航',sprint:'冲刺'};
const ratio=s=>Math.max(0,Math.min(1,s.max?s.value/s.max:0));
const lit=s=>Math.round(ratio(s)*TICKS);
const bestAt=s=>Math.max(0,Math.min(TICKS-1,Math.round((s.max?s.best/s.max:0)*TICKS)-1));
const hotFrom=s=>Math.round((s.max?(s.cruise||2.24)/s.max:.68)*TICKS);
const pips=p=>Math.round(Math.max(0,Math.min(1,p.rhythm||0))*PIPS);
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
${p?`<div class="spd-sub"><span class="spd-rhy">${r}</span><span class="spd-res"><i style="width:${pct(p.stamina,1)}"></i></span></div>`:''}
</div>`;
}

export function renderHud(d){
  const node=el(`<div class="scr hud">
<div class="hud-tl">
  <button class="tap hud-pause" data-act="pause" aria-label="暂停">${icon('pause')}</button>
  <div class="hud-dist"><div class="hud-m"><b class="hud-mv n">${num(d.distance)}</b><span>m</span></div>
    <div class="hud-lap">${bar(d.lap.value,d.lap.length)}<span class="hud-lapt n">${lapText(d)}</span></div></div>
</div>
${gauge(d)}${guide}
<div class="${cx('hud-combo',d.combo>=3&&'show',d.combo>=8&&'hot')}"><b class="n">${d.combo}</b><span>${d.pace?.breast?'连蹬':'连划'}</span></div>
<div class="hud-tr">${icon('coin')}<b class="hud-coins n">+${num(d.coins)}</b></div>
<div class="hud-fx"><div class="fx-l"></div><div class="fx-c"><div class="hud-hint">${esc(d.hint||'')}</div></div><div class="fx-r"></div></div>
</div>`);
  // 任务进度不常驻：入水划起来以后亮几秒就收起（池边还挂着操作提示时先不出，免得一开场两样一起亮）；亮着的时候由 patchHud 跟进度
  if(d.task&&!d.hint)hudFeedback(node,{kind:'task',...d.task});
  return node;
}

export function updateHint(node,hint){
  node.querySelector('.hud-hint').textContent=hint;
}

/** 不常变的几样：挡位名和颜色、趟次文字、本次金币、亮着的任务进度。 */
export function patchHud(node,d){
  const q=s=>node.querySelector(s);
  q('.spd').className=cls(d);
  q('.spd-zone').textContent=gearText(d);
  q('.hud-lapt').textContent=lapText(d);
  q('.hud-coins').textContent='+'+num(d.coins);
  const t=q('.fx-task');
  if(t&&d.task){
    t.querySelector('b').textContent=d.task.name;
    t.querySelector('span').textContent=taskText(d.task);
    t.querySelector('.fx-line i').style.width=pct(d.task.value,d.task.goal);
  }
  return true;
}

/** 高频刷新：只改数字、进度和刻度，不重建节点。 */
export function updateHud(node,d){
  const q=x=>node.querySelector(x),s=d.speed,p=d.pace,n=lit(s),b=bestAt(s);
  patchHud(node,d);
  q('.hud-mv').textContent=num(d.distance);
  q('.hud-lap .bar-fill').style.width=pct(d.lap.value,d.lap.length);
  q('.spd-v').textContent=s.value.toFixed(1);
  q('.spd-spm b').textContent=s.spm;
  const t=q('.spd-ticks').children;
  for(let i=0;i<t.length;i++){t[i].classList.toggle('on',i<n);t[i].classList.toggle('best',i===b);}
  const r=q('.spd-rhy'),e=q('.spd-res i');
  if(p&&r){const k=pips(p);for(let i=0;i<r.children.length;i++)r.children[i].classList.toggle('on',i<k);}
  if(p&&e)e.style.width=pct(p.stamina,1);
  const c=q('.hud-combo');c.classList.toggle('show',d.combo>=3);c.classList.toggle('hot',d.combo>=8);c.querySelector('b').textContent=d.combo;
}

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
  const side=SIDE[f.kind]||'c',host=node.querySelector('.fx-'+side);
  if(!host)return null;
  host.querySelectorAll(side==='c'?'.fx':'.fx-k-'+f.kind).forEach(x=>x.remove());
  const say=String(f.text||'').length>5?'say':'praise';
  const n=el(f.kind==='achievement'?`<div class="fx fx-note fx-k-achievement"><small>成就达成</small><b>${esc(f.name)}</b>${f.reward?gain(f.reward.kind,f.reward.amount,'+'):''}</div>`
    :f.kind==='coin'?`<div class="fx fx-coin fx-k-coin n">${icon('coin')}+${f.amount}</div>`
    :f.kind==='record'?`<div class="fx fx-note fx-rec fx-k-record"><b>${esc(f.text)}</b></div>`
    :f.kind==='task'?`<div class="fx fx-note fx-task fx-k-task"><b>${esc(f.name)}</b><span class="n">${taskText(f)}</span><i class="fx-line"><i style="width:${pct(f.value,f.goal)}"></i></i></div>`
    :`<div class="fx fx-mid fx-${say}">${esc(f.text)}</div>`);
  host.appendChild(n);
  if(!sticky){                         // sticky 只给预览截图用
    const done=()=>n.remove(),calm=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches;
    if(!calm)n.addEventListener('animationend',done);
    setTimeout(done,HOLD[f.kind]||1500);   // 略长于各自的动画，兼作减弱动效时的移除
  }
  return n;
}

export function renderZen(){
  return el(`<div class="scr hud zen"><div class="hud-tl"><button class="tap hud-pause" data-act="pause" aria-label="暂停">${icon('pause')}</button></div></div>`);
}
