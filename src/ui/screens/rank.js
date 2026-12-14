import {el,esc,cx} from '../dom.js';
import {icon} from '../icons.js';
import {bindPhoto} from '../art.js';
import {board,btn} from '../parts.js';

function row(r,d,i){
  const target=d.target||d.storeTarget;
  const selected=r.candidate&&target?.rank===r.rank&&target.score===r.value;
  const tag=r.candidate?'button':'div';
  const pick=r.candidate?` data-act="rival" data-arg="${i}" aria-pressed="${selected}"`:'';
  const choice=r.candidate?`<span class="kchoice">${selected?icon('check')+'已选':icon('dist')+'追赶'}</span>`:'';
  return `<li><${tag} class="${cx(r.candidate&&'tap','krow',r.rank&&r.rank<=3&&'top',selected&&'picked')}"${pick}>
    <b class="krow-n n">${r.rank||'—'}</b>
    <span class="krow-av">${icon('user')}${r.photo?'<img alt="" loading="lazy" referrerpolicy="no-referrer" draggable="false">':''}</span>
    <b class="krow-name">${esc(r.name)}</b>${choice}
    <b class="krow-v n">${esc(r.text)}<small>${d.unit}</small></b></${tag}></li>`;
}
export function renderRank(d){
  const tabs=d.tabs.map(t=>`<button class="${cx('tap htab',t.id===d.tab&&'on')}" data-act="tab" data-arg="${t.id}">${esc(t.name)}</button>`).join('');
  const empty={error:'榜单连接失败',loading:'正在获取榜单…',online:'榜上还没有成绩',local:'个人纪录'}[d.state];
  const head=`<div class="khead"><span class="htabs">${tabs}</span></div>`;
  const list=d.rows.length?`<ul class="klist scroll" data-key="${d.tab}-${d.near}">${d.rows.map((r,i)=>row(r,d,i)).join('')}</ul>`:
    `<div class="kempty" style="background-image:linear-gradient(90deg,#09151ff2,#09151f20),url('${esc(d.photo)}')">
      <span>${empty}${d.state==='local'?' · 本机':''}</span>
      <b class="n">${esc(d.local)}<small> ${d.unit}</small></b>
      <span>${esc(d.hint)}</span>
    </div>`;
  const mine=d.me?`<aside class="kme">
    <div class="kplace"><span>我的排名</span><b class="n">${d.me.rank||'—'}</b>
    <strong class="n">${esc(d.me.text)} <small>${d.unit}</small></strong></div>
    ${d.canSwitch?btn(d.near?'榜单前列':'相近名次',{act:'scope',kind:'plain',ic:'swap'}):''}
  </aside>`:'';
  const acts=`<div class="kr-actions">
    ${d.state==='online'?btn('完整榜单',{kind:'plain',act:'full'}):d.state==='error'?btn('重试',{kind:'plain',act:'retry'}):''}
    ${d.canShare?btn('战报',{kind:'plain',ic:'camera',act:'report'}):''}
    ${d.business?btn(d.storeTarget?'追第 '+d.storeTarget.rank+' 名':'去经营',{act:'operate',ic:'buoy',sub:d.storeTarget?'差 '+d.storeTarget.need+' '+d.unit:''}):
      btn(d.target?d.target.label:d.event?'去挑战':'去泳赛',{act:'compete',arg:d.event||'daily',ic:'dist',sub:d.target?esc(d.target.value):''})}
  </div>`;
  const node=el(board({cls:'rank',title:d.near?'相近名次':'排行榜',body:head+`<div class="kboard">${list}${mine}</div>`+acts}));
  const photos=d.rows.filter(r=>r.photo);
  node.querySelectorAll('.krow-av img').forEach((img,i)=>bindPhoto(img,photos[i].photo));
  if(d.near&&d.auto)queueMicrotask(()=>{
    if(!node.isConnected)return;
    const rows=node.querySelectorAll('.klist>li');
    const target=d.target||d.storeTarget;
    const index=d.rows.findIndex(r=>target?r.rank===target.rank:r.rank>=d.me.rank-1);
    rows[Math.max(0,index-1)]?.scrollIntoView({block:'start'});
  });
  return node;
}
