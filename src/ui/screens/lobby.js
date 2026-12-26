// 主界面（大厅）。屏幕中间和两侧整片留给 3D 泳馆，上方显示物资、奖励和当周主赛：
//   顶行   身份 · 金币 / 泳券 · 活动（到宿主胶囊左边为止，右上角什么都不放）
//   底部左 当前场馆与泳姿、场馆照片条，下方为八个入口
//   底部右 里程加倍、免费宝箱（上下两行）；下面是入水
// 动作：profile（换头像）/ topup(coin|ticket) / open(<系统 id>) / chest / boost / venue(<馆 id>) / join / trial / locked / banner
// 没有数据就整块不出的东西（版面在它们缺席时照样成立）：
//   player.name 昵称（宿主账号的，可能没有：没有昵称不占位）、player.photo 账号头像地址（没有或加载失败时显示 player.face 预设头像）；banner 活动横幅；chest 免费宝箱；boost 入水前的里程加倍（state 为 'ad' 看广告拿、'ready' 已备好）；entries.rank 不为真时没有排行入口；
//   topup.coin / topup.ticket 不为真时金币 / 泳券旁没有「+」，也点不动。
// 宝箱倒计时每秒在变：用 updateLobby(node, d) 就地改，不重建大厅。
import {el,esc,num,clock,cx,setText} from '../dom.js';
import {icon} from '../icons.js';
import {faceArt,chestArt,photoOk,bindPhoto} from '../art.js';
import {pill,bar,badge,placeText} from '../parts.js';

const NAV=[['shop','商店'],['locker','更衣室'],['tasks','任务'],['checkin','签到'],['achievements','成就'],['rank','排行'],['club','泳社'],['settings','设置']];
let stripObserver=null;
const nav=(id,label,ic,b)=>`<button class="tap nav nav-${id}" data-act="open" data-arg="${id}"><span class="nav-ic">${icon(ic)}${badge(b)}</span><span class="nav-lb">${label}</span></button>`;

// 免费宝箱：实物图 + 奖励数 + 一枚强调色的「领取」；冷却中只剩倒计时。不写「免费宝箱」四个字，箱子自己会说话
function chestEntry(c){
  if(!c)return '';
  const go=c.state==='wait'?`<span class="chest-time n">${clock(c.seconds)}</span>`
    :`<span class="chest-go">${c.state==='ad'?'<i class="adtag"></i>视频领':'免费领'}</span>`;
  return `<button class="tap chest ${c.state}" aria-label="${c.state==='ad'?'看视频领取金币':'宝箱'}" data-act="chest" ${c.state==='ad'?'data-placement="free_chest"':''}><span class="chest-art">${chestArt(2)}</span>
<span class="chest-v n">${icon('coin')}+${c.coins}</span>${go}</button>`;
}

// 入水前的里程加倍：一行裸字加一枚强调色的小签；已经拿到手时只剩一行强调色的字，不再有按钮的样子
function boostEntry(b){
  if(!b)return '';
  return b.state==='ready'
    ?`<button class="tap boost ready" data-act="boost"><span class="boost-v n">${icon('coin')}×${b.mult}</span><span class="boost-on">${icon('check')}剩 ${num(b.meters)} m</span></button>`
    :`<button class="tap boost ad" data-act="boost" data-placement="swim_boost" aria-label="看视频，接下来 ${num(b.meters)} 米里程金币双倍"><span class="boost-v n">${icon('coin')}×${b.mult}</span><span class="chest-go"><i class="adtag"></i>${num(b.meters)} m</span></button>`;
}

// 场馆照片瓦片：名字压在左下角；状态只用一个小角标
function venueCard(v,on){
  const mark=v.state==='locked'?`<i class="vcard-st">${icon('lock')}</i>`:v.state==='trial'?'<i class="vcard-st"><i class="adtag"></i></i>':'';
  return `<button class="${cx('tap vcard',v.state,on&&'on')}" data-act="venue" data-arg="${v.id}" aria-label="${esc(v.name)}${v.state==='trial'?'，可看视频试游':v.state==='locked'?'，未解锁':''}" style="background-image:var(--photo-${v.id},none),url('${esc(v.thumb)}')"><span class="vcard-name">${esc(v.name)}</span>${mark}</button>`;
}

// 入水。四种状态都只有一行主字；只有试游多一行小字交代这个馆什么时候才算解锁
function joinButton(d,v,t){
  if(v.state==='locked')return `<button class="tap join-btn join-off" data-act="locked" data-arg="${v.id}">${icon('lock')}<b class="join-cond">${esc(v.unlock)}</b></button>`;
  if(v.state==='trial')return `<button class="tap join-btn join-go" data-act="trial" data-placement="venue_trial" data-arg="${v.id}"><i class="adtag"></i><span class="join-col"><b class="join-main">视频试游</b><small>${esc(v.unlock)}</small></span></button>`;
  if(v.voyage)return `<button class="tap join-btn join-go" data-act="join" data-arg="${v.id}"><b class="join-main">泳伴巡游</b><span class="join-cost">免券</span></button>`;
  if(!d.freeEntry&&d.wallet.tickets<d.ticketCost)return `<button class="tap join-btn join-go" data-act="topup" data-arg="ticket">${icon('ticket')}<span class="join-col"><b class="join-main">领泳券</b><small>${t.ticket?'完赛 +1 · 视频 +3':'免券参赛，完赛 +1'}</small></span></button>`;
  const style=d.breast?'蛙泳':'自由泳';
  const hint=d.business?.remaining?'再游 '+num(d.business.remaining)+' 米迎客':d.learn?'入水跟练':'';
  const label=hint?`<span class="join-col"><b class="join-main">${style}</b><small>${hint}</small></span>`:`<b class="join-main join-word">${style}</b>`;
  return `<button class="tap join-btn join-go" data-act="join" data-arg="${v.id}">${label}<span class="join-cost n">${v.free?'试游':d.freeEntry?'畅游':`${icon('ticket')}×${d.ticketCost}`}</span></button>`;
}

// Single gift: show what the player will receive. Multiple sources get
// distinct icons, with every overflow item still accessible in one press.
function giftSlots(d){
  if(!d)return '';
  const slots=d.slots||[];
  if(!slots.length){
    const goal=d.goal;
    return `<button class="tap next-gift" data-act="rewards">${icon('gift')}${goal?'再游 '+goal.left+' 米<b>'+icon('coin')+'+'+goal.coins+'</b>':'今日泳程'}</button>`;
  }
  const multiple=slots.length>1;
  const pieces=slots.slice(0,3).map((g,i)=>{
    const amount=g.coins?'+'+num(g.coins)+' 金币':g.count+' 份可领';
    return `<button class="tap gift-slot" data-act="rewards" data-arg="${g.id}" aria-label="${esc(g.label+' '+amount)}">
      <span class="art gift-art rocking" style="--delay:${i*.28}s">${icon(g.icon)}</span>
      <b>${esc(g.label)}${multiple?'':'<small>'+amount+'</small>'}</b>${badge(g.count>1?g.count:true)}</button>`;
  }).join('');
  const all=multiple?`<button class="tap gift-slot gift-all" data-act="rewards"><b class="n">${d.count}</b>全部</button>`:'';
  return `<div class="gifts ${multiple?'many':'one'}">${pieces}${all}</div>`;
}
function feature(c){
  if(!c)return '';
  const r=c.rank;
  return `<div class="featured">
    <button class="tap feature-go" data-act="open" data-arg="events">
      <span>${esc(c.name)} · ${c.won?'本周已完赛':'本周主赛'}</span>
      <b>${esc(c.title)} ${icon('next')}</b>
    </button>
    <button class="tap feature-rank" data-act="standings" data-arg="${c.event}">
      <b>${icon('rank')}<span>${r?.state==='local'?'排行榜':'全服榜'}</span></b>
      <span class="n">${esc(placeText(r))}</span>
    </button>
  </div>`;
}

export function renderLobby(d){
  const v=d.venues.find(x=>x.id===d.selected)||d.venues[0],p=d.player,b=d.badges||{},t=d.topup||{},e=d.entries||{};
  const node=el(`<div class="scr lobby">
<div class="lob-top${d.banner?' has-mail':''}">
  <button class="tap pcard" data-act="profile">
    <span class="pcard-av">${faceArt(p.face)}${photoOk(p.photo)?'<img class="pcard-img" alt="" referrerpolicy="no-referrer" draggable="false">':''}</span>
    <span class="pcard-info">${p.name?'<b class="pcard-name"></b>':''}
      <span class="pcard-row"><b class="pcard-lv n">Lv.${p.level}</b>${bar(p.xp,p.xpNext,{kind:'xp'})}</span></span>
  </button>
  ${pill('coin',d.wallet.coins,{act:t.coin?'topup':''})}${d.freeEntry?pill('ticket',0,{text:'畅游'}):pill('ticket',d.wallet.tickets,{act:t.ticket?'topup':''})}
  ${d.business?`<button class="tap lob-day" data-act="business"${d.business.welcome?' aria-label="营业台，接待 '+num(d.business.waiting)+' 位客人"':''}>${icon('shop')}<b>${d.business.welcome?'去接待':'营业台'}</b>${badge(d.business.ready||d.business.waiting)}</button>`:''}
  ${d.banner?`<button class="tap lob-banner" data-act="banner" data-arg="${esc(d.banner.mail)}" aria-label="${esc(d.banner.text)}">${icon('letter')}${badge(true)}</button>`:''}
  ${d.feature?`<button class="tap lob-calendar" data-act="calendar">${icon('calendar')}赛程${icon('next')}</button>`:''}
</div>
<div class="lob-highlights">${giftSlots(d.rewards)}${d.escort?`<button class="tap gift-slot escort" data-act="training" data-arg="escort" aria-label="陪小满游 25 米">${faceArt('beam')}陪小满</button>`:''}${feature(d.feature)}</div>
<div class="lob-bottom">
  <div class="lob-options"><div class="vsel">
    <div class="vsel-head"><b class="vsel-name">${esc(v.name)}</b>
      <span class="vsel-meta n">${v.loop?'环道 ':''}${v.length} m</span>${v.best?`<span class="vsel-meta n">最佳 ${num(v.best)} m</span>`:''}
      ${v.id==='sunset'?'<button class="tap stroke-choice" data-act="training" data-arg="dive">跳台训练</button>':''}
      <button class="tap stroke-choice" data-act="style">${icon('swap')}${d.breast?'换自由泳':'换蛙泳'}</button></div>
    <div class="vsel-strip">${d.venues.map(x=>venueCard(x,x===v)).join('')}</div>
  </div>
  <div class="lob-side">${d.topup?.coin?'<span class="lob-wait">视频奖励</span>':''}
    ${d.tickets?`<button class="tap boost" data-act="tickets" data-placement="tickets"><span class="boost-v n">${icon('ticket')}+${d.tickets}</span><span class="chest-go"><i class="adtag"></i>视频领券</span></button>`:''}
    ${boostEntry(d.boost)}${chestEntry(d.chest)}</div></div>
  <nav class="lob-nav">${NAV.filter(([id])=>id==='club'?e.club:id!=='rank'||e.rank).map(([id,label])=>nav(id,label,id==='club'?'buoy':id,b[id])).join('')}${d.archive?`<button class="tap nav nav-save" data-act="archive" aria-label="选择云存档"><span class="nav-ic">${icon('refresh')}</span><span class="nav-lb">选择云存档</span></button>`:''}</nav>
  <div class="join"><button class="tap race-link" data-act="open" data-arg="events">${icon('dist')}泳赛</button>${joinButton(d,v,t)}</div>
</div></div>`);
  // 昵称和头像地址来自宿主账号，不可信：昵称走 textContent，地址走属性，都不拼进 HTML。
  // 账号头像是跨域图，只当 <img> 显示；取不到就摘掉，露出底下的预设头像。
  const name=node.querySelector('.pcard-name');
  if(name)name.textContent=p.name;
  bindPhoto(node.querySelector('.pcard-img'),p.photo);
  // 窄屏下场馆条可横向滑动：挂上页面后、以及横竖屏或窗口尺寸变化后，把选中的馆滚到可见处
  stripObserver?.disconnect();stripObserver=null;
  const strip=node.querySelector('.vsel-strip'),on=node.querySelector('.vcard.on');
  if(strip&&on){
    const center=()=>{strip.scrollLeft=on.offsetLeft-strip.offsetLeft-(strip.clientWidth-on.offsetWidth)/2;};
    if(typeof ResizeObserver==='function'){
      const ro=new ResizeObserver(()=>{
        if(!strip.isConnected){ro.disconnect();if(stripObserver===ro)stripObserver=null;return;}
        center();
      });
      stripObserver=ro;
      ro.observe(strip);
      node._cleanup=()=>{ro.disconnect();if(stripObserver===ro)stripObserver=null;};
    }else setTimeout(center,0);
  }
  return node;
}

// Keep an in-progress tap or a scrolled venue strip when a late rank arrives.
export function updatePlacing(node,r){
  const button=node.querySelector('.feature-rank');
  if(!button)return;
  setText(button.querySelector('b span'),r.state==='local'?'排行榜':'全服榜');
  setText(button.querySelector('.n'),placeText(r));
}

/** 就地更新宝箱倒计时。 */
export function updateLobby(node,d){
  const t=node&&node.querySelector('.chest-time');
  if(!t||!d.chest||d.chest.state!=='wait')return false;
  setText(t,clock(d.chest.seconds));
  return true;
}
