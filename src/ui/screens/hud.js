// 泳中 HUD。真实画面里玩家的双手从底部正中向前划、拇指落在底部两角，所以整套 HUD 只用顶上一条窄带，全部是压在画面上的字和细线，没有底板：
//   常驻  左上 暂停 + 里程 + 本趟进度；正中 速度（数字 + 一排刻度 + 档位 + 节奏格和体力线）；右上先让出宿主胶囊，本次金币在它下面；连划 ≥3 时出现在速度右侧
//   偶发  三个互不相撞的落点，出现后自己消失：左列（新纪录、任务进度）、正中速度下方（节奏、冲刺、岔气、乱点、操作提示，同一时刻只留一条）、右列（成就、金币入账）
// 底部正中和两个下角永远空着。除暂停键外全部不接收触摸。
// 速度的数据跟 game.s.pace 对应：speed.value 当前速度、max 表盘上限、best 本次最高、spm 划频、zone 挡位（glide|cruise|boost|sprint），
//   可选 stamina（0–1 冲刺体力）、rhythm（0–1 节奏）、winded（岔气中）、cruise（巡航的速度上限，默认 2.24，刻度从这里往后是要靠快划才够得到的一段）。
// 动作：pause
// 高频更新（里程、速度）不要整块重画：用 updateHud(node, d) 只改数字和刻度。
import {el,esc,num,pct,cx} from '../dom.js';
import {icon} from '../icons.js';
import {bar,gain} from '../parts.js';

const TICKS=24,PIPS=6;                 // 速度刻度格数；节奏格数（均匀的拍子一拍攒六分之一）
const ZONE={glide:'滑行',cruise:'巡航',boost:'加速',sprint:'冲刺'};
const ratio=s=>Math.max(0,Math.min(1,s.max?s.value/s.max:0));
const lit=s=>Math.round(ratio(s)*TICKS);
const bestAt=s=>Math.max(0,Math.min(TICKS-1,Math.round((s.max?s.best/s.max:0)*TICKS)-1));
const hotFrom=s=>Math.round((s.max?(s.cruise||2.24)/s.max:.68)*TICKS);
const pips=s=>Math.round(Math.max(0,Math.min(1,s.rhythm||0))*PIPS);
const zoneText=s=>s.winded?'岔气':ZONE[s.zone]||'';
const cls=s=>cx('spd','zone-'+s.zone,s.winded&&'winded',pips(s)>=PIPS&&'flow');

// 速度：大号数字 + 一排斜刻度（亮到当前速度，巡航上限以后的一段换色，头上顶一小格的是本次最高）+ 档位和划频。
// 刻度下面一行细线：左边六格是节奏（攒满变强调色），右边一根是冲刺体力（岔气时变红）。两样都是可选的，数据没给就不画。
function gauge(s){
  const n=lit(s),b=bestAt(s),h=hotFrom(s),p=pips(s);
  let t='',r='';
  for(let i=0;i<TICKS;i++)t+=`<i class="${cx(i<n&&'on',i>=h&&'hot',i===b&&'best')}"></i>`;
  for(let i=0;i<PIPS;i++)r+=`<i class="${i<p?'on':''}"></i>`;
  return `<div class="${cls(s)}">
<div class="spd-read"><b class="spd-v n">${s.value.toFixed(1)}</b><span class="spd-u">m/s</span><span class="spd-side"><b class="spd-zone">${zoneText(s)}</b><span class="spd-spm n"><b>${s.spm}</b> 划/分</span></span></div>
<div class="spd-ticks">${t}</div>
${s.rhythm!=null||s.stamina!=null?`<div class="spd-sub">${s.rhythm!=null?`<span class="spd-rhy">${r}</span>`:''}${s.stamina!=null?`<span class="spd-res"><i style="width:${pct(s.stamina,1)}"></i></span>`:''}</div>`:''}
</div>`;
}

export function renderHud(d){
  const lapText=d.venue.loop?`第 ${d.lap.index} 圈`:`第 ${d.lap.index} 趟`;
  const node=el(`<div class="scr hud">
<div class="hud-tl">
  <button class="tap hud-pause" data-act="pause" aria-label="暂停">${icon('pause')}</button>
  <div class="hud-dist"><div class="hud-m"><b class="hud-mv n">${num(d.distance)}</b><span>m</span></div>
    <div class="hud-lap">${bar(d.lap.value,d.lap.length)}<span class="hud-lapt n">${lapText} ${Math.floor(d.lap.value)}/${d.lap.length}</span></div></div>
</div>
${gauge(d.speed)}
<div class="${cx('hud-combo',d.combo>=3&&'show',d.combo>=8&&'hot')}"><b class="n">${d.combo}</b><span>连划</span></div>
<div class="hud-tr">${icon('coin')}<b class="hud-coins n">+${num(d.coins)}</b></div>
<div class="hud-fx"><div class="fx-l"></div><div class="fx-c">${d.hint?`<div class="hud-hint">${esc(d.hint)}</div>`:''}</div><div class="fx-r"></div></div>
</div>`);
  // 任务进度不常驻：入水时亮几秒就收起，之后有进展再由运营层用 hudFeedback({kind:'task'}) 弹
  if(d.task)hudFeedback(node,{kind:'task',...d.task});
  return node;
}

/** 高频刷新：只改数字、进度和刻度，不重建节点。 */
export function updateHud(node,d){
  const q=s=>node.querySelector(s),s=d.speed,n=lit(s),b=bestAt(s),p=pips(s);
  q('.hud-mv').textContent=num(d.distance);
  q('.hud-lap .bar-fill').style.width=pct(d.lap.value,d.lap.length);
  q('.hud-coins').textContent='+'+num(d.coins);
  q('.spd').className=cls(s);
  q('.spd-v').textContent=s.value.toFixed(1);
  q('.spd-zone').textContent=zoneText(s);
  q('.spd-spm b').textContent=s.spm;
  const t=q('.spd-ticks').children;
  for(let i=0;i<t.length;i++){t[i].classList.toggle('on',i<n);t[i].classList.toggle('best',i===b);}
  const r=q('.spd-rhy');if(r)for(let i=0;i<r.children.length;i++)r.children[i].classList.toggle('on',i<p);
  const e=q('.spd-res i');if(e&&s.stamina!=null)e.style.width=pct(s.stamina,1);
  const c=q('.hud-combo');c.classList.toggle('show',d.combo>=3);c.classList.toggle('hot',d.combo>=8);c.querySelector('b').textContent=d.combo;
}

/**
 * 即时反馈，飘出后自动移除。f.kind:
 *   achievement 成就达成 {name,text,reward}      → 右列
 *   coin        金币入账 {amount}                → 右列
 *   record      新纪录 {text}                    → 左列
 *   task        任务进度 {name,value,goal}       → 左列
 *   perfect 节奏完美 / sprint 进入冲刺 / winded 岔气 / rushed 乱点 / combo 其他夸奖   {text?}  → 正中，速度下方
 * 正中的几种会顶掉上一条（同一时刻只留一条，不往下叠进双手的位置）。
 */
const SIDE={achievement:'r',coin:'r',record:'l',task:'l'};
const HOLD={achievement:3200,record:2600,task:4200,coin:1300,winded:2200};
const MID={perfect:['节奏完美','praise'],sprint:['冲刺','praise'],combo:['','praise'],winded:['岔气了，慢下来换气','warn'],rushed:['太快了，手跟不上','miss']};
export function hudFeedback(node,f,{sticky=false}={}){
  const side=SIDE[f.kind]||'c',host=node.querySelector('.fx-'+side),mid=MID[f.kind]||MID.combo;
  if(side==='c')host.querySelectorAll('.fx').forEach(x=>x.remove());
  const n=el(f.kind==='achievement'?`<div class="fx fx-note"><small>成就达成</small><b>${esc(f.name)}</b>${f.reward?gain(f.reward.kind,f.reward.amount,'+'):''}</div>`
    :f.kind==='coin'?`<div class="fx fx-coin n">${icon('coin')}+${f.amount}</div>`
    :f.kind==='record'?`<div class="fx fx-note fx-rec"><b>${esc(f.text)}</b></div>`
    :f.kind==='task'?`<div class="fx fx-note fx-task"><small>任务</small><b>${esc(f.name)}</b><span class="n">${Math.floor(f.value)}/${f.goal}</span><i class="fx-line"><i style="width:${pct(f.value,f.goal)}"></i></i></div>`
    :`<div class="fx fx-mid fx-${mid[1]}">${esc(f.text||mid[0])}</div>`);
  host.appendChild(n);
  if(!sticky){                         // sticky 只给预览截图用
    const done=()=>n.remove(),calm=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches;
    if(!calm)n.addEventListener('animationend',done);
    setTimeout(done,HOLD[f.kind]||1500);   // 略长于各自的动画，兼作减弱动效时的移除
  }
  return n;
}
