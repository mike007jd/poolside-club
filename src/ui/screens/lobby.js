// 主界面（大厅）。屏幕中间和两侧整片留给 3D 泳馆，控件只在顶上一行和底部两行：
//   顶行   身份 · 金币 / 泳券 · 活动（到宿主胶囊左边为止，右上角什么都不放）
//   底部左 当前场馆一行标题 + 场馆照片条；下面一条入口栏（商店 更衣室 任务 签到 成就 排行 设置）
//   底部右 免费宝箱；下面是入水
// 动作：profile / topup(coin|ticket) / open(<系统 id>) / chest / venue(<馆 id>) / join / trial / locked / banner
import {el,esc,num,clock,cx} from '../dom.js';
import {icon} from '../icons.js';
import {handArt,chestArt} from '../art.js';
import {pill,bar,badge} from '../parts.js';

const NAV=[['shop','商店','bag'],['locker','更衣室','hanger'],['tasks','任务','todo'],['checkin','签到','calendar'],['achievements','成就','cup'],['rank','排行','podium'],['settings','设置','cog']];
const nav=(id,label,ic,b)=>`<button class="tap nav nav-${id}" data-act="open" data-arg="${id}"><span class="nav-ic">${icon(ic)}${badge(b)}</span><span class="nav-lb">${label}</span></button>`;

// 免费宝箱：能领的时候右边是一枚强调色的「领取」，冷却中只剩倒计时
function chestEntry(c){
  if(!c)return '';
  const go=c.state==='wait'?`<span class="chest-time n">${clock(c.seconds)}</span>`
    :`<span class="chest-go">${c.state==='ad'?'<i class="adtag"></i>领取':'免费领'}</span>`;
  return `<button class="tap chest ${c.state}" data-act="chest"><span class="chest-art">${chestArt(2)}</span>
<span class="chest-info"><span class="chest-k">免费宝箱</span><span class="chest-v n">${icon('coin')}+${c.coins}</span></span>${go}</button>`;
}

// 场馆：一张不加框的照片，名字压在左下角；状态只用一个小角标
function venueCard(v,on){
  const mark=v.state==='locked'?`<i class="vcard-st">${icon('padlock')}</i>`:v.state==='trial'?'<i class="vcard-st"><i class="adtag"></i>试游</i>':'';
  return `<button class="${cx('tap vcard',v.state,on&&'on')}" data-act="venue" data-arg="${v.id}" style="background-image:url('${esc(v.thumb)}')"><span class="vcard-name">${esc(v.name)}</span>${mark}</button>`;
}

function joinButton(d,v){
  const two=(main,small)=>`<span class="join-col"><b class="join-main">${main}</b><small>${esc(small)}</small></span>`;
  if(v.state==='locked')return `<button class="tap join-btn join-off" data-act="locked" data-arg="${v.id}">${icon('padlock')}${two('未解锁',v.unlock)}</button>`;
  if(v.state==='trial')return `<button class="tap join-btn join-go" data-act="trial" data-arg="${v.id}"><i class="adtag"></i>${two('试游',v.unlock)}</button>`;
  if(!d.vip&&d.wallet.tickets<d.ticketCost)return `<button class="tap join-btn join-go" data-act="topup" data-arg="ticket"><i class="adtag"></i>${two('领泳券','泳券用完了')}</button>`;
  return `<button class="tap join-btn join-go" data-act="join" data-arg="${v.id}"><b class="join-main join-word">入水</b><span class="join-cost n">${d.vip?'会员畅游':`${icon('ticket')}×${d.ticketCost}`}</span></button>`;
}

export function renderLobby(d){
  const v=d.venues.find(x=>x.id===d.selected)||d.venues[0],p=d.player,b=d.badges||{};
  const idx=d.venues.indexOf(v)+1,two=n=>String(n).padStart(2,'0');
  const node=el(`<div class="scr lobby">
<div class="lob-top">
  <button class="tap pcard" data-act="profile">
    <span class="pcard-av">${handArt(p)}</span>
    <span class="pcard-info"><b class="pcard-name">${esc(p.name)}</b>
      <span class="pcard-row"><b class="pcard-lv n">Lv.${p.level}</b>${bar(p.xp,p.xpNext,{kind:'xp'})}<span class="pcard-xp n">${p.xp}/${p.xpNext}</span></span></span>
  </button>
  ${pill('coin',d.wallet.coins,{act:'topup'})}${d.vip?pill('ticket',0,{text:'畅游'}):pill('ticket',d.wallet.tickets,{act:'topup'})}
  ${d.banner?`<button class="tap lob-banner" data-act="banner"><i class="lob-banner-k">限时</i><span>${esc(d.banner.text)}</span><b class="n">${clock(d.banner.seconds)}</b></button>`:''}
</div>
<div class="lob-bottom">
  <div class="vsel">
    <div class="vsel-head"><b class="vsel-name">${esc(v.name)}</b>
      <span class="vsel-meta n"><b>${two(idx)}</b>/${two(d.venues.length)}</span><span class="vsel-meta n">${v.loop?'环道 ':''}${v.length}m</span>${v.best?`<span class="vsel-meta n">最佳 ${num(v.best)}m</span>`:''}
      <span class="vsel-hint">${esc(v.state==='locked'?v.unlock:v.hint)}</span></div>
    <div class="vsel-strip">${d.venues.map(x=>venueCard(x,x===v)).join('')}</div>
  </div>
  <div class="lob-side">${chestEntry(d.chest)}</div>
  <nav class="lob-nav">${NAV.map(([id,label,ic])=>nav(id,label,ic,b[id])).join('')}</nav>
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
