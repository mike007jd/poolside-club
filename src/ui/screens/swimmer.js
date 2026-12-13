// 选手：男 / 女两位泳者的半身照铺满卡片，点一张就是它，下面一枚确认。
// 新玩家第一次进来先看到这里（d.first：没有关闭键，必须选）；之后从更衣室再进。
// 卡片下面一行外观：甲色（d.nails：本色加已经拥有的几款，没买的在商店里）和肤色（d.skins）。哪一样的列表是空的，那一样就不出，两样都空时整行不占位。
// 动作：pick(<选手 id>) / nail(<美甲 id>) / skin(<肤色 id>) / locked（点了还没拿到的）/ confirm-swimmer(<选手 id>) / close
import {el,esc,cx} from '../dom.js';
import {icon} from '../icons.js';
import {nailArt} from '../art.js';
import {btn,board} from '../parts.js';

export function renderSwimmer(d){
  const cards=d.options.map(o=>`<button class="${cx('tap scard',o.id===d.selected&&'on')}" data-act="pick" data-arg="${o.id}">
<i class="scard-art sw-${o.id==='male'?'male':'female'}"></i>
<span class="scard-txt"><b class="scard-name">${esc(o.name)}</b>${o.desc?`<span class="scard-desc">${esc(o.desc)}</span>`:''}</span>
${o.id===d.selected?`<i class="scard-ok">${icon('check')}</i>`:''}</button>`).join('');
  const pick=(x,on,act,art)=>`<button class="${cx('tap sopt-b',on&&'on',x.locked&&'locked')}" data-act="${x.locked?'locked':act}" data-arg="${x.id}" aria-label="${esc(x.name||x.id)}">${art}${x.locked?icon('lock'):''}</button>`;
  const group=(label,list,cur,act,art)=>list&&list.length?`<span class="sopt"><b class="sopt-h">${label}</b>${list.map(x=>pick(x,x.id===cur,act,art(x))).join('')}</span>`:'';
  const opts=group('甲色',d.nails,d.nail,'nail',x=>nailArt(x.color,x.finish))+group('肤色',d.skins,d.skin,'skin',x=>`<i class="sopt-skin" style="background:${esc(x.color||'#fff')}"></i>`);
  return el(board({
    cls:'swimmer',title:d.first?'选择你的选手':'更换选手',close:d.first?'':'close',
    body:`<div class="scards">${cards}</div>
${opts?`<div class="sopts">${opts}</div>`:''}
<div class="sgo">${d.first?btn('先选泳馆',{act:'confirm-swimmer',kind:'plain',arg:d.selected})+btn('初游 50 米',{act:'first-swim',size:'lg',ic:'stroke'}):btn('确认更换',{act:'confirm-swimmer',arg:d.selected,size:'lg'})}</div>`
  }));
}
