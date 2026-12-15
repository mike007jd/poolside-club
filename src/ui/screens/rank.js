import {el,esc,num,cx} from '../dom.js';
import {icon} from '../icons.js';
import {photoOk,bindPhoto} from '../art.js';
import {board,btn,scrim} from '../parts.js';

const withUnit=(text,unit,space='')=>esc(text)+(text!=='—'&&unit?`<small>${space}${esc(unit)}</small>`:'');

function row(r,d,i){
  const target=d.target||d.storeTarget;
  const selected=!!(r.candidate&&target&&target.rank===r.rank&&target.score===r.value);
  const tag=r.candidate?'button':'div';
  const pick=r.candidate?` data-act="rival" data-arg="${i}" aria-pressed="${selected}"`:'';
  const choice=r.candidate?`<span class="kchoice">${selected?icon('check')+'已选':icon('dist')+'追赶'}</span>`:'';
  return `<li><${tag} class="${cx(r.candidate&&'tap','krow',r.rank&&r.rank<=3&&'top',r.mine&&'my-row',selected&&'picked')}"${pick}>
    <b class="krow-n n">${esc(r.display||r.rank||'—')}</b>
    <span class="krow-av">${icon('user')}${photoOk(r.photo)?'<img alt="" loading="lazy" referrerpolicy="no-referrer" draggable="false">':''}</span>
    <b class="krow-name">${r.mine?'我 · ':''}${esc(r.name)}</b>${choice}
    <b class="krow-v n">${withUnit(r.text,d.unit)}</b></${tag}></li>`;
}
export function renderRank(d){
  const tabs=d.tabs.map(t=>`<button class="${cx('tap htab',t.id===d.tab&&'on')}" aria-pressed="${t.id===d.tab}" data-act="tab" data-arg="${t.id}">${esc(t.name)}</button>`).join('');
  const local=d.state==='local',failed=d.state==='error',loading=d.state==='loading';
  const offline=d.inTap?(d.canOpen?'点左上角打开官方榜单':'当前客户端暂未提供查榜功能'):'在 TapTap 内打开游戏，查看全服排名';
  const empty=failed?'全服榜暂时无法连接':loading?'正在获取全服成绩…':local?'个人纪录 · 本机':'本期暂无上榜成绩';
  const head=`<div class="khead"><span class="htabs">${tabs}</span></div>`;
  const list=d.rows.length?`<ul class="klist scroll" data-key="${d.tab}-${d.near}">${d.rows.map((r,i)=>row(r,d,i)).join('')}</ul>`:
    `<div class="kempty" style="${scrim(d.photo,'linear-gradient(90deg,#09151ff2,#09151f20)')}">
      <span role="status">${loading?'<i class="busy-spin rank-wait" aria-hidden="true"></i>':''}${empty}</span>
      ${local||failed?`<b class="n">${withUnit(d.local,d.unit,' ')}</b>`:''}
      <span>${local?offline:failed?'保留本机成绩，可重新同步':loading?'':esc(d.hint)}</span>
    </div>`;
  const place=d.me?.display||d.me?.rank;
  const mine=local||loading?'':`<aside class="kme">
    <div class="kplace" aria-live="polite"><span>我的全服排名</span>
      ${place?`<b class="n">${esc(place)}</b>`:`<strong>${failed||d.personalFailed?'暂时无法获取':d.pending?'待同步':'暂未上榜'}</strong>`}
      ${d.me?`<strong class="n">${withUnit(d.me.text,d.unit,' ')}</strong>`:''}
      ${d.pending?`<small>本机 ${esc(d.local)} ${esc(d.unit)}${place?' · 待同步':''}</small>`:''}</div>
    ${d.canSwitch?btn(d.near?'全服前列':'相近名次',{act:'scope',kind:'plain',ic:'swap'}):''}
  </aside>`;
  const acts=`<div class="kr-actions">
    ${failed||d.personalFailed||d.pending?btn('重新同步',{kind:'plain',act:'retry',ic:'refresh'}):''}
    ${d.canShare?btn('战报',{kind:'plain',ic:'camera',act:'report'}):''}
    ${d.business?btn(d.storeTarget?'追第 '+d.storeTarget.rank+' 名':'去经营',{act:'operate',ic:'buoy',sub:d.storeTarget?'差 '+num(d.storeTarget.need)+' '+esc(d.unit):''}):
      btn(d.target?d.target.label:d.event?'去挑战':'去游泳',{act:'compete',arg:d.event||d.tab,ic:'dist',sub:d.target?esc(d.target.value):''})}
  </div>`;
  const title=local?'排行榜':d.near?'TapTap · 相近名次':'TapTap 全服榜';
  const tools=d.canOpen?btn('官方榜单',{kind:'plain',act:'full',size:'sm',ic:'rank'}):'';
  const note=d.nearUnavailable?'附近暂无对手，已显示全服前列':d.near?'我的附近':local?'本机':'全服前 100 名';
  const info=`<div class="kinfo"><span>${esc(d.rule)} · ${esc(d.cycle)}</span><span>${note}${d.rows.length>3?' · 上滑查看更多':''}</span></div>`;
  const node=el(board({cls:'rank',title,tools,body:head+info+`<div class="kboard" data-state="${esc(d.state)}" aria-busy="${loading}">${list}${mine}</div>`+acts}));
  const photos=d.rows.filter(r=>photoOk(r.photo));
  node.querySelectorAll('.krow-av img').forEach((img,i)=>bindPhoto(img,photos[i].photo));
  if(d.near&&d.auto)queueMicrotask(()=>{
    if(!node.isConnected)return;
    const rows=node.querySelectorAll('.klist>li');
    const target=d.target||d.storeTarget;
    const index=d.rows.findIndex(r=>target?r.rank===target.rank:d.me&&r.rank>=d.me.rank-1);
    if(index>=0)rows[Math.max(0,index-1)]?.scrollIntoView({block:'start'});
  });
  return node;
}
