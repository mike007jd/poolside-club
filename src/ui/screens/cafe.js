import {el,esc,cx} from '../dom.js';
import {board,btn,gain} from '../parts.js';
import {faceArt} from '../art.js';

const level=q=>(88.45-61.34*q).toFixed(2)+'%';
export function renderBar({order:o,miss}){
  const receipt=o.receipt;
  const offer=o.extra?btn('接团购',{act:'group',ad:'group_order',sub:o.cups+' 杯 '+gain('coin',o.extra,'+')}):'';
  const action=receipt?
    btn('回泳社',{act:'close',kind:o.extra?'plain':'main',wide:!o.extra})+offer:
    btn('按住倒入',{act:'pour',wide:true,cls:'pour-key'});
  const detail=receipt?'小费 '+gain('coin',receipt.coins,'+')+(receipt.extra?'<span>团购 '+gain('coin',receipt.coins*o.cups,'+')+'</span>':' · 已到账'):
    '小费 '+gain('coin',o.tip,'+')+' <span>正中再得 '+gain('coin',o.bonus,'+')+'</span>';
  const title=receipt?(receipt.extra?'团购已送达':receipt.perfect?'正好 · 完美出杯':'调饮完成'):miss||'液面到亮线时松手';
  const body=`<section class="bar-wrap">
    <div class="bar-counter ${cx('recipe-'+o.id,receipt&&'served')}" style="--aim-y:${level(o.target)};--spread:${(o.tolerance*122.68).toFixed(2)}%">
      <i class="bar-view"></i>
      <div class="bar-cup">
        <i class="bar-shadow"></i>
        <i class="bar-glass"></i><i class="bar-full"></i><i class="bar-drink"></i>
        ${receipt?'':`<i class="bar-stream"></i><i class="bar-foam"></i>
          <span class="bar-range"></span><b class="bar-aim n">${Math.round(o.target*100)}%</b>`}
      </div>
    </div>
    <aside class="bar-info">
      <div class="bar-guest"><span class="guest-av">${faceArt(o.face)}</span>
        <div><b>${esc(o.guest)}</b><span>${esc(receipt?o.reply:o.request)}</span></div></div>
      <h3>${esc(o.name)}</h3>
      <div class="bar-price">${detail}</div>
      <div class="bar-hint"><b>${esc(title)}</b>${receipt?'':'<span class="bar-read n">0%</span>'}</div>
      <div class="bar-actions">${action}</div>
    </aside>
  </section>`;
  return el(board({cls:'cafe',title:'海风咖啡吧',body}));
}

export function updatePour(node,portion,prompt,zone){
  const cup=node.querySelector('.bar-counter'),label=node.querySelector('.pour-key span');
  if(!label)return;
  cup.classList.toggle('flowing',!!prompt);
  cup.classList.toggle('filled',portion>.001);
  cup.classList.toggle('bullseye',!!zone);
  cup.style.setProperty('--surface',level(portion));
  cup.style.setProperty('--rim',(29.3+6.92*portion).toFixed(2)+'%');
  const value=Math.round(portion*100)+'%',read=node.querySelector('.bar-read');
  if(read.textContent!==value)read.textContent=value;
  const text=prompt||'按住倒入';
  if(label.textContent!==text)label.textContent=text;
  const hint=prompt==='轻点停下'?'液面到亮线时再点一下':'液面到亮线时松手';
  const tip=node.querySelector('.bar-hint b');
  if(tip.textContent!==hint)tip.textContent=hint;
}
