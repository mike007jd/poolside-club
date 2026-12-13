import {el,esc,cx} from '../dom.js';
import {icon} from '../icons.js';
import {bindPhoto} from '../art.js';
import {board,btn} from '../parts.js';

function row(r,unit,me=false){
  return `<li class="${cx('krow',r.rank&&r.rank<=3&&'top',me&&'me')}">
    <b class="krow-n n">${r.rank||'—'}</b>
    <span class="krow-av">${icon('user')}${r.photo?'<img alt="" referrerpolicy="no-referrer" draggable="false">':''}</span>
    <b class="krow-name">${me?'我的排名':esc(r.name)}</b>
    <b class="krow-v n">${esc(r.text)}<small>${unit}</small></b></li>`;
}
export function renderRank(d){
  const tabs=d.tabs.map(t=>`<button class="${cx('tap htab',t.id===d.tab&&'on')}" data-act="tab" data-arg="${t.id}">${esc(t.name)}</button>`).join('');
  const empty={error:'榜单连接失败',loading:'正在获取榜单…',online:'榜上还没有成绩',local:'个人纪录'}[d.state];
  const head=`<div class="khead"><span class="htabs">${tabs}</span></div>`;
  const list=d.rows.length?`<ul class="klist scroll" data-key="${d.tab}">${d.rows.map(r=>row(r,d.unit)).join('')}</ul>`:
    `<div class="kempty" style="background-image:linear-gradient(90deg,#09151ff2,#09151f20),url('${esc(d.photo)}')">
      <span>${empty}${d.state==='local'?' · 本机':''}</span>
      <b class="n">${esc(d.local)}<small> ${d.unit}</small></b>
      <span>${esc(d.hint)}</span>
    </div>`;
  const mine=d.me?`<ul class="kme">${row(d.me,d.unit,true)}</ul>`:'';
  const acts=`<div class="kr-actions">
    ${d.state==='online'?btn('完整榜单',{kind:'plain',act:'full'}):d.state==='error'?btn('重试',{kind:'plain',act:'retry'}):''}
    ${d.canShare?btn('战报',{kind:'plain',ic:'camera',act:'report'}):''}
    ${btn(d.target?'追第 '+d.target.rank+' 名':d.event?'去挑战':'去泳赛',{act:'compete',arg:d.event||'daily',ic:'dist'})}
  </div>`;
  const node=el(board({cls:'rank',title:'排行榜',body:head+list+mine+acts}));
  const photos=[...d.rows,d.me].filter(r=>r?.photo);
  node.querySelectorAll('.krow-av img').forEach((img,i)=>bindPhoto(img,photos[i].photo));
  return node;
}
