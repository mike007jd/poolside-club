// 七日签到：七天排成一行，每天就是一件奖励的实物图和数量；第七天宽一些，放大奖。
// 领过的压暗打勾，今天的亮起来，下面是领取。
// 双倍只给金币和券，收藏品和经验各一份。
import {el,esc,num,compact,cx} from '../dom.js';
import {icon} from '../icons.js';
import {btn,rewardArt,rtag,board,badge,scrim} from '../parts.js';

function cell(x,big,island){
  const got=x.state==='done'||x.state==='claimed',g=x.reward.kind==='gear'&&x.reward.gear;
  return `<div data-day="${x.day}" class="${cx('cday',x.state,big&&'cday-big',g&&'r'+g.rarity,island&&'cday-island')}"${island?` style="${scrim(island,'linear-gradient(0deg,#04111be6,#0825362e)')}"`:''}><b class="cday-h n">${x.state==='today'?'今天':x.state==='claimed'?'已签到':'第 '+x.day+' 天'}</b>
<span class="cday-art">${rewardArt(x.reward)}</span>
${g?`<span class="cday-name"><b>${esc(g.name)}</b>${big?rtag(g.rarity):''}</span>`:`<b class="cday-n n">×${compact(x.reward.amount)}</b>`}
${island?'<small>鲸歌岛</small>':''}
${got?`<i class="cday-ok">${icon('check')}</i>`:''}</div>`;
}

export function renderCheckin(d){
  const today=d.days.find(x=>x.state==='today'),big=d.days.find(x=>x.big)||d.days[d.days.length-1];
  const extra=d.extra||{};
  const more=[extra.coins?'+'+num(extra.coins)+' 金币':'',extra.tickets?'+'+num(extra.tickets)+' 券':''].filter(Boolean).join('、');
  return el(board({
    cls:'checkin',title:'七日签到',
    tools:`<button class="tap htab log-top" data-act="logbook">${icon('checkin')} 我的泳历${badge(d.progress)}</button>`,
    body:`<div class="${cx('cweek',d.previewIsland&&'cweek-island')}">${d.days.map(x=>cell(x,x===big,x.day===2&&d.previewIsland&&d.island)).join('')}</div>
<div class="cfoot"><span class="cfoot-t">${d.next?esc(d.next):`连续 <b class="n">${d.streak}</b> 天 · 累签不重置`}</span>${today
  ?(d.canDouble?btn('领取',{kind:'plain',act:'checkin',size:'lg'})+btn('视频双倍',{ad:'signin_double',act:'checkin-double',size:'lg',sub:more}):btn('领取',{act:'checkin',size:'lg'}))
  :d.canDouble?btn('视频补领',{ad:'signin_double',act:'checkin-double',size:'lg',sub:more})
  :d.desktop?btn(d.desktop,{kind:'plain',act:'desktop',size:'lg'}):btn('明天再来',{kind:'off',size:'lg',disabled:true})}</div>`
  }));
}
