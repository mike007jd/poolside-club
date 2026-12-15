// Motion follows the committed panel state. Never use an animation handler to grant a reward.
import {motion} from './dom.js';

const settle={duration:265,easing:'cubic-bezier(.18,.78,.23,1)',fill:'backwards'};
const press={duration:215,easing:'ease-out'};
const animate=(item,frames,timing)=>item?.animate?.(frames,timing);
const mark=(item,delay=0)=>animate(item,[
  {transform:'scale(.72)',opacity:.35},{transform:'scale(1.14)',offset:.62},{transform:'none',opacity:1}
],{...press,delay,fill:'backwards'});
const reveal=(item,from,delay=0)=>animate(item,[{transform:from,opacity:.28},{transform:'none',opacity:1}],{...settle,delay});
function fill(bar,from=0,delay=0){
  if(!bar||from>=1)return;
  animate(bar,[{transform:'scaleX('+from+')',transformOrigin:'left'},{transform:'scaleX(1)',transformOrigin:'left'}],
    {...settle,delay,duration:410});
}
function count(label,from,to){
  if(!(to>from))return;
  const start=performance.now();
  function frame(t){
    if(!label.isConnected)return;
    const u=motion.on?Math.min(1,Math.max(0,(t-start)/410)):1;
    label.textContent=String(Math.round(from+(to-from)*(1-(1-u)**3)));
    if(u<1)requestAnimationFrame(frame);
  }
  frame(start);
}
function tabs(board,previous){
  const selector='[data-act=tab]';
  const current=board.querySelector(selector+'.on'),old=previous?.querySelector(selector+'.on');
  if(!current||current.dataset.arg===old?.dataset.arg)return 0;
  const all=[...board.querySelectorAll(selector)];
  const i=all.indexOf(current),j=all.findIndex(b=>b.dataset.arg===old?.dataset.arg);
  mark(current.querySelector('.ic'));
  if(old&&!current.querySelector('.ic'))animate(current,[{opacity:.55},{opacity:1}],press);
  return i<j?-1:1;
}
function listMotion(board,previous,dir){
  const list=board.querySelector('.tlist,.alist,.reward-list');
  if(!list)return;
  const before=previous?.querySelector('.tlist,.alist,.reward-list');
  const enter=!before||!!dir;
  const prior=new Map();
  if(!enter)for(const r of before.children)if(r.dataset.row)prior.set(r.dataset.row,r);
  const rows=list.children;
  // Only touch the first visible rows. No layout reads on the hidden achievement tiers.
  const layout=getComputedStyle(list);
  const cols=layout.gridTemplateColumns.split(' ').length;
  const stride=rows[cols]?.offsetTop-rows[0]?.offsetTop;
  const start=stride>0?Math.floor(list.scrollTop/stride)*cols:0;
  for(let i=start;i<Math.min(rows.length,start+Math.min(12,6*cols));i++){
    const r=rows[i],old=prior.get(r.dataset.row),delay=Math.floor((i-start)/cols)*33;
    if(enter){
      const offset=board.classList.contains('ach')?'translateY('+dir*.75+'rem)':'translateX('+(dir||1)*.9+'rem)';
      reveal(r,offset,delay);
      fill(r.querySelector('.bar-fill'),0,delay+55);
    }else if(!old||old.className!==r.className||old.querySelector('.trow-name')?.textContent!==r.querySelector('.trow-name')?.textContent){
      mark(r.querySelector('.adone,.tdone,.arow-ic,.trow-ic,.reward-icon'));
      fill(r.querySelector('.bar-fill'));
    }else if(old!==before.children[i])reveal(r,'translateY(.55rem)',delay/2);
  }
}
function activity(board,previous){
  const label=board.querySelector('.activity-value');
  if(!label)return;
  const prev=previous?.querySelector('.activity-value'),from=Number(prev?.dataset.value||0),to=+label.dataset.value;
  if(!prev||from!==to){
    count(label,from,to);
    fill(board.querySelector('.tact-track .bar-fill'),to?from/to:0);
  }
  const prior=previous?.querySelectorAll('.tnode');
  board.querySelectorAll('.tnode').forEach((chest,i)=>{
    const old=prior?.[i];
    if(!old||old.className!==chest.className){
      mark(chest.querySelector('.tnode-art'),old&&chest.classList.contains('ready')?295:i*45);
    }
  });
}
function stamp(board,previous){
  board.querySelectorAll('.cday').forEach((day,i)=>{
    if(!previous)reveal(day,'translateY(1.1rem)',i*36);
    if(!previous&&day.classList.contains('today'))mark(day.querySelector('.cday-art'),240);
    if(day.classList.contains('claimed')&&previous?.querySelector('.today')?.dataset.day===day.dataset.day){
      mark(day.querySelector('.cday-ok'),75);
      reveal(board.querySelector('.cfoot-t'),'translateY(.5rem)',155);
      animate(day,[{boxShadow:'inset 0 0 0 .2rem #fff'},{boxShadow:'inset 0 0 0 .2rem transparent'}],{duration:610});
    }
  });
}
function standings(board,previous,dir){
  const area=board.querySelector('.kboard'),old=previous?.querySelector('.kboard');
  if(!area)return;
  const same=old&&!dir&&area.dataset.state===old.dataset.state;
  if(!same||area.querySelector('.klist')?.dataset.key!==old?.querySelector('.klist')?.dataset.key){
    reveal(area.querySelector('.kplace'),'translateX(1rem)',95);
    reveal(area.querySelector('.kempty'),'translateX('+(dir||1)+'rem)');
    const list=area.querySelector('.klist');
    if(list){
      const stride=list.children[1]?.offsetTop-list.children[0]?.offsetTop;
      const first=stride>0?Math.max(0,Math.floor(list.scrollTop/stride)):0;
      for(let i=0;i<5;i++)reveal(list.children[first+i],'translateX(-.85rem)',i*39);
    }
  }
  const pick=area.querySelector('.picked');
  if(pick&&pick.dataset.arg!==old?.querySelector('.picked')?.dataset.arg){
    mark(pick.querySelector('.kchoice'));
    reveal(board.querySelector('.kr-actions .btn-main'),'translateY(.5rem)');
  }
}
function selection(board,previous){
  const changed=selector=>board.querySelector(selector)?.dataset.arg!==previous?.querySelector(selector)?.dataset.arg;
  if(board.classList.contains('events')){
    if(changed('.swim-event.on')){
      reveal(board.querySelector('.evt-title'),'translateX(.85rem)');
      reveal(board.querySelector('.evt-rule'),'translateX(.75rem)',48);
      board.querySelectorAll('.race-goal .ic').forEach((medal,i)=>mark(medal,95+i*45));
    }else if(changed('.race-goal.on')){
      mark(board.querySelector('.race-goal.on .ic'));
      reveal(board.querySelector('.evt-kicker span'),'translateY(.55rem)');
    }
  }
  if(board.classList.contains('logbook')){
    if(!previous)board.querySelectorAll('.log-day>span>i').forEach((bar,i)=>{
      animate(bar,[{transform:'scaleY(0)',transformOrigin:'bottom'},{transform:'scaleY(1)',transformOrigin:'bottom'}],
        {...settle,delay:i*35,duration:380});
    });
    if(changed('.log-day.on'))reveal(board.querySelector('.log-photo strong'),'translateY(.65rem)');
    if(changed('.log-goals .on'))reveal(board.querySelector('.log-title'),'translateX(.6rem)');
    if(!previous?.querySelector('.log-status'))mark(board.querySelector('.log-status .ic'));
  }
  if(previous&&board.classList.contains('settings')){
    const old=previous.querySelectorAll('.sw');
    board.querySelectorAll('.sw').forEach((toggle,i)=>{
      if(old[i]?.className===toggle.className)return;
      const frames=[{transform:'none'},{transform:'translateX(2.4rem)'}];
      animate(toggle.querySelector('i'),toggle.classList.contains('on')?frames:frames.reverse(),{...settle,duration:175});
    });
    if(changed('.sseg-b.on'))mark(board.querySelector('.sseg-b.on'));
  }
}
function play(board,previous){
  if(!motion.on||!board.isConnected)return;
  const dir=tabs(board,previous);
  listMotion(board,previous,dir);
  if(board.classList.contains('tasks'))activity(board,previous);
  if(board.classList.contains('checkin'))stamp(board,previous);
  if(board.classList.contains('ach')&&(!previous||previous.querySelector('.ach-total').textContent!==board.querySelector('.ach-total').textContent)){
    mark(board.querySelector('.ach-total b'));
  }
  if(board.classList.contains('rank'))standings(board,previous,dir);
  if(dir&&board.classList.contains('clubhouse'))reveal(board.querySelector('.board-body'),'translateX('+dir*.85+'rem)');
  selection(board,previous);
}

// The ledger updates under a modal. Wait until the last receipt closes before
// acknowledging the new progress. Replacing a screen cancels its pending work.
export function progressMotion(layers){
  let pending=null;
  const flush=()=>{
    if(!pending||layers.pop.firstElementChild)return;
    const {board,previous}=pending;pending=null;play(board,previous);
  };
  return (layer,node,old,again)=>{
    if(layer==='panel'){
      const previous=again?(pending?pending.previous:old?.querySelector('.board')):null;
      pending=null;
      const board=node?.querySelector('.board');
      if(!board?.matches('.tasks,.ach,.checkin,.rank,.rewards,.events,.clubhouse,.settings,.logbook')||!motion.on||!board.animate)return;
      pending={board,previous};
      queueMicrotask(flush);
    }else if(layer==='pop'){
      if(!node)queueMicrotask(flush);
      else if(motion.on&&node.matches('.pr-paid:not(.still)')){
        mark(node.querySelector('.pr-state .ic'),225);
        node.querySelectorAll('.pr-art').forEach((art,i)=>mark(art,285+i*85));
      }
    }
  };
}
