// 界面层入口。
// createUI(root, emit) 在 root 里搭好四层容器并做事件委托：
//   base  常驻一层（主界面或泳中 HUD），不拦截空白处的触摸，3D 画布照常收到手势
//   panel 整块面板（商店、成就…），带蒙层
//   pop   弹出（奖励、确认框），盖在面板之上
//   toasts 飘字：平时在顶部一行控件的下面；开着面板时在面板标题栏的下面；开着弹窗时挪到屏幕底边，不压任何标题
// 所有可点元素带 data-act / data-arg，统一回调 emit(act, arg, element)。
// 图片都在 img/ 下，由 ui.css 用相对路径引用，脚本里不出现图片地址。
import {el,esc,countFrame} from './dom.js';
import {icon} from './icons.js';
import {renderPortrait} from './screens/popups.js';

export {motion,countFrame,runCounts} from './dom.js';

export * from './screens/lobby.js';
export * from './screens/result.js';
export * from './screens/swimmer.js';
export * from './screens/pause.js';
export * from './screens/popups.js';
export * from './screens/competition.js';

export function createUI(root,emit=()=>{},changed){
  root.classList.add('pc');
  root.innerHTML='<div class="pc-layer" data-layer="base"></div><div class="pc-layer" data-layer="panel"></div><div class="pc-layer" data-layer="pop"></div><div class="toasts"></div>';
  const layers={};
  root.querySelectorAll('[data-layer]').forEach(n=>layers[n.dataset.layer]=n);
  const toasts=root.querySelector('.toasts');
  let turn=null,portraitOn=false;
  let pouring=null,armed=null;
  function syncInert(){
    const pop=!!layers.pop.firstElementChild;
    layers.pop.toggleAttribute('inert',portraitOn);
    layers.panel.toggleAttribute('inert',portraitOn||pop);
    layers.base.toggleAttribute('inert',portraitOn||pop||!!layers.panel.firstElementChild);
  }
  root.addEventListener('pointerdown',e=>{
    if(e.isPrimary)armed=e.target.closest('[data-act]');
    const tap=e.target.closest('[data-act="pour"]');
    if(!tap||tap.disabled||pouring||!e.isPrimary||e.button!==0)return;
    tap.setPointerCapture(e.pointerId);pouring={tap,id:e.pointerId};
    emit('pour','down',tap);
  });
  function release(e){
    if(e.type==='pointercancel'&&e.isPrimary)armed=null;
    if(e.pointerId!==pouring?.id)return;
    const {tap}=pouring;pouring=null;
    if(root.contains(tap))emit('pour',e.type==='pointerup'?'up':'cancel',tap);
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(type,release);
  root.addEventListener('click',e=>{
    const t=e.target.closest('[data-act]');
    // A touch release can synthesize a click on the new button underneath a replaced panel.
    // Only the button the player actually pressed can consume that click. Keyboard activation has detail 0.
    if(e.detail){
      const pressed=armed;armed=null;
      if(t!==pressed||t?.dataset.act==='pour')return;
    }
    if(t&&root.contains(t)&&!t.disabled){
      for(const n of toasts.querySelectorAll('.toast-warn'))n.remove();
      emit(t.dataset.act,t.dataset.arg||'',t);
    }
  });
  return {
    root,
    /**
     * 宿主右上角菜单胶囊的位置（TapTap：tap.getMenuButtonBoundingClientRect() 的返回值，单位是 CSS 像素）。
     * 界面据此让出右上角；不调用时按 88×34、离安全区上、右各 16 估。没有胶囊的平台传 null。
     */
    setCapsule(rect){
      const st=root.style,w=root.clientWidth||window.innerWidth;
      const v=rect&&rect.width>0?{w:rect.width,h:rect.height,t:rect.top,r:Math.max(0,w-rect.right)}:rect===null?{w:0,h:0,t:0,r:0}:null;
      ['w','h','t'].forEach(k=>v?st.setProperty('--cap-'+k,v[k]+'px'):st.removeProperty('--cap-'+k));
      v?st.setProperty('--cap-right',v.r+'px'):st.removeProperty('--cap-right');
    },
    /**
     * 把某一层换成新节点；node 为空则清空该层。滚动位置按 .scroll 容器顺序尽量保留。
     * again 为真表示同一个界面换了数据重画（切页签、领了一项、拨了开关）：新节点直接落在终态，不再播入场动画，
     * 数字也不重新跳，按钮从第一帧起就在原位。领奖演出例外：接连两张不同的奖励是两次演出（按节点上的 data-sig 区分）。
     */
    show(layer,node,again=false){
      const host=layers[layer],old=host.firstElementChild;
      if(armed&&host.contains(armed))armed=null;
      const keep=again&&old?[...old.querySelectorAll('.scroll')].map(s=>[s.scrollTop,s.dataset.key]):[];
      if(again&&node&&old&&node.dataset.sig===old.dataset.sig){node.classList.add('still');countFrame(node,1e9);}
      host.textContent='';
      if(layer==='panel'){
        pouring=null;
        root.classList.toggle('has-panel',!!node);
        if(node&&(!again||node.classList.contains('print')||node.classList.contains('full-card')))toasts.replaceChildren();
      }
      if(layer==='pop'){
        root.classList.toggle('has-pop',!!node);
        root.classList.toggle('pool-wait',!!node?.classList.contains('pop-load'));
      }
      if(node){
        if(layer==='base'&&node.classList.contains('hud'))toasts.replaceChildren();
        host.appendChild(node);
        host.querySelectorAll('.scroll').forEach((s,i)=>{const [top,key]=keep[i]||[];if(top&&s.dataset.key===key)s.scrollTop=top;});
      }
      // Only the front layer accepts input or exposes buttons to assistive technology.
      if(layer!=='base')syncInert();
      changed?.();
    },
    /** 竖屏提示：on 为真时盖住整个界面（包括面板和弹窗），横回来再收起。 */
    portrait(on){
      portraitOn=!!on;
      if(portraitOn&&!turn)root.appendChild(turn=renderPortrait());
      if(turn)turn.classList.toggle('on',portraitOn);
      syncInert();
    },
    /** 飘字。tone: '' | 'good' | 'warn'；hold 为停留毫秒数，0 表示不自动消失。 */
    toast(text,{tone='',ic='',hold=2400}={}){
      const n=el(`<div class="toast${tone?' toast-'+tone:''}">${ic?icon(ic):''}<span>${esc(text)}</span></div>`);
      if(root.classList.contains('has-panel'))toasts.replaceChildren(n);
      else{toasts.appendChild(n);while(toasts.children.length>2)toasts.firstChild.remove();}
      if(hold)setTimeout(()=>n.remove(),hold);
      return n;
    }
  };
}
