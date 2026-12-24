import {el,esc,num} from '../dom.js';
import {icon} from '../icons.js';
import {btn,board,gains,bar,scrim,wallet} from '../parts.js';

function rewardRow(r){
  const regular=r.take||r.link?btn(r.link||'领取',{act:'take',arg:r.token,kind:r.link||r.video?'plain':'main',size:'sm'}):'';
  const extra=r.video==='free_chest'?icon('coin')+'100–140':gains(r.extra);
  const video=r.video?btn(r.take?'视频加领':'看视频',{ad:r.video,act:'extra',arg:r.token,size:'sm',sub:extra}):'';
  return `<li class="reward-row" data-row="${esc(r.token)}">
    <span class="reward-icon">${icon(r.icon)}</span>
    <div class="reward-label"><b>${esc(r.name)}</b>${r.base.length?`<div>${gains(r.base)}</div>`:''}</div>
    ${regular}${video}</li>`;
}

export function renderRewards(d){
  const {metres,stops,day}=d.miles,w=d.wallet,next=stops.find(x=>!x.ready);
  const status=d.showVip?(w.freeEntry?'已解锁永久免券':w.vip?'已获泳社之友徽章':'观看 '+w.vipAds+' / '+w.vipNeed+' 次视频领 200 金币与 3 泳券'):'每天零点更新泳程奖励';
  return el(board({cls:'rewards',title:'奖励中心',tools:wallet(w),body:`
    <aside class="reward-route${d.receipt?' with-receipt':''}" style="${scrim(d.photo,'linear-gradient(0deg,#04161cf7,#061b28c4 55%,#00162422)')}">
      ${d.receipt?`<span class="reward-receipt" role="status">${icon('check')}${esc(d.receipt)}</span>`: ''}
      <div class="reward-meter">今日泳程 <div><b class="n">${num(metres)}</b> 米</div></div>
      <div>${bar(metres,next?.metres||metres||1,{kind:'acc'})}
        <div class="reward-next">${next?'再游 '+(next.metres-metres)+' 米，领 '+next.coins+' 金币':'今天的泳程奖励全部达成'}</div></div>
      ${d.count?btn('一键领取 '+d.count+' 份',{act:'all',arg:day,ic:'gift'}):'<b class="reward-clear">'+icon('check')+' 当前奖励已领完</b>'}
      <small>${status}</small>
    </aside>
    <ul class="reward-list scroll" data-key="rewards">${d.rows.map(rewardRow).join('')||'<li class="aempty">去游一趟，解锁更多奖励</li>'}</ul>`}));
}
