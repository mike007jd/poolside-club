// 暂停、设置。
// 暂停动作：resume / open(settings) / leave
// 设置动作：toggle(<music|ambient|vibrate|calm>) / quality(<id>) / link(<privacy|support>) / close
// 设置里每一行都跟着数据走：对应的值是 undefined 就不出这一行（震动、画质在没有支撑时整行消失）。
import {el,esc,num,clock,pct,cx} from '../dom.js';
import {icon} from '../icons.js';
import {btn,bar,board} from '../parts.js';

const tile=(label,value,unit='')=>`<div class="ptile"><b class="n">${value}<small>${unit}</small></b><span>${label}</span></div>`;

export function renderPause(d){
  return el(board({
    cls:'pause',title:'暂停',close:'resume',
    body:`<div class="pstats">
  <div class="phero"><b class="n">${num(d.distance)}</b><span>m</span><i class="pvenue">${esc(d.venue.name)}${d.trial?' · 试游':''}</i></div>
  <div class="ptiles">${tile('趟数',num(d.laps))}${tile('金币','+'+num(d.coins))}${tile('时长',clock(d.seconds))}</div>
  ${d.task?`<div class="ptask"><span class="ptask-n">${esc(d.task.name)}</span><span class="ptask-v n">${Math.floor(d.task.value)}/${d.task.goal}</span>${bar(d.task.value,d.task.goal)}</div>`:''}
</div>
<div class="pacts">
  ${btn('继续游',{act:'resume',size:'lg'})}
  ${btn('设置',{kind:'plain',act:'open',arg:'settings'})}
  ${btn(d.trial?'结束试游':'离馆结算',{kind:'plain',act:'leave'})}
</div>`
  }));
}

const toggle=(id,label,ic,on)=>on===undefined?'':`<div class="srow"><span class="srow-ic">${icon(ic)}</span><b class="srow-l">${label}</b>
<button class="${cx('tap sw',on&&'on')}" data-act="toggle" data-arg="${id}" role="switch" aria-checked="${!!on}" aria-label="${label}"><i></i></button></div>`;

export function renderSettings(d){
  const quality=d.qualities&&d.qualities.length?`<div class="srow"><span class="srow-ic">${icon('quality')}</span><b class="srow-l">画质</b>
<span class="sseg">${d.qualities.map(x=>`<button class="${cx('tap sseg-b',x.id===d.quality&&'on')}" data-act="quality" data-arg="${x.id}">${esc(x.name)}</button>`).join('')}</span></div>`:'';
  const id=[d.version&&'版本 '+d.version,d.playerId&&'编号 '+d.playerId].filter(Boolean).map(t=>`<span>${esc(t)}</span>`).join('');
  return el(board({
    cls:'settings',title:'设置',
    body:`<div class="slist">${toggle('music','配乐','music',d.music)}${toggle('ambient','水声','sound',d.ambient)}${toggle('vibrate','震动','vibrate',d.vibrate)}${toggle('calm','舒缓镜头','camera',d.calm)}${quality}</div>
<div class="sfoot">${id?`<span class="sfoot-id n">${id}</span>`:''}<button class="tap slink" data-act="link" data-arg="privacy">隐私政策</button><button class="tap slink" data-act="link" data-arg="support">联系客服</button></div>`
  }));
}
