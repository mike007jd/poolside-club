// 七日签到：七天排成一行，每天就是一件奖励的实物图和数量；第七天宽一些，放大奖。
// 领过的压暗打勾，今天的亮起来，下面是领取。
// 动作：checkin（领取今日）/ checkin-double（看广告双倍，d.canDouble 为真且今日奖励不是物品时才有）/ close
import {el,esc,compact,cx} from '../dom.js';
import {icon} from '../icons.js';
import {btn,rewardArt,rtag,board} from '../parts.js';

function cell(x,big){
  const got=x.state==='done'||x.state==='claimed',g=x.reward.kind==='gear'&&x.reward.gear;
  return `<div class="${cx('cday',x.state,big&&'cday-big',g&&'r'+g.rarity)}"><b class="cday-h n">${x.day}</b>
<span class="cday-art">${rewardArt(x.reward)}</span>
${g?`<span class="cday-name"><b>${esc(g.name)}</b>${rtag(g.rarity)}</span>`:`<b class="cday-n n">×${compact(x.reward.amount)}</b>`}
${got?`<i class="cday-ok">${icon('check')}</i>`:''}</div>`;
}

export function renderCheckin(d){
  const today=d.days.find(x=>x.state==='today'),big=d.days.find(x=>x.big)||d.days[d.days.length-1];
  const r=today&&today.reward;
  return el(board({
    cls:'checkin',title:'七日签到',
    body:`<div class="cweek">${d.days.map(x=>cell(x,x===big)).join('')}</div>
<div class="cfoot"><span class="cfoot-t">已连续 <b class="n">${d.streak}</b> 天</span>${today
  ?(d.canDouble&&r.kind!=='gear'?btn('领取',{kind:'plain',act:'checkin',size:'lg'})+btn('双倍领取',{ad:true,act:'checkin-double',size:'lg'}):btn('领取',{act:'checkin',size:'lg'}))
  :btn('明天再来',{kind:'off',size:'lg',disabled:true})}</div>`
  }));
}
