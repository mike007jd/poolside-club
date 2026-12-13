// 每日 / 每周任务：上面是活跃度浮标绳和 5 个宝箱节点，下面是两列任务条。
// 动作：tab(daily|weekly) / claim-task(<id>) / go(<跳转>) / swap(<id>，看广告换一条) / claim-node(<活跃度>) / close
import {el,esc,num,clock,pct,cx} from '../dom.js';
import {icon} from '../icons.js';
import {chestArt} from '../art.js';
import {btn,badge,bar,gain,board} from '../parts.js';

const fmt=v=>Number.isInteger(v)?num(v):String(v);

function node(n,max){
  const tip=`${icon(n.reward.kind==='ticket'?'ticket':n.reward.kind)}${n.reward.amount}`;
  const inner=`${n.state==='ready'?'<i class="rays"></i>':''}${chestArt(n.tier,n.state==='opened')}<b class="tnode-at n">${n.at}</b><span class="tnode-tip n">${tip}</span>${n.state==='opened'?`<i class="tnode-ok">${icon('check')}</i>`:''}`;
  return n.state==='ready'
    ?`<button class="tap tnode ready" style="left:${pct(n.at,max)}" data-act="claim-node" data-arg="${n.at}">${inner}</button>`
    :`<span class="tnode ${n.state}" style="left:${pct(n.at,max)}">${inner}</span>`;
}

function task(t,swaps){
  const side=t.state==='claim'?btn('领取',{kind:'mint',size:'sm',act:'claim-task',arg:t.id})
    :t.state==='done'?`<i class="tdone">${icon('check')}</i>`
    :`${t.swap&&swaps>0?`<button class="tap tswap" data-act="swap" data-arg="${t.id}" aria-label="看广告换一条">${icon('refresh')}<i class="adtag"></i></button>`:''}${t.go?btn('前往',{kind:'aqua',size:'sm',act:'go',arg:t.go}):''}`;
  return `<li class="${cx('trow',t.state)}"><span class="trow-ic">${icon(t.icon)}</span>
<span class="trow-main"><b class="trow-name">${esc(t.name)}</b>
  <span class="trow-sub">${bar(t.value,t.goal,{kind:t.state==='doing'?'':'sun',cls:'bar-light',text:fmt(Math.min(t.value,t.goal))+' / '+fmt(t.goal)})}${gain(t.reward.kind,t.reward.amount,'+')}${gain('bolt',t.points,'+')}</span></span>
<span class="trow-side">${side}</span></li>`;
}

export function renderTasks(d){
  const a=d.activity,weekly=d.tab==='weekly';
  return el(board({
    cls:'tasks',title:'任务',ic:'tasks',
    tools:`<span class="treset">${icon('time')}<b class="n">${clock(d.resetSeconds)}</b> 后刷新</span><span class="htabs">${d.tabs.map(t=>`<button class="${cx('tap htab',t.id===d.tab&&'on')}" data-act="tab" data-arg="${t.id}">${esc(t.name)}${badge(t.badge)}</button>`).join('')}</span>`,
    body:`<div class="tact sheet">
  <div class="tact-score">${icon('bolt')}<span><small>${weekly?'本周':'今日'}活跃</small><b class="n">${a.value}<i>/${a.max}</i></b></span></div>
  <div class="tact-track"><span class="bar bar-rope bar-tall"><i class="bar-fill" style="width:${pct(a.value,a.max)}"></i></span>${a.nodes.map(n=>node(n,a.max)).join('')}</div>
</div>
<ul class="tlist scroll">${d.list.slice().sort((x,y)=>({claim:0,doing:1,done:2}[x.state]-{claim:0,doing:1,done:2}[y.state])).map(t=>task(t,d.swapsLeft)).join('')}</ul>
${d.swapsLeft>0?`<p class="tfoot"><i class="adtag"></i> 不想做的任务可以看广告换一条，今天还能换 <b class="n">${d.swapsLeft}</b> 次</p>`:''}`
  }));
}
