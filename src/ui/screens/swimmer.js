// 选手：男 / 女两位泳者的半身照铺满卡片，点一张就是它，下面一枚确认。
// 新玩家第一次进来先看到这里（d.first：没有关闭键，必须选）；之后从更衣室再进。
// 可选甲色为本色和玩家已经拥有的颜色。
// 动作：pick(<选手 id>) / nail(<美甲 id>)/ confirm-swimmer(<选手 id>) / close
import {el,esc,cx} from '../dom.js';
import {icon} from '../icons.js';
import {nailArt} from '../art.js';
import {btn,board} from '../parts.js';

export function renderSwimmer(d){
  const cards=d.options.map(o=>`<button class="${cx('tap scard',o.id===d.selected&&'on')}" aria-pressed="${o.id===d.selected}" data-act="pick" data-arg="${o.id}">
<i class="scard-art sw-${o.id==='male'?'male':'female'}"></i>
<span class="scard-txt"><b class="scard-name">${esc(o.name)}</b>${o.desc?`<span class="scard-desc">${esc(o.desc)}</span>`:''}</span>
${o.id===d.selected?`<i class="scard-ok">${icon('check')}</i>`:''}</button>`).join('');
  const opts=d.nails?.length?`<span class="sopt"><b class="sopt-h">甲色</b>${d.nails.map(x=>
    `<button class="${cx('tap sopt-b',x.id===d.nail&&'on')}" data-act="nail" data-arg="${x.id}" aria-label="${esc(x.name||x.id)}">${nailArt(x.color,x.finish)}</button>`).join('')}</span>`:'';
  if(d.first)return el(`<section class="scr welcome">
    <div class="welcome-title">
      <h1><img src="ui/img/title.webp" alt="晴湾泳社" width="700" height="234" draggable="false"></h1>
      <div>${icon('stroke')} ${d.goal?'泳友目标 '+esc(d.goal):d.keyboard?'A / D 划水，同时按住双划':'左右轻点，双手下划更有力'}</div>
      <div class="sgo">
        ${btn(d.invited?'查看邀请':'选择泳馆',{act:'confirm-swimmer',kind:d.invited?'plain':'main',size:'lg',arg:d.selected})}
        ${btn(d.invited||'50 米体验赛',{act:'first-swim',kind:d.invited?'main':'plain',size:'lg'})}
      </div>
      <div class="welcome-links">
        <button class="tap" data-act="open" data-arg="settings">${icon('settings')}设置</button>
        ${d.archive?`<button class="tap" data-act="archive">${icon('refresh')}找回云存档</button>`:''}
      </div>
    </div>
    <div class="welcome-floor">
      <div class="scards">${cards}</div>
      ${opts?`<div class="sopts">${opts}</div>`:''}
    </div></section>`);
  return el(board({
    cls:'swimmer',title:'更换选手',
    body:`<div class="scards">${cards}</div>
${opts?`<div class="sopts">${opts}</div>`:''}
<div class="sgo">${btn('确认更换',{act:'confirm-swimmer',arg:d.selected,size:'lg'})}</div>`
  }));
}
