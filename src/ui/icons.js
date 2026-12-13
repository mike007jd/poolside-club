// 图标。两类：
//   实物（金币、泳券、宝箱、腕饰…）是生成的写实位图，放在 img/ 下，由 ui.css 里的 .ic-<名字> 以背景图给出，
//     这里只输出带类名的 <i>，不写图片地址（地址跟着样式表走，构建时好处理）。
//   入口与控制符号（商店、任务、关闭、勾、加号…）是同一套单色粗线字形，颜色跟随文字（currentColor），不带底托和色块。
//     主界面入口栏、泳中 HUD、商店用的是这一套：bag 商店 / hanger 更衣室 / todo 任务 / calendar 签到 / cup 成就 /
//     podium 排行 / cog 设置 / padlock 锁 / pausebars 暂停 / next 前进。
// 全部用 icon(name) 取字符串；尺寸由外层 font-size 决定（1em 见方）。
const BITMAP=['coin','ticket','xp','checkin','tasks','trophy','rank','shop','locker','gear','chest','gift','ad','lock','pause','crown','medal','buoy','time','bolt','watch','goggles','drop','mystery','band','hand'];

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
  pausebars:`<rect x="11" y="8" width="9.500" height="32" rx="2.500" ${F}/><rect x="27.500" y="8" width="9.500" height="32" rx="2.500" ${F}/>`,
  next:'<path d="M18 9l15 15-15 15"/>'
};

/** 取图标。cls 追加到 class 上。位图返回 <i>，字形返回 <svg>，两者都带 .ic。 */
export function icon(name,cls=''){
  const c=cls?' '+cls:'';
  if(BITMAP.indexOf(name)>=0)return `<i class="ic ic-b ic-${name}${c}"></i>`;
  return `<svg class="ic ic-g${c}" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${G[name]||G.question}</svg>`.replace(/(\d\.\d)00\b/g,'$1');
}

export const ICON_NAMES=BITMAP.concat(Object.keys(G));
