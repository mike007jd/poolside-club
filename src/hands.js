'use strict';
// 手型与甲油预设。渲染层的 setHand / setNail 读这里；存档里的手型（src/meta/index.js）和
// 商店「美甲」槽位的 look.nail（src/meta/shop.js）存的就是这里的 id。颜色是着色器光照前的线性反照率。
const HANDS={
  // asset：构建清单里这只手的网格文件，每种手型一个，运行时只取用到的那只。
  male:{name:'男手',asset:'hands',complexion:[0,0]},
  // complexion：白皙程度、细腻程度（压低毛孔、青筋和色斑）。
  female:{name:'女手',asset:'hands_female',complexion:[1,1]}
};
// cover 是色漆遮盖力，0 即本甲；gloss 是清漆层亮度；pearl 是珠光偏色和细闪。
const NAILS={
  none:{name:'本色',color:[0,0,0],cover:0,gloss:0,pearl:0},
  nude:{name:'裸粉',color:[.82,.35,.37],cover:.93,gloss:1,pearl:.1},
  red:{name:'正红',color:[.6,.022,.03],cover:1,gloss:1,pearl:0},
  tea:{name:'奶茶',color:[.43,.255,.21],cover:1,gloss:.9,pearl:0},
  green:{name:'墨绿',color:[.012,.08,.052],cover:1,gloss:1,pearl:0},
  pearl:{name:'珠光白',color:[.86,.83,.8],cover:1,gloss:1,pearl:1},
  cherry:{name:'车厘子',color:[.2,.008,.03],cover:1,gloss:1,pearl:0},
  haze:{name:'雾霾蓝',color:[.2,.3,.43],cover:1,gloss:1,pearl:0},
  mermaid:{name:'人鱼姬',color:[.1,.46,.5],cover:1,gloss:1,pearl:1}
};
const alias={m:'male',f:'female',milktea:'tea',white:'pearl',pink:'nude'};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const resolve=(table,id)=>{const key=own(alias,id)?alias[id]:id;return own(table,key)?key:'';};
module.exports={HANDS,NAILS,hand:id=>resolve(HANDS,id),nail:id=>resolve(NAILS,id)};
