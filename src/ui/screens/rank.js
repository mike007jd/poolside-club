// 排行榜（最小版本）：页签 + 可滚动榜单 + 固定在底部的「我」。
// 动作：tab(<榜单 id>) / close
import {el,esc,num,clock,cx} from '../dom.js';
import {icon} from '../icons.js';
import {handArt} from '../art.js';
import {badge,board} from '../parts.js';

const fmt=(v,unit)=>unit==='m/s'?Number(v).toFixed(1):num(v);
const row=(r,unit,me)=>`<li class="${cx('krow',r.rank<=3&&'top top'+r.rank,me&&'me')}"><b class="krow-n n">${r.rank<=3?icon('crown'):''}<span>${r.rank}</span></b>
<span class="krow-av">${handArt({hand:r.hand})}</span><b class="krow-name">${esc(r.name)}${me?'<i>我</i>':''}</b><span class="krow-lv n">${r.level} 级</span>
<b class="krow-v n">${fmt(r.value,unit)}<small>${esc(unit)}</small></b></li>`;

export function renderRank(d){
  return el(board({
    cls:'rank',title:'排行榜',ic:'rank',
    tools:`<span class="treset">${icon('time')}<b class="n">${clock(d.resetSeconds)}</b> 后结算</span><span class="htabs">${d.tabs.map(t=>`<button class="${cx('tap htab',t.id===d.tab&&'on')}" data-act="tab" data-arg="${t.id}">${esc(t.name)}${badge(t.badge)}</button>`).join('')}</span>`,
    body:`<ul class="klist scroll">${d.rows.map(r=>row(r,d.unit)).join('')}</ul><ul class="kme">${row(d.me,d.unit,true)}</ul>`
  }));
}
