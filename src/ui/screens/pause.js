// 暂停、设置。
// 暂停动作：resume / open(settings) / leave
// 设置动作：volume(<music|ambient>:<0|100>) / toggle(<vibrate|calm>) / quality(<id>) / scale(<percent>) / fps(30|60) / link(<id>) / close
// 声音只有开和关：配乐、水声是两枚开关，点了上报 volume，参数是要变成的音量（开 100 / 关 0）。
// 每一行都跟着数据走，没有数据的不出：canVibrate 不为真没有震动。
// version、playerId 为空不写；links（[{id,name}]，隐私政策、联系客服这类）不给就没有链接；页脚三样都没有时整条不占位。
import {el,esc,num,clock,cx} from '../dom.js';
import {icon} from '../icons.js';
import {btn,bar,board} from '../parts.js';

const tile=(label,value,unit='')=>`<div class="ptile"><b class="n">${value}<small>${unit}</small></b><span>${label}</span></div>`;

export function renderPause(d){
  return el(board({
    cls:d.keyboard?'pause with-keys':'pause',title:d.race||(d.invite?d.invite+'的邀约':d.breast?'蛙泳':'暂停'),close:'resume',tools:d.camera?btn('取景',{kind:'plain',act:'camera',ic:'camera'}):'',
    body:`<div class="pstats">
  <div class="phero"><b class="n">${num(d.distance)}</b><span>m</span><i class="pvenue">${esc(d.venue.name)}${d.trial?' · 试游':''}</i></div>
  <div class="ptiles">${tile(d.venue.loop?'圈数':'趟数',num(d.laps))}${tile('金币','+'+num(d.coins))}${tile('时长',clock(d.seconds))}</div>
  ${d.keyboard?`<div class="pause-keys">${d.breast?'空格按住划臂，松开蹬腿':'A / D 交替划 · 同时按住双划'}${d.reef&&!d.race?' · S 下潜':!d.loop?' · W 蹬壁':''}</div>`:''}
  ${d.find?btn(d.find.label+(d.find.includesBase?' · 视频共领':' · 视频领'),{act:'find',arg:d.find.token,kind:'plain',ad:d.find.id,sub:icon('coin')+'+'+num(d.find.coins)}):
    d.boost?.state==='ad'?btn('里程金币 ×2',{act:'boost',kind:'plain',ad:'swim_boost',sub:num(d.boost.meters)+' m'}):''}
  ${d.task?`<div class="ptask"><span class="ptask-n">${esc(d.task.name)}</span><span class="ptask-v n">${Math.floor(d.task.value)}/${d.task.goal}</span>${bar(d.task.value,d.task.goal)}</div>`:''}
</div>
<div class="pacts">
  ${btn('继续游',{act:'resume',size:'lg',sub:d.keyboard?'Esc':''})}
  ${!d.race&&!d.preview?`<div class="p-swim">
    ${d.canSwitch?btn(d.breast?'换自由泳':'换蛙泳',{kind:'plain',act:'style',ic:'swap'}):''}
    ${btn(d.zen?'显示读数':'沉浸游',{kind:'plain',act:'zen',ic:'eye'})}</div>`:''}
  <div class="p-swim">${d.guide?btn('观海手记',{kind:'plain',act:'nature',ic:'drop'}):''}
    ${btn('设置',{kind:'plain',act:'open',arg:'settings'})}</div>
  ${btn(d.race?'退出挑战':d.trial?'结束试游':d.distance?'离馆结算':'离开',{kind:'plain',act:'leave'})}
</div>`
  }));
}

const sw=(act,arg,label,ic,on)=>`<div class="srow"><span class="srow-ic">${icon(ic)}</span><b class="srow-l">${label}</b>
<button class="${cx('tap sw',on&&'on')}" data-act="${act}" data-arg="${arg}" role="switch" aria-checked="${!!on}" aria-label="${label}"><i></i></button></div>`;
const sound=(id,label,ic,level)=>level==null?'':sw('volume',id+':'+(level>0?0:100),label,ic,level>0);
const toggle=(id,label,ic,on)=>on==null?'':sw('toggle',id,label,ic,on);

function choice(act,label,ic,current,options,detail){
  return `<div class="srow srow-${act}"><span class="srow-ic">${icon(ic)}</span><b class="srow-l">${label}${detail?`<small>${esc(detail)}</small>`:''}</b>
<span class="sseg" role="group" aria-label="${label}">${options.map(x=>`<button class="${cx('tap sseg-b',x.id===current&&'on')}" data-act="${act}" data-arg="${x.id}" aria-pressed="${x.id===current}">${esc(x.name)}</button>`).join('')}</span></div>`;
}
export function renderSettings(d){
  const quality=choice('quality','画质','quality',d.quality,d.qualities);
  const scale=choice('scale','渲染比例','scale',d.scale,d.scales,d.renderSize);
  const fps=choice('fps','帧率','speed',d.fps,[{id:30,name:'30 帧'},{id:60,name:'60 帧'}]);
  const id=[d.version&&'版本 '+d.version,d.playerId&&'编号 '+d.playerId].filter(Boolean).map(t=>`<span>${esc(t)}</span>`).join('');
  const links=(d.links||[]).map(x=>`<button class="tap slink" data-act="link" data-arg="${esc(x.id)}">${esc(x.name)}</button>`).join('');
  return el(board({
    cls:'settings',title:'设置',tools:d.teach?btn('重看教学',{act:'teach',kind:'plain',size:'sm',ic:'stroke'}):'',
    body:`<div class="slist scroll" data-key="settings">${quality}${fps}${scale}${sound('music','配乐','music',d.music)}${sound('ambient','水声与音效','sound',d.ambient)}${d.canVibrate?toggle('vibrate','震动','vibrate',d.vibrate):''}${toggle('calm','舒缓镜头','camera',d.calm)}${toggle('zen','休闲游隐藏读数','eye',d.zen)}${toggle('quiet','免打扰 · 关闭活动提醒','gift',d.quiet)}${toggle('analytics','匿名体验统计','podium',d.analytics)}</div>
${id||links?`<div class="sfoot">${id?`<span class="sfoot-id n">${id}</span>`:''}${links}</div>`:''}`
  }));
}

const dateLabel=ms=>{
  const d=new Date(ms),pad=n=>String(n).padStart(2,'0');
  return d.getFullYear()+'.'+pad(d.getMonth()+1)+'.'+pad(d.getDate())+'  '+pad(d.getHours())+':'+pad(d.getMinutes());
};
export function renderArchive(d){
  const label={read:'正在核对存档…',history:'正在查找旧文件…',upload:'正在备份…',download:'正在恢复…'}[d.pending];
  const source=e=>e.local?'本机副本':e.history?'旧文件':e.kind==='manual'?'手动档':e.kind==='auto'?'自动档':'旧版云档';
  const time=e=>e.at?dateLabel(e.at):'时间未知';
  const summary=e=>`<div class="save-line"><b>Lv.${num(e.level)}</b><strong class="n">${num(e.metres)} m</strong></div>
    <div class="save-line"><span>游泳 ${clock(e.seconds)}</span><span>饮品 ${num(e.cups)} 杯</span><span>${num(e.visits)} 次入馆</span></div>
    <div class="save-line"><span>${icon('coin')}${num(e.coins)}</span><span>${icon('ticket')}${num(e.tickets)}</span><span>衣橱 ${num(e.items)}</span></div>`;
  const selected=d.selected,disabled=!!d.pending||!!d.active,save=d.confirming==='upload';
  const start=Math.max(0,Math.floor(d.entries.indexOf(selected)/4)*4);
  const page=(arg,label,off)=>btn(label,{act:'select',arg,kind:'plain',disabled:off||!!d.pending,cls:'save-page'});
  const list=d.entries.slice(start,start+4).map((e,i)=>`<button class="tap save-tab" ${d.confirming||d.pending?'disabled':''} data-act="select" data-arg="${start+i}" aria-pressed="${selected===e}">
    <b>${source(e)} · ${start+i+1}</b><span class="n">Lv.${num(e.level)} · ${num(e.metres)} m</span></button>`).join('');
  const note=!selected&&(label||d.error)?'可随时返回，本机存档不变':label||d.error||(d.active?'请先离馆结算':d.warning|| (d.unsafe?'本机进度或权益尚未核实，已暂停备份':
    selected?.lower?'本机进度更高或权益不同，已保护':selected?'恢复前自动保留本机副本':'相册照片仅保存在本机'));
  const message=save?(selected?.kind==='manual'?'将替换右侧手动档，自动档不变。':'创建手动档，自动备份不会覆盖它。'):
    '保留本机副本后，恢复右侧进度并重新打开游戏。';
  const node=el(board({cls:'archive',title:d.confirming?save?'确认手动备份':'确认恢复进度':'选择云存档',
    tools:btn(d.error?'重试':'刷新',{act:'refresh',ic:'refresh',kind:'plain',disabled:!!d.pending}),
    body:`<div class="save-wrap">
      <section><div class="save-side">
        <div class="save-line"><b>当前本机</b>${d.local?.at?`<time>${time(d.local)}</time>`:''}</div>
        ${d.local?summary(d.local):d.unsafe?'未能核实本机进度':'还未选择泳者'}
      </div>
      <div class="save-side chosen">${selected?`<div class="save-line"><b>${source(selected)} · ${d.entries.indexOf(selected)+1}</b><time>${time(selected)}</time></div>
        ${selected.empty?'暂无游泳进度':summary(selected)}`:esc(label||d.error||d.warning||'暂无云端备份')}</div></section>
      <div class="save-list">
        ${d.entries.length>4?page(start-1,'‹',start===0):''}${list}${d.entries.length>4?page(start+4,'›',start+4>=d.entries.length):''}
      </div>
      ${d.confirming?`<div class="save-actions"><span>${message}</span>
        ${btn(save?'确认备份':'确认恢复',{act:'apply-archive',kind:'danger'})}
        ${btn('取消',{act:'cancel',kind:'plain'})}</div>`:
      `<div class="save-actions"><span>${esc(note)}</span>
      ${d.history?btn('查找旧文件',{act:'history',kind:'plain',disabled:!!d.pending}):''}
      ${d.canUpload?btn('手动备份',{act:'backup',disabled,kind:selected?'plain':'main'}):''}
      ${selected?btn('恢复到本机',{act:'restore',disabled:disabled||selected.empty||selected.lower}):''}</div>`}
    </div>`}));
  if(d.photo)node.querySelector('.archive').style.setProperty('--pool-photo','url("'+d.photo+'")');
  return node;
}
