// 暂停、设置。
// 暂停动作：resume / open(settings) / leave
// 设置动作：volume(<music|ambient>:<0|100>) / toggle(<vibrate|calm>) / quality(<id>) / link(<id>) / close
// 声音只有开和关：配乐、水声是两枚开关，点了上报 volume，参数是要变成的音量（开 100 / 关 0）。
// 每一行都跟着数据走，没有数据的不出：canVibrate 不为真没有震动；qualities 为空没有画质；
// version、playerId 为空不写；links（[{id,name}]，隐私政策、联系客服这类）不给就没有链接；页脚三样都没有时整条不占位。
import {el,esc,num,clock,cx} from '../dom.js';
import {icon} from '../icons.js';
import {btn,bar,board} from '../parts.js';

const tile=(label,value,unit='')=>`<div class="ptile"><b class="n">${value}<small>${unit}</small></b><span>${label}</span></div>`;

export function renderPause(d){
  return el(board({
    cls:'pause',title:d.race||(d.breast?'蛙泳':'暂停'),close:'resume',tools:d.camera?btn('取景',{kind:'plain',act:'camera',ic:'camera'}):'',
    body:`<div class="pstats">
  <div class="phero"><b class="n">${num(d.distance)}</b><span>m</span><i class="pvenue">${esc(d.venue.name)}${d.trial?' · 试游':''}</i></div>
  <div class="ptiles">${tile(d.venue.loop?'圈数':'趟数',num(d.laps))}${tile('金币','+'+num(d.coins))}${tile('时长',clock(d.seconds))}</div>
  ${d.task?`<div class="ptask"><span class="ptask-n">${esc(d.task.name)}</span><span class="ptask-v n">${Math.floor(d.task.value)}/${d.task.goal}</span>${bar(d.task.value,d.task.goal)}</div>`:''}
</div>
<div class="pacts">
  ${btn('继续游',{act:'resume',size:'lg'})}
  ${!d.race&&!d.preview?`<div class="p-swim">
    ${d.canSwitch?btn(d.breast?'换自由泳':'换蛙泳',{kind:'plain',act:'style',ic:'swap'}):''}
    ${btn(d.zen?'显示读数':'沉浸游',{kind:'plain',act:'zen',ic:'eye'})}</div>`:''}
  ${btn('设置',{kind:'plain',act:'open',arg:'settings'})}
  ${btn(d.race?'退出挑战':d.trial?'结束试游':'离馆结算',{kind:'plain',act:'leave'})}
</div>`
  }));
}

const sw=(act,arg,label,ic,on)=>`<div class="srow"><span class="srow-ic">${icon(ic)}</span><b class="srow-l">${label}</b>
<button class="${cx('tap sw',on&&'on')}" data-act="${act}" data-arg="${arg}" role="switch" aria-checked="${!!on}" aria-label="${label}"><i></i></button></div>`;
const sound=(id,label,ic,level)=>level==null?'':sw('volume',id+':'+(level>0?0:100),label,ic,level>0);
const toggle=(id,label,ic,on)=>on==null?'':sw('toggle',id,label,ic,on);

export function renderSettings(d){
  const quality=d.qualities&&d.qualities.length?`<div class="srow"><span class="srow-ic">${icon('quality')}</span><b class="srow-l">画质</b>
<span class="sseg">${d.qualities.map(x=>`<button class="${cx('tap sseg-b',x.id===d.quality&&'on')}" data-act="quality" data-arg="${x.id}">${esc(x.name)}</button>`).join('')}</span></div>`:'';
  const id=[d.version&&'版本 '+d.version,d.playerId&&'编号 '+d.playerId].filter(Boolean).map(t=>`<span>${esc(t)}</span>`).join('');
  const links=(d.links||[]).map(x=>`<button class="tap slink" data-act="link" data-arg="${esc(x.id)}">${esc(x.name)}</button>`).join('');
  return el(board({
    cls:'settings',title:'设置',
    body:`<div class="slist">${sound('music','配乐','music',d.music)}${sound('ambient','水声','sound',d.ambient)}${d.canVibrate?toggle('vibrate','震动','vibrate',d.vibrate):''}${toggle('calm','舒缓镜头','camera',d.calm)}${toggle('zen','休闲游隐藏读数','eye',d.zen)}${quality}</div>
${id||links?`<div class="sfoot">${id?`<span class="sfoot-id n">${id}</span>`:''}${links}</div>`:''}`
  }));
}
