// 物品图：头像、腕饰（手环/手表）、美甲、宝箱。
// 头像、腕饰、宝箱是生成的写实位图，这里只输出带类名的 <i>，图片地址写在 ui.css（.av-* / .g-* / .chest-*）。
// 美甲没有图：用商品自带的 color 画一枚上了亮油的甲片（样式见 ui.css 的 .art-nail）；color 为空是没涂的本甲；
// finish 为 'pearl' 的多压一层珠光。哪几款是珠光由商店数据说，这里不认物品 id。

/** 预设头像（src/avatars.js 的 id），圆形裁切由外层容器负责。 */
export function faceArt(id,cls=''){
  return `<i class="art av av-${String(id).replace(/[^a-z]/g,'')}${cls?' '+cls:''}"></i>`;
}
// 账号头像：地址来自宿主，不可信，只经属性赋给 <img>，不拼进 HTML。取不到的地址这次会话不再试（大厅每秒可能重画一次），
// 取不到时摘掉 <img>，露出底下的预设头像；onFail 给需要连外层一起摘掉的地方。
const BROKEN=new Set();
export const photoOk=url=>!!url&&!BROKEN.has(url);
export function bindPhoto(img,url,onFail){
  if(!img)return;
  img.onerror=()=>{BROKEN.add(url);img.remove();if(onFail)onFail();};
  img.src=url;
}

const HEX=/^#[0-9a-f]{3,8}$/i;
const pearly=finish=>finish==='pearl';
const NAIL='M6.5 50C4.2 36 4.4 20 8 10.500 11 3.200 29 3.200 32 10.500c3.600 9.500 3.800 25.500 1.500 39.500-4 4.300-23 4.300-27 0z';
// 一枚上了亮油的甲片：底色、右侧一道暗边、左侧一道高光和一个亮点；没涂的本甲是肉色加一道白边和月牙；珠光再压两道偏色
function nailSvg(c,pearl,cls=''){
  const body=c?`<path d="${NAIL}" fill="${c}"/><path d="M33.500 50C35.800 36 35.600 20 32 10.500c-.900-2.200-3-3.700-5.500-4.600C31 12 32 34 29 52.300c2-.500 3.600-1.300 4.500-2.300z" fill="#000" opacity=".22"/>
${pearl?'<path d="M9 44C7.500 30 8.500 17 12 9.500c2-1.800 5-2.800 8-2.800C13 17 12.500 33 15 52.200 12.500 51.800 10.200 51 9 50z" fill="#ffd9f4" opacity=".3"/><path d="M22 6.300c3 0 6 .800 8 2.400C26 18 25.500 36 27.500 52.300l-5 .700C20 36 20 16 22 6.300z" fill="#b8f4ff" opacity=".24"/>':''}
<path d="M11.500 40C10.500 29 11.200 19 13.800 12.500" fill="none" stroke="#fff" stroke-width="3.200" stroke-linecap="round" opacity="${pearl?.8:.6}"/><circle cx="16.800" cy="9.300" r="1.700" fill="#fff" opacity=".7"/>`
    :`<path d="${NAIL}" fill="#e9bfae"/><path d="M8 10.500C11 3.200 29 3.200 32 10.500c.500 1.300.900 2.700 1.200 4.200C28 10.500 12 10.500 6.800 14.700c.300-1.500.700-2.900 1.200-4.200z" fill="#fff" opacity=".8"/><path d="M11 51.800c2.500-6 15.500-6 18 0-5 1.600-13 1.600-18 0z" fill="#fff" opacity=".4"/>
<path d="M11.500 40C10.500 29 11.200 22 12.800 16.500" fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round" opacity=".35"/>`;
  return `<svg class="nail${cls?' '+cls:''}" viewBox="0 0 40 56" aria-hidden="true">${body}</svg>`.replace(/(\d?\.\d)00\b/g,'$1');
}
/** 一枚甲片。color 为空画成没涂的本甲；finish 传物品的 finish，'pearl' 多压一层珠光。 */
export function nailArt(color,finish='',cls=''){
  const c=HEX.test(color||'')?color:'';
  return `<i class="art art-nail${c?'':' bare'}${cls?' '+cls:''}">${nailSvg(c,pearly(finish))}</i>`;
}
/** 五枚一排（大图用）：像美甲店的色卡，中间三枚高、两头矮。 */
export function nailSet(color,finish='',cls=''){
  const c=HEX.test(color||'')?color:'',p=pearly(finish);
  return `<i class="art art-nails${c?'':' bare'}${cls?' '+cls:''}">${[1,2,3,4,5].map(i=>nailSvg(c,p,'n'+i)).join('')}</i>`;
}
/** 物品的大图：美甲给一排五枚，其余同 gearArt。 */
export const gearHero=(item,cls='')=>item.slot==='nail'?nailSet(item.color,item.finish,cls):gearArt(item,cls);

/**
 * 腕饰 / 美甲图。item 需要 id 和 slot('band'|'watch'|'nail')；美甲读 color 和 finish。
 * ready 为 false（运营层里还没有模型的款）或还没有图时显示剪影。
 * 新增一款腕饰 = 放一张 img/band-<id>.webp，在 ui.css 加一条 .g-<id>，并把 id 记进 HAS_ART。
 */
const HAS_ART=['deep_weave','coral_cord','jade_ring','tide_chain','corona','aurora_trail','moon_well'];
export function gearArt(item,cls=''){
  if(item.slot==='nail')return nailArt(item.color,item.finish,cls);
  const watch=item.slot==='watch',has=HAS_ART.indexOf(item.id)>=0;
  // 有模型但还没单独出图的手表先用通用的那张表；手环没有图就只能给剪影
  const k=item.ready===false||!has&&!watch?'g-soon g-soon-'+(watch?'watch':'band'):has?'g-'+item.id:'g-watch';
  return `<i class="art art-gear ${k}${cls?' '+cls:''}"></i>`;
}

/** 宝箱。tier 0 木 / 1 青漆 / 2 金 / 3 紫；open 为已开启。 */
export function chestArt(tier=0,open=false,cls=''){
  return `<i class="art art-chest chest-${Math.max(0,Math.min(3,tier))}${open?' open':''}${cls?' '+cls:''}"></i>`;
}
