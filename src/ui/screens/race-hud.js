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
    fx.replaceChildren(el(`<b>${esc(feedback.text)}</b>`));
  }
}
export function renderRaceHud(d){
  return el(`<div class="scr hud racing">
  <div class="hud-tl">
    ${pauseKey}
    <div class="race-read">
      <div class="race-metric"><b class="n" data-read="value">${num(d.primary)}</b><small>${esc(d.unit)}</small></div>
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
  set(e.value,num(d.primary));set(e.time,d.time);set(e.speed,d.speed);set(e.gear,d.gear);set(e.detail,d.detail);
  style(e,'_progress',e.progress,'transform','scaleX('+d.progress.toFixed(4)+')');
  style(e,'_stamina',e.stamina,'transform','scaleX('+d.stamina.toFixed(3)+')');
  if(e.ghost)style(e,'_ghost',e.ghost,'left',pct(d.ghost,1));
  node.classList.toggle('low',d.stamina<.2);
  node.classList.toggle('urgent',d.urgent);
  node.classList.toggle('finished',d.done);
  set(e.hint,d.hint);
  if(e.intro.hidden===d.idle)e.intro.hidden=!d.idle;
  updateGuide(node,d.mark,d.feedback);
}
