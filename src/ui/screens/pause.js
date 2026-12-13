// 暂停、设置。
// 暂停动作：resume / open(settings) / leave
// 设置动作：volume(<music|ambient>:<0|20|40|60|80|100>) / toggle(<vibrate|calm>) / quality(<id>) / link(<privacy|support>) / close
import {el,esc,num,clock,cx} from '../dom.js';
import {icon} from '../icons.js';
import {btn,bar,board} from '../parts.js';

const tile=(ic,label,value,unit='')=>`<div class="ptile">${icon(ic)}<span class="ptile-l">${label}</span><b class="ptile-v n">${value}<small>${unit}</small></b></div>`;

export function renderPause(d){
  return el(board({
    cls:'pause',title:'暂停',ic:'pause',sub:d.venue.name+(d.trial?' · 试游中':''),close:'resume',
    body:`<div class="pstats">
  <div class="ptiles">${tile('dist','本次里程',num(d.distance),'m')}${tile('laps','趟数',num(d.laps),'趟')}${tile('coin','金币','+'+num(d.coins))}${tile('time','时长',clock(d.seconds))}</div>
  ${d.task?`<div class="ptask sheet">${icon('tasks')}<span class="ptask-n">${esc(d.task.name)}</span>${bar(d.task.value,d.task.goal,{kind:'sun',cls:'bar-light bar-tall',text:Math.floor(d.task.value)+' / '+d.task.goal})}</div>`:''}
</div>
<div class="pacts">
  ${btn('继续游',{act:'resume',size:'lg',ic:'play'})}
  ${btn('设置',{kind:'aqua',act:'open',arg:'settings',ic:'gear'})}
  ${btn(d.trial?'结束试游':'离馆结算',{kind:'plain',act:'leave',ic:'exit'})}
</div>`
  }));
}

const volume=(id,label,ic,v)=>`<div class="srow"><span class="srow-ic">${icon(ic)}</span><b class="srow-l">${label}</b>
<span class="svol">${Array.from({length:5},(_,i)=>`<button class="${cx('tap svol-p',v>(i*20)&&'on')}" data-act="volume" data-arg="${id}:${(i+1)*20}" aria-label="${label} ${(i+1)*20}"><i></i></button>`).join('')}</span>
<button class="${cx('tap smute',v<=0&&'on')}" data-act="volume" data-arg="${id}:0">${v<=0?'已静音':'静音'}</button></div>`;
const toggle=(id,label,ic,on,note='')=>`<div class="srow"><span class="srow-ic">${icon(ic)}</span><span class="srow-l"><b>${label}</b>${note?`<small>${note}</small>`:''}</span>
<button class="${cx('tap sw',on&&'on')}" data-act="toggle" data-arg="${id}" role="switch" aria-checked="${!!on}"><i></i><span>${on?'开':'关'}</span></button></div>`;

export function renderSettings(d){
  return el(board({
    cls:'settings',title:'设置',ic:'gear',
    body:`<div class="scol sheet"><h3 class="scol-h">声音</h3>
  ${volume('music','配乐','music',d.music)}${volume('ambient','水声','sound',d.ambient)}
  ${toggle('vibrate','震动','vibrate',d.vibrate,'划水和蹬壁时轻震')}
</div>
<div class="scol sheet"><h3 class="scol-h">画面</h3>
  ${toggle('calm','舒缓镜头','camera',d.calm,'减弱转头和翻滚的晃动')}
  <div class="srow"><span class="srow-ic">${icon('quality')}</span><b class="srow-l">画质</b>
    <span class="sseg">${d.qualities.map(x=>`<button class="${cx('tap sseg-b',x.id===d.quality&&'on')}" data-act="quality" data-arg="${x.id}">${esc(x.name)}</button>`).join('')}</span></div>
  <div class="sfoot"><span class="sfoot-id"><span>版本 ${esc(d.version)}</span><span>编号 ${esc(d.playerId)}</span></span>
    <button class="tap slink" data-act="link" data-arg="privacy">隐私政策</button><button class="tap slink" data-act="link" data-arg="support">联系客服</button></div>
</div>`
  }));
}
