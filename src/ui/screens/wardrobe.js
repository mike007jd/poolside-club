// 商店用商品格和大图，更衣室在场馆里直接看手腕和自己的装备。
// 物品图不加框，撑场面的是图本身；稀有度只占卡片底下一条细线、详情里一个小标签和大图背后一团很淡的底光。
// 「预览」= 点了卡片在右侧看大图；「佩戴」= 真正换上。点大图在当前场馆看上手效果。
// 槽位：手环 / 手表 / 美甲。
// 商品字段跟视图模型（src/app/model.js 的 wardrobe）一致：
//   price 为 0 表示不卖，这时 source 是一句来源、go 是「去看看」打开的界面；trial 现在能看广告试戴；discount 现在能看广告拿今天的八折（动作 discount）；was 是八折生效时的原价（0 为没有折扣）；trying 已经试戴上了；
//   color 美甲的甲色，finish 质感（'pearl' 珠光）；desc 一句说明。
// 美甲槽里没有甲色的那一件（模型里叫「本色」）就是卸下：画成没涂的本甲，排在第一格，佩戴它等于卸掉；
// 已经涂着别的颜色时，详情里的「卸掉」发的也是佩戴它。
// 金币不足时可以设一个心愿，回到商店会直接定位。
// 动作：slot(<槽位>) / preview(<商品>) / wish(<商品>) / buy / equip / tryon / discount / topup(coin) / open(swimmer|shop|checkin|tasks|achievements) / close
import {el,esc,num,cx} from '../dom.js';
import {icon} from '../icons.js';
import {gearArt,gearHero,nailArt} from '../art.js';
import {btn,badge,bar,rtag,wallet,board,backKey} from '../parts.js';

const bare=g=>g.slot==='nail'&&!g.color||g.id==='watch_none';
// 各槽位的说法
const WORD={band:['佩戴','佩戴中','试戴','试戴中'],nail:['涂上','已涂','试涂','试涂中']};
const word=(g,i)=>g.id==='watch_none'?['摘下','未佩戴','',''][i]:bare(g)?['卸掉','当前','','',''][i]:(WORD[g.slot]||WORD.band)[i];

function card(g,on,coins){
  const foot=g.equipped?`<span class="gcard-foot worn">${icon('check')}${word(g,1)}</span>`
    :g.trying?`<span class="gcard-foot worn">${word(g,3)}</span>`
    :bare(g)?`<span class="gcard-foot own">${word(g,0)}</span>`
    :g.owned?'<span class="gcard-foot own">已拥有</span>'
    :!g.price?'<span class="gcard-foot src">活动获得</span>'
    :`<span class="gcard-foot n${g.price>coins?' short':''}">${icon('coin')}${num(g.price)}${g.was?`<s class="gd-was">${num(g.was)}</s>`:''}</span>`;
  return `<button class="${cx('tap gcard','r'+g.rarity,on&&'on',g.equipped&&'equipped')}" data-act="preview" data-arg="${g.id}">
<span class="gcard-art">${gearArt(g)}</span>
<span class="gcard-name${g.wished?' pinned':''}">${g.wished?icon('heart'):''}${esc(g.name)}</span>${foot}</button>`;
}

function actions(g,none,d){
  const coins=d.wallet.coins;
  if(g.equipped)return `<div class="gd-btns">${none&&none!==g?btn(word(none,0),{kind:'plain',act:'equip',arg:none.id,wide:true}):btn(word(g,1),{kind:'off',ic:'check',disabled:true,wide:true})}</div>`;
  if(g.owned)return `<div class="gd-btns">${btn(word(g,0),{act:'equip',arg:g.id,wide:true})}</div>`;
  // 八折：能看广告拿的时候按钮上方多一行可点的字（不占按钮位，三枚并排在窄屏会把「购买」挤出去）；已经生效时价格旁边划掉原价
  const offer=g.discounted>coins?'视频八折 · 折后还差 '+num(g.discounted-coins):'看视频，今天下一件八折';
  const off=g.discount&&!g.cover?`<button class="tap gd-deal" data-act="discount" data-placement="shop_discount" data-arg="${esc(g.id)}"><i class="adtag"></i>${offer}</button>`:'';
  const was=g.was?`<s class="gd-was n">${num(g.was)}</s>`:'';
  const tryon=g.trying?btn(word(g,3),{kind:'off',disabled:true}):g.trial?btn(word(g,2),{kind:'plain',ad:'try_on',act:'tryon',arg:g.id}):'';
  if(!g.price)return `${g.source?`<p class="gd-note">${icon('gift')}${esc(g.source)}</p>`:''}<div class="gd-btns">${tryon}${g.go?btn('去看看',{kind:tryon?'plain':'main',act:'open',arg:g.go,wide:true}):''}</div>`;
  const earn=g.cover?btn(g.cover,{act:'buy',arg:g.id,ad:true,wide:true}):
    d.fund?.item===g.id?btn('视频补贴',{act:'fund',arg:d.fund.token,ad:'wish_fund',wide:true,sub:icon('coin')+'+'+num(d.fund.amount)}):
    d.earnCoins?btn('领金币',{act:'topup',arg:'coin',wide:true}):btn('去做任务',{act:'open',arg:'tasks',wide:true});
  if(g.price>coins)return `<div class="gd-short">${icon('coin')}<span class="gd-short-t">${d.fund?.item===g.id?'心愿还差':'还差'} <b class="n">${num(g.price-coins)}</b></span>${bar(coins,g.price,{kind:'acc'})}</div>
${off}<div class="gd-btns">${tryon}${earn}</div>`;
  return `${off}<div class="gd-btns">${tryon}${btn('购买',{act:'buy',arg:g.id,wide:true,sub:icon('coin')+num(g.price)+was})}</div>`;
}

// 页签图标：美甲用现在涂着的那一色的甲片，其余是实物小图
const slotIcon=(s,items)=>{
  if(s.id!=='nail')return icon(s.id==='watch'?'watch':'band');
  const worn=items.find(g=>g.slot==='nail'&&g.equipped);
  return `<span class="vtab-nail">${nailArt(worn?worn.color:'',worn?worn.finish:'')}</span>`;
};

function mirror(d,slot,items,g){
  const tabs=d.slots.map(s=>`<button class="${cx('tap mirror-tab',s.id===slot.id&&'on')}" data-act="slot" data-arg="${s.id}" aria-pressed="${s.id===slot.id}">${slotIcon(s,d.items)}${esc(s.name)}</button>`).join('');
  const rail=items.map(x=>`<button class="${cx('tap mirror-piece',x===g&&'on',x.equipped&&'worn')}" data-act="preview" data-arg="${x.id}" aria-label="${esc(x.name)}${x.equipped?'，已选用':''}" aria-pressed="${x===g}">
    ${gearArt(x)}${x.equipped?icon('check'):''}</button>`).join('');
  const action=g.equipped?`<span class="mirror-worn">${icon('check')}${word(g,1)}</span>`:btn(word(g,0),{act:'equip',arg:g.id});
  return el(`<section class="scr mirror">
    ${backKey}<div class="mirror-tools">${btn('选手',{act:'open',arg:'swimmer',ic:'user',kind:'plain'})}
    ${btn(d.zoom===2?'还原':'放大',{act:'zoom',kind:'plain'})}</div>
    <h2 class="fit-title">更衣室</h2>
    <nav class="mirror-tabs">${tabs}</nav>
    <div class="mirror-footer">
      <div class="mirror-caption"><b>${esc(g.name)}</b><span>${icon('swap')}左右滑动转腕</span></div>
      <div class="mirror-row">
        <div class="mirror-rail scroll" data-key="${slot.id}">${rail}<button class="tap mirror-store" data-act="open" data-arg="shop">${icon('shop')}去商店</button></div>
        <div class="mirror-apply" aria-live="polite">${action}</div>
      </div>
    </div>
  </section>`);
}

export function renderWardrobe(d){
  const locker=d.mode==='locker',w=d.wallet,slots=d.slots;
  const slot=slots.find(s=>s.id===d.slot)||slots[0];
  const inSlot=slot?d.items.filter(g=>g.slot===slot.id&&(!locker||g.owned)):[];
  const g=inSlot.find(x=>x.id===d.selected)||inSlot.find(x=>x.equipped)||inSlot[0];
  if(locker)return mirror(d,slot,inSlot,g);
  const tabs=slots.map(s=>`<button class="${cx('tap vtab',s===slot&&'on')}" data-act="slot" data-arg="${s.id}" aria-pressed="${s===slot}">${slotIcon(s,d.items)}<span>${esc(s.name)}</span>${badge(s.badge)}</button>`).join('');
  const none=inSlot.find(bare);
  const grid=inSlot.map(x=>card(x,x===g,w.coins)).join('');
  const state=g&&(g.equipped?['worn','check',word(g,1)]:g.trying?['worn','',word(g,3)]:['view','eye','预览中']);
  const pin=g=>`<button class="tap gstate gwish" data-act="wish" data-arg="${esc(g.id)}" aria-pressed="${!!g.wished}">${icon('heart')}${g.wished?'取消心愿':'设心愿'}</button>`;
  const detail=g?`<aside class="${cx('gdetail','r'+g.rarity)}">
<button class="tap gstage gstage-${g.slot}" data-act="inspect" data-arg="${g.id}" aria-label="上手看看${esc(g.name)}">
  <span class="gstage-art">${gearHero(g)}</span><span class="g-look">${icon('eye')}上手看看</span></button>
<div class="gd-head"><b class="gd-name">${esc(g.name)}</b>${bare(g)?'':rtag(g.rarity)}${g.price&&!g.owned?pin(g):`<span class="gstate ${state[0]}">${state[1]?icon(state[1]):''}${state[2]}</span>`}</div>
${g.desc?`<p class="gd-desc">${esc(g.desc)}</p>`:''}
<div class="gd-foot">${actions(g,none,d)}</div></aside>`:'<aside class="gdetail gd-empty"><p class="gd-note">这里还是空的</p></aside>';
  const boardNode=el(board({
    cls:'wardrobe',title:'商店',
    tools:wallet(w,d.topup,d.vip),
    body:`<nav class="vtabs">${tabs}</nav><div class="ggrid scroll" data-key="${slot?.id||''}">${grid}</div>${detail}`
  }));
  if(g?.wished)queueMicrotask(()=>{
    if(boardNode.isConnected)boardNode.querySelector('.gcard.on')?.scrollIntoView({block:'nearest'});
  });
  return boardNode;
}

// This preview changes only the on-screen pose. Applying an item uses the
// same purchase, equip or rewarded-trial action as the rest of the shop.
export function renderFitting({item:g,coins,many,zoom}){
  if(!g)return el(`<div class="scr fitting">${backKey}</div>`);
  const trial=g.trying?btn(word(g,3),{kind:'off',disabled:true,ic:'check'}):
    g.trial?btn('试用一场',{act:'tryon',arg:g.id,kind:'plain',ad:'try_on'}):'';
  const take=g.equipped?btn(word(g,1),{disabled:true,kind:'plain',ic:'check'})
    :g.owned?btn(word(g,0),{act:'equip',arg:g.id})
    :g.price&&g.price<=coins?btn('购买',{act:'buy',arg:g.id,sub:icon('coin')+num(g.price)})
    :g.cover?btn(g.cover,{act:'buy',arg:g.id,ad:true,sub:'差 '+icon('coin')+num(g.price-coins)})
    :g.price?btn(g.wished?'取消心愿':'设心愿',{kind:'plain',act:'wish',arg:g.id,ic:'heart',sub:'差 '+icon('coin')+num(g.price-coins)})
    :`<span class="fit-note">${esc(g.source)}</span>`;
  return el(`<div class="scr fitting">
    ${backKey}
    <div class="finder-top">${btn(zoom===1?'放大':'还原',{act:'zoom',kind:'plain'})}${g.cover?`<button class="tap ibtn fit-pin" data-act="wish" data-arg="${esc(g.id)}" aria-label="${g.wished?'取消心愿':'设为心愿'}" aria-pressed="${!!g.wished}">${icon('heart')}</button>`:''}</div>
    <b class="fit-title">${esc(g.name)}</b>
    ${many?`<button class="tap ibtn fit-prev" data-act="change" data-arg="prev" aria-label="上一件">${icon('back')}</button>
      <button class="tap ibtn fit-next" data-act="change" data-arg="next" aria-label="下一件">${icon('next')}</button>`:''}
    <div class="fit-bottom"><span>${icon('swap')}左右滑动 · 转动手腕</span>
      <div>${trial}${take}</div>
    </div></div>`);
}
