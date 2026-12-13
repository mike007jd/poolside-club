// 商店 / 更衣室：左侧槽位页签，中间商品格，右侧预览台。
// 「预览」= 点了卡片在右侧看效果；「佩戴」= 真正换上。两者用不同颜色的状态牌区分。
// 动作：slot(<槽位>) / preview(<商品>) / buy / equip / tryon / topup(coin) / open(swimmer|shop|achievements) / close
import {el,esc,num,cx} from '../dom.js';
import {icon} from '../icons.js';
import {gearArt,handArt} from '../art.js';
import {btn,badge,bar,rtag,wallet,board} from '../parts.js';

function card(g,on,coins){
  const foot=g.equipped?`<span class="gcard-foot worn">${icon('check')}佩戴中</span>`
    :g.owned?'<span class="gcard-foot own">已拥有</span>'
    :g.source?`<span class="gcard-foot src">${icon('trophy')}成就奖励</span>`
    :`<span class="gcard-foot n${g.price>coins?' short':''}">${icon('coin')}${num(g.price)}</span>`;
  return `<button class="${cx('tap gcard','r'+g.rarity,on&&'on',g.equipped&&'equipped')}" data-act="preview" data-arg="${g.id}">
<span class="gcard-top"><span class="pips">${'<i></i>'.repeat(g.rarity)}</span></span>
<span class="gcard-art">${g.rarity===5?'<i class="sheen"></i>':''}${gearArt(g)}${g.rarity===5?'<i class="spark s1"></i><i class="spark s2"></i>':''}</span>
<span class="gcard-name">${esc(g.name)}</span>${foot}${g.isNew&&!g.owned?'<i class="flag">新</i>':''}${g.equipped?`<i class="gcard-check">${icon('check')}</i>`:''}</button>`;
}

function actions(g,coins){
  if(g.equipped)return `<div class="gd-btns">${btn('佩戴中',{kind:'off',ic:'check',disabled:true,wide:true})}</div>`;
  if(g.owned)return `<div class="gd-btns">${btn('佩戴',{kind:'mint',act:'equip',arg:g.id,wide:true})}</div>`;
  const tryon=g.trial?btn('试戴',{kind:'grape',ad:true,act:'tryon',arg:g.id}):'';
  if(g.source)return `<p class="gd-note">${icon('trophy')}${esc(g.source)}</p><div class="gd-btns">${tryon}${btn('去看看',{kind:'aqua',act:'open',arg:'achievements',wide:true})}</div>`;
  if(g.price>coins)return `<div class="gd-short">${icon('coin')}<span class="gd-short-t">还差 <b class="n">${num(g.price-coins)}</b></span>${bar(coins,g.price,{kind:'sun',cls:'bar-light'})}</div>
<div class="gd-btns">${tryon}${btn('领金币',{kind:'aqua',act:'topup',arg:'coin',wide:true})}</div>`;
  return `<div class="gd-btns">${tryon}${btn('购买',{act:'buy',arg:g.id,wide:true,sub:icon('coin')+num(g.price)})}</div>`;
}

export function renderWardrobe(d){
  const locker=d.mode==='locker',coins=d.wallet.coins;
  const inSlot=d.items.filter(g=>g.slot===d.slot&&(!locker||g.owned));
  const g=inSlot.find(x=>x.id===d.selected)||inSlot.find(x=>x.equipped)||inSlot[0];
  const tabs=d.slots.map(s=>`<button class="${cx('tap vtab',s.id===d.slot&&'on')}" data-act="slot" data-arg="${s.id}">${icon(s.icon)}<span>${esc(s.name)}</span>${locker?'':badge(s.badge)}</button>`).join('')
    +(locker?`<button class="tap vtab" data-act="open" data-arg="swimmer">${icon('hand')}<span>选手</span></button>`:'');
  const grid=inSlot.map(x=>card(x,x===g,coins)).join('')
    +(locker?`<button class="tap gcard gcard-more" data-act="open" data-arg="shop">${icon('shop')}<span class="gcard-name">去商店逛逛</span></button>`:'');
  const p=d.player||{};
  const detail=g?`<aside class="gdetail r${g.rarity}">
<div class="gstage">${g.rarity>=4?'<i class="rays"></i>':''}${g.rarity===5?'<i class="spark s1"></i><i class="spark s2"></i><i class="spark s3"></i>':''}
  <span class="gstage-hand">${handArt({...p,band:g.slot==='band'?g.colors[0]:p.band})}</span>
  <span class="gstage-art">${gearArt(g)}</span>
  <span class="gstate ${g.equipped?'worn':'view'}">${icon(g.equipped?'check':'eye')}${g.equipped?'佩戴中':'预览中'}</span>
</div>
<div class="gd-head">${rtag(g.rarity)}<b class="gd-name">${esc(g.name)}</b></div>
<p class="gd-desc">${esc(g.desc)}</p>
<div class="gd-foot">${actions(g,coins)}</div></aside>`:'';
  return el(board({
    cls:'wardrobe',title:locker?'更衣室':'商店',ic:locker?'locker':'shop',
    sub:locker?'点一件看效果，再决定戴不戴':'腕饰只换外观，游得快慢看你自己',
    tools:wallet(d.wallet),
    body:`<nav class="vtabs">${tabs}</nav><div class="ggrid scroll">${grid}</div>${detail}`
  }));
}
