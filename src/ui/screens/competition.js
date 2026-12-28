import {el,esc} from '../dom.js';
import {icon} from '../icons.js';
import {board,btn,gain,returnLink,scrim,rewardsKey,placeText} from '../parts.js';

const photo=url=>scrim(url,'linear-gradient(0deg,rgba(3,12,19,.93),rgba(3,12,19,.19) 95%)');

export function renderEvents(d){
  const e=d.selected,f=d.feature,main=f?.event===e.id;
  const tools=btn('赛程',{act:'calendar',kind:'plain',ic:'calendar',size:'sm'});
  const rank=d.rank?.state!=='local'&&d.rank?placeText(d.rank):'';
  const prize=d.target?esc(d.target.label+' '+d.target.value):d.ticket?'完赛 '+gain('ticket',1,'+'):
    main&&!f.won?'完赛领赛季礼 '+gain('coin',f.bonus,'+'):e.today?'今日已完赛':'今日首场 '+gain('coin',30,'+');
  const tabs=d.events.map(x=>`<button class="tap swim-event ${x.id===e.id?'on':''}" data-act="event" data-arg="${x.id}">
    <span class="evt-image" style="background-image:url('${esc(x.thumb)}')">${x.id===f?.event?'<span class="evt-main">主赛</span>':''}</span>
    <span class="evt-tab"><b>${esc(x.name)}</b><small>${x.today?icon('check'):''}${x.id===e.id&&d.rank?.score?'最佳 '+esc(d.rank.score+x.unit):esc(x.bestText)+' '+x.medalName}</small></span>
    ${icon('next')}</button>`).join('');
  const goals=e.goals.map((t,i)=>{
    const selected=d.target?.tier===i+1;
    return `<button class="tap race-goal${selected?' on':''}" data-act="goal" data-arg="${i+1}" aria-pressed="${selected}" aria-label="选择${t.name}目标 ${t.score}">${icon('medal')} ${t.name} ${t.score}</button>`;
  }).join('');
  const stamps=d.milestones.map(m=>`<span class="${m.days<=d.stamps?'won':''}">${m.days} 天 ${m.days<=d.stamps?icon('check'):gain('coin',m.coins,'+')}</span>`).join('');
  return el(board({cls:'events',title:f?f.name+' · 第 '+f.number+' 站':'晴湾泳赛',tools,body:`
  <div class="evt-wrap">
    <div class="evt-list">${tabs}</div>
    <section class="evt-hero" style="${photo(e.thumb)}">
      <div class="evt-kicker">${main?'本周主赛 · ':e.id==='daily'?'今日同场 · ':''}${esc(e.venueName)}<span>${prize}</span></div>
      <b class="evt-title">${esc(e.name)}</b>
      <span class="evt-rule">${esc(d.target&&e.meters?'跟住水里的配速灯 · 参考均速':e.rule)}</span>
      <div class="evt-goals">${goals}</div>
      <div class="evt-actions">${btn(rank?'全服榜':'排行榜',{kind:'plain',act:'standings',arg:e.id,ic:'rank',sub:esc(rank)})}${btn(d.target?.tier?'挑战'+e.goals[d.target.tier-1].name:d.target?'接受挑战':'开始挑战',{act:'race',arg:e.id,sub:'免券',wide:true})}</div>
    </section>
    <div class="evt-week"><b>本周完赛 ${d.stamps} 天</b>${stamps}<span>明日追光 · ${esc(d.tomorrow)}</span></div>
  </div>`}));
}

export function renderPodium(d){
  const place=d.rank?.place||d.place;
  const label=place?(d.rank?.score&&d.rank.score!==d.value?'最佳':'全服')+placeText({place}):
    d.rank?.state==='pending'?'待同步':d.rank?.state==='error'?'重新同步':'排行榜';
  const rank=btn(label,{act:'standings',kind:'plain',arg:d.id,ic:'rank',size:d.escort?'sm':''});
  const firstDesk=d.escort&&d.desk?.first;
  const actions=d.escort?[]:[rank];
  if(d.valid)actions.push(btn('战报',{act:'report',kind:'plain',ic:'camera'}));
  if(d.sponsor)actions.push(btn('视频再领',{act:'sponsor',ad:'race_sponsor',kind:'plain',sub:gain('coin',d.sponsor,'+')}));
  actions.push(btn('再游一次',{act:'race',arg:d.id,ic:'refresh',kind:d.escort?'plain':'main',wide:!d.escort}));
  if(firstDesk)actions.push(btn(d.desk.title,{act:'business',wide:true,cls:'finish-service',sub:esc(d.desk.note)}));
  else if(d.escort)actions.push(btn('陪小满游 25 米',{act:'training',arg:'escort',wide:true}));
  const earnings=`${gain('coin',d.coins+(d.bonus||0),'+')} ${gain('xp',d.xp,'+')} ${d.ticket?gain('ticket',1,'+'):''}`;
  const extras=[d.bonus?'含赞助 +'+d.bonus:d.first?'含首场 +30':'',d.milestone?'周奖 +'+d.milestone:''].filter(Boolean).join('<br>');
  const next=d.season&&d.seasonDue?
    `<button class="tap return-link ready" data-act="claim-season"><span>${icon('medal')}赛季礼 +${d.seasonDue} ${icon('next')}</span><small>本季已赛 ${d.season.count} 站</small></button>`:returnLink(d);
  const clubLink=next?`<span>${icon('buoy')}${esc(d.welcome)}${icon('next')}</span>${d.invitation?`<small>${esc(d.invitation)}</small>`:''}`:
    `<span>${icon('buoy')}${esc([d.welcome,d.invitation].filter(Boolean).join(' · '))}${icon('next')}</span>`;
  return el(board({cls:'podium',tools:rewardsKey(d.rewards),title:d.title,body:`
  <div class="finish-sheet">
    <div class="finish-scene${d.escort?' with-rank':''}" style="${photo(d.photo)}">
      ${d.escort?rank:''}
      <span class="finish-medal medal-${d.tier}">${d.medal?icon('medal')+d.medal:esc(d.venue)}${d.target?`<small>${esc(d.target)}</small>`:''}</span>
      <b class="finish-time n">${esc(d.value)}${d.value!=='—'?`<small>${esc(d.unit)}</small>`:''}</b>
      <span class="finish-status">${esc(d.status)}</span>
      ${d.tip?`<span class="finish-tip">${esc(d.tip)}</span>`:''}
    </div>
    <div class="finish-details">
      <div class="finish-metrics">${d.metrics.map(([value,label])=>`<div><b class="n">${esc(value)}</b><small>${label}</small></div>`).join('')}</div>
      <div class="finish-gain${d.ticket?' refill':''}">${earnings}${extras?`<span class="finish-extra">${extras}</span>`:''}</div>
      <div class="finish-links">
        ${next}
        ${firstDesk?`<button class="tap finish-week" data-act="training" data-arg="escort"><span>${icon('buoy')}陪小满游 25 米 ${icon('next')}</span><small>免券陪游</small></button>`:
          d.desk?`<button class="tap finish-week" data-act="business"><span>${icon('buoy')}${esc(d.desk.title)} ${icon('next')}</span><small>${esc(d.desk.note)}</small></button>`:
          `<button class="tap finish-week" data-act="club">${clubLink}</button>`}
      </div>
    </div>
    <div class="finish-actions">${actions.join('')}</div>
  </div>`}));
}

export function renderReport(d){
  const log=d.id==='log',nature=d.id==='nature',label=log?'泳历卡':nature?'纪念卡':'战报';
  return el(board({cls:'report',title:log?'我的泳历':nature?'观海纪念卡':d.business?'泳社营业战报':'泳赛战报',body:`
    <div class="report-image" style="${photo(d.photo)}">
      <div class="report-top"><b>晴湾泳社</b><span class="n">${d.date}</span></div>
      <div class="report-title">${esc(d.title)}${d.medal?' · '+esc(d.medal):''}</div>
      <b class="report-value n">${esc(d.score)}${d.score!=='—'?`<small>${esc(d.unit)}</small>`:''}</b>
      ${log||nature||d.business?`<span class="report-sub">${esc(d.summary)}</span>`:''}
      <div class="report-bottom">${icon('stroke')}<b>${esc(d.player)}</b><span>${esc(d.venue)}</span></div>
    </div>
    <div class="report-acts">
      ${d.canSave?btn(d.saving?'正在保存…':'导出'+label,{kind:d.canInvite?'plain':'main',act:'save-report',disabled:d.saving,ic:'camera'}):'<span>截屏留念</span>'}
      ${btn(nature?'复制手记':log?'复制泳历':'复制战报',{kind:d.canInvite||d.canSave?'plain':'main',act:'copy'})}
      ${d.canInvite?btn(d.business?'分享榜单':'邀请泳友',{act:'invite'}):''}
    </div>`}));
}
