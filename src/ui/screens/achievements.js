// 成就：左侧分类页签，右侧可滚动长列表（可领取的排最前）。总进度写在标题下，「全部领取」在页眉左侧。
// 勋章底盘的金属随档位变：Ⅰ–Ⅱ 铜、Ⅲ–Ⅳ 银、Ⅴ–Ⅵ 金。
// 行数会到上百档：每行固定高度并开 content-visibility，离屏的行不参与布局绘制。
// 动作：tab(<分类>) / claim-ach(<成就 id>) / claim-all / close
import {el,esc,num,cx} from '../dom.js';
import {icon} from '../icons.js';
import {btn,badge,bar,gain,board} from '../parts.js';

const ORDER={claim:0,doing:1,done:2};
const fmt=v=>Number.isInteger(v)?num(v):String(v);

function row(a){
  if(a.hidden)return `<li class="arow hidden"><span class="amedal">${icon('mystery')}</span>
<span class="ainfo"><b class="aname">？？？</b><span class="adesc">隐藏成就，达成后揭晓</span></span>
<span class="aside">${gain(a.reward.kind,a.reward.amount,'+')}</span></li>`;
  const pips=a.tiers>1?`<span class="atier">${Array.from({length:a.tiers},(_,i)=>`<i class="${i<a.tier-1||a.state==='done'?'got':i===a.tier-1?'now':''}"></i>`).join('')}</span>`:'';
  const side=a.state==='claim'?`${gain(a.reward.kind,a.reward.amount,'+')}${btn('领取',{kind:'mint',size:'sm',act:'claim-ach',arg:a.id})}`
    :a.state==='done'?`<i class="adone">${icon('check')}已完成</i>`
    :`${gain(a.reward.kind,a.reward.amount,'+')}`;
  return `<li class="${cx('arow',a.state)}"><span class="amedal m${a.tiers>1?Math.min(3,Math.ceil(a.tier/2)):3}">${icon(a.icon)}${a.tierName?`<b class="amedal-t">${a.tierName}</b>`:''}</span>
<span class="ainfo"><span class="ahead"><b class="aname">${esc(a.name)}</b>${pips}</span>
  <span class="adesc">${esc(a.desc)} ${fmt(a.goal)} ${esc(a.unit)}</span>
  ${bar(a.value,a.goal,{kind:a.state==='claim'?'sun':'',text:fmt(Math.min(a.value,a.goal))+' / '+fmt(a.goal)})}</span>
<span class="aside">${side}</span></li>`;
}

export function renderAchievements(d){
  const rows=d.rows.filter(a=>d.tab==='all'||a.cat===d.tab).slice().sort((a,b)=>ORDER[a.state]-ORDER[b.state]);
  const can=d.claimTotal&&d.claimTotal.amount>0;
  return el(board({
    cls:'ach',title:'成就',ic:'trophy',sub:`已达成 ${d.done} / ${d.total} 档`,
    tools:btn('全部领取',{kind:can?'mint':'off',size:'sm',act:'claim-all',disabled:!can,sub:can?icon(d.claimTotal.kind)+num(d.claimTotal.amount):''}),
    body:`<nav class="vtabs">${d.tabs.map(t=>`<button class="${cx('tap vtab',t.id===d.tab&&'on')}" data-act="tab" data-arg="${t.id}">${icon(t.icon)}<span>${esc(t.name)}</span>${badge(t.badge)}</button>`).join('')}</nav>
<ul class="alist scroll">${rows.map(row).join('')||'<li class="aempty">这一类还没有成就</li>'}</ul>`
  }));
}
