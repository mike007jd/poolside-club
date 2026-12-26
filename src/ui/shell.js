// 界面层入口。
// createUI(root, emit) 在 root 里搭好四层容器并做事件委托：
//   base  常驻一层（主界面或泳中 HUD），不拦截空白处的触摸，3D 画布照常收到手势
//   panel 整块面板（商店、成就…），带蒙层
//   pop   弹出（奖励、确认框），盖在面板之上
//   toasts 飘字：平时在顶部一行控件的下面；开着面板时在面板标题栏的下面；开着弹窗时挪到屏幕底边，不压任何标题
// 所有可点元素带 data-act / data-arg，统一回调 emit(act, arg, element)。
// 图片都在 img/ 下，由 ui.css 用相对路径引用，脚本里不出现图片地址。
import {el,esc,countFrame,motion,compact} from './dom.js';
import {icon} from './icons.js';
import {renderPortrait} from './screens/popups.js';

export {motion,countFrame,runCounts} from './dom.js';

export * from './screens/swimmer.js';
export {renderBusy,renderPortrait,renderLoading,updateLoading,renderLoadFail} from './screens/popups.js';

// 同屏换物只动选中的物品，按钮的实际触摸位置保持不变。
const reveal={duration:230,easing:'cubic-bezier(.18,.78,.23,1)'};
const tapFeedback={duration:165,easing:'ease-out'};
function dressMotion(node,old){
  if(!motion.on||!node.animate)return;
  const pop=el=>el?.animate([{transform:'scale(.82)'},{transform:'scale(1.06)',offset:.65},{transform:'scale(1)'}],tapFeedback);
  const slide=(el,from)=>el?.animate([{opacity:.25,transform:from},{opacity:1,transform:'none'}],reveal);
  const changed=selector=>node.querySelector(selector)?.dataset.arg!==old?.querySelector(selector)?.dataset.arg;
  if(node.matches('.mirror')){
    if(!old?.matches('.mirror')){
      node.querySelector('.mirror-tabs').animate([{opacity:.25,transform:'translate(-1rem,-50%)'},{opacity:1,transform:'translateY(-50%)'}],reveal);
      slide(node.querySelector('.mirror-footer'),'translateY(1.3rem)');
    }else if(changed('.mirror-tab.on')){
      slide(node.querySelector('.mirror-rail'),'translateX(.85rem)');
    }else if(changed('.mirror-piece.on')){
      pop(node.querySelector('.mirror-piece.on .art'));
    }else if(changed('.mirror-piece.worn')){
      pop(node.querySelector('.mirror-worn .ic'));
    }
  }else if(node.querySelector('.wardrobe')){
    if(changed('.vtab.on'))slide(node.querySelector('.ggrid'),'translateY(.7rem)');
    if(changed('.gcard.on'))slide(node.querySelector('.gstage-art'),'translateX(1.2rem) scale(.94)');
  }else if(node.querySelector('.avgrid')){
    if(!old?.querySelector('.avgrid')){
      node.querySelectorAll('.avc-face').forEach((face,i)=>face.animate(
        [{opacity:.35,transform:'scale(.91)'},{opacity:1,transform:'none'}],{...reveal,delay:Math.min(i,11)*12,fill:'backwards'}));
    }else if(changed('.avc.on'))pop(node.querySelector('.avc-ok'));
  }
}

// Follow the real wallet change, never a promised amount on the button.
// These elements live inside their panel so navigating away cancels the flight.
function credit(panel,old,source){
  if(!source||!old||!motion.on||!panel.animate)return;
  const receipt=panel.querySelector('.reward-receipt');
  let paid=receipt&&receipt.textContent!==old.querySelector('.reward-receipt')?.textContent;
  for(const kind of ['coin','ticket']){
    const selector='.pill-'+kind+' [data-balance]';
    const before=old.querySelector(selector)?.dataset.balance,label=panel.querySelector(selector);
    if(!before||!label?.dataset.balance)continue;
    const from=+before,to=+label.dataset.balance;
    if(!(to>from))continue;
    paid=true;
    const target=label.closest('.pill'),rect=target.querySelector('.ic-main').getBoundingClientRect();
    const dx=rect.x+rect.width/2-source.x,dy=rect.y+rect.height/2-source.y;
    const n=Math.min(6,Math.ceil(Math.log2(to-from+1)));
    for(let i=0;i<n;i++){
      const bit=el(`<span aria-hidden="true" class="credit-fly">${icon(kind)}</span>`);
      bit.style.left=source.x+'px';bit.style.top=source.y+'px';
      panel.appendChild(bit);
      const pose=(x,y,k)=>'translate3d('+x+'px,'+y+'px,0) scale('+k+')';
      const anim=bit.animate([
        {opacity:0,transform:pose(0,0,.55)},
        {opacity:1,transform:pose(dx*.12+(i-n/2)*12,dy*.18-16-(i%3)*7,1.24),offset:.25},
        {opacity:1,transform:pose(dx,dy,.78)}
      ],{duration:390,delay:32*i,fill:'both',easing:'ease-in'});
      anim.onfinish=()=>bit.remove();
    }
    target.animate([{transform:'scale(1)'},{transform:'scale(1.16)'},{transform:'scale(1)'}],{duration:330,delay:365});
    // Values in the ledger are final before the first frame of feedback.
    const start=performance.now()+280;
    function step(t){
      if(!panel.isConnected)return;
      const u=Math.max(0,Math.min(1,(t-start)/390));
      label.textContent=compact(Math.round(from+(to-from)*(1-(1-u)**3)));
      if(u<1)requestAnimationFrame(step);
    }
    step(start);
  }
  if(paid&&receipt)receipt.animate([{opacity:.4,transform:'translateY(.55rem)'},{opacity:1,transform:'none'}],reveal);
}

export function createUI(root,emit=()=>{},changed){
  root.classList.add('pc');
  root.innerHTML='<div class="pc-layer" data-layer="base"></div><div class="pc-layer" data-layer="panel"></div><div class="pc-layer" data-layer="pop"></div><div class="toasts"></div>';
  const layers={};
  root.querySelectorAll('[data-layer]').forEach(n=>layers[n.dataset.layer]=n);
  // The swimmer selector needs no panel animations. The club attaches them on takeover.
  let progress;
  const toasts=root.querySelector('.toasts');
  let turn=null,portraitOn=false;
  let pouring=null,armed=null,x=0,y=0,source=null,inClick=null,guard=null;
  const guarded=e=>!!guard&&performance.now()<guard.until&&Math.hypot((e.clientX||0)-guard.x,(e.clientY||0)-guard.y)<=48;
  function syncInert(){
    const pop=!!layers.pop.firstElementChild;
    const inert=(node,on)=>on?node.setAttribute('inert',''):node.removeAttribute('inert');
    inert(layers.pop,portraitOn);
    inert(layers.panel,portraitOn||pop);
    inert(layers.base,portraitOn||pop||!!layers.panel.firstElementChild);
  }
  // 只在倒饮料时跟踪按下它的那根手指或按键。失焦、换面板时解绑。
  const pourEvents=['pointerup','pointercancel','lostpointercapture','keyup','blur'];
  function startPour(tap,id){
    pouring={tap,id};
    for(const type of pourEvents)window.addEventListener(type,release,true);
    document.addEventListener('visibilitychange',release);
    emit('pour','down',tap);
  }
  function endPour(phase){
    if(!pouring)return;
    const {tap}=pouring;pouring=null;
    for(const type of pourEvents)window.removeEventListener(type,release,true);
    document.removeEventListener('visibilitychange',release);
    if(phase&&root.contains(tap))emit('pour',phase,tap);
  }
  function release(e){
    if(!pouring)return;
    if(e.type==='visibilitychange'){if(document.hidden)endPour('cancel');return;}
    if(e.type==='blur'){
      if(e.target===window||(e.target===pouring.tap&&typeof pouring.id==='string'))endPour('cancel');
      return;
    }
    if((e.type==='keyup'?e.key:e.pointerId)!==pouring.id)return;
    if(e.type==='keyup')e.preventDefault();
    endPour(e.type==='pointerup'||e.type==='keyup'?'up':'cancel');
  }
  root.addEventListener('keydown',e=>{
    if((e.key!==' '&&e.key!=='Enter')||e.altKey||e.metaKey||e.ctrlKey)return;
    const tap=e.target.closest('[data-act="pour"]');
    if(!tap||tap.disabled)return;
    e.preventDefault();
    if(!e.repeat&&!pouring)startPour(tap,e.key);
  });
  root.addEventListener('pointerdown',e=>{
    if(e.isPrimary){
      if(guarded(e)){armed=null;return;}
      armed=e.target.closest('[data-act]');x=e.clientX;y=e.clientY;
    }
    const tap=e.target.closest('[data-act="pour"]');
    if(!tap||tap.disabled||pouring||!e.isPrimary||e.button!==0)return;
    try{tap.setPointerCapture(e.pointerId);}catch{/* 旧内核仍由窗口接收松手 */}
    startPour(tap,e.pointerId);
  });
  root.addEventListener('pointermove',e=>{
    if(e.isPrimary&&armed?.dataset.placement&&Math.hypot(e.clientX-x,e.clientY-y)>10)armed=null;
  });
  root.addEventListener('pointercancel',e=>{if(e.isPrimary)armed=null;});
  root.addEventListener('click',e=>{
    const t=e.target.closest('[data-act]');
    // A touch release can synthesize a click on the new button underneath a replaced panel.
    // Only the button the player actually pressed can consume that click. Keyboard activation has detail 0.
    if(e.detail){
      const pressed=armed;armed=null;
      if(guarded(e)||t!==pressed)return;
    }
    if(t?.dataset.act==='pour')return;
    if(t&&root.contains(t)&&!t.disabled){
      for(const n of toasts.querySelectorAll('.toast-warn'))n.remove();
      source=null;
      if(motion.on&&t.closest('.rewards')){
        const r=t.getBoundingClientRect();
        source={x:r.left+r.width/2,y:r.top+r.height/2};
      }
      inClick=e.detail?{x:e.clientX||x,y:e.clientY||y}:null;
      try{emit(t.dataset.act,t.dataset.arg||'',t,e.isTrusted);}
      finally{inClick=null;}
    }
  });
  return {
    root,offersChanged:changed,
    resetPress(){armed=null;endPour();},
    useProgressMotion(factory){progress=factory(layers);},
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
    setSafeArea(s){
      const st=root.style;
      s&&['top','right','bottom','left'].forEach(k=>s[k]>0?st.setProperty('--s'+k[0],s[k]+'px'):st.removeProperty('--s'+k[0]));
    },
    /**
     * 把某一层换成新节点；node 为空则清空该层。滚动位置按 .scroll 容器顺序尽量保留。
     * again 为真表示同一个界面换了数据重画（切页签、领了一项、拨了开关）：新节点直接落在终态，不再播入场动画，
     * 数字也不重新跳，按钮从第一帧起就在原位。领奖演出例外：接连两张不同的奖励是两次演出（按节点上的 data-sig 区分）。
     */
    show(layer,node,again=false){
      const host=layers[layer],old=host.firstElementChild;
      // The controller can arrive between pointerdown and click on the streamed selection.
      if(old?.classList.contains('welcome')&&node?.isEqualNode(old))return;
      if(armed&&host.contains(armed))armed=null;
      const keep=again&&old?[...old.querySelectorAll('.scroll')].map(s=>[s.scrollTop,s.dataset.key,s.scrollLeft]):[];
      const focus=again&&old?.contains(document.activeElement)&&document.activeElement.matches(':focus-visible')?document.activeElement.dataset:null;
      if(again&&node&&old&&node.dataset.sig===old.dataset.sig){node.classList.add('still');countFrame(node,1e9);}
      if(layer!=='base'&&old&&(!node||!again)&&inClick)guard={x:inClick.x,y:inClick.y,until:performance.now()+280};
      old?._cleanup?.();
      host.textContent='';
      if(layer==='panel'){
        endPour();
        root.classList.toggle('has-panel',!!node);
        if(node&&(!again||node.classList.contains('print')||node.classList.contains('full-card')))toasts.textContent='';
      }
      if(layer==='pop'){
        root.classList.toggle('has-pop',!!node);
        root.classList.toggle('pool-wait',!!node?.classList.contains('pop-load'));
      }
      if(node){
        if(layer==='base'&&node.classList.contains('hud'))toasts.textContent='';
        host.appendChild(node);
        if(layer==='panel'){
          if(again&&source&&node.querySelector('.rewards'))credit(node,old,source);
          source=null;
        }
        host.querySelectorAll('.scroll').forEach((s,i)=>{
          const [top,key,left]=keep[i]||[];
          if(s.dataset.key===key&&keep[i]){s.scrollTop=top;s.scrollLeft=left;}
        });
        if(layer==='panel'){
          const selected=node.querySelector('.mirror-piece.on');
          if(selected&&typeof requestAnimationFrame==='function'){
            requestAnimationFrame(()=>{if(selected.isConnected)selected.scrollIntoView({block:'nearest',inline:'nearest'});});
          }else selected?.scrollIntoView({block:'nearest',inline:'nearest'});
          if(focus){
            const target=[...node.querySelectorAll('[data-act]')].find(b=>b.dataset.act===focus.act&&b.dataset.arg===focus.arg);
            (target||selected)?.focus({preventScroll:true});
          }
          dressMotion(node,old);
        }
      }
      // Only the front layer accepts input or exposes buttons to assistive technology.
      if(layer!=='base'){syncInert();progress?.(layer,node,old,again);}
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
      if(root.classList.contains('has-panel')){toasts.textContent='';toasts.appendChild(n);}
      else{toasts.appendChild(n);while(toasts.children.length>2)toasts.firstChild.remove();}
      if(hold)setTimeout(()=>n.remove(),hold);
      return n;
    }
  };
}
