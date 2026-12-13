// 物品图：手（选手/头像）、腕饰（手环/手表）、宝箱。
// 全部是生成的写实位图，这里只输出带类名的 <i>，图片地址写在 ui.css（.hand-* / .g-* / .chest-*）。

/** 手背朝向玩家、指尖向上的手。hand: 'male' | 'female'。肤色、美甲还没有对应的图，先不随数据变化。 */
export function handArt({hand='female',cls=''}={}){
  return `<i class="art art-hand hand-${hand==='male'?'male':'female'}${cls?' '+cls:''}"></i>`;
}

/**
 * 腕饰图。item 需要 id 和 slot('band'|'watch')；ready 为 false（运营层里还没有模型的款）或还没有图时显示剪影。
 * 新增一款 = 放一张 img/band-<id>.webp，在 ui.css 加一条 .g-<id>，并把 id 记进 HAS_ART。
 */
const HAS_ART=['deep_weave','coral_cord','jade_ring','tide_chain','corona','aurora_trail','moon_well'];
export function gearArt(item,cls=''){
  const soon=item.ready===false||HAS_ART.indexOf(item.id)<0;
  return `<i class="art art-gear ${soon?'g-soon g-soon-'+(item.slot==='watch'?'watch':'band'):'g-'+item.id}${cls?' '+cls:''}"></i>`;
}

/** 宝箱。tier 0 木 / 1 青漆 / 2 金 / 3 紫；open 为已开启。 */
export function chestArt(tier=0,open=false,cls=''){
  return `<i class="art art-chest chest-${Math.max(0,Math.min(3,tier))}${open?' open':''}${cls?' '+cls:''}"></i>`;
}
