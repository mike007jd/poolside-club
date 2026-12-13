import {el,esc,num,compact,clock,pct} from '../dom.js';
import {board,btn,gain,badge,bar} from '../parts.js';
import {icon} from '../icons.js';

export function renderLogbook(d){
  const r=d.row,live=r.day===d.today.day,empty=!r.metres;
  const scale=Math.max(100,...d.days.map(x=>x.metres));
  const graph=d.days.map((x,i)=>`<button class="tap log-day ${x.day===r.day?'on':''}" data-act="select" data-arg="${x.day}" ${!x.metres&&i!==6?'disabled':''}>
    <b class="n">${x.metres?compact(x.metres):'—'}</b>
    <span><i style="height:${pct(x.metres,scale)}"></i></span>
    <small class="n">${i===6?'今天':x.date}${badge(x.due)}</small>
  </button>`).join('');
  const label=live?'今日目标':d.date;
  const targets=live&&!r.claimed?`<div class="log-goals">${d.goals.map(goal=>`<button class="tap ${goal===r.goal?'on':''}" data-act="target" data-arg="${goal}" aria-pressed="${r.goal===goal}">${num(goal)} 米</button>`).join('')}</div>`:'';
  const action=r.due?btn('领达标礼',{act:'collect',sub:gain('coin',r.coins,'+')}):
    r.claimed?`<b class="log-status">${icon('check')} 已领取</b>`:
    live?btn('去泳赛',{act:'standings',kind:'plain',ic:'stroke'}):'';
  const details=`<div class="log-title"><b>${label}</b> <span class="n">${num(r.metres)} / ${num(r.goal)} 米</span>${live&&!r.claimed&&!r.due?gain('coin',r.coins,'+'):''}</div>`;
  return el(board({cls:'logbook',title:'我的泳历',body:`
<div class="log-wrap">
  <section class="log-photo" style="background-image:linear-gradient(0deg,#031828e8,#07182c55 54%,#0003),url('${esc(d.photo)}')">
    <div class="log-date n">${d.date} ${d.multiple?btn('换照片',{act:'photo',kind:'plain',size:'sm',ic:'camera'}):''}</div>
    <h2>${empty?'今天去哪游':esc(d.place)}</h2>
    <strong class="n">${num(r.metres)} <small>米</small></strong>
    <div class="log-line">${empty?'第一米开始记录':clock(r.seconds)+'　·　'+num(r.strokes)+' 划'}</div>
    ${empty?'':btn('生成泳历卡',{act:'card',kind:'plain',ic:'camera'})}
  </section>
  <section class="log-rows">
    <div class="log-total">近七天 · ${d.active} 天入水 <b class="n">${num(d.total)} 米</b></div>
    <div class="log-chart">${graph}</div>
    <div class="log-foot">
      <div class="log-plan">${details}${targets||bar(Math.min(r.metres,r.goal),r.goal)}</div>
      ${action}
    </div>
  </section>
</div>`}));
}
