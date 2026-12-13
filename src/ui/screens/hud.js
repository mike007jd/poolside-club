// 泳中 HUD。只占四个角和底部正中的速度表，拇指落点（左下、右下）和正前方的水面都空着。
// 动作：pause
// 高频更新（里程、速度）不要整块重画：用 updateHud(node, d) 只改数字和表针。
import {el,esc,num,pct,cx} from '../dom.js';
import {icon} from '../icons.js';
import {pill,bar,gain} from '../parts.js';

const ARC=251.3;                       // 半圆弧长（r=80）
const ZONE={glide:['滑行','#35c2ee'],cruise:['巡航','#2dcf73'],sprint:['冲刺','#ff5544']};
const ratio=s=>Math.max(0,Math.min(1,s.max?s.value/s.max:0));

function gauge(s){
  const u=ratio(s),b=Math.max(0,Math.min(1,s.best/s.max)),[zn,zc]=ZONE[s.zone]||ZONE.glide;
  const ticks=[1,2,3,4].filter(v=>v<s.max).map(v=>{const a=Math.PI*(1-v/s.max),c=Math.cos(a),k=Math.sin(a);return `<path d="M${(100+c*72).toFixed(1)} ${(100-k*72).toFixed(1)}L${(100+c*88).toFixed(1)} ${(100-k*88).toFixed(1)}"/>`;}).join('');
  return `<div class="spd zone-${s.zone}" style="--zc:${zc}">
<svg class="spd-dial" viewBox="0 0 200 112" aria-hidden="true">
  <path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="#0b2540" stroke-width="25" stroke-linecap="round"/>
  <path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="#123a5e" stroke-width="18" stroke-linecap="round"/>
  <path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="#35c2ee" stroke-width="18" stroke-dasharray="${(ARC*.4).toFixed(1)} ${ARC}" opacity=".28" stroke-linecap="round"/>
  <path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="#2dcf73" stroke-width="18" stroke-dasharray="0 ${(ARC*.4).toFixed(1)} ${(ARC*.35).toFixed(1)} ${ARC}" opacity=".3"/>
  <path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="#ff5544" stroke-width="18" stroke-dasharray="0 ${(ARC*.75).toFixed(1)} ${ARC}" opacity=".34" stroke-linecap="round"/>
  <path class="spd-fill" d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="var(--zc)" stroke-width="18" stroke-linecap="round" stroke-dasharray="${(ARC*u).toFixed(1)} ${ARC}"/>
  <path d="M26 96A74 74 0 0 1 174 96" fill="none" stroke="#fff" stroke-width="3" opacity=".35" stroke-linecap="round" stroke-dasharray="${(232*u).toFixed(1)} 232"/>
  <g class="spd-ticks">${ticks}</g>
  <g class="spd-best" transform="rotate(${(b*180).toFixed(1)} 100 100)"><path d="M4 100l-9-6v12z" fill="#ffc21f" stroke="#0b2540" stroke-width="2.5" stroke-linejoin="round"/></g>
  <g class="spd-knob" transform="rotate(${(u*180).toFixed(1)} 100 100)"><circle cx="20" cy="100" r="13" fill="#fff" stroke="#0b2540" stroke-width="4"/><circle cx="20" cy="100" r="5" fill="var(--zc)"/></g>
</svg>
<div class="spd-read"><b class="spd-v n ol">${s.value.toFixed(1)}</b><span class="spd-u ol">m/s</span></div>
<span class="spd-zone">${zn}</span>
<span class="spd-side spd-bestt ol">${icon('crown')}<b class="n">${s.best.toFixed(1)}</b><small>最高</small></span>
<span class="spd-side spd-spm ol">${icon('stroke')}<b class="n">${s.spm}</b><small>划/分</small></span>
</div>`;
}

export function renderHud(d){
  const lapText=d.venue.loop?`第 ${d.lap.index} 圈`:`第 ${d.lap.index} 趟`;
  return el(`<div class="scr hud">
<div class="hud-tl">
  <button class="tap ibtn ibtn-plain hud-pause" data-act="pause" aria-label="暂停">${icon('pause')}</button>
  <div class="hud-dist"><div class="hud-m"><b class="hud-mv n ol">${num(d.distance)}</b><span class="ol">m</span></div>
    <div class="hud-lap">${bar(d.lap.value,d.lap.length,{kind:'rope'})}<span class="hud-lapt n ol">${lapText} ${Math.floor(d.lap.value)}/${d.lap.length}</span></div></div>
</div>
${d.task?`<div class="hud-task">${icon('tasks')}<span class="hud-task-n">${esc(d.task.name)}</span>${bar(d.task.value,d.task.goal,{kind:'sun',text:Math.floor(d.task.value)+'/'+d.task.goal})}</div>`:''}
<div class="${cx('hud-combo',d.combo>=3&&'show',d.combo>=8&&'hot')}">${icon('flame')}<b class="n ol">${d.combo}</b><span class="ol">连划</span></div>
<div class="hud-tr">${pill('coin',d.coins,{small:true,text:'+'+num(d.coins)})}</div>
${d.hint?`<div class="hud-hint">${esc(d.hint)}</div>`:''}
${gauge(d.speed)}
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
  const c=q('.hud-combo');c.classList.toggle('show',d.combo>=3);c.classList.toggle('hot',d.combo>=8);c.querySelector('b').textContent=d.combo;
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
    :f.kind==='coin'?`<div class="fx fx-coin n ol">${icon('coin')}+${f.amount}</div>`
    :f.kind==='record'?`<div class="fx fx-rec">${icon('crown')}<b class="ol">${esc(f.text)}</b></div>`
    :`<div class="fx fx-praise ol">${esc(f.text)}</div>`);
  host.appendChild(n);
  if(!sticky){                         // sticky 只给预览截图用
    const done=()=>n.remove(),calm=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches;
    if(!calm)n.addEventListener('animationend',done);
    setTimeout(done,{achievement:3200,record:2600,coin:1300}[f.kind]||1500);   // 略长于各自的动画，兼作减弱动效时的移除
  }
  return n;
}
