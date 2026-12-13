// 主界面（大厅）。屏幕中间和两侧整片留给 3D 泳馆，控件只在顶上一行和底部两行：
//   顶行   身份 · 金币 / 泳券 · 活动（到宿主胶囊左边为止，右上角什么都不放）
//   底部左 当前场馆一行标题 + 场馆照片条；下面一条入口栏（商店 更衣室 任务 签到 成就 排行 设置）
//   底部右 免费宝箱；下面是入水
// 动作：profile / topup(coin|ticket) / open(<系统 id>) / chest / venue(<馆 id>) / join / trial / locked / banner
import {el,esc,num,clock,cx} from '../dom.js';
import {icon,venuePin} from '../icons.js';
import {handArt,chestArt} from '../art.js';
import {pill,bar,badge} from '../parts.js';

// 每个入口：id / 名字 / 线形字形 / 徽章体图标（备选外观用）
const NAV=[['shop','商店','bag','e-shop'],['locker','更衣室','hanger','e-locker'],['tasks','任务','todo','e-tasks'],['checkin','签到','calendar','e-checkin'],['achievements','成就','cup','e-medal'],['rank','排行','podium','e-rank'],['settings','设置','cog','e-gear']];
/** 外观开关。定稿是 photo + line（照片瓦片、线形字形）；备选外观 look-v2 是 pin + badge（圆徽章、徽章体图标），
 *  同时要在界面根节点上加 .look-v2（换色）。预览页用 ?look=v2 一起切。 */
export const lobbyLook={venues:'photo',icons:'line'};
const lockIcon=()=>icon(lobbyLook.icons==='badge'?'e-lock':'padlock');
const nav=(id,label,ic,b)=>`<button class="tap nav nav-${id}" data-act="open" data-arg="${id}"><span class="nav-ic">${icon(ic)}${badge(b)}</span><span class="nav-lb">${label}</span></button>`;

// 免费宝箱：实物图 + 奖励数 + 一枚强调色的「领取」；冷却中只剩倒计时。不写「免费宝箱」四个字，箱子自己会说话
function chestEntry(c){
  if(!c)return '';
  const go=c.state==='wait'?`<span class="chest-time n">${clock(c.seconds)}</span>`
    :`<span class="chest-go">${c.state==='ad'?'<i class="adtag"></i>领取':'免费领'}</span>`;
  return `<button class="tap chest ${c.state}" data-act="chest"><span class="chest-art">${chestArt(2)}</span>
<span class="chest-v n">${icon('coin')}+${c.coins}</span>${go}</button>`;
}

// 场馆，圆徽章（备选外观）：一馆一枚，不带字（馆名只在上面的大标题里出现一次）。未解锁压暗、右下角一把锁；可试游的右下角一个播放标
function venuePinCard(v,on){
  const mark=v.state==='locked'?`<i class="vpin-st">${lockIcon()}</i>`:v.state==='trial'?'<i class="vpin-st"><i class="adtag"></i></i>':'';
  return `<button class="${cx('tap vpin',v.state,on&&'on')}" data-act="venue" data-arg="${v.id}" aria-label="${esc(v.name)}">${venuePin(v.id)}${mark}</button>`;
}
// 场馆，照片瓦片：名字压在左下角（选中的那张不写，上面大标题已经是它）；状态只用一个小角标
function venueCard(v,on){
  const mark=v.state==='locked'?`<i class="vcard-st">${lockIcon()}</i>`:v.state==='trial'?'<i class="vcard-st"><i class="adtag"></i>试游</i>':'';
  return `<button class="${cx('tap vcard',v.state,on&&'on')}" data-act="venue" data-arg="${v.id}" style="background-image:url('${esc(v.thumb)}')">${on?'':`<span class="vcard-name">${esc(v.name)}</span>`}${mark}</button>`;
}

// 入水。四种状态都只有一行主字；只有试游多一行小字交代这个馆什么时候才算解锁
function joinButton(d,v){
  if(v.state==='locked')return `<button class="tap join-btn join-off" data-act="locked" data-arg="${v.id}">${lockIcon()}<b class="join-cond">${esc(v.unlock)}</b></button>`;
  if(v.state==='trial')return `<button class="tap join-btn join-go" data-act="trial" data-arg="${v.id}"><i class="adtag"></i><span class="join-col"><b class="join-main">试游</b><small>${esc(v.unlock)}</small></span></button>`;
  if(!d.vip&&d.wallet.tickets<d.ticketCost)return `<button class="tap join-btn join-go" data-act="topup" data-arg="ticket"><i class="adtag"></i><b class="join-main">领泳券</b></button>`;
  return `<button class="tap join-btn join-go" data-act="join" data-arg="${v.id}"><b class="join-main join-word">入水</b><span class="join-cost n">${d.vip?'会员畅游':`${icon('ticket')}×${d.ticketCost}`}</span></button>`;
}

export function renderLobby(d){
  const v=d.venues.find(x=>x.id===d.selected)||d.venues[0],p=d.player,b=d.badges||{};
  const pins=lobbyLook.venues==='pin',ik=lobbyLook.icons==='badge'?3:2;
  const node=el(`<div class="scr lobby">
<div class="lob-top">
  <button class="tap pcard" data-act="profile">
    <span class="pcard-av">${handArt(p)}</span>
    <span class="pcard-info"><b class="pcard-name">${esc(p.name)}</b>
      <span class="pcard-row"><b class="pcard-lv n">Lv.${p.level}</b>${bar(p.xp,p.xpNext,{kind:'xp'})}</span></span>
  </button>
  ${pill('coin',d.wallet.coins,{act:'topup'})}${d.vip?pill('ticket',0,{text:'畅游'}):pill('ticket',d.wallet.tickets,{act:'topup'})}
  ${d.banner?`<button class="tap lob-banner" data-act="banner"><span>${esc(d.banner.text)}</span><b class="n">${clock(d.banner.seconds)}</b></button>`:''}
</div>
<div class="lob-bottom">
  <div class="vsel">
    <div class="vsel-head"><b class="vsel-name">${esc(v.name)}</b>
      <span class="vsel-meta n">${v.loop?'环道 ':''}${v.length}m</span>${v.best?`<span class="vsel-meta n">最佳 ${num(v.best)}m</span>`:''}</div>
    <div class="${pins?'vsel-strip vsel-pins':'vsel-strip'}">${d.venues.map(x=>(pins?venuePinCard:venueCard)(x,x===v)).join('')}</div>
  </div>
  <div class="lob-side">${chestEntry(d.chest)}</div>
  <nav class="lob-nav">${NAV.map(n=>nav(n[0],n[1],n[ik],b[n[0]])).join('')}</nav>
  <div class="join">${joinButton(d,v)}</div>
</div></div>`);
  // 窄屏下场馆条可横向滑动：挂上页面后、以及横竖屏或窗口尺寸变化后，把选中的馆滚到可见处
  const strip=node.querySelector('.vsel-strip'),on=node.querySelector('.vcard.on,.vpin.on');
  if(strip&&on){
    const center=()=>{strip.scrollLeft=on.offsetLeft-strip.offsetLeft-(strip.clientWidth-on.offsetWidth)/2;};
    if(typeof ResizeObserver==='function')new ResizeObserver(center).observe(strip);else setTimeout(center,0);
  }
  return node;
}
