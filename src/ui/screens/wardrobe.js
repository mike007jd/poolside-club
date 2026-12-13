// 商店 / 更衣室：整屏面板。左侧槽位页签，中间商品格，右侧是选中那件的大图和购买操作。
// 物品图不加框，撑场面的是图本身；稀有度只占卡片底下一条细线、详情里一个小标签和大图背后一团很淡的底光。
// 「预览」= 点了卡片在右侧看大图；「佩戴」= 真正换上。还没有模型的款（ready:false）只给剪影和「即将上架」。
// 槽位：手环 / 手表 / 美甲。商店里没有可上架商品的槽位不出页签；可以空着的槽位（slot.optional）多一张「不戴 / 不涂」。
// 商品形状跟运营层 shop.list() 一致（source 是枚举、price 为 null 表示不卖、trial 表示正在试戴），界面另外认三个可选字段：
//   canTry 现在能不能看广告试戴；desc 一句介绍；isNew 新品角标。
// 动作：slot(<槽位>) / preview(<商品>) / buy / equip / unequip(<槽位>) / tryon / topup(coin) / open(swimmer|shop|checkin|tasks|achievements) / close
import {el,esc,num,cx} from '../dom.js';
import {icon} from '../icons.js';
import {gearArt,gearHero,nailArt} from '../art.js';
import {btn,badge,bar,rtag,wallet,board} from '../parts.js';

const soon=g=>g.ready===false;
// 不卖的款从哪来：[说明, 「去看看」打开的界面]
const SRC={signin:['七日签到赠送','checkin'],achievement:['成就奖励','achievements'],level:['泳社等级奖励',''],chest:['活跃宝箱掉落','tasks']};
// 各槽位的说法
const WORD={band:['佩戴','佩戴中','试戴','试戴中','不戴'],watch:['佩戴','佩戴中','试戴','试戴中','不戴'],nail:['涂上','已涂','试涂','试涂中','不涂']};
const word=(g,i)=>(WORD[g.slot]||WORD.band)[i];

function card(g,on,coins){
  const foot=soon(g)?'<span class="gcard-foot soon">即将上架</span>'
    :g.equipped?`<span class="gcard-foot worn">${icon('check')}${word(g,1)}</span>`
    :g.trial?`<span class="gcard-foot worn">${word(g,3)}</span>`
    :g.owned?'<span class="gcard-foot own">已拥有</span>'
    :g.price==null?'<span class="gcard-foot src">活动获得</span>'
    :`<span class="gcard-foot n${g.price>coins?' short':''}">${icon('coin')}${num(g.price)}</span>`;
  return `<button class="${cx('tap gcard','r'+g.rarity,on&&'on',g.equipped&&'equipped',soon(g)&&'soon')}" data-act="preview" data-arg="${g.id}">
<span class="gcard-art">${gearArt(g)}</span>
<span class="gcard-name">${esc(g.name)}</span>${foot}${g.isNew&&!g.owned&&!soon(g)?'<i class="flag">新</i>':''}</button>`;
}
// 可以空着的槽位：第一格是「不戴 / 不涂」，点了直接卸下
function noneCard(slot,empty){
  const label=(WORD[slot.id]||WORD.band)[4];
  return `<button class="${cx('tap gcard gcard-none',empty&&'equipped')}" data-act="unequip" data-arg="${slot.id}">
<span class="gcard-art">${slot.id==='nail'?nailArt(''):icon('close')}</span>
<span class="gcard-name">${label}</span><span class="gcard-foot ${empty?'worn':'own'}">${empty?icon('check')+'当前':'卸下'}</span></button>`;
}

function actions(g,slot,w){
  const coins=w.coins;
  if(soon(g))return `<div class="gd-btns">${btn('即将上架',{kind:'off',disabled:true,wide:true})}</div>`;
  if(g.equipped)return `<div class="gd-btns">${slot&&slot.optional?btn(g.slot==='nail'?'卸掉':'摘下',{kind:'plain',act:'unequip',arg:g.slot,wide:true}):btn(word(g,1),{kind:'off',ic:'check',disabled:true,wide:true})}</div>`;
  if(g.owned)return `<div class="gd-btns">${btn(word(g,0),{act:'equip',arg:g.id,wide:true})}</div>`;
  const tryon=g.trial?btn(word(g,3),{kind:'off',disabled:true}):g.canTry?btn(word(g,2),{kind:'plain',ad:true,act:'tryon',arg:g.id}):'';
  if(g.price==null){
    const [text,go]=SRC[g.source]||['',''];
    return `${text?`<p class="gd-note">${icon('gift')}${esc(text)}</p>`:''}<div class="gd-btns">${tryon}${go?btn('去看看',{kind:tryon?'plain':'main',act:'open',arg:go,wide:true}):''}</div>`;
  }
  if(g.price>coins)return `<div class="gd-short">${icon('coin')}<span class="gd-short-t">还差 <b class="n">${num(g.price-coins)}</b></span>${bar(coins,g.price,{kind:'acc'})}</div>
<div class="gd-btns">${tryon}${w.addCoin?btn('领金币',{act:'topup',arg:'coin',wide:true}):btn('金币不够',{kind:'off',disabled:true,wide:true})}</div>`;
  return `<div class="gd-btns">${tryon}${btn('购买',{act:'buy',arg:g.id,wide:true,sub:icon('coin')+num(g.price)})}</div>`;
}

const slotIcon=(s,items)=>{
  if(s.id!=='nail')return icon(s.id==='watch'?'watch':'band');
  const worn=items.find(g=>g.slot==='nail'&&g.equipped)||items.find(g=>g.slot==='nail'&&g.look);
  return `<span class="vtab-nail">${nailArt(worn&&worn.look?worn.look.color:'')}</span>`;
};

export function renderWardrobe(d){
  const locker=d.mode==='locker',w=d.wallet;
  // 商店：有可上架商品的槽位才出页签；更衣室：有东西的槽位才出
  const slots=d.slots.filter(s=>d.items.some(g=>g.slot===s.id&&(locker?g.owned:g.ready!==false)));
  const slot=slots.find(s=>s.id===d.slot)||slots[0];
  const inSlot=slot?d.items.filter(g=>g.slot===slot.id&&(!locker||g.owned)):[];
  const g=inSlot.find(x=>x.id===d.selected)||inSlot.find(x=>x.equipped)||inSlot[0];
  const tabs=slots.map(s=>`<button class="${cx('tap vtab',s===slot&&'on')}" data-act="slot" data-arg="${s.id}">${slotIcon(s,d.items)}<span>${esc(s.name)}</span>${locker?'':badge(s.badge)}</button>`).join('')
    +(locker?`<button class="tap vtab" data-act="open" data-arg="swimmer">${icon('hand')}<span>选手</span></button>`:'');
  const grid=(slot&&slot.optional?noneCard(slot,!inSlot.some(x=>x.equipped)):'')+inSlot.map(x=>card(x,x===g,w.coins)).join('')
    +(locker?`<button class="tap gcard gcard-more" data-act="open" data-arg="shop"><span class="gcard-art">${icon('shop')}</span><span class="gcard-name">去商店</span></button>`:'');
  const state=g&&(soon(g)?['soon','','即将上架']:g.equipped?['worn','check',word(g,1)]:g.trial?['worn','',word(g,3)]:['view','eye','预览中']);
  const detail=g?`<aside class="${cx('gdetail','r'+g.rarity,soon(g)&&'soon')}">
<div class="gstage gstage-${g.slot}"><span class="gstage-art">${gearHero(g)}</span></div>
<div class="gd-head"><b class="gd-name">${esc(g.name)}</b>${rtag(g.rarity)}<span class="gstate ${state[0]}">${state[1]?icon(state[1]):''}${state[2]}</span></div>
${g.desc?`<p class="gd-desc">${esc(g.desc)}</p>`:''}
<div class="gd-foot">${actions(g,slot,w)}</div></aside>`:'<aside class="gdetail gd-empty"><p class="gd-note">这里还是空的</p></aside>';
  return el(board({
    cls:'wardrobe',title:locker?'更衣室':'商店',
    tools:wallet(w),
    body:`<nav class="vtabs">${tabs}</nav><div class="ggrid scroll">${grid}</div>${detail}`
  }));
}
