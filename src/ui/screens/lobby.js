// 主界面（大厅）。四周一圈控件，中间整块留给 3D 泳馆。
// 右上角留给宿主的菜单胶囊：钱包跟在玩家卡后面，设置进左侧入口栏，右侧入口栏从胶囊下方开始。
// 动作：profile / topup(coin|ticket) / open(<系统 id>) / chest / venue(<馆 id>) / join / trial / banner
import {el,esc,num,clock,cx} from '../dom.js';
import {icon} from '../icons.js';
import {handArt,chestArt} from '../art.js';
import {pill,bar,badge} from '../parts.js';

const entry=(id,label,ic,b,flagKind)=>`<button class="tap entry entry-${id}" data-act="open" data-arg="${id}"><span class="entry-ic">${icon(ic)}</span><span class="entry-lb ol">${label}</span>${badge(b,flagKind)}</button>`;

function chestEntry(c){
  if(!c)return '';
  const tag=c.state==='ready'?'<i class="flag flag-mint">免费</i>':c.state==='ad'?'<i class="flag flag-grape"><i class="adtag"></i> 领取</i>':'';
  const label=c.state==='wait'?`<span class="entry-lb entry-timer n ol">${clock(c.seconds)}</span>`:`<span class="entry-lb ol">${icon('coin')}+${c.coins}</span>`;
  return `<button class="tap entry entry-chest ${c.state}" data-act="chest"><span class="entry-ic">${c.state!=='wait'?'<i class="rays"></i>':''}${chestArt(2)}</span>${label}${tag}</button>`;
}

function venueCard(v,on){
  const meta=v.state==='locked'?`${icon('lock')}未解锁`
    :v.state==='trial'?`<i class="adtag"></i>试游`
    :v.best?`${icon('trophy')}${num(v.best)}m`:'未挑战';
  return `<button class="${cx('tap vcard',v.state,on&&'on')}" data-act="venue" data-arg="${v.id}">
<span class="vcard-img" style="background-image:url('${esc(v.thumb)}')">${v.state==='locked'?`<i class="vcard-lock">${icon('lock')}</i>`:''}<i class="vcard-gloss"></i></span>
<span class="vcard-name">${esc(v.name)}</span><span class="vcard-meta n">${meta}</span></button>`;
}

function joinButton(d,v){
  if(v.state==='locked')return `<button class="tap btn btn-lg btn-off join-btn" data-act="locked" data-arg="${v.id}">${icon('lock')}<span class="join-col"><span>未解锁</span><small>${esc(v.unlock)}</small></span></button>`;
  if(v.state==='trial')return `<button class="tap btn btn-lg btn-grape join-btn" data-act="trial" data-arg="${v.id}"><span class="join-col"><span><i class="adtag"></i> 试游</span><small>${esc(v.unlock)}</small></span></button>`;
  if(!d.vip&&d.wallet.tickets<d.ticketCost)return `<button class="tap btn btn-lg btn-grape join-btn" data-act="topup" data-arg="ticket"><span class="join-col"><span><i class="adtag"></i> 领泳券</span><small>泳券用完了</small></span></button>`;
  return `<button class="tap btn btn-lg join-btn join-go" data-act="join" data-arg="${v.id}"><i class="join-sheen"></i>${icon('goggles','join-ic')}<span class="join-col"><span class="join-main">入水</span><small>${d.vip?'会员畅游':`${icon('ticket')}×${d.ticketCost}`}</small></span></button>`;
}

export function renderLobby(d){
  const v=d.venues.find(x=>x.id===d.selected)||d.venues[0],p=d.player,b=d.badges||{};
  const idx=d.venues.indexOf(v)+1;
  const node=el(`<div class="scr lobby">
<div class="lob-top">
  <button class="tap pcard" data-act="profile">
    <span class="pcard-av">${handArt(p)}</span><b class="pcard-lv n">${p.level}</b>
    <span class="pcard-info"><b class="pcard-name ol">${esc(p.name)}</b>
      <span class="pcard-row">${bar(p.xp,p.xpNext,{kind:'xp'})}<span class="pcard-xp n ol">${p.xp}/${p.xpNext}</span></span></span>
  </button>
  <div class="lob-wallet">${pill('coin',d.wallet.coins,{act:'topup'})}${d.vip?pill('ticket',0,{text:'畅游'}):pill('ticket',d.wallet.tickets,{act:'topup'})}</div>
  ${d.banner?`<button class="tap lob-banner" data-act="banner">${icon('xp')}<span>${esc(d.banner.text)}</span><b class="n">${clock(d.banner.seconds)}</b></button>`:''}
</div>
<nav class="lob-rail lob-left">${entry('checkin','签到','checkin',b.checkin)}${entry('tasks','任务','tasks',b.tasks)}${entry('settings','设置','gear',b.settings)}</nav>
<nav class="lob-rail lob-right">${entry('achievements','成就','trophy',b.achievements)}${entry('rank','排行','rank',b.rank)}${chestEntry(d.chest)}</nav>
<div class="lob-bottom">
  <nav class="dock">
    <button class="tap dockbtn dock-shop" data-act="open" data-arg="shop">${icon('shop')}<span class="ol">商店</span>${badge(b.shop)}</button>
    <button class="tap dockbtn dock-locker" data-act="open" data-arg="locker">${icon('locker')}<span class="ol">更衣室</span>${badge(b.locker)}</button>
  </nav>
  <div class="vsel">
    <div class="vsel-title"><b class="vsel-no n">${String(idx).padStart(2,'0')}</b><b class="vsel-name ol">${esc(v.name)}</b>
      <span class="chip n">${v.loop?'环道 ':''}${v.length}m</span>${v.best?`<span class="chip chip-rec n">${icon('trophy')}${num(v.best)}m</span>`:''}</div>
    <div class="vsel-hint ol">${esc(v.state==='locked'?v.unlock:v.hint)}</div>
    <div class="vsel-strip">${d.venues.map(x=>venueCard(x,x===v)).join('')}</div>
  </div>
  <div class="join">${joinButton(d,v)}</div>
</div></div>`);
  // 窄屏下场馆条可横向滑动：挂上页面后、以及横竖屏或窗口尺寸变化后，把选中的馆滚到可见处
  const strip=node.querySelector('.vsel-strip'),on=node.querySelector('.vcard.on');
  if(strip&&on){
    const center=()=>{strip.scrollLeft=on.offsetLeft-strip.offsetLeft-(strip.clientWidth-on.offsetWidth)/2;};
    if(typeof ResizeObserver==='function')new ResizeObserver(center).observe(strip);else setTimeout(center,0);
  }
  return node;
}
