// 七日签到：前六天 3×2 排开，第七天是右侧一整块大奖。
// 动作：checkin（领取今日）/ checkin-double（看广告双倍）/ close
import {el,esc,cx} from '../dom.js';
import {icon} from '../icons.js';
import {gearArt} from '../art.js';
import {btn,reward,rtag,gain,board} from '../parts.js';

const CN=['一','二','三','四','五','六','七'];

function cell(x){
  const got=x.state==='done'||x.state==='claimed';
  return `<div class="${cx('cday',x.state)}"><b class="cday-h">第${CN[x.day-1]}天</b>
<span class="cday-rw">${reward(x.reward,'lg')}</span>
${got?`<i class="cday-ok">${icon('check')}</i>`:''}${x.state==='today'?'<i class="flag flag-sun">今日</i>':''}</div>`;
}
function grand(x){
  const got=x.state==='done'||x.state==='claimed',g=x.reward.gear;
  return `<div class="${cx('cday cgrand',x.state,g&&'r'+g.rarity)}"><i class="rays"></i>
<b class="cday-h">第七天 · 大奖</b>
<span class="cgrand-art">${g?gearArt(g):reward(x.reward,'lg')}</span>
${g?`<span class="cgrand-name">${rtag(g.rarity)}<b>${esc(g.name)}</b></span>`:''}
${got?`<i class="cday-ok">${icon('check')}</i>`:''}${x.state==='today'?'<i class="flag flag-sun">今日</i>':''}</div>`;
}

export function renderCheckin(d){
  const today=d.days.find(x=>x.state==='today'),big=d.days.find(x=>x.big)||d.days[d.days.length-1];
  const rest=d.days.filter(x=>x!==big);
  const r=today&&today.reward;
  return el(board({
    cls:'checkin',title:'七日签到',ic:'checkin',sub:`已连续签到 ${d.streak} 天，第七天送腕饰`,
    body:`<div class="cgrid">${rest.map(cell).join('')}</div>
${grand(big)}
<div class="cfoot">${today
  ?`<span class="cfoot-t">今日奖励 ${r.kind==='gear'?`<b>${esc(r.gear.name)}</b>`:gain(r.kind,r.amount,'×')}</span>
    ${btn('领取',{kind:'mint',act:'checkin'})}${d.canDouble&&r.kind!=='gear'?btn('双倍领取',{kind:'grape',ad:true,act:'checkin-double',sub:'×2'}):''}`
  :`<span class="cfoot-t">今天领过了，明天继续</span>${btn('明天再来',{kind:'off',disabled:true})}`}</div>`
  }));
}
