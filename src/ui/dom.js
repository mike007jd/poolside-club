// 极小的 DOM 工具：界面函数全部是「数据进、DOM 出」，这里只负责把字符串变成节点。
const ESC={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};

/** 转义来自数据的文本（玩家昵称等不可信内容必须经过它）。 */
export const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>ESC[c]);

/** HTML 字符串 → 单个根节点。 */
export function el(markup){
  const t=document.createElement('template');
  t.innerHTML=markup.trim();
  return t.content.firstElementChild;
}

/** 千分位整数：12480 → 12,480。 */
export const num=v=>Math.floor(Number(v)||0).toString().replace(/\B(?=(\d{3})+$)/g,',');

/** 整数千分位、小数原样保留（成就 / 任务进度通用）。 */
export const fmt=v=>Number.isInteger(v)?num(v):String(v);

/** 北京日序号 → YYYY.MM.DD；非法输入返回空串。 */
export function dateText(day){
  if(!Number.isSafeInteger(day))return '';
  const d=new Date(day*86400000);
  return Number.isFinite(d.valueOf())?d.toISOString().slice(0,10).replace(/-/g,'.'):'';
}

/** 紧凑数字，用于窄位：12480 → 1.2万。 */
export const compact=v=>{
  v=Math.floor(Number(v)||0);
  if(v<10000)return num(v);
  const w=v/10000;
  return (w<100?w.toFixed(1).replace(/\.0$/,''):Math.floor(w))+'万';
};

/** 秒 → 1:05 或 1:02:03；满两天写成「3 天 4 时」。 */
export const clock=s=>{
  s=Math.max(0,Math.floor(s));
  const h=Math.floor(s/3600),m=Math.floor(s%3600/60),p=x=>String(x).padStart(2,'0');
  if(h>=48)return Math.floor(h/24)+' 天 '+h%24+' 时';
  return h?h+':'+p(m)+':'+p(s%60):m+':'+p(s%60);
};

/** 0–1 的进度，转成百分比字符串。 */
export const pct=(v,max)=>Math.max(0,Math.min(100,max?v/max*100:0)).toFixed(1)+'%';

/** 条件类名拼接。 */
export const cx=(...a)=>a.filter(Boolean).join(' ');

/** 逐帧更新用：文字变了才写，免得每帧都动 DOM。 */
export const setText=(node,value)=>{if(node.textContent!==String(value))node.textContent=value;};

/**
 * 数字跳动。带 data-count 的元素从 data-from（默认 0）数到 data-count：data-delay / data-dur 毫秒，data-prefix 前缀，data-fixed 小数位。
 * 标记里写的就是终值，所以不跑脚本、关动效、截静帧时看到的都是准确的数。
 * motion.on 为 false（宿主关了动效，或系统设置了减弱动效）时不跳。
 */
export const motion={on:!(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches)};
const shown=(n,v)=>(n.dataset.prefix||'')+(n.dataset.fixed?v.toFixed(+n.dataset.fixed):num(Math.round(v)));
/** 把 root 里所有跳动的数字摆到第 ms 毫秒的样子（预览逐帧看用；正常播放由 runCounts 驱动）。 */
export function countFrame(root,ms){
  let busy=false;
  root.querySelectorAll('[data-count]').forEach(n=>{
    const to=+n.dataset.count,from=+n.dataset.from||0,delay=+n.dataset.delay||0,dur=+n.dataset.dur||700;
    const k=Math.max(0,Math.min(1,(ms-delay)/dur));
    if(k<1)busy=true;
    n.textContent=shown(n,from+(to-from)*(1-Math.pow(1-k,3)));
  });
  return busy;
}
/** 节点挂上页面后开始跳。 */
export function runCounts(root){
  if(!motion.on||typeof requestAnimationFrame!=='function'||!root.querySelector('[data-count]'))return root;
  let t0=0;
  const step=t=>{
    if(!motion.on||root.classList.contains('still'))return void countFrame(root,1e9);
    if(!t0)t0=t;
    if(countFrame(root,t-t0)&&(root.isConnected||t-t0<200))requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return root;
}
