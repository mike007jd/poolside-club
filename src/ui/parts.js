// 通用零件：按钮、角标、货币胶囊、进度条、奖励格、稀有度标签、面板外框。
// 全部返回 HTML 字符串，由各界面拼装；交互统一用 data-act / data-arg 上报。
import {icon} from './icons.js';
import {gearArt,chestArt} from './art.js';
import {esc,num,compact,pct,cx} from './dom.js';

export const RARITY=['','普通','精良','稀有','史诗','传说'];

const attrs=(act,arg)=>(act?` data-act="${esc(act)}"`:'')+(arg!=null?` data-arg="${esc(arg)}"`:'');

/**
 * 按钮。kind: sun 主操作 / mint 领取 / grape 看广告 / aqua 次要 / coral 危险 / plain 白 / off 灰。
 * ad 为 true 时带广告片头角标；sub 是右侧的小胶囊（价格、倍率），传 HTML。
 */
export function btn(label,{act,arg,kind='sun',size='',ic='',ad=false,sub='',disabled=false,wide=false,cls=''}={}){
  return `<button class="${cx('tap btn','btn-'+kind,size&&'btn-'+size,wide&&'btn-wide',cls)}"${attrs(act,arg)}${disabled?' disabled':''}>${ad?'<i class="adtag"></i>':''}${ic?icon(ic):''}<span>${esc(label)}</span>${sub?`<span class="sub">${sub}</span>`:''}</button>`;
}

/** 角标：true → 红点；数字 → 数字角标；字符串 → 文字小旗。 */
export function badge(b,flagKind=''){
  if(!b)return '';
  if(b===true)return '<i class="dot"></i>';
  if(typeof b==='number')return `<i class="dot dot-n">${b>99?'99+':b}</i>`;
  return `<i class="${cx('flag',flagKind&&'flag-'+flagKind)}">${esc(b)}</i>`;
}

/** 货币胶囊。kind: coin / ticket。带 act 时显示「+」并可点。 */
export function pill(kind,value,{act='',arg=kind,small=false,text=''}={}){
  const tag=act?'button':'span';
  return `<${tag} class="${cx(act&&'tap','pill',small&&'pill-sm','pill-'+kind)}"${attrs(act,arg)}>${icon(kind,'ic-main')}<span class="pill-in"><span class="pill-v">${text?esc(text):compact(value)}</span>${act?`<i class="pill-add">${icon('plus')}</i>`:''}</span></${tag}>`;
}

/** 进度条。kind: '' 绿 / xp 青 / sun 金 / rope 浮标绳；text 叠在条上。 */
export function bar(value,max,{kind='',text='',cls=''}={}){
  return `<span class="${cx('bar',kind&&'bar-'+kind,cls)}"><i class="bar-fill" style="width:${pct(value,max)}"></i>${text?`<b class="bar-txt">${esc(text)}</b>`:''}</span>`;
}

const REWARD_ICON={coin:'coin',ticket:'ticket',xp:'xp',gem:'gem'};
/**
 * 奖励格。r: {kind:'coin'|'ticket'|'xp'|'gear'|'chest', amount, rarity?, gear?, tier?}
 * gear 类型需要带上商品对象（见 fixtures 的腕饰形状），chest 用 tier 0–3。
 */
export function reward(r,size=''){
  const art=r.kind==='gear'&&r.gear?gearArt(r.gear):r.kind==='chest'?chestArt(r.tier||0):icon(REWARD_ICON[r.kind]||'gift');
  const rar=r.rarity||(r.gear&&r.gear.rarity)||0;
  return `<span class="${cx('rw',size&&'rw-'+size,rar&&'r'+rar)}">${art}${r.amount?`<b class="rw-n">${r.kind==='gear'?'':'×'}${compact(r.amount)}</b>`:''}</span>`;
}

/** 行内收益：图标 + 数字。 */
export const gain=(kind,amount,prefix='')=>`<span class="gain gain-${kind}">${icon(REWARD_ICON[kind]||kind)}<span>${prefix}${num(amount)}</span></span>`;

/** 稀有度标签：钻点数 + 文字。 */
export const rtag=r=>`<span class="rtag r${r}"><span class="pips">${'<i></i>'.repeat(r)}</span>${RARITY[r]}</span>`;

/** 面板里右上角的钱包（只读小胶囊，带 + 入口）。 */
export const wallet=w=>w?pill('coin',w.coins,{act:'topup',arg:'coin',small:true})+pill('ticket',w.tickets,{act:'topup',arg:'ticket',small:true}):'';

/**
 * 整块面板外框。
 * title/ic 页眉标题；sub 标题右侧一句说明；tools 页眉右侧 HTML（页签、钱包）；body 内页 HTML。
 * close 为关闭动作名，传空字符串则不显示关闭键（强制流程）。
 */
export function board({cls='',title,ic='',sub='',tools='',body='',close='close'}){
  return `<div class="modal"><section class="${cx('board',cls)}">
<header class="board-head"><h2 class="board-title ol">${ic?icon(ic):''}<span>${esc(title)}</span></h2>${sub?`<span class="board-sub">${esc(sub)}</span>`:''}<div class="board-tools">${tools}</div></header>
${close?`<button class="tap ibtn ibtn-close board-close" data-act="${close}" aria-label="关闭">${icon('close')}</button>`:''}
<div class="board-body">${body}</div></section></div>`;
}
