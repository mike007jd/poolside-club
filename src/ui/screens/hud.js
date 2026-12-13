// 泳中 HUD。真实画面里玩家的双手从底部正中向前划、拇指落在底部两角，所以整套 HUD 只用顶部一条横带：
//   左上 暂停 + 里程 + 本趟进度 + 任务条；正中 速度表（旁边连划数）；右上先让出宿主胶囊，金币在它下面。
//   即时反馈也都在这条带子里弹，底部正中和两个下角永远空着。除暂停键外全部不接收触摸。
// 动作：pause
// 高频更新（里程、速度）不要整块重画：用 updateHud(node, d) 只改数字和表针。
import {el,esc,num,pct,cx} from '../dom.js';
import {icon} from '../icons.js';
import {pill,bar,gain} from '../parts.js';

const ARC=251.3;                       // 半圆弧长（r=80）
const ZONE={glide:['滑行','#4fc8ea'],cruise:['巡航','#3ddc97'],sprint:['冲刺','#ff6a3d']};
const ratio=s=>Math.max(0,Math.min(1,s.max?s.value/s.max:0));
const ARCD='M20 100A80 80 0 0 1 180 100';

// 速度表：镀铬表圈 + 深色玻璃表面，弧上三段色带是滑行 / 巡航 / 冲刺，橙色指针压在弧上，金色小三角是本次最高。
function gauge(s){
  const u=ratio(s),b=Math.max(0,Math.min(1,s.best/s.max)),[zn,zc]=ZONE[s.zone]||ZONE.glide;
  const tick=(v,r0)=>{const a=Math.PI*(1-v/s.max),c=Math.cos(a),k=Math.sin(a);return `<path d="M${(100+c*r0).toFixed(1)} ${(100-k*r0).toFixed(1)}L${(100+c*74).toFixed(1)} ${(100-k*74).toFixed(1)}"/>`;};
  let major='',minor='';
  for(let v=.5;v<s.max;v+=.5)(Number.isInteger(v)?major+=tick(v,64):minor+=tick(v,69));
  return `<div class="spd zone-${s.zone}" style="--zc:${zc}">
<svg class="spd-dial" viewBox="0 0 200 108" aria-hidden="true">
  <defs><linearGradient id="spd-st" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbfdfe"/><stop offset=".3" stop-color="#8d99a2"/><stop offset=".55" stop-color="#e3e9ed"/><stop offset=".8" stop-color="#6d7982"/><stop offset="1" stop-color="#c9d2d8"/></linearGradient>
  <radialGradient id="spd-gl" cx=".5" cy="1" r="1"><stop offset="0" stop-color="#0d2a38" stop-opacity=".9"/><stop offset="1" stop-color="#04121b" stop-opacity=".8"/></radialGradient></defs>
  <path d="M7 106V100A93 93 0 0 1 193 100V106Z" fill="url(#spd-gl)"/>
  <path d="M14 100A86 86 0 0 1 186 100" fill="none" stroke="#fff" stroke-width="1.2" opacity=".16"/>
  <path d="${ARCD}" fill="none" stroke="#000" stroke-width="11" opacity=".45"/>
  <path d="${ARCD}" fill="none" stroke="#4fc8ea" stroke-width="9" stroke-dasharray="${(ARC*.4).toFixed(1)} ${ARC}" opacity=".3"/>
  <path d="${ARCD}" fill="none" stroke="#3ddc97" stroke-width="9" stroke-dasharray="0 ${(ARC*.4).toFixed(1)} ${(ARC*.35).toFixed(1)} ${ARC}" opacity=".3"/>
  <path d="${ARCD}" fill="none" stroke="#ff6a3d" stroke-width="9" stroke-dasharray="0 ${(ARC*.75).toFixed(1)} ${ARC}" opacity=".36"/>
  <path class="spd-fill" d="${ARCD}" fill="none" stroke="var(--zc)" stroke-width="9" stroke-dasharray="${(ARC*u).toFixed(1)} ${ARC}"/>
  <path d="M24 100A76 76 0 0 1 176 100" fill="none" stroke="#fff" stroke-width="1.6" opacity=".35"/>
  <g class="spd-ticks" fill="none" stroke="#fff" stroke-linecap="round"><g stroke-width="2.4" opacity=".8">${major}</g><g stroke-width="1.6" opacity=".4">${minor}</g></g>
  <path d="M7 106V100A93 93 0 0 1 193 100V106" fill="none" stroke="url(#spd-st)" stroke-width="5.5" stroke-linejoin="round"/>
  <path d="M7 100A93 93 0 0 1 193 100" fill="none" stroke="#000" stroke-width="1" opacity=".5" transform="translate(0 3.4)"/>
  <g class="spd-best" transform="rotate(${(b*180).toFixed(1)} 100 100)"><path d="M29 100l10-5.500v11z" fill="#f4c64f" stroke="#5a3a08" stroke-width="1"/></g>
  <g class="spd-knob" transform="rotate(${(u*180).toFixed(1)} 100 100)"><path d="M11 100H50" stroke="#1a0a04" stroke-width="7" stroke-linecap="round" opacity=".55"/><path d="M11 100H50" stroke="#ff5a2c" stroke-width="4.400" stroke-linecap="round"/><path d="M13 99H48" stroke="#ffd9c7" stroke-width="1.200" stroke-linecap="round"/></g>
</svg>
<div class="spd-read"><b class="spd-v n">${s.value.toFixed(1)}</b><span class="spd-u">m/s</span></div>
<div class="spd-plate"><span class="spd-side spd-bestt">${icon('crown')}<b class="n">${s.best.toFixed(1)}</b><small>最高</small></span><span class="spd-zone">${zn}</span><span class="spd-side spd-spm"><b class="n">${s.spm}</b><small>划/分</small></span></div>
</div>`.replace(/(\d\.\d)00\b/g,'$1');
}

export function renderHud(d){
  const lapText=d.venue.loop?`第 ${d.lap.index} 圈`:`第 ${d.lap.index} 趟`;
  return el(`<div class="scr hud">
<div class="hud-tl">
  <button class="tap hud-pause" data-act="pause" aria-label="暂停">${icon('pause')}</button>
  <div class="hud-dist"><div class="hud-m"><b class="hud-mv n">${num(d.distance)}</b><span>m</span></div>
    <div class="hud-lap">${bar(d.lap.value,d.lap.length,{kind:'rope'})}<span class="hud-lapt n">${lapText} ${Math.floor(d.lap.value)}/${d.lap.length}</span></div></div>
</div>
${d.task?`<div class="hud-task">${icon('tasks')}<span class="hud-task-n">${esc(d.task.name)}</span>${bar(d.task.value,d.task.goal,{kind:'sun',text:Math.floor(d.task.value)+'/'+d.task.goal})}</div>`:''}
${gauge(d.speed)}
<div class="${cx('hud-combo',d.combo>=3&&'show',d.combo>=8&&'hot',d.combo>=100&&'wide')}">${icon('flame')}<b class="n">${d.combo}</b><span>连划</span></div>
<div class="hud-tr">${pill('coin',d.coins,{small:true,text:'+'+num(d.coins)})}</div>
${d.hint?`<div class="hud-hint">${esc(d.hint)}</div>`:''}
<div class="hud-fx"></div>
</div>`);
}

/** 高频刷新：只改数字、进度和表针，不重建节点。 */
export function updateHud(node,d){
  const q=s=>node.querySelector(s),s=d.speed,u=ratio(s);
  q('.hud-mv').textContent=num(d.distance);
  q('.hud-lap .bar-fill').style.width=pct(d.lap.value,d.lap.length);
  q('.spd-v').textContent=s.value.toFixed(1);
  q('.spd-fill').setAttribute('stroke-dasharray',(ARC*u).toFixed(1)+' '+ARC);
  q('.spd-knob').setAttribute('transform',`rotate(${(u*180).toFixed(1)} 100 100)`);
  q('.spd-bestt b').textContent=s.best.toFixed(1);
  q('.spd-spm b').textContent=s.spm;
  const c=q('.hud-combo');c.classList.toggle('show',d.combo>=3);c.classList.toggle('hot',d.combo>=8);c.classList.toggle('wide',d.combo>=100);c.querySelector('b').textContent=d.combo;
}

/**
 * 即时反馈，飘出后自动移除。f.kind:
 *   achievement 成就达成横幅 {name,text,reward}
 *   coin        金币入袋 {amount}
 *   combo       节奏夸奖 {text}
 *   record      新纪录缎带 {text}
 */
export function hudFeedback(node,f,{sticky=false}={}){
  const host=node.querySelector('.hud-fx');
  const n=el(f.kind==='achievement'?`<div class="fx fx-ach"><span class="fx-ach-ic">${icon('trophy')}</span><span class="fx-ach-t"><small>成就达成</small><b>${esc(f.name)}</b></span>${f.reward?gain(f.reward.kind,f.reward.amount,'+'):''}</div>`
    :f.kind==='coin'?`<div class="fx fx-coin n">${icon('coin')}+${f.amount}</div>`
    :f.kind==='record'?`<div class="fx fx-rec">${icon('crown')}<b>${esc(f.text)}</b></div>`
    :`<div class="fx fx-praise">${esc(f.text)}</div>`);
  host.appendChild(n);
  if(!sticky){                         // sticky 只给预览截图用
    const done=()=>n.remove(),calm=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches;
    if(!calm)n.addEventListener('animationend',done);
    setTimeout(done,{achievement:3200,record:2600,coin:1300}[f.kind]||1500);   // 略长于各自的动画，兼作减弱动效时的移除
  }
  return n;
}
