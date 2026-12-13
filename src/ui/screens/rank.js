// 排行榜：榜单页签在页眉左侧，下面是可滚动榜单，「我」固定在底部。
// 动作：tab(<榜单 id>) / close
import {el,esc,num,clock,cx} from '../dom.js';
import {handArt} from '../art.js';
import {badge,board} from '../parts.js';

const fmt=(v,unit)=>unit==='m/s'?Number(v).toFixed(1):num(v);
const row=(r,unit,me)=>`<li class="${cx('krow',r.rank<=3&&'top',me&&'me')}"><b class="krow-n n">${r.rank}</b>
<span class="krow-av">${handArt({hand:r.hand})}</span><b class="krow-name">${esc(r.name)}</b><span class="krow-lv n">Lv.${r.level}</span>
<b class="krow-v n">${fmt(r.value,unit)}<small>${esc(unit)}</small></b></li>`;

export function renderRank(d){
  return el(board({
    cls:'rank',title:'排行榜',
    body:`<div class="khead"><span class="htabs">${d.tabs.map(t=>`<button class="${cx('tap htab',t.id===d.tab&&'on')}" data-act="tab" data-arg="${t.id}">${esc(t.name)}${badge(t.badge)}</button>`).join('')}</span><span class="kreset n">${clock(d.resetSeconds)} 后结算</span></div>
<ul class="klist scroll">${d.rows.map(r=>row(r,d.unit)).join('')}</ul><ul class="kme">${row(d.me,d.unit,true)}</ul>`
  }));
}
