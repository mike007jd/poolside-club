import {el,esc,cx} from '../dom.js';
import {icon} from '../icons.js';
import {board,btn,gain,scrim} from '../parts.js';

export function renderCalendar(d){
  const s=d.season,current=d.quarter===s.quarter;
  const finished=d.weeks.filter(w=>w.won).length;
  const tabs=d.tabs.map((name,i)=>`<button class="${cx('tap htab',i===d.quarter&&'on')}" data-act="quarter" data-arg="${i}" aria-pressed="${i===d.quarter}">${esc(name)}</button>`).join('');
  const rows=d.weeks.map(w=>`<li class="${cx(w.active&&'this-week',w.past&&'past')}">
    <span>第 ${w.number} 站</span><span class="n">${w.date}</span><b>${esc(w.name)}</b>
    <span>${w.won?icon('check')+'完赛':w.active?'本周':w.past?'已结束':'待开赛'}</span></li>`).join('');
  const gift=s.due?btn('领赛季礼',{act:'claim-season',ic:'gift',sub:gain('coin',s.due,'+')}):'';
  const tools=btn('排行榜',{act:'standings',arg:s.event,ic:'rank',kind:'plain',size:'sm'});
  const node=el(board({cls:'calendar',tools,title:d.year+' 泳赛赛程',body:`
    <aside class="season-card" style="${scrim(d.photo,'linear-gradient(0deg,#041722f7,#08232caa 65%,#00152588)')}">
      <span>${esc(s.name)} · 本周第 ${s.index+1} 站</span>
      <b>${esc(d.title)}</b>
      <div class="season-seals">
        <strong>本季已赛 ${s.count} 站</strong>
        <div>${Array.from({length:s.total},(_,i)=>`<i class="${i<s.count?'won':''}"></i>`).join('')}</div>
        <small>${s.won?'本周已完赛':`本周主赛完赛 ${gain('coin',s.bonus,'+')}`}</small>
      </div>
      ${gift}
      ${btn(s.won?'再战主赛':'参加主赛',{act:'feature',ic:'dist',kind:gift?'plain':'main',sub:'免券'})}
    </aside>
    <section class="season-dates">
      <div class="htabs">${tabs}</div>
      <div class="season-period"><span>${d.range}</span>北京时间 · 周一换赛</div>
      <ul class="season-list scroll" data-key="season-${d.quarter}">${rows}</ul>
      <div class="season-prizes">${d.prizes.map(p=>`<span>${finished>=p.at?icon('check'):''}${p.at} 站 ${gain('coin',p.coins,'+')}</span>`).join('')}</div>
    </section>`}));
  if(current)queueMicrotask(()=>{
    if(!node.isConnected)return;
    const list=node.querySelector('.season-list'),active=list.querySelector('.this-week');
    if(active)list.scrollTop=active.previousElementSibling?.offsetTop||0;
  });
  return node;
}
