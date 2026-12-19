import {el,esc,num,compact} from '../dom.js';
import {icon} from '../icons.js';
import {badge,bar,btn,board,gain,scrim} from '../parts.js';
import {faceArt,gearArt} from '../art.js';

function scoreboard(d){
  const link=(id,name,value)=>`<button class="tap shop-score" data-act="rank" data-arg="${id}">
    <span>${name} ${icon('rank')}</span><b class="n">${num(value)}</b></button>`;
  return `<aside class="day-cover" style="${scrim(d.photo,'linear-gradient(0deg,#04131ff5,#06273533 60%,#0216238c)')}">
    <div class="day-balance">${icon('coin')}<b class="n">${compact(d.wallet.coins)}</b>
      <button class="tap day-buddy" data-act="voyages">泳伴 ${d.voyage?badge(true):icon('next')}</button></div>
    ${d.receipt?`<span class="day-receipt" role="status">${esc(d.receipt)}</span>`:''}
    <div class="day-stats">${link('turnover','今日营业额',d.sales)}${link('praise','本周好评',d.likes)}</div>
    <button class="tap day-build" data-act="${d.cash?'collect':'club'}" data-arg="${d.visits?'guests':'build'}">${icon(d.cash?'coffee':'buoy')}
      ${d.cash?'领取营收 +'+num(d.cash):d.visits?'接待泳友 · '+d.visits:'升级设施'} ${icon('next')}</button>
  </aside>`;
}
function giftRail(d){
  const slots=d.gifts.map((g,i)=>{
    const got=i<d.stamps,now=i===d.stamps&&!d.gift;
    return `<div class="opening-piece ${now?'now':''}">
      <span>${got?icon('check')+' 已领':'第 '+(i+1)+' 天'}</span>
      <div>${gearArt(g)}</div><b>${esc(g.name)}</b></div>`;
  }).join('');
  const reward=d.opening;
  const title=reward?(reward.refund?'已有同款，折合':reward.item?d.gifts[d.stamps].name:'营业回礼')+' +'+num(reward.coins)+' 金币':
    d.gift?d.stamps>=d.gifts.length?'今日已领 · 明天再来':'明日开业礼 · '+d.gifts[d.stamps].name:
    d.available?'接一笔订单即可领取':'再游 '+num(d.until)+' 米，接首单领礼物';
  const claim=(kind,r,ad)=>`<div class="day-claim">
    ${btn('领取',{act:'prize',arg:kind,kind:ad?'plain':'main',size:'sm'})}
    ${ad?btn('视频加赠',{act:'extra',arg:kind,size:'sm',ad:kind===d.openingToken?'opening_gift':'service_goal',sub:gain('coin',r.bonus,'+')}):''}
  </div>`;
  const t=d.target;
  const rewardRow=t?`<div class="day-reward">
    <div class="day-reward-copy"><b>${t.ready?'订单满 '+num(t.goal)+' 人':'订单人数 '+num(d.served)+' / '+num(t.goal)} ${gain('coin',t.coins,'+')}</b>${bar(d.served,t.goal,{kind:'acc'})}</div>
    ${t.ready?claim(d.goalToken,t,d.match):btn(d.available?'去接单':'查看订单',{kind:'plain',size:'sm',act:'tab',arg:'orders'})}
  </div>`:`<div class="day-reward"><b>今日接待奖励已领完</b>${btn('继续经营',{act:'tab',arg:'orders',kind:'plain',size:'sm'})}</div>`;
  return `<div class="day-awards">
    <div class="day-intro"><b>${d.stamps>=4?'营业回礼':'开业四日礼'}</b><small>每天开张领一份，漏一天也保留进度</small></div>
    <div class="opening-track">${slots}</div>
    <div class="day-reward"><b>${esc(title)}</b>
      ${reward?claim(d.openingToken,reward,d.extra):d.gift?icon('check'):d.available?btn('去接单',{act:'tab',arg:'orders',size:'sm'}):btn('游 50 米',{act:'swim',arg:'sprint',sub:'免券',size:'sm'})}
    </div>${rewardRow}
  </div>`;
}
function showcase(d){
  const g=d.focus;
  if(!g)return `<div class="day-orders"><b>今日橱窗已集齐</b>${btn('去商店看看',{act:'shop'})}</div>`;
  const pieces=d.rack.map(x=>`<button class="tap day-option window-slot ${x.id===g.id?'selected':''}" data-act="focus" data-arg="${esc(x.id)}" aria-pressed="${g.id===x.id}">
    <div>${gearArt(x)}</div><b>${x.wished?icon('heart'):''}${esc(x.name)}</b>
    <span class="day-pay">${gain('coin',x.price)}</span></button>`).join('');
  const gap=g.price-d.wallet.coins;
  const next=gap<=0?btn('去商店购买',{act:'shop',arg:g.id,wide:true}):
    g.cover?btn(g.cover,{act:'buy',arg:g.id,ad:true,wide:true}):
    !g.wished?btn(d.wish?'更换心愿':'设为心愿',{act:'wish',arg:g.id,ic:'heart',wide:true}):
    d.fund?btn('视频补贴',{ad:'wish_fund',act:'fund',arg:d.fund.token,wide:true,sub:gain('coin',d.fund.amount,'+')}):
    d.available?btn('去接单',{act:'tab',arg:'orders',wide:true}):btn('游 50 米',{act:'swim',arg:'sprint',sub:'免券',wide:true});
  return `<div class="day-orders">
    <div class="day-intro"><b>心愿橱窗</b><small>${g.trying?'已试用，下次入水生效':'每天换款，心愿一直保留'}</small></div>
    <div class="day-options">${pieces}</div>
    <div class="day-window"><b>${gap>0?'还差 '+num(gap)+' 金币':'已攒够金币'}</b>${bar(d.wallet.coins,g.price,{kind:'acc'})}
      ${g.cover?`<button class="tap" data-act="wish" data-arg="${esc(g.id)}">${icon('heart')}${g.wished?'取消心愿':d.wish?'更换心愿':'设为心愿'}</button>`:''}
      <button class="tap" data-act="shop" data-arg="${esc(g.id)}">去商店 ${icon('next')}</button>
    </div>
    <div class="day-orders-cta">
      ${g.trial?btn('视频试用一场',{ad:'try_on',act:'tryon',arg:g.id,wide:true,kind:'plain'}):''}
      ${next}
    </div>
  </div>`;
}
function orders(d){
  const row=d.choice;
  const token=d.orderToken;
  const option=o=>`<button class="tap day-option${row.id===o.id?' selected':''}" data-act="select" data-arg="${o.id}" aria-pressed="${row.id===o.id}">
    <span class="day-party">${o.size} 位${o.hot?'<em>热卖</em>':''}</span>
    <div class="guest-av">${faceArt(o.face)}</div><b>${esc(o.name)}</b>
    <span class="day-pay">${gain('coin',o.coins,'+')}<span>${icon('heart')}+${o.likes}</span></span>
  </button>`;
  const actions=row.need?`<span>再游 ${num(row.need)} 米可接单</span>${btn(row.need>50?'游 100 米':'游 50 米',{act:'swim',arg:row.need>50?'lake':'sprint',sub:'免券'})}`:
    `${btn('直接接待',{act:'serve',arg:token,wide:true,sub:gain('coin',row.coins,'+')})}
      ${d.sponsor?btn('看视频接待',{act:'sponsor',arg:token,kind:'plain',wide:true,ad:'booking_sponsor',sub:gain('coin',row.coins+row.bonus,'+')}):''}`;
  const opening=d.gifts[d.stamps];
  return `<div class="day-orders">
    <div class="day-intro"><b>待接待 ${num(d.available)} 位</b><small>每游 ${d.unit} 米，新增 1 位客人</small></div>
    <div class="day-options">${d.orders.map(option).join('')}</div>
    <div class="day-orders-cta">${actions}</div>
    ${d.rival?`<button class="tap day-next" data-act="rank" data-arg="${d.board}">${icon('rank')}${esc(d.rival)}${icon('next')}</button>`:
    `<button class="tap day-next" data-act="tab" data-arg="gifts">
      ${icon('gift')}${d.ready||d.target?.ready?'有营业礼可领':opening?(d.gift?'明天开业领':'今天开张领')+esc(opening.name):'今日接待奖励'}
      ${icon('next')}</button>`}
  </div>`;
}
export function renderBusiness(d){
  const tabs=[['orders','接单',d.available>0],['gifts','营业礼',d.ready||d.target?.ready],['wish','心愿',d.wish?.need===0]];
  const ads=d.sponsor||d.extra||d.match||d.fund||d.focus?.trial;
  const foot=d.voyage?`<button class="tap" data-act="voyages">${icon('drop')} 今日免券巡游 ${icon('next')}</button>`:
    ads&&!d.wallet.vip?`<span>支持 ${d.wallet.vipAds} / ${d.wallet.vipNeed} 次领 200 金币与 3 泳券 · 加赠不计榜</span>`:
    `<span>每日零点更新客流和营业额</span>`;
  const tools=`<span class="htabs">${tabs.map(([id,label,due])=>`<button class="tap htab${d.tab===id?' on':''}" data-act="tab" data-arg="${id}">${label}${badge(!!due)}</button>`).join('')}</span>`;
  const body=`<div class="day-wrap">${scoreboard(d)}
    <div class="day-content scroll" data-key="${esc(d.tab||'orders')}">${d.tab==='gifts'?giftRail(d):d.tab==='wish'?showcase(d):orders(d)}</div>
    <div class="day-foot">
      <button class="tap" data-act="quiet" aria-pressed="${d.quiet}"><i>${d.quiet?icon('check'):''}</i>不再自动弹出</button>
      ${foot}
    </div>
  </div>`;
  return el(board({title:'泳社营业台',cls:'business',tools,body}));
}

export function renderVoyages(d){
  function action(r){
    if(r.held)return btn('继续巡游',{act:'sail',arg:r.token,sub:'免券',wide:true});
    if(r.used)return btn('今日已游',{disabled:true,ic:'check',wide:true});
    if(!r.inDays)return r.need?
      btn('去接单',{act:'desk',sub:'还差 '+num(r.need)+' 人',wide:true}):
      btn('免券巡游',{act:'sail',arg:r.token,wide:true});
    if(r.sponsored)return btn('看视频巡游',{act:'sponsor',arg:r.token,ad:'voyage',kind:'plain',wide:true});
    return btn(r.inDays===1?'明日轮换':'后天轮换',{disabled:true,wide:true});
  }
  const cards=d.routes.map(r=>`<div class="trip-card" style="${scrim(r.photo,'linear-gradient(180deg,#03192066,#07384e91 52%,#041723f2 83%)')}">
    <div class="trip-date">${r.held?'已留位':r.used?'已巡游':r.inDays===0?'今天免券':r.inDays===1?'明天免券':'后天免券'}
      ${r.stamped?`<span>${icon('check')} 已留印</span>`:''}</div>
    <i class="guide guide-${r.fish}"></i>
    <div class="trip-name"><b>${esc(r.name)}</b><span>${esc(r.place)}</span></div>
    <div class="trip-action">${action(r)}</div>
  </div>`).join('');
  const earned=d.stamps===d.total;
  const controls=earned?btn(d.gold?'切回独游':'带上锦鲤',{act:'gold',kind:d.gold?'plain':'main'}):
    `<b class="trip-stamps n">${d.stamps} / ${d.total}</b>`;
  return el(board({title:'泳伴巡游',cls:'voyages',body:`
    <div class="trip-wrap"><div class="trip-cards">${cards}</div>
      <div class="trip-foot"><i class="guide guide-4"></i><div>
        <b>${earned?'流金锦鲤 · 永久泳伴':'集齐三枚印记，解锁流金锦鲤'}</b>
        <span>${earned?(d.gold?'自由游时陪你一起出发':'可在自由游中选择，泳赛不出场'):'每站一次游满 '+d.meters+' 米留印，没游够可以再来'}</span>
      </div>${controls}</div>
    </div>`}));
}
