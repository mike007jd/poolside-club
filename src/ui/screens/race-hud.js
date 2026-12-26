import {el,esc,cx,pct,num,setText as set} from '../dom.js';
import {icon} from '../icons.js';

export const guide=`<div class="aim" hidden><i></i><b></b></div><div class="aim-fx" hidden></div>`;
export const pauseKey=`<button class="tap hud-pause" data-act="pause" aria-label="暂停">${icon('pause')}</button>`;
// 行内样式按上次写入的原串比较（读回 style 会被规范化），值没变就不写。
const style=(e,key,node,prop,value)=>{if(e[key]!==value){e[key]=value;node.style.setProperty(prop,value);}};
const cache=new WeakMap();
function elements(node){
  let result=cache.get(node);
  if(!result){
    result={};for(const e of node.querySelectorAll('[data-read]'))result[e.dataset.read]=e;
    result.aim=node.querySelector('.aim');result.fx=node.querySelector('.aim-fx');
    result.label=result.aim?.querySelector('b');cache.set(node,result);
  }
  return result;
}
export function updateGuide(node,mark,feedback){
  const e=elements(node),{aim,label,fx}=e;
  if(!aim)return;
  if(aim.hidden===!!mark)aim.hidden=!mark;
  if(mark){
    const cls=cx('aim','aim-'+(mark.side<0?'left':mark.side>0?'right':'wall'),mark.stroke&&'aim-stroke',mark.ready&&'ready',mark.perfect&&'perfect');
    if(aim.className!==cls)aim.className=cls;
    style(e,'_aim',aim,'--aim',mark.scale.toFixed(3));
    set(label,mark.label);
  }
  if(fx.hidden===!!feedback)fx.hidden=!feedback;
  if(feedback&&fx.dataset.at!==String(feedback.at)){
    fx.dataset.at=feedback.at;
    fx.className=cx('aim-fx',feedback.perfect&&'perfect',feedback.stroke&&'aim-stroke','aim-'+(feedback.side<0?'left':feedback.side>0?'right':'wall'));
    fx.textContent='';fx.appendChild(el(`<b>${esc(feedback.text)}</b>`));
  }
}
export function renderRaceHud(d){
  return el(`<div class="scr hud racing">
  <div class="hud-tl">
    ${pauseKey}
    <div class="race-read">
      <div class="race-metric"><b class="n" data-read="value">${num(d.primary)}</b><small>${esc(d.unit)}</small></div>
      <span class="race-project">${d.featured?'主赛 · ':''}${esc(d.name)}</span>
      <span data-read="detail">${esc(d.detail)}</span>
    </div>
  </div>
  <div class="race-clock"><div class="race-metric">${icon('time')}<b class="n" data-read="time">${d.time}</b><small>秒</small></div>
    <span class="race-line"><i data-read="progress"></i>${d.ghost!=null?'<em data-read="ghost"></em>':''}</span>
  </div>
  <div class="race-speed">
    <div class="race-metric"><b data-read="speed" class="n">${d.speed}</b><small>m/s</small><span data-read="gear">${d.gear}</span></div>
    <span class="race-power">体力<i><b data-read="stamina"></b></i></span>
  </div>
  <div class="race-tip" data-read="hint">${esc(d.hint)}</div>
  <div class="learn-sides" data-read="intro"><i>左</i><i>右</i></div>
  ${guide}</div>`);
}
export function updateRaceHud(node,d){
  const e=elements(node);
  // The stopwatch changes nearly every frame. Keep its Text node alive.
  const clock=e.time.firstChild;
  if(clock.data!==d.time)clock.data=d.time;
  set(e.value,num(d.primary));set(e.speed,d.speed);set(e.gear,d.gear);set(e.detail,d.detail);
  style(e,'_progress',e.progress,'transform','scaleX('+d.progress.toFixed(4)+')');
  style(e,'_stamina',e.stamina,'transform','scaleX('+d.stamina.toFixed(3)+')');
  if(e.ghost)style(e,'_ghost',e.ghost,'left',pct(d.ghost,1));
  node.classList.toggle('low',d.stamina<.2);
  node.classList.toggle('urgent',d.urgent);
  node.classList.toggle('finished',d.done);
  set(e.hint,d.hint);
  if(e.keyboard!==d.keyboard){
    e.keyboard=d.keyboard;
    set(e.intro.children[0],d.keyboard?'A':'左');set(e.intro.children[1],d.keyboard?'D':'右');
  }
  if(e.intro.hidden===d.idle)e.intro.hidden=!d.idle;
  updateGuide(node,d.mark,d.feedback);
}

// Thumb markers are decorative. Only the explicit skip control takes input.
const LESSONS={
  alternate:['左右各点一下，开始游泳','pulse'],
  left:['再点左边，换左手','pulse left'],right:['再点右边，换右手','pulse right'],
  pull:['从水面往下划，手臂更有力','drag one'],
  pair:['双手同时下划，试试合划加速','drag'],
  success:['合划成功！松手滑行恢复体力',''],
  continue:['交替轻点，也可以单指左右滑','pulse'],
  glide:['游向对岸，靠近池壁会自动转身',''],
  wall:['准备转身，留意中间的双圈',''],
  kick:['双圈重合时，轻点屏幕蹬壁',''],
  link:['现在双手下划，接上蹬壁的速度','drag'],
  linked:['蹬壁接双划成功！',''],
  hold:['按住水面，开始蛙泳划臂','hold one'],
  release:['双圈重合时松手，蹬腿加速',''],
  again:['再按住划臂，接上下一次蹬腿','hold one'],
  pause:['游完一趟！点左上暂停，离馆接待客人','']
};
const KEYS={
  alternate:'交替按 A 和 D，开始游泳',left:'再按 A，换左手',right:'再按 D，换右手',
  pull:'按住 A 或 D 一小会，划得更有力',pair:'同时按住 A + D，合划加速',
  continue:'交替按 A / D，也可以用左右方向键',kick:'双圈重合时，按 W 或空格蹬壁',
  link:'现在同时按住 A + D，接双划',hold:'按住 W 或空格，开始蛙泳划臂',
  release:'双圈重合时松开，蹬腿加速',again:'再按住空格，接下一次划臂',
  pause:'游完一趟！按 Esc 暂停，离馆领奖'
};
export function updateLesson(node,step,keyboard=false){
  const e=elements(node);
  if(e.step===step&&e.useKeys===keyboard)return;
  e.step=step;e.useKeys=keyboard;
  node.classList.toggle('coaching',!!step);
  if(!step){e.lesson?.remove();e.lesson=null;return;}
  if(!e.lesson){
    e.lesson=el(`<div class="lesson"><i></i><i></i><div><b aria-live="polite"></b><button class="tap" data-act="skip-lesson">跳过教学</button></div></div>`);
    node.appendChild(e.lesson);
  }
  const [text,gesture]=LESSONS[step];
  // The single-finger demo may already be halfway down. Start both sides in sync.
  const pair=step==='pair'||step==='link';
  if(pair)for(const dot of e.lesson.querySelectorAll('i'))dot.replaceWith(dot.cloneNode(false));
  const dots=e.lesson.children;
  set(dots[0],keyboard?'A':'');set(dots[1],keyboard?'D':'');
  e.lesson.className=keyboard?'lesson key-demo '+(step==='pull'||pair?'pulse'+(pair?' together':''):gesture==='hold one'?'':gesture):'lesson '+gesture;
  set(e.lesson.querySelector('b'),keyboard&&KEYS[step]||text);
}
