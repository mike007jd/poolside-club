// 选手：男手 / 女手两张大卡，右侧一列是外观选项（肤色、美甲先占位，以后直接往下加行）。
// 首次进入没有关闭键，必须确认。
// 动作：pick(<选手 id>) / skin(<肤色 id>) / nail(<美甲 id>) / confirm-swimmer / close
import {el,esc,cx} from '../dom.js';
import {icon} from '../icons.js';
import {handArt} from '../art.js';
import {btn,board} from '../parts.js';

export function renderSwimmer(d){
  const skin=(d.skins.find(s=>s.id===d.skin)||d.skins[0]).color;
  const nail=(d.nails.find(n=>n.id===d.nail)||{}).color||'';
  const cards=d.options.map(o=>`<button class="${cx('tap scard',o.id===d.selected&&'on')}" data-act="pick" data-arg="${o.id}">
<i class="scard-water"></i><span class="scard-art">${handArt({hand:o.id,skin,nail})}</span>
<span class="scard-txt"><b class="scard-name ol">${esc(o.name)}</b><span class="scard-desc">${esc(o.desc)}</span></span>
${o.id===d.selected?`<i class="scard-ok">${icon('check')}</i>`:''}</button>`).join('');
  const swatch=(x,on,act)=>`<button class="${cx('tap swatch',on&&'on',x.locked&&'locked',!x.color&&'none')}" data-act="${x.locked?'locked':act}" data-arg="${x.id}" style="--c:${x.color||'#fff'}" aria-label="${esc(x.name||x.id)}">${x.locked?icon('lock'):''}</button>`;
  const soon=list=>list.some(x=>x.locked)?'<i class="sopt-soon">陆续开放</i>':'';
  return el(board({
    cls:'swimmer',title:d.first?'选一只手下水':'更换选手',ic:'hand',sub:d.first?'之后可以在更衣室随时更换':'',close:d.first?'':'close',
    body:`<div class="scards">${cards}</div>
<div class="sopts">
  <div class="sopt sheet"><span class="sopt-h">肤色${soon(d.skins)}</span><span class="sopt-row">${d.skins.map(s=>swatch(s,s.id===d.skin,'skin')).join('')}</span></div>
  <div class="sopt sheet"><span class="sopt-h">美甲${soon(d.nails)}</span><span class="sopt-row">${d.nails.map(n=>swatch(n,n.id===d.nail,'nail')).join('')}</span></div>
  ${btn(d.first?'就它了，下水':'确认更换',{act:'confirm-swimmer',arg:d.selected,size:'lg',cls:'sopt-go'})}
</div>`
  }));
}
