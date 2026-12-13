// 图标。三类：
//   实物（金币、泳券、经验、活跃度、宝箱、礼物、腕饰、手）是生成的写实位图，放在 img/ 下，由 ui.css 里的 .ic-<名字> 以背景图给出，
//     这里只输出带类名的 <i>，不写图片地址（地址跟着样式表走，构建时好处理）。实物以外的东西不用位图。
//   线形字形：入口、分类、控制符号，同一套单色粗线，颜色跟随文字（currentColor），不带底托和色块。
//   徽章体（e-*）和场馆圆徽章 venuePin：备选外观用。和最早那版 canvas 界面（src/hud.js 的 pin / round）是同一套画法：
//     48 格、只有平涂色块、三种颜色（--milk 主体 / --trim 点睛 / --deep 压在主体上的暗纹），方形件一律切角不倒圆，
//     每个图标里有且只有一颗 0.72 宽高比的菱形，环和齿的粗细统一 6.5，米白与金之间留 2 格缝。
// 各界面一律用语义名取图标（shop / locker / tasks / checkin / achievements / rank / settings / lock…），
// 由 SYS 按当前外观解析成线形字形或徽章体；数据里带来的图标名（成就、任务的 icon 字段）也走这里。
// 取不到的名字画成问号并带 .ic-missing，审计要求全部界面里一个都没有。
// 全部用 icon(name) 取字符串；尺寸由外层 font-size 决定（1em 见方）。
import {look} from './look.js';
const BITMAP=['coin','ticket','xp','bolt','chest','gift','band','watch','hand'];

const F='fill="currentColor" stroke="none"';
const G={
  plus:'<path d="M24 9v30M9 24h30"/>',
  play:`<path d="M16 9.500v29a2 2 0 0 0 3.100 1.700l23-14.500a2 2 0 0 0 0-3.400l-23-14.500a2 2 0 0 0-3.100 1.700z" ${F}/>`,
  close:'<path d="M12 12l24 24M36 12L12 36"/>',
  check:'<path d="M9 25l10 10L39 13"/>',
  back:'<path d="M29 9L14 24l15 15"/>',
  refresh:'<path d="M39 24a15 15 0 1 1-5-11.200"/><path d="M40 5v11H29"/>',
  question:`<path d="M16 17c0-5.500 3.600-8.500 8.500-8.500S33 11.500 33 16c0 5.500-8 6-8 12.500"/><circle cx="25" cy="38.500" r="2.800" ${F}/>`,
  info:`<circle cx="24" cy="24" r="19"/><path d="M24 22v12"/><circle cx="24" cy="14.500" r="2.600" ${F}/>`,
  eye:'<path d="M4 24c5-8.500 11.500-13 20-13s15 4.500 20 13c-5 8.500-11.500 13-20 13S9 32.500 4 24z"/><circle cx="24" cy="24" r="6.500"/>',
  exit:'<path d="M27 6H12a3 3 0 0 0-3 3v30a3 3 0 0 0 3 3h15"/><path d="M20 24h22M34 15l9 9-9 9"/>',
  music:`<path d="M17 36V11l22-5v25"/><ellipse cx="11.500" cy="36" rx="6" ry="4.800" ${F}/><ellipse cx="33.500" cy="31" rx="6" ry="4.800" ${F}/>`,
  sound:`<path d="M6 18h8l11-9v30L14 30H6z" ${F}/><path d="M32 17a9 9 0 0 1 0 14M37 11a17 17 0 0 1 0 26"/>`,
  vibrate:'<rect x="15" y="6" width="18" height="36" rx="4"/><path d="M7 16v16M41 16v16"/>',
  camera:'<rect x="4" y="13" width="40" height="27" rx="6"/><path d="M16 13l3-6h10l3 6"/><circle cx="24" cy="26.500" r="7.500"/>',
  quality:`<path d="M22 5l5 12 12 5-12 5-5 12-5-12-12-5 12-5z" ${F}/><path d="M38 31l1.800 4.200 4.200 1.800-4.200 1.800-1.800 4.200-1.800-4.200-4.200-1.800 4.200-1.800z" ${F}/>`,
  laps:'<path d="M10 18a15 15 0 0 1 26-4M38 30a15 15 0 0 1-26 4"/><path d="M37 5v10H27M11 43V33h10"/>',
  stroke:'<path d="M4 19q5-7 10 0t10 0 10 0 10 0M4 32q5-7 10 0t10 0 10 0 10 0"/>',
  speed:`<path d="M6 35a18 18 0 0 1 36 0"/><path d="M24 35l9-14"/><circle cx="24" cy="35" r="3" ${F}/>`,
  dist:'<path d="M10 43V6"/><path d="M10 8h28l-7 9 7 9H10"/>',
  user:'<circle cx="24" cy="16" r="8"/><path d="M8 42c0-9 7-14 16-14s16 5 16 14"/>',
  flame:'<path d="M25 4c2 8 12 12 12 24a13 13 0 0 1-26 0c0-6 3-9 5-12 1 3 2 4 4 5 0-7 2-12 5-17z"/>',
  star:`<path d="M24 4l6 12.300 13.600 2-9.800 9.600 2.300 13.500L24 35l-12.100 6.400 2.300-13.500-9.800-9.600 13.600-2z" ${F}/>`,
  bag:'<path d="M8.500 16h31l-2.300 23.300a3 3 0 0 1-3 2.700H13.800a3 3 0 0 1-3-2.700z"/><path d="M17 22v-9a7 7 0 0 1 14 0v9"/>',
  hanger:'<path d="M24 18v-3.500a4.500 4.500 0 1 0-4.500-4.500"/><path d="M24 18L6 32.500a3 3 0 0 0 1.900 5.300h32.200a3 3 0 0 0 1.900-5.300z"/>',
  todo:'<path d="M5 12l4.500 4.500L17 8"/><path d="M25 13h18"/><path d="M5 31l4.500 4.500L17 27"/><path d="M25 32h18"/>',
  calendar:'<rect x="6" y="9" width="36" height="33" rx="5"/><path d="M6 20h36M15 4v9M33 4v9"/><path d="M17 31l5 5 9-10"/>',
  cup:'<path d="M15 6h18v13a9 9 0 0 1-18 0z"/><path d="M15 11H7v2a8 8 0 0 0 8 8M33 11h8v2a8 8 0 0 1-8 8"/><path d="M24 28v8M14 42h20"/>',
  podium:'<path d="M4 42h40"/><path d="M9 42V27h10v15M19 42V11h10v31M29 42V20h10v22"/>',
  cog:'<circle cx="24" cy="24" r="4.500"/><circle cx="24" cy="24" r="12.500"/><path d="M38.500 24h4.500M5 24h4.500M24 38.500v4.500M24 5v4.500M34.300 34.300l3.100 3.100M13.700 34.300l-3.100 3.100M13.700 13.700l-3.100-3.100M34.300 13.700l3.100-3.100"/>',
  padlock:'<rect x="9" y="21" width="30" height="21" rx="5"/><path d="M15 21v-6a9 9 0 0 1 18 0v6"/>',
  crown:'<path d="M8 37L5 15l11 9 8-14 8 14 11-9-3 22z"/>',
  medal:'<path d="M15 4l9 13 9-13"/><circle cx="24" cy="30" r="12.500"/>',
  buoy:'<circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="8"/><path d="M10.500 10.500l7.800 7.800M37.500 10.500l-7.800 7.800M10.500 37.500l7.800-7.800M37.500 37.500l-7.800-7.800"/>',
  time:'<circle cx="24" cy="27" r="16"/><path d="M24 27v-9M18 5h12M24 5v6"/>',
  drop:'<path d="M24 5c8 11 13 17.500 13 24.500a13 13 0 0 1-26 0C11 22.500 16 16 24 5z"/>',
  pausebars:`<rect x="11" y="8" width="9.500" height="32" rx="2.500" ${F}/><rect x="27.500" y="8" width="9.500" height="32" rx="2.500" ${F}/>`,
  next:'<path d="M18 9l15 15-15 15"/>'
};

// —— 徽章体 ——
const r1=n=>Math.round(n*10)/10;
const poly=(k,pts)=>`<path class="${k}" d="M${pts.map(r1).join(' ').replace(/(\S+ \S+) /g,'$1L')}z"/>`;
const dia=(k,x,y,r)=>poly(k,[x,y-r,x+r*.72,y,x,y+r,x-r*.72,y]);
const box=(k,x,y,w,h)=>`<rect class="${k}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
const plq=(k,l,t,w,h,c=4)=>poly(k,[l+c,t,l+w-c,t,l+w,t+c,l+w,t+h-c,l+w-c,t+h,l+c,t+h,l,t+h-c,l,t+c]);
const E={
  // 商店：斜放的手镯 + 一颗宝石（原版「腕饰」入口的图形）
  'e-shop':`<ellipse class="sa" cx="22" cy="21" rx="17" ry="11.5" transform="rotate(-27 22 21)"/>${dia('c',35,35,10.5)}${dia('b',35,35,7.5)}`,
  // 更衣室：一扇带百叶和把手的柜门，后面露出隔壁一格
  'e-locker':`${plq('b',31,9,11,34,3)}${plq('a',6,5,23,38)}${box('c',11.5,11,12,3)}${box('c',11.5,17,12,3)}${dia('c',22.5,30,5)}`,
  // 任务：记趟板，金夹子，两行「菱形 + 横条」
  'e-tasks':`${plq('b',16,3,16,7.5,2.5)}${plq('a',8,12.5,32,31.5)}${dia('c',16,23,4.4)}${box('c',22,21.4,12,3.2)}${dia('c',16,34,4.4)}${box('c',22,32.4,12,3.2)}`,
  // 签到：日历，金色页眉，页面正中一枚菱形戳
  'e-checkin':`${poly('b',[11,8,37,8,41,12,41,17,7,17,7,12])}${box('a',13.5,3,4,9)}${box('a',30.5,3,4,9)}${poly('a',[7,19,41,19,41,39,37,43,11,43,7,39])}${dia('c',24,31,8)}`,
  // 成就：两条绶带 + 一面金牌（原版「成就」入口的图形）
  'e-medal':`${poly('a',[9,3,19,3,28,17,20,22])}${poly('a',[39,3,29,3,20,17,28,22])}<circle class="c" cx="24" cy="31.5" r="14.5"/><circle class="b" cx="24" cy="31.5" r="12"/>${dia('c',24,31.5,7)}`,
  // 排行：三级领奖台，第一名头上一颗菱形
  'e-rank':`${poly('a',[4,44,4,29,7,26,17,26,17,19,20,16,28,16,31,19,31,31,41,31,44,34,44,44])}${dia('b',24,7,6.5)}`,
  // 设置：八齿齿轮（原版的画法：一个环 + 八根短齿），轴心一颗菱形
  'e-gear':`<circle class="sa" cx="24" cy="24" r="11.5"/>${[0,45,90,135,180,225,270,315].map(a=>`<rect class="a" x="20.75" y="2" width="6.5" height="7.5" transform="rotate(${a} 24 24)"/>`).join('')}${dia('b',24,24,6.5)}`,
  // 锁：切角锁身，菱形锁孔
  'e-lock':`<path class="sa" d="M15.5 22v-6.5a8.500 8.500 0 0 1 17 0v6.500" style="stroke-width:5"/>${plq('a',9,21,30,22)}${dia('c',24,32,5.5)}`
};

// 场馆圆徽章。图形和配色照搬最早那版 canvas 大厅（src/hud.js 的 pin）：36 半径的圆里上面是这个馆的天色，
// 中间是它的剪影，下面一截水面和三道水纹。选中 / 未解锁 / 试游的外观由外层 .vpin 的类名决定。
const INKC='#082d3d',MILK='#fff9e6',SUNC='#ffda8f';
const pg=(pts,col)=>`<path fill="${col}" d="M${pts.join(' ').replace(/(\S+ \S+) /g,'$1L')}z"/>`;
const rc=(x,y,w,h,col)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${col}"/>`;
const dm=(x,y,r,col)=>pg([x,y-r,r1(x+r*.72),y,x,y+r,r1(x-r*.72),y],col);
const PIN={
  sunset:{sky:['#b76a65','#ffcb6e'],art:`<circle r="16" fill="#fff6bb"/>${pg([-34,-7,-29,-5,-10,12,-33,12],INKC)}`},
  rain:{sky:['#17414c','#81bdb1'],art:`${rc(-17,-11,5,28,INKC)}${rc(13,-11,5,28,INKC)}${pg([-31,-13,-16,-15,0,-26,16,-15,31,-13,18,-7,-18,-7],INKC)}${rc(-21,-5,42,3,INKC)}${[-10,0,10].map(j=>rc(j-1,0,2,9,SUNC)).join('')}`},
  baths:{sky:['#16497b','#88dbfc'],art:`<circle cy="-3" r="21" fill="${INKC}"/>${rc(-25,-3,50,19,INKC)}${dm(0,-27,6,MILK)}${[-15,0,15].map(j=>`<circle cx="${j}" cy="4" r="5" fill="${SUNC}"/>${rc(j-5,4,10,9,SUNC)}`).join('')}`},
  station:{sky:['#062144','#1681a8'],art:`${[13,23,33].map(r=>`<path d="M${-r} 7a${r} ${r} 0 0 1 ${2*r} 0" fill="none" stroke="#91fff6" stroke-width="2.6"/>`).join('')}${rc(-26,0,52,2,'#87ffe1')}${dm(0,-6,8,MILK)}`},
  aurora:{sky:['#17134b','#29daa6'],art:`${pg([-33,12,-24,-13,-15,-7,1,-22,17,0,27,-9,33,12],INKC)}${pg([-11,-11,1,-22,10,-10,0,-14,-3,-10],MILK)}`},
  canyon:{sky:['#ce5241','#ffde89'],art:`${pg([-34,-10,-23,-24,-17,-22,-12,6,6,9,15,-12,28,-16,34,-10,33,12,-33,12],INKC)}<circle cx="1" cy="-12" r="7" fill="${MILK}"/>`}
};
/** 场馆圆徽章。id 是馆的 id；不认识的 id 画成落日湾。 */
export function venuePin(id){
  const k=PIN[id]?id:'sunset',p=PIN[k],b=p.sky[1];
  return `<svg class="vpin-art" viewBox="-40 -40 80 80" aria-hidden="true"><defs><linearGradient id="vp-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky[0]}"/><stop offset="1" stop-color="${b}"/></linearGradient><clipPath id="vp-clip"><circle r="36"/></clipPath></defs>`
    +`<circle r="36" fill="url(#vp-${k})"/><g clip-path="url(#vp-clip)">${p.art}<path d="M34.3 11A36 36 0 0 1-34.3 11z" fill="#125268"/>${rc(-33,11,66,2,'#fff9d1')}${rc(-14,18,28,2,b)}${rc(-7,24,14,2,b)}</g><circle class="vpin-dim" r="36"/><circle class="vpin-ring" r="38"/></svg>`;
}

// 语义名 → [线形字形, 徽章体]
const SYS={shop:['bag','e-shop'],locker:['hanger','e-locker'],tasks:['todo','e-tasks'],checkin:['calendar','e-checkin'],
  achievements:['cup','e-medal'],trophy:['cup','e-medal'],rank:['podium','e-rank'],settings:['cog','e-gear'],gear:['cog','e-gear'],
  lock:['padlock','e-lock'],pause:['pausebars','pausebars'],mystery:['question','question'],ad:['play','play']};

/** 取图标。cls 追加到 class 上。位图返回 <i>，字形返回 <svg>，两者都带 .ic。 */
export function icon(name,cls=''){
  const c=cls?' '+cls:'';
  if(SYS[name])name=SYS[name][look.icons==='badge'?1:0];
  if(BITMAP.indexOf(name)>=0)return `<i class="ic ic-b ic-${name}${c}"></i>`;
  if(E[name])return `<svg class="ic ic-e${c}" viewBox="0 0 48 48" aria-hidden="true">${E[name]}</svg>`.replace(/(\d\.\d)00\b/g,'$1');
  return `<svg class="ic ic-g${G[name]?'':' ic-missing'}${c}" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${G[name]||G.question}</svg>`.replace(/(\d\.\d)00\b/g,'$1');
}

export const ICON_NAMES=BITMAP.concat(Object.keys(SYS),Object.keys(G),Object.keys(E));
