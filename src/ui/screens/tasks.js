// 每日 / 每周任务：上面一条活跃度线，线上 5 个宝箱节点；下面两列任务条。页签在页眉左侧。
// 活跃度只属于每日任务（每天清零）：每周页签不出活跃度线和宝箱，只留一行「多久后刷新」。
// 进度 value / goal 已经是任务自己的单位（分钟、秒或个数），unit 不为空时跟在数字后面。
// 任务奖励读 rewards（[{kind,amount,gear?}]，金币、泳券、经验、物品都可能有），没有时退回 reward；活跃度 points 为 0 不写。
// 可领取的任务行和能开的宝箱各有一枚强调色标记，其余都是中性的。
// 动作：tab(daily|weekly) / claim-task(<id>) / go(<跳转>) / swap(<id>，看广告换一条，d.swapsLeft>0 才有) / claim-node(<活跃度>) / close
import {el,esc,fmt,clock,pct,cx,setText} from '../dom.js';
import {icon,glyph} from '../icons.js';
import {chestArt} from '../art.js';
import {btn,badge,bar,gain,gains,board} from '../parts.js';

function node(n,max){
  const inner=`<span class="tnode-art">${chestArt(n.tier,n.state==='opened')}</span><b class="tnode-at n">${n.at}</b>`;
  return n.state==='ready'
    ?`<button class="tap tnode ready" style="left:${pct(n.at,max)}" data-act="claim-node" data-arg="${n.at}">${inner}</button>`
    :`<span class="tnode ${n.state}" style="left:${pct(n.at,max)}">${inner}</span>`;
}

function task(t,swaps){
  const side=t.state==='claim'?btn('领取',{size:'sm',act:'claim-task',arg:t.id})
    :t.state==='done'?`<i class="tdone">${icon('check')}</i>`
    :`${t.swap&&swaps>0?`<button class="tap tswap" data-act="swap" data-placement="task_swap" data-arg="${t.id}" aria-label="看视频换一条"><i class="adtag"></i>${icon('refresh')}</button>`:''}${t.go?btn('前往',{kind:'plain',size:'sm',act:'go',arg:t.go}):''}`;
  return `<li class="${cx('trow',t.state)}" data-row="${esc(t.id)}"><span class="trow-ic">${glyph(t.icon)}</span>
<span class="trow-main"><span class="trow-top"><b class="trow-name">${esc(t.name)}</b><span class="trow-val n">${fmt(Math.min(t.value,t.goal))}/${fmt(t.goal)}${t.unit?' '+esc(t.unit):''}</span></span>
  <span class="trow-prog">${bar(t.value,t.goal,{kind:t.state==='doing'?'':'acc'})}<span class="trow-gain">${gains(t.rewards&&t.rewards.length?t.rewards:[t.reward])}${t.points>0?gain('bolt',t.points,'+'):''}</span></span></span>
<span class="trow-side">${side}</span></li>`;
}

const resetText=d=>(d.tab==='weekly'?'本周任务 · ':'')+clock(d.resetSeconds)+' 后刷新';
export function updateTaskClock(node,d){
  const label=node&&node.querySelector('.tact-reset');
  if(label)setText(label,resetText(d));
}
export function renderTasks(d){
  const a=d.activity,RANK={claim:0,doing:1,done:2},daily=d.tab!=='weekly'&&a&&a.nodes;
  return el(board({
    cls:'tasks',title:'任务',
    tools:`<span class="htabs">${d.tabs.map(t=>`<button class="${cx('tap htab',t.id===d.tab&&'on')}" aria-pressed="${t.id===d.tab}" data-act="tab" data-arg="${t.id}">${esc(t.name)}${badge(t.badge)}</button>`).join('')}</span>`,
    body:`${daily?`<div class="tact">
  <div class="tact-score">${icon('bolt')}<b class="n"><span class="activity-value" data-value="${a.value}">${a.value}</span><i>/${a.max}</i></b></div>
  <div class="tact-track"><span class="bar"><i class="bar-fill" style="width:${pct(a.value,a.max)}"></i></span>${a.nodes.map(n=>node(n,a.max)).join('')}</div>
  <span class="tact-reset n">${resetText(d)}</span>
</div>`:`<div class="tweek"><span class="tact-reset n">${resetText(d)}</span></div>`}
<ul class="tlist scroll" data-key="${esc(d.tab)}">${d.list.slice().sort((x,y)=>RANK[x.state]-RANK[y.state]).map(t=>task(t,d.swapsLeft)).join('')}</ul>`
  }));
}
