// 商店 / 更衣室：左侧槽位页签，中间商品格，右侧展示台。
// 「预览」= 点了卡片在右侧看大图；「佩戴」= 真正换上。两者用不同颜色的状态牌区分。
// 还没有模型的款（ready:false）只给剪影和「即将上架」，不能买也不能试戴。
// 动作：slot(<槽位>) / preview(<商品>) / buy / equip / tryon / topup(coin) / open(swimmer|shop|checkin|tasks|achievements) / close
import {el,esc,num,cx} from '../dom.js';
import {icon} from '../icons.js';
import {gearArt} from '../art.js';
import {btn,badge,bar,rtag,rgem,wallet,board} from '../parts.js';

const soon=g=>g.ready===false;

function card(g,on,coins){
  const foot=soon(g)?'<span class="gcard-foot soon">即将上架</span>'
    :g.equipped?`<span class="gcard-foot worn">${icon('check')}佩戴中</span>`
    :g.owned?'<span class="gcard-foot own">已拥有</span>'
    :g.source?'<span class="gcard-foot src">活动获得</span>'
    :`<span class="gcard-foot n${g.price>coins?' short':''}">${icon('coin')}${num(g.price)}</span>`;
  return `<button class="${cx('tap gcard','r'+g.rarity,on&&'on',g.equipped&&'equipped',soon(g)&&'soon')}" data-act="preview" data-arg="${g.id}">
${rgem(g.rarity,'gcard-gem')}
<span class="gcard-art">${gearArt(g)}${g.rarity===5&&!soon(g)?'<i class="sheen"></i>':''}</span>
<span class="gcard-name">${esc(g.name)}</span>${foot}${g.isNew&&!g.owned&&!soon(g)?'<i class="flag">新</i>':''}${g.equipped?`<i class="gcard-check">${icon('check')}</i>`:''}</button>`;
}

function actions(g,coins){
  if(soon(g))return `<p class="gd-note">${icon('time')}还在打样，上架后会出现在这里</p><div class="gd-btns">${btn('即将上架',{kind:'off',disabled:true,wide:true})}</div>`;
  if(g.equipped)return `<div class="gd-btns">${btn('佩戴中',{kind:'off',ic:'check',disabled:true,wide:true})}</div>`;
  if(g.owned)return `<div class="gd-btns">${btn('佩戴',{kind:'mint',act:'equip',arg:g.id,wide:true})}</div>`;
  const tryon=g.trial?btn('试戴',{kind:'grape',ad:true,act:'tryon',arg:g.id}):'';
  if(g.source)return `<p class="gd-note">${icon('gift')}${esc(g.source)}</p><div class="gd-btns">${tryon}${g.go?btn('去看看',{kind:'aqua',act:'open',arg:g.go,wide:true}):''}</div>`;
  if(g.price>coins)return `<div class="gd-short">${icon('coin')}<span class="gd-short-t">还差 <b class="n">${num(g.price-coins)}</b></span>${bar(coins,g.price,{kind:'sun'})}</div>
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
  const legend=g&&g.rarity===5&&!soon(g);
  const detail=g?`<aside class="${cx('gdetail','r'+g.rarity,soon(g)&&'soon')}">
<div class="gstage">${g.rarity>=4&&!soon(g)?'<i class="rays"></i>':''}
  <span class="gstage-art">${gearArt(g)}</span>${legend?'<i class="sheen"></i><i class="glint g1"></i><i class="glint g2"></i><i class="glint g3"></i>':''}
  <span class="gstate ${soon(g)?'soon':g.equipped?'worn':'view'}">${soon(g)?'':icon(g.equipped?'check':'eye')}${soon(g)?'即将上架':g.equipped?'佩戴中':'预览中'}</span>
</div>
<div class="gd-head">${rtag(g.rarity)}<b class="gd-name">${esc(g.name)}</b></div>
${g.desc?`<p class="gd-desc">${esc(g.desc)}</p>`:''}
<div class="gd-foot">${actions(g,coins)}</div></aside>`:'<aside class="gdetail gd-empty"><p class="gd-note">这个槽位还没有腕饰</p></aside>';
  return el(board({
    cls:'wardrobe',title:locker?'更衣室':'商店',ic:locker?'locker':'shop',
    sub:locker?'点一件看大图，再决定戴不戴':'腕饰只换外观，游得快慢看你自己',
    tools:wallet(d.wallet),
    body:`<nav class="vtabs">${tabs}</nav><div class="ggrid scroll">${grid}</div>${detail}`
  }));
}
