'use strict';
// 手型与甲油预设。渲染层的 setHand / setNail 读这里；选手界面和之后的「美甲」商店槽位
// 只需要存下 id 再调这两个入口。颜色是着色器光照前的线性反照率。
const HANDS={
  male:{name:'男手',asset:'hands',complexion:[0,0],nail:'none'},
  // complexion：白皙程度、细腻程度（压低毛孔、青筋和色斑）。
  female:{name:'女手',asset:'hands_female',complexion:[1,1],nail:'nude'}
};
// cover 是色漆遮盖力，0 即本甲；gloss 是清漆层亮度；pearl 是珠光偏色和细闪。
const NAILS={
  none:{name:'本色',color:[0,0,0],cover:0,gloss:0,pearl:0},
  nude:{name:'裸粉',color:[.82,.35,.37],cover:.93,gloss:1,pearl:.1},
  red:{name:'正红',color:[.6,.022,.03],cover:1,gloss:1,pearl:0},
  tea:{name:'奶茶',color:[.43,.255,.21],cover:1,gloss:.9,pearl:0},
  green:{name:'墨绿',color:[.012,.08,.052],cover:1,gloss:1,pearl:0},
  pearl:{name:'珠光白',color:[.86,.83,.8],cover:1,gloss:1,pearl:1}
};
const alias={m:'male',f:'female',milktea:'tea',white:'pearl',pink:'nude'};
const resolve=(table,id)=>{const key=alias[id]||id;return table[key]?key:'';};
module.exports={HANDS,NAILS,hand:id=>resolve(HANDS,id),nail:id=>resolve(NAILS,id)};
