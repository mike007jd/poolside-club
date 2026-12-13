// 图标。两类：
//   实物（金币、泳券、宝箱、奖杯…）是生成的写实位图，放在 img/ 下，由 ui.css 里的 .ic-<名字> 以背景图给出，
//     这里只输出带类名的 <i>，不写图片地址（地址跟着样式表走，构建时好处理）。
//   控制符号（关闭、勾、加号、刷新…）是单色线形字形，颜色跟随文字（currentColor），不带描边和色块。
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
  star:`<path d="M24 4l6 12.300 13.600 2-9.800 9.600 2.300 13.500L24 35l-12.100 6.400 2.300-13.500-9.800-9.600 13.600-2z" ${F}/>`
};

/** 取图标。cls 追加到 class 上。位图返回 <i>，字形返回 <svg>，两者都带 .ic。 */
export function icon(name,cls=''){
  const c=cls?' '+cls:'';
  if(BITMAP.indexOf(name)>=0)return `<i class="ic ic-b ic-${name}${c}"></i>`;
  return `<svg class="ic ic-g${c}" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${G[name]||G.question}</svg>`.replace(/(\d\.\d)00\b/g,'$1');
}

export const ICON_NAMES=BITMAP.concat(Object.keys(G));
