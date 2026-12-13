// 弹出层：奖励庆祝（普通 / 腕饰 / 升级）、确认框、金币泳券领取。
// 奖励动作：ok / double（看广告双倍）/ equip(<腕饰 id>)
// 确认动作：d.act（确认）/ cancel
// 领取动作：offer(<offer id>) / cancel
import {el,esc,num,cx} from '../dom.js';
import {icon} from '../icons.js';
import {gearArt} from '../art.js';
import {btn,reward,rtag,gain} from '../parts.js';

// 领奖的爆点：一圈向外荡开的光环 + 从中心溅出的水光点（失焦的光斑，不是彩纸和星星）。
// 位置固定，不用随机数，保证每次渲染一致。[终点 x%, 终点 y%, 直径 rem, 是否偏金]
const FLECK=[[8,14,1.6,1],[17,60,1,0],[25,24,2.2,0],[33,74,1.2,1],[42,9,1,0],[58,11,1.8,1],[66,70,1.1,0],[74,26,2.4,1],[83,62,1.4,0],[91,18,1,1],[12,82,1.9,0],[88,84,1.3,1],[4,44,1.1,1],[96,46,1.7,0]];
const confetti=()=>`<i class="burst"></i><div class="flecks">${FLECK.map(([x,y,s,g],i)=>`<i class="${g?'gold':''}" style="--x:${x-50}vw;--y:${y-50}vh;width:${s}rem;height:${s}rem;animation-delay:${(i%7)*.04}s"></i>`).join('')}</div>`;
// 标题是一块拧了螺丝的黄铜铭牌
const ribbon=t=>`<h2 class="ribbon"><span>${esc(t)}</span></h2>`;

/** 奖励庆祝。kind: 'reward' | 'gear' | 'levelup'（形状见 fixtures 的 popReward / popGear / popLevel）。 */
export function renderReward(d){
  const cells=(d.rewards||[]).map((r,i)=>`<span class="pr-cell" style="animation-delay:${.12+i*.1}s">${reward(r,'lg')}</span>`).join('');
  let hero='',acts=btn('收下',{kind:'mint',act:'ok',size:'lg'});
  if(d.kind==='gear'&&d.gear){
    const g=d.gear;
    hero=`<div class="pr-gear r${g.rarity}">${gearArt(g)}${g.rarity===5?'<i class="sheen"></i><i class="glint g1"></i><i class="glint g2"></i>':''}</div><div class="pr-name">${rtag(g.rarity)}<b>${esc(g.name)}</b></div>`;
    acts=btn('收下',{kind:'plain',act:'ok'})+btn('马上戴上',{kind:'mint',act:'equip',arg:g.id,size:'lg'});
  }else if(d.kind==='levelup'){
    hero=`<div class="pr-level"><i class="pr-level-ring">${icon('buoy')}</i><b class="n">${d.level}</b><span>级</span></div>${(d.unlocks||[]).map(u=>`<p class="pr-unlock">${icon('lock')}${esc(u)}</p>`).join('')}`;
  }
  if(d.canDouble)acts=btn('收下',{kind:'plain',act:'ok'})+btn('双倍',{kind:'grape',ad:true,act:'double',size:'lg',sub:'×2'});
  const side=d.kind==='levelup';      // 升级：等级圈在左、解锁与奖励在右，省高度
  return el(`<div class="${cx('modal pop pop-reward',d.kind==='gear'&&d.gear&&'pop-r'+d.gear.rarity)}"><i class="rays"></i>${confetti()}
<div class="pr-body">${ribbon(d.title)}<div class="${cx('pr-main',side&&'pr-side')}">${hero}${cells?`<div class="pr-cells">${cells}</div>`:''}</div><div class="pr-acts">${acts}</div></div></div>`);
}

/** 确认框。带 gear / cost 时显示商品和价格。 */
export function renderConfirm(d){
  const g=d.gear;
  return el(`<div class="modal pop"><section class="dialog">
<h2 class="dialog-h">${esc(d.title)}</h2>
<div class="dialog-b">${g?`<span class="dialog-gear rw rw-lg r${g.rarity}">${gearArt(g)}</span>`:''}
  <div class="dialog-t">${d.text?`<p>${esc(d.text)}</p>`:''}${g?`<p>${rtag(g.rarity)} <b>${esc(g.name)}</b></p>`:''}${d.cost?`<p class="dialog-cost">花费 ${gain(d.cost.kind,d.cost.amount)}</p>`:''}</div></div>
<div class="dialog-f">${btn(d.cancel,{kind:'plain',act:'cancel',wide:true})}${btn(d.ok,{kind:d.tone==='danger'?'coral':'sun',act:d.act,arg:g?g.id:'',wide:true})}</div>
</section></div>`);
}

/** 金币 / 泳券的「+」入口：几条领取方式，一行一条。 */
export function renderTopup(d){
  const rows=d.offers.filter(o=>d.kind==='coin'?o.reward.kind==='coin':o.reward.kind==='ticket').map(o=>{
    const out=o.ad&&o.max&&o.left<=0;
    return `<li class="${cx('offer',out&&'out')}">${reward(o.reward)}<span class="offer-t"><b>${o.reward.kind==='coin'?'金币':'泳券'} ×${num(o.reward.amount)}</b><small>${esc(out?'今天领完了，明天再来':o.note)}</small></span>
${o.ad?btn(out?'明天再来':'免费领',{kind:out?'off':'grape',ad:!out,act:'offer',arg:o.id,disabled:out}):btn('兑换',{act:'offer',arg:o.id,sub:icon(o.cost.kind)+num(o.cost.amount)})}</li>`;
  }).join('');
  return el(`<div class="modal pop"><section class="dialog dialog-wide">
<h2 class="dialog-h">${icon(d.kind==='coin'?'coin':'ticket')}${d.kind==='coin'?'领金币':'领泳券'}</h2>
<button class="tap ibtn ibtn-close dialog-close" data-act="cancel" aria-label="关闭">${icon('close')}</button>
<ul class="offers">${rows}</ul>
<p class="dialog-note">${d.kind==='coin'?'每游 5 m 也会得到 1 枚金币':'入馆一次用 1 张，在馆不限时'}</p>
</section></div>`);
}
