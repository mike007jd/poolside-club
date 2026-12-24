// 通用零件：按钮、角标、货币胶囊、进度条、奖励图、稀有度标签、面板外框。
// 全部返回 HTML 字符串，由各界面拼装；交互统一用 data-act / data-arg 上报。
import {icon} from './icons.js';
import {gearArt,chestArt} from './art.js';
import {esc,num,compact,pct,cx} from './dom.js';

export const RARITY=['','普通','精良','稀有','史诗','传说'];

const attrs=(act,arg)=>(act?` data-act="${esc(act)}"`:'')+(arg!=null?` data-arg="${esc(arg)}"`:'');

/**
 * 按钮。kind: main 主操作 / 领取（强调色，一屏最多一个）；plain 其余（中性面）；danger 危险；off 灰。
 * ad 为 true 时前面带一个「播放」小字形；sub 是右侧竖线后的附注（价格、倍率），传 HTML。
 */
export function btn(label,{act,arg,kind='main',size='',ic='',ad=false,sub='',disabled=false,wide=false,cls=''}={}){
  return `<button class="${cx('tap btn','btn-'+kind,size&&'btn-'+size,wide&&'btn-wide',cls)}"${attrs(act,arg)}${typeof ad==='string'&&ad?` data-placement="${esc(ad)}"`:''}${disabled?' disabled':''}>${ad?'<i class="adtag"></i>':''}${ic?icon(ic):''}<span>${esc(label)}</span>${sub?`<span class="sub">${sub}</span>`:''}</button>`;
}

/** 全屏取景类界面（拍照、试衣镜）左上角的返回键。 */
export const backKey=`<button class="tap ibtn cam-back" data-act="close" aria-label="返回">${icon('back')}</button>`;

/** 角标：true → 红点；数字 → 数字角标；字符串 → 文字小旗。 */
export function badge(b){
  if(!b)return '';
  if(b===true)return '<i class="dot"></i>';
  if(typeof b==='number')return `<i class="dot dot-n">${b>99?'99+':b}</i>`;
  return `<i class="flag">${esc(b)}</i>`;
}

export function rewardsKey(d){
  if(!d)return '';
  const single=d.slots?.length===1?d.slots[0]:null;
  const label=single?single.label+'可领':d.count?'领取 '+d.count+' 份':'今日泳程';
  const image=single?.icon||(d.count?'gift':'dist');
  return `<button class="tap rewards-key"${attrs('rewards',single?.id)}><span class="art gift-art${d.count?' rocking':''}">${icon(image)}</span><b>${esc(label)}</b>${badge(!!d.count)}</button>`;
}

export function placeText(r){
  if(r?.place)return /^\d+$/.test(r.place)?'第 '+r.place+' 名':String(r.place);
  return {online:'未上榜',loading:'查询中',error:'重新同步',pending:'待同步'}[r?.state]||'本机纪录';
}

/** 货币胶囊。kind: coin / ticket。带 act 时显示「+」并可点。 */
export function pill(kind,value,{act='',arg=kind,small=false,text=''}={}){
  const tag=act?'button':'span';
  return `<${tag} class="${cx(act&&'tap','pill',small&&'pill-sm','pill-'+kind)}"${attrs(act,arg)}><span class="pill-in">${icon(kind,'ic-main')}<span class="pill-v n" data-balance="${text?'':+value||0}">${text?esc(text):compact(value)}</span>${act?`<i class="pill-add">${icon('plus')}</i>`:''}</span></${tag}>`;
}

/** 进度条：一根细线。kind: '' 白 / acc 强调色（已达成、可领取）。 */
export function bar(value,max,{kind='',cls=''}={}){
  return `<span class="${cx('bar',kind&&'bar-'+kind,cls)}"><i class="bar-fill" style="width:${pct(value,max)}"></i></span>`;
}

// Comes after the automatic payout. A sponsored amount is optional and not yet in the wallet.
export function returnLink({wish:w,island,sponsor}){
  if(island){
    const title=island==='first'?'签到领金币':'鲸歌岛';
    const note=island==='first'?'明天再签去鲸歌岛':island==='today'?'签到解锁自由游':'明天再签就开放';
    return `<button class="tap return-link${island==='today'?' ready':''}" data-act="see-island"><span>${icon('checkin')}${title}${icon('next')}</span><small>${note}</small></button>`;
  }
  if(!w)return '';
  const label=!w.need?'已攒够 · 去看看':sponsor>=w.need?'差 '+num(w.need)+' · 赞助可补齐':'还差 '+num(w.need)+' 金币';
  return `<button class="tap return-link${w.need?'':' ready'}" data-act="see-wish"><span>${icon('heart')}${esc(w.name)}${icon('next')}</span><small>${label}</small></button>`;
}

const REWARD_ICON={coin:'coin',ticket:'ticket',xp:'xp',bolt:'bolt'};
/** 奖励的图：实物位图 / 腕饰或美甲 / 宝箱。r: {kind:'coin'|'ticket'|'xp'|'gear'|'chest', amount, gear?, tier?} */
export const rewardArt=r=>r.kind==='gear'&&r.gear?gearArt(r.gear):r.kind==='chest'?chestArt(r.tier||0):icon(REWARD_ICON[r.kind]||'gift');
/** 行内收益：图标 + 数字。 */
export const gain=(kind,amount,prefix='')=>`<span class="gain gain-${kind} n">${icon(REWARD_ICON[kind]||kind)}<span>${prefix}${num(amount)}</span></span>`;

/** 会跳的数字（见 dom.js 的 runCounts）。o: prefix / from / delay / dur / fixed / cls */
export const count=(to,o={})=>`<b class="${cx('n cnt',o.cls)}" data-count="${+to||0}"${o.from!=null?` data-from="${+o.from}"`:''}${o.delay?` data-delay="${o.delay}"`:''}${o.dur?` data-dur="${o.dur}"`:''}${o.fixed?` data-fixed="${o.fixed}"`:''}${o.prefix?` data-prefix="${esc(o.prefix)}"`:''}>${esc(o.prefix||'')}${o.fixed?(+to).toFixed(o.fixed):num(to)}</b>`;

/** 稀有度徽记（一个稀有度色的小菱形）。外层或自身要带 .r1–.r5。 */
export const rgem=(r,cls='')=>`<i class="rgem r${r}${cls?' '+cls:''}"></i>`;

/** 稀有度标签：徽记 + 文字。 */
export const rtag=r=>`<span class="rtag r${r}">${rgem(r)}${RARITY[r]}</span>`;

/** 带渐变暗角的照片背景 style 属性值。 */
export const scrim=(url,grad)=>`background-image:${grad},url('${esc(url)}')`;

/** 面板页眉左侧的钱包（小胶囊）。t 是数据里的 topup：t.coin / t.ticket 为真时才带「+」入口；w.freeEntry 为真时显示畅游。 */
export const wallet=(w,t)=>w?pill('coin',w.coins,{act:t&&t.coin?'topup':'',arg:'coin',small:true})+(w.freeEntry?pill('ticket',0,{small:true,text:'畅游'}):pill('ticket',w.tickets,{act:t&&t.ticket?'topup':'',arg:'ticket',small:true})):'';

/** 一组奖励排成一行：金币 +50 · 经验 +40 · 物品只给图；数量为 0 的不写。list: [{kind,amount,gear?}] */
export const gains=(list,prefix='+')=>(list||[]).filter(r=>r.kind==='gear'&&r.gear||r.amount>0).map(r=>r.kind==='gear'&&r.gear?`<span class="gain gain-gear">${gearArt(r.gear)}</span>`:gain(r.kind,r.amount,prefix)).join('');

/**
 * 整屏面板外框。页眉三段：左 = 关闭键 + tools，中 = 标题，右 = 留空。
 * 右上角归宿主的菜单胶囊（TapTap 横屏），所以关闭键在左、右段永远不放东西。标题下面不挂说明文字。
 * tools 页眉左侧 HTML（钱包、页签，别太宽）；body 内页 HTML。close 为关闭动作名，传空字符串则不显示关闭键（强制流程）。
 */
export function board({cls='',title,tools='',body='',close='close'}){
  return `<div class="modal"><section class="${cx('board',cls)}">
<header class="board-head"><div class="board-left">${close?`<button class="tap ibtn ibtn-close board-close" data-act="${close}" aria-label="关闭">${icon('close')}</button>`:''}${tools}</div>
<div class="board-mid"><h2 class="board-title"><span>${esc(title)}</span></h2></div><div class="board-right"></div></header>
<div class="board-body">${body}</div></section></div>`;
}
