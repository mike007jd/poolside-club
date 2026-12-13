import {el,cx,esc} from '../dom.js';
import {icon} from '../icons.js';
import {board,btn} from '../parts.js';

const back=`<button class="tap ibtn cam-back" data-act="close" aria-label="返回">${icon('back')}</button>`;
export function renderCamera(d){
  return el(`<div class="scr viewfinder">
    ${back}
    <div class="finder-top">${btn('复位',{act:'reset',ic:'refresh',kind:'plain'})}
      ${btn(d.hands?'隐藏双手':'显示双手',{act:'hands',kind:'plain'})}</div>
    <div class="finder-bottom">
      <span>拖动画面取景</span>
      <div class="zoom-row">${[1,1.5,2].map(n=>`<button class="tap ${cx('zoom',n===d.zoom&&'on')}" data-act="zoom" data-arg="${n}">${n}×</button>`).join('')}</div>
    </div>
    <div class="finder-right">
      <button class="tap shutter" data-act="snap" aria-label="拍照" ${d.shooting?'disabled':''}><i></i></button>
      ${btn('相册',{act:'photos',kind:'plain'})}
    </div></div>`);
}
export function renderPhotos(d){
  const body=d.loading?'<div class="empty-photos">打开相册中…</div>':d.items.length?
    `<div class="photo-roll scroll">${d.items.map(p=>`<button class="tap photo-frame" data-act="print" data-arg="${esc(p.id)}">
      <img src="${esc(p.src)}" alt="${esc(p.name)}" draggable="false">
      <span>${esc(p.name)}<small>${p.temporary?'本次可见':p.date}</small></span>
    </button>`).join('')}</div>`:
    `<div class="empty-photos">${icon('camera')}自由泳时点暂停，选「取景」拍下喜欢的一刻</div>`;
  return el(board({title:'我的相册',cls:'photos',body:body+`<span class="photo-note">本机保存 · ${d.items.length} / ${d.limit}</span>`}));
}
export function renderPrint({item,clean}){
  if(!item)return el(`<div class="modal">${back}</div>`);
  return el(`<div class="modal print">
    <img class="print-image" src="${esc(item.src)}" alt="${esc(item.name)}" draggable="false">
    <button class="tap print-toggle" data-act="clean" aria-label="切换全屏欣赏"></button>
    ${clean?'':`${back}<div class="print-actions">
      ${btn('删除',{kind:'plain',act:'remove'})}${btn('导出照片',{kind:'plain',act:'export'})}
    </div>`}</div>`);
}
