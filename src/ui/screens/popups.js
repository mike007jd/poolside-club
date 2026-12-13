// 弹出层：领奖演出（普通 / 腕饰与美甲 / 升级 / 新场馆 / VIP）、确认框、金币泳券领取、等待。
// 领奖动作：ok / double（看广告双倍，d.canDouble 为真才有）/ equip(<物品 id>)
// 确认动作：d.act（确认）/ cancel
// 领取动作：offer(<offer id>) / cancel
import {el,esc,num,cx,runCounts} from '../dom.js';
import {icon} from '../icons.js';
import {gearArt,gearHero} from '../art.js';
import {btn,rewardArt,rtag,gain,count} from '../parts.js';

/**
 * 领奖演出。整屏压暗，正中只有三样：一行标题、奖励本身（实物图 + 跳上去的数）、按钮。
 * 获得感靠三件事：一道从中间横向铺开的亮带托着奖励、奖励一个接一个落下来、数字从 0 跳到终值。没有放射光、彩纸和铭牌。
 * kind: 'reward' 普通获得 | 'gear' 获得腕饰或美甲 {gear} | 'levelup' 升级 {level,unlocks} | 'unlock' 新场馆 {venue:{name,thumb}} | 'vip' {text}
 * 界面打开期间不要整块重画，入场动画会重播。
 */
export function renderReward(d){
  const items=(d.rewards||[]).map((r,i)=>`<span class="pr-item" style="animation-delay:${180+i*110}ms"><span class="pr-art">${rewardArt(r)}</span>${r.amount?count(r.amount,{prefix:'×',delay:260+i*110,dur:600}):''}</span>`).join('');
  let hero='',acts=btn('收下',{act:'ok',size:'lg'});
  if(d.kind==='gear'&&d.gear){
    const g=d.gear;
    hero=`<div class="pr-col"><div class="pr-gear r${g.rarity}"><span class="pr-gear-art">${gearHero(g)}</span></div><div class="pr-name"><b>${esc(g.name)}</b>${rtag(g.rarity)}</div></div>`;
    acts=btn('收下',{kind:'plain',act:'ok',size:'lg'})+btn(g.slot==='nail'?'马上涂上':'马上戴上',{act:'equip',arg:g.id,size:'lg'});
  }else if(d.kind==='levelup'){
    hero=`<div class="pr-col"><div class="pr-level"><small>泳社等级</small>${count(d.level,{from:d.level-1,delay:350,dur:450,cls:'pr-lv'})}</div>${(d.unlocks||[]).map(u=>`<p class="pr-line">${esc(u)}</p>`).join('')}</div>`;
  }else if(d.kind==='unlock'&&d.venue){
    hero=`<div class="pr-col"><div class="pr-venue" style="background-image:url('${esc(d.venue.thumb)}')"></div><div class="pr-name"><b>${esc(d.venue.name)}</b></div></div>`;
  }else if(d.kind==='vip'){
    hero=`<div class="pr-col"><div class="pr-big">${icon('ticket')}</div>${d.text?`<div class="pr-name"><b>${esc(d.text)}</b></div>`:''}</div>`;
  }
  if(d.canDouble)acts=btn('收下',{kind:'plain',act:'ok',size:'lg'})+btn('双倍领取',{ad:true,act:'double',size:'lg'});
  return runCounts(el(`<div class="${cx('modal pop pop-reward','k-'+d.kind,d.kind==='gear'&&d.gear&&'r'+d.gear.rarity)}"><div class="pr-body"><h2 class="pr-title">${esc(d.title)}</h2><div class="pr-main">${hero}${items?`<div class="pr-items">${items}</div>`:''}</div><div class="pr-acts">${acts}</div></div></div>`));
}

/** 确认框。带 gear / cost 时显示商品和价格。 */
export function renderConfirm(d){
  const g=d.gear;
  return el(`<div class="modal pop"><section class="dialog">
<h2 class="dialog-h">${esc(d.title)}</h2>
${g||d.text||d.cost?`<div class="dialog-b">${g?`<span class="dialog-gear">${gearArt(g)}</span>`:''}
  <div class="dialog-t">${d.text?`<p>${esc(d.text)}</p>`:''}${g?`<p><b>${esc(g.name)}</b>${rtag(g.rarity)}</p>`:''}${d.cost?`<p class="dialog-cost">${gain(d.cost.kind,d.cost.amount)}</p>`:''}</div></div>`:''}
<div class="dialog-f">${btn(d.cancel,{kind:'plain',act:'cancel',wide:true})}${btn(d.ok,{kind:d.tone==='danger'?'danger':'main',act:d.act,arg:g?g.id:'',wide:true})}</div>
</section></div>`);
}

/** 金币 / 泳券的「+」入口：几条领取方式，一行一条。看广告的条目在 o.ad 为真时才带播放标；今天领完的置灰。 */
export function renderTopup(d){
  const rows=d.offers.filter(o=>d.kind==='coin'?o.reward.kind==='coin':o.reward.kind==='ticket').map(o=>{
    const out=o.max>0&&o.left<=0;
    return `<li class="${cx('offer',out&&'out')}"><span class="offer-art">${rewardArt(o.reward)}</span><b class="offer-n n">×${num(o.reward.amount)}</b>
${o.max>0?`<span class="offer-left n">${Math.max(0,o.left)}/${o.max}</span>`:''}
${o.cost?btn('兑换',{act:'offer',arg:o.id,size:'sm',sub:icon(o.cost.kind)+num(o.cost.amount)}):btn(out?'明天再来':'免费领',{kind:out?'off':'main',ad:!!o.ad&&!out,act:'offer',arg:o.id,size:'sm',disabled:out})}</li>`;
  }).join('');
  return el(`<div class="modal pop"><section class="dialog dialog-wide">
<button class="tap ibtn ibtn-close dialog-close" data-act="cancel" aria-label="关闭">${icon('close')}</button>
<h2 class="dialog-h">${d.kind==='coin'?'领金币':'领泳券'}</h2>
<ul class="offers">${rows||'<li class="offer-none">今天没有可领的了</li>'}</ul>
</section></div>`);
}

/** 等待（广告加载中之类）：挡住操作的一小块，转圈加一句话。没有按钮，由调用方收起。 */
export function renderBusy(d){
  return el(`<div class="modal pop pop-busy"><div class="busy"><i class="busy-spin"></i><span>${esc(d&&d.text||'请稍候')}</span></div></div>`);
}
