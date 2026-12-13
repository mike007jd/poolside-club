// 成就：左侧分类页签，右侧可滚动长列表（可领取的排最前）。总进度和「全部领取」在页眉左侧。
// 每行：字形图标 + 名字与档位 + 一句目标 + 一根细进度线 + 奖励；只有可领取的那几行有一枚强调色按钮。
// 行数会到上百档：每行固定高度并开 content-visibility，离屏的行不参与布局绘制。
// 用时类（order 为 'min'，越小越好）：右上写「最好 14.2 / 26 s」，进度线按 目标÷最好成绩 走（越接近目标越满），还没有成绩时是空的。
// 可领取的行把这次到手的全部（rewards：金币和经验）写在按钮左边；这一行已经达成，不再写进度数字，位置让给名字。
// 动作：tab(<分类>) / claim-ach(<成就 id>) / claim-all / close
import {el,esc,num,cx} from '../dom.js';
import {icon,glyph} from '../icons.js';
import {btn,badge,bar,gain,gains,board} from '../parts.js';

const ORDER={claim:0,doing:1,done:2};
const fmt=v=>Number.isInteger(v)?num(v):String(v);

function row(a){
  if(a.hidden)return `<li class="arow hidden"><span class="arow-ic">${icon('mystery')}</span>
<span class="ainfo"><b class="aname">？？？</b><span class="adesc">隐藏成就，达成后揭晓</span></span>
<span class="aside">${gain(a.reward.kind,a.reward.amount,'+')}</span></li>`;
  const min=a.order==='min',doing=a.state==='doing',got=a.rewards&&a.rewards.length?a.rewards:[a.reward];
  // 用时类没达成时，模型给的 value 恒为 0，成绩在 best
  const val=min?(doing?(a.best?`最好 ${fmt(a.best)} / `:'')+'≤ ':'')+fmt(a.goal):fmt(Math.min(a.value,a.goal))+'/'+fmt(a.goal);
  const prog=min&&doing?(a.best?bar(a.goal,a.best):bar(0,1)):bar(a.value,a.goal,{kind:doing?'':'acc'});
  const name=`<b class="aname">${esc(a.name)}${a.tierName?` <i>${a.tierName}</i>`:''}</b>`;
  const side=a.state==='claim'?`<span class="aget">${gains(got)}</span>`+btn('领取',{size:'sm',act:'claim-ach',arg:a.id})
    :a.state==='done'?`<i class="adone">${icon('check')}</i>`
    :gain(a.reward.kind,a.reward.amount,'+');
  return `<li class="${cx('arow',a.state)}"><span class="arow-ic">${glyph(a.icon)}</span>
<span class="ainfo">${a.state==='claim'?name:`<span class="ahead">${name}<span class="aval n">${val} ${esc(a.unit)}</span></span>`}
  <span class="adesc">${esc(min?String(a.desc).replace(/（最好[^）]*）/,'').replace(/不超过$/,''):a.desc)}</span>
  ${prog}</span>
<span class="aside">${side}</span></li>`;
}

export function renderAchievements(d){
  const rows=d.rows.filter(a=>d.tab==='all'||a.cat===d.tab).slice().sort((a,b)=>ORDER[a.state]-ORDER[b.state]);
  const can=d.claimTotal&&d.claimTotal.amount>0;
  return el(board({
    cls:'ach',title:'成就',
    tools:`${can?btn('全部领取',{size:'sm',act:'claim-all'}):''}<span class="ach-total n"><b>${d.done}</b>/${d.total}</span>`,
    body:`<nav class="vtabs">${d.tabs.map(t=>`<button class="${cx('tap vtab',t.id===d.tab&&'on')}" data-act="tab" data-arg="${t.id}">${glyph(t.icon)}<span>${esc(t.name)}</span>${badge(t.badge)}</button>`).join('')}</nav>
<ul class="alist scroll">${rows.map(row).join('')||'<li class="aempty">这一类还没有成就</li>'}</ul>`
  }));
}
