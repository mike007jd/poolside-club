// 弹出层：奖励庆祝（普通 / 腕饰 / 升级）、确认框、金币泳券领取。
// 奖励动作：ok / double（看广告双倍）/ equip(<腕饰 id>)
// 确认动作：d.act（确认）/ cancel
// 领取动作：offer(<offer id>) / cancel
import {el,esc,num,cx} from '../dom.js';
import {icon} from '../icons.js';
import {gearArt} from '../art.js';
import {btn,reward,rtag,gain} from '../parts.js';

// 固定位置的彩纸，不用随机数，保证每次渲染一致
const CONFETTI=[[8,12,'#ff5544',-18],[17,58,'#ffc21f',24],[25,22,'#2dcf73',40],[33,70,'#1fb9e4',-30],[42,8,'#9160f7',12],[58,10,'#ffc21f',-22],[66,66,'#ff5544',34],[74,24,'#1fb9e4',-8],[83,60,'#2dcf73',20],[91,16,'#9160f7',-36],[12,80,'#1fb9e4',16],[88,82,'#ffc21f',-14]];
const confetti=()=>`<div class="confetti">${CONFETTI.map(([x,y,c,r],i)=>`<i style="left:${x}%;top:${y}%;background:${c};transform:rotate(${r}deg);animation-delay:${(i%6)*.07}s"></i>`).join('')}</div>`;
const ribbon=t=>`<h2 class="ribbon"><span class="ol">${esc(t)}</span></h2>`;

/** 奖励庆祝。kind: 'reward' | 'gear' | 'levelup'（形状见 fixtures 的 popReward / popGear / popLevel）。 */
export function renderReward(d){
  const cells=(d.rewards||[]).map((r,i)=>`<span class="pr-cell" style="animation-delay:${.12+i*.1}s">${reward(r,'lg')}</span>`).join('');
  let hero='',acts=btn('收下',{kind:'mint',act:'ok',size:'lg'});
  if(d.kind==='gear'&&d.gear){
    const g=d.gear;
    hero=`<div class="pr-gear r${g.rarity}">${g.rarity===5?'<i class="sheen"></i>':''}${gearArt(g)}</div><div class="pr-name">${rtag(g.rarity)}<b class="ol">${esc(g.name)}</b></div>`;
    acts=btn('收下',{kind:'plain',act:'ok'})+btn('马上戴上',{kind:'mint',act:'equip',arg:g.id,size:'lg'});
  }else if(d.kind==='levelup'){
    hero=`<div class="pr-level"><i class="pr-level-ring">${icon('buoy')}</i><b class="n ol">${d.level}</b><span class="ol">级</span></div>${(d.unlocks||[]).map(u=>`<p class="pr-unlock">${icon('lock')}${esc(u)}</p>`).join('')}`;
  }
  if(d.canDouble)acts=btn('收下',{kind:'plain',act:'ok'})+btn('双倍',{kind:'grape',ad:true,act:'double',size:'lg',sub:'×2'});
  const side=d.kind==='levelup';      // 升级：等级圈在左、解锁与奖励在右，省高度
  return el(`<div class="modal pop pop-reward"><i class="rays"></i>${confetti()}
<div class="pr-body">${ribbon(d.title)}<div class="${cx('pr-main',side&&'pr-side')}">${hero}${cells?`<div class="pr-cells">${cells}</div>`:''}</div><div class="pr-acts">${acts}</div></div></div>`);
}

/** 确认框。带 gear / cost 时显示商品和价格。 */
export function renderConfirm(d){
  const g=d.gear;
  return el(`<div class="modal pop"><section class="dialog">
<h2 class="dialog-h ol">${esc(d.title)}</h2>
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
<h2 class="dialog-h ol">${icon(d.kind==='coin'?'coin':'ticket')}${d.kind==='coin'?'领金币':'领泳券'}</h2>
<button class="tap ibtn ibtn-close board-close" data-act="cancel" aria-label="关闭">${icon('close')}</button>
<ul class="offers">${rows}</ul>
<p class="dialog-note">${d.kind==='coin'?'每游 5 m 也会得到 1 枚金币':'入馆一次用 1 张，在馆不限时'}</p>
</section></div>`);
}
