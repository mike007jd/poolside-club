// 头像：账号头像（d.photo，有才多一格）在前，后面是预设头像。点一格就换上，面板不关，左上角关闭回大厅。
// 没到等级的预设压暗加锁，下面标几级解锁，点了只提示。
// 动作：avatar('host' | <预设 id>) / locked(<预设 id>) / close
import {el,cx} from '../dom.js';
import {icon} from '../icons.js';
import {faceArt,photoOk,bindPhoto} from '../art.js';
import {board} from '../parts.js';

const ok=`<i class="avc-ok">${icon('check')}</i>`;
export function renderAvatar(d){
  const host=photoOk(d.photo)?`<button class="${cx('tap avc avc-host',d.selected==='host'&&'on')}" data-act="avatar" data-arg="host" aria-label="TapTap 头像">
<span class="avc-face"><img class="avc-photo" alt="" referrerpolicy="no-referrer" draggable="false"></span><small class="avc-note">TapTap</small>${d.selected==='host'?ok:''}</button>`:'';
  const cells=d.items.map(a=>`<button class="${cx('tap avc',a.id===d.selected&&'on',a.locked&&'locked')}" data-act="${a.locked?'locked':'avatar'}" data-arg="${a.id}">
<span class="avc-face">${faceArt(a.id)}</span>${a.locked?`<small class="avc-note n">${icon('lock')}Lv.${a.level}</small>`:''}${a.id===d.selected?ok:''}</button>`).join('');
  const node=el(board({cls:'avatar',title:'选择头像',body:`<div class="${cx('avgrid',host&&'wide')}">${host}${cells}</div>`}));
  // 账号头像取不到就把这一格整个拿掉。
  const cell=node.querySelector('.avc-host');
  if(cell)bindPhoto(cell.querySelector('img'),d.photo,()=>cell.remove());
  return node;
}
