// 选手：男手 / 女手两张大图，点一张就是它，下面一枚确认。
// 新玩家第一次进来先看到这里（d.first：没有关闭键，必须选）；之后从更衣室再进。美甲在商店里买，这里不管。
// 动作：pick(<选手 id>) / confirm-swimmer(<选手 id>) / close
import {el,esc,cx} from '../dom.js';
import {icon} from '../icons.js';
import {handArt} from '../art.js';
import {btn,board} from '../parts.js';

export function renderSwimmer(d){
  const cards=d.options.map(o=>`<button class="${cx('tap scard',o.id===d.selected&&'on')}" data-act="pick" data-arg="${o.id}">
<span class="scard-art">${handArt({hand:o.id})}</span>
<b class="scard-name">${esc(o.name)}</b>${o.desc?`<span class="scard-desc">${esc(o.desc)}</span>`:''}
${o.id===d.selected?`<i class="scard-ok">${icon('check')}</i>`:''}</button>`).join('');
  return el(board({
    cls:'swimmer',title:d.first?'选一只手下水':'更换选手',close:d.first?'':'close',
    body:`<div class="scards">${cards}</div>
<div class="sgo">${btn(d.first?'就它了，下水':'确认更换',{act:'confirm-swimmer',arg:d.selected,size:'lg'})}</div>`
  }));
}
