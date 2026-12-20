// 弹出层：领奖演出（普通 / 腕饰与美甲 / 升级 / 新场馆 / VIP）、确认框、金币泳券领取、等待；另有竖屏提示、加载中、载入失败三个整屏状态。
// 领奖动作：ok / double（看广告双倍，d.canDouble 为真才有；d.doubleText 换按钮上的字，比如只翻金币时写「金币双倍」）/ equip(<物品 id>)
// 确认动作：d.act（确认）/ cancel
// 领取动作：offer(<offer id>) / cancel
import {el,esc,num,pct,cx,runCounts,setText} from '../dom.js';
import {icon} from '../icons.js';
import {faceArt,gearArt,gearHero} from '../art.js';
import {btn,rewardArt,rtag,gain,count,scrim} from '../parts.js';

/**
 * 领奖演出。整屏压暗，正中只有三样：一行标题、奖励本身（实物图 + 跳上去的数）、按钮。
 * 获得感靠三件事：一道从中间横向铺开的亮带托着奖励、奖励一个接一个落下来、数字从 0 跳到终值。没有放射光、彩纸和铭牌。
 * kind: 'reward' 普通获得 | 'gear' 获得腕饰或美甲 {gear} | 'levelup' 升级 {level,unlocks} | 'unlock' 新场馆 {venue:{name,thumb}} | 'vip' {text}
 * 界面打开期间不要整块重画，入场动画会重播。
 */
export function renderReward(d){
  const total=d.totals;
  const items=(d.rewards||[]).map((r,i)=>{
    const detail=!total?'':r.kind==='coin'?'余额 '+num(total.coin):r.kind==='ticket'?'现有 '+num(total.ticket)+' 张':
      r.kind==='xp'?(total.remain?'还差 '+num(total.remain)+' 升 Lv.'+(total.level+1):'已满级'):r.kind==='bolt'?'活跃度':'';
    const value=r.amount?d.canDouble?'<b class="n pr-base">×'+num(r.amount)+'</b>':count(r.amount,{prefix:total?'+':'×',delay:180+i*90,dur:460}):'';
    return `<span class="pr-item" style="animation-delay:${110+i*90}ms"><span class="pr-art">${rewardArt(r)}</span>${value}${detail?`<small class="pr-after">${detail}</small>`:''}</span>`;
  }).join('');
  let hero='',acts=btn(total?'知道了':'收下',{act:'ok',size:'lg'});
  if(d.kind==='gear'&&d.gear){
    const g=d.gear;
    hero=`<div class="pr-col"><div class="pr-gear r${g.rarity}"><span class="pr-gear-art">${gearHero(g)}</span></div><div class="pr-name"><b>${esc(g.name)}</b>${rtag(g.rarity)}</div></div>`;
    acts=btn('收下',{kind:'plain',act:'ok',size:'lg'})+btn(d.island?'戴上去鲸歌岛':g.slot==='nail'?'马上涂上':'马上戴上',{act:'equip',arg:g.id,size:'lg'});
  }else if(d.kind==='levelup'){
    if(d.venue){
      const total=(d.unlocks||[]).length;
      const name=total>1?d.venue.name+'等 '+total+' 座':d.venue.name;
      hero=`<div class="pr-venue pr-landscape" style="${scrim(d.venue.thumb,'linear-gradient(0deg,#041727df,transparent)')}">
        <small>Lv.${d.level} · 新场馆开放</small><b>${esc(name)}</b></div>`;
      acts=btn('收下',{kind:'plain',act:'ok',size:'lg'})+btn('去'+d.venue.name,{act:'view-venue',size:'lg',ic:'next'});
    }else hero=`<div class="pr-level"><small>泳社等级</small>${count(d.level,{from:d.from,delay:350,dur:450,cls:'pr-lv'})}</div>`;
  }else if(d.kind==='unlock'&&d.venue){
    hero=`<div class="pr-col"><div class="pr-venue" style="background-image:url('${esc(d.venue.thumb)}')"></div><div class="pr-name"><b>${esc(d.venue.name)}</b></div></div>`;
  }else if(d.kind==='vip'){
    hero=`<div class="pr-col"><div class="pr-big">${icon('ticket')}</div>${d.text?`<div class="pr-name"><b>${esc(d.text)}</b></div>`:''}</div>`;
  }
  if(d.canDouble){
    const coins=d.rewards?.find(r=>r.kind==='coin')?.amount;
    acts=btn('直接领取',{kind:'plain',act:'ok',size:'lg'})+btn(d.doubleText||'双倍领取',
      {ad:d.placement||true,act:'double',size:'lg',sub:coins?gain('coin',coins*2,'+'):''});
  }
  // 同一张奖励重画（比如双倍的广告没看完）不重播；内容换了才算新的一次演出
  const sig=[d.kind,d.title,d.canDouble,total?.coin,total?.ticket,total?.level,total?.remain,d.gear?d.gear.id:'',d.level||'',(d.rewards||[]).map(r=>r.kind+(r.amount||'')+(r.gear?r.gear.id:'')).join('+')].join('|');
  return runCounts(el(`<div class="${cx('modal pop pop-reward',d.canDouble&&'pr-choice',total&&'pr-paid','k-'+d.kind,d.kind==='gear'&&d.gear&&'r'+d.gear.rarity)}" data-sig="${esc(sig)}"><div class="pr-body" role="status"><h2 class="pr-title">${esc(d.title)}</h2>${d.canDouble?'<div class="pr-state">选择领取方式</div>':total?'<div class="pr-state paid">'+icon('check')+'已到账</div>':''}<div class="pr-main">${hero}${items?`<div class="pr-items">${items}</div>`:''}</div><div class="pr-acts">${acts}</div></div></div>`));
}

/** 确认框。带 gear / cost 时显示商品和价格。 */
export function renderConfirm(d){
  const g=d.gear;
  if(d.placement)return el(`<div class="modal pop"><section class="dialog gap-dialog">
<h2 class="dialog-h">${esc(d.title)}</h2>
<div class="dialog-b">
  ${g?`<span class="dialog-gear">${gearArt(g)}</span>`:''}
  <div class="dialog-t"><p><b>${esc(d.name)}</b>${gain('coin',d.price)}</p>
    <p>已有 ${num(d.balance)} 金币</p>
    ${d.hint?`<p>${esc(d.hint)}</p>`:''}
  </div>
</div>
<div class="cover-value">${esc(d.text)}</div>
<div class="dialog-f">${btn(d.cancel,{kind:'plain',act:'cancel',wide:true})}${btn(d.ok,{act:d.act,arg:d.token,ad:d.placement,wide:true})}</div>
</section></div>`);
  return el(`<div class="modal pop"><section class="dialog">
<h2 class="dialog-h">${esc(d.title)}</h2>
${d.receipt?`<div class="cover-value" role="status">${icon('check')}${esc(d.receipt)}</div>`:''}
${g||d.text||d.cost?`<div class="dialog-b">${g?`<span class="dialog-gear">${gearArt(g)}</span>`:''}
  ${d.face?'<span class="guest-av">'+faceArt(d.face)+'</span>':''}<div class="dialog-t">${d.text?`<p>${esc(d.text)}</p>`:''}${g?`<p><b>${esc(g.name)}</b>${rtag(g.rarity)}</p>`:''}${d.cost?`<p class="dialog-cost">${gain(d.cost.kind,d.cost.amount)}</p>`:''}</div></div>`:''}
<div class="dialog-f">${btn(d.cancel,{kind:'plain',act:'cancel',wide:true})}${btn(d.ok,{kind:d.tone==='danger'?'danger':'main',act:d.act,arg:g?g.id:'',wide:true})}</div>
</section></div>`);
}

/**
 * 金币 / 泳券的「+」入口：几条领取方式，一行一条。看广告的条目在 o.ad 为真时才带播放标。
 * o.disabled 为真的条目（冷却中、泳券满了、今天领完）按钮置灰不可点，原因写在 o.note 里；
 * 冷却倒计时每秒变一次，用 updateTopup(node, d) 就地改字，不重画。
 */
const offerOff=o=>!!o.disabled||o.max>0&&o.left<=0;
const offerKey=o=>o.id+':'+(o.state||'')+':'+(offerOff(o)?1:0);
const offerNote=o=>o.note||(o.max>0?Math.max(0,o.left)+'/'+o.max:'');
const offersOf=d=>d.offers.filter(o=>d.kind==='coin'?o.reward.kind==='coin':o.reward.kind==='ticket');
export function renderTopup(d){
  const rows=offersOf(d).map(o=>{
    const off=offerOff(o),out=o.state==='out'||o.max>0&&o.left<=0;
    return `<li class="${cx('offer',off&&'out')}" data-offer="${esc(offerKey(o))}"><span class="offer-art">${rewardArt(o.reward)}</span><b class="offer-n n">×${num(o.reward.amount)}</b>
<span class="${cx('offer-left',!o.note&&'n')}">${esc(offerNote(o))}</span>
${o.id==='race'?btn('去参赛',{kind:'plain',act:'offer',arg:o.id,size:'sm'}):btn(out?'明天再来':o.ad?'看视频':'领取',{kind:off?'off':'main',ad:o.ad&&!off&&o.id,act:'offer',arg:o.id,size:'sm',disabled:off})}</li>`;
  }).join('');
  return el(`<div class="modal pop"><section class="dialog dialog-wide">
<button class="tap ibtn ibtn-close dialog-close" data-act="cancel" aria-label="关闭">${icon('close')}</button>
<h2 class="dialog-h">${d.kind==='coin'?'领金币':'领泳券'}</h2>
<ul class="offers">${rows||'<li class="offer-none">今天没有可领的了</li>'}</ul>
</section></div>`);
}

/** 就地更新领取弹窗里每条的说明（冷却倒计时）。条目换了或可领状态变了返回 false，调用方整块重画。 */
export function updateTopup(node,d){
  const rows=[...node.querySelectorAll('.offer')],list=offersOf(d);
  if(!rows.length||rows.length!==list.length||list.some((o,i)=>rows[i].dataset.offer!==offerKey(o)))return false;
  list.forEach((o,i)=>{const t=rows[i].querySelector('.offer-left');if(t)t.textContent=offerNote(o);});
  return true;
}

/** 等待（广告加载中之类）：挡住操作的一小块，转圈加一句话。没有按钮，由调用方收起。 */
export function renderBusy(d){
  return el(`<div class="modal pop pop-busy"><div class="busy"><i class="busy-spin"></i><span>${esc(d&&d.text||'请稍候')}</span></div></div>`);
}

/**
 * 竖屏提示：盖住整个界面的一屏，请玩家把设备横过来。由 createUI 的 portrait(on) 挂在最上层，一般不用自己调。
 * 字号跟着视口短边走（竖屏时 rem 会缩得很小）。
 */
export function renderPortrait(){
  return el(`<div class="pc-portrait"><i class="pc-portrait-ic">${icon('rotate')}</i><b>请把设备横过来</b><span>横屏后自动继续</span></div>`);
}

/**
 * 加载中：一行字加一根细进度线，慢连接再显示本场提示。d: {text, progress?, hint?}
 * 进度变了用 updateLoading(node, d) 就地改。
 */
function loadingState({text,hint,progress}){
  return {title:text||'加载中',tip:hint||'',bar:cx('load-bar',progress==null&&'idle',progress===0&&'begin'),
    width:progress==null?'':pct(progress,1)};
}
// The photo is a small in-game preview. It is never a dependency of the room.
function venueLoading(d){
  const node=el(`<section class="modal pop pop-load pool-arrival">
    <button class="tap arrival-back" data-act="cancel-load">${icon('back')}取消</button>
    <div class="arrival-name"><h2>${esc(d.venue)}</h2></div>
    <div class="arrival-status">
      <div><span class="arrival-phase"></span><span class="arrival-count n"></span></div>
      <span class="load-bar"><i></i></span>
      <span class="arrival-tip"></span>
    </div></section>`);
  node.dataset.venue=d.venue;
  if(d.photo)node.style.setProperty('--arrival-photo','url("'+d.photo+'")');
  updateLoading(node,d);
  // Carry the same wait across the selector-to-club handoff. Short loads
  // only show the play tip, and later visits never repeat the first-time note.
  if(d.firstAt!=null)setTimeout(()=>{
    if(!node.isConnected)return;
    node.dataset.slow='1';
    setText(node.querySelector('.arrival-tip'),'首次进馆可能稍慢，之后通常会快一些哦');
  },Math.max(0,1300-(performance.now()-d.firstAt)));
  return node;
}
export function renderLoading(d={}){
  if(d.venue)return venueLoading(d);
  const {title,tip,bar,width}=loadingState(d);
  return el(`<div class="modal pop pop-load preparing"><div class="load"><b class="load-t">${esc(title)}</b>
<span class="${bar}"><i style="width:${width}"></i></span>
${btn('取消',{act:d.cancelAct||'cancel-load',kind:'plain'})}</div><span class="load-tip">${esc(tip)}</span></div>`);
}
export function updateLoading(node,d={}){
  if(node.dataset.venue!==d.venue)return false;
  if(d.venue){
    setText(node.querySelector('.arrival-phase'),d.phase);
    setText(node.querySelector('.arrival-count'),d.count||'');
    if(!node.dataset.slow)setText(node.querySelector('.arrival-tip'),d.hint||'');
    const bar=node.querySelector('.load-bar');
    bar.classList.toggle('idle',d.progress==null);
    bar.firstElementChild.style.width=d.progress==null?'':pct(d.progress,1);
    return true;
  }
  const t=node.querySelector('.load-t'),b=node.querySelector('.load-bar');
  if(!t||!b)return false;
  const {title,tip,bar,width}=loadingState(d);
  setText(t,title);
  setText(node.querySelector('.load-tip'),tip);
  b.className=bar;
  b.firstElementChild.style.width=width;
  return true;
}

/**
 * 载入失败：一句原因，一枚「重试」，可选一枚「取消」（d.cancel 不给就只有重试，用在没有退路的开场加载）。
 * d: {title?, text?, ok?, cancel?, act?}；动作：d.act（默认 retry）/ cancel
 */
export function renderLoadFail(d={}){
  return el(`<div class="modal pop pop-load"><section class="dialog">
<i class="dialog-ic">${icon('offline')}</i><h2 class="dialog-h">${esc(d.title||'载入失败')}</h2>
${d.text?`<div class="dialog-b"><div class="dialog-t"><p>${esc(d.text)}</p></div></div>`:''}
<div class="dialog-f">${d.cancel?btn(d.cancel,{kind:'plain',act:d.cancelAct||'cancel',wide:true}):''}${btn(d.ok||'重试',{ic:'refresh',act:d.act||'retry',wide:true})}</div>
</section></div>`);
}

/** 兑换码弹窗。动作：redeem(<输入值>) / cancel */
export function renderRedeem(d={}){
  const code=d.code||'';
  const node=el(`<div class="modal pop"><section class="dialog redeem-dialog">
<button class="tap ibtn ibtn-close dialog-close" data-act="cancel" aria-label="关闭">${icon('close')}</button>
<h2 class="dialog-h">兑换码</h2>
<div class="redeem-body">
  <input class="redeem-in" type="text" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" maxlength="20" placeholder="输入 12 位兑换码" aria-label="兑换码" value="${esc(code)}">
  <p class="${cx('redeem-msg',d.error&&'err')}">${esc(d.error||'在 TapTap 签到或活动页领取兑换码')}</p>
</div>
<div class="dialog-f">${btn('取消',{kind:'plain',act:'cancel',wide:true})}${btn('兑换',{act:'redeem',arg:code,wide:true})}</div>
</section></div>`);
  const input=node.querySelector('.redeem-in'),submit=node.querySelector('[data-act="redeem"]');
  input?.addEventListener('input',()=>{if(submit)submit.dataset.arg=input.value;});
  input?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submit?.click();}});
  return node;
}
