// 离馆结算。左边一张场馆「明信片」，右边三项成绩 + 收益 + 两个领取按钮。
// 动作：claim-result（普通领取）/ double-result（看广告翻倍）
import {el,esc,num,clock,cx} from '../dom.js';
import {icon} from '../icons.js';
import {btn,bar,board} from '../parts.js';

const stat=(ic,label,value,unit,isNew)=>`<div class="${cx('rstat',isNew&&'new')}">${icon(ic)}<span class="rstat-l">${label}</span><b class="rstat-v n">${value}<small>${unit}</small></b>${isNew?'<i class="rstat-new">新纪录</i>':''}</div>`;

export function renderResult(d){
  const L=d.level,after=L.xp+L.gained,up=after>=L.xpNext,rec=d.records||{};
  const anyNew=rec.distance||rec.topSpeed;
  return el(board({
    cls:'result',title:'离馆结算',ic:'exit',sub:`${d.venue.name} · 游了 ${clock(d.seconds)}`,close:'',
    body:`<div class="rcard">
  <div class="rcard-photo" style="background-image:url('${esc(d.venue.thumb)}')"></div>
  <b class="rcard-name">${esc(d.venue.name)}</b>
  ${anyNew?`<i class="rstamp">${icon('crown')}新纪录</i>`:''}
  <span class="rcard-pin">${icon('buoy')}</span>
</div>
<div class="rmain">
  <div class="rstats">
    ${stat('dist','本次里程',num(d.distance),'m',rec.distance)}
    ${stat('laps','趟数',num(d.laps),'趟',false)}
    ${stat('speed','最高速度',d.topSpeed.toFixed(1),'m/s',rec.topSpeed)}
  </div>
  <div class="rgain sheet">
    <div class="rgain-coin">${icon('coin')}<b class="n ol">+${num(d.coins)}</b></div>
    <div class="rgain-xp">
      <div class="rgain-xp-top">${icon('xp')}<b class="n">+${num(d.xp)}</b><span class="rgain-lv">泳社 ${L.level} 级</span>${up?`<i class="rgain-up">升级！</i>`:''}</div>
      ${bar(Math.min(after,L.xpNext),L.xpNext,{kind:'xp',cls:'bar-tall',text:up?`${L.xpNext}/${L.xpNext}`:`${after}/${L.xpNext}`})}
    </div>
  </div>
  <div class="ract">
    ${btn('领取',{kind:'mint',act:'claim-result',size:'lg',sub:icon('coin')+num(d.coins)})}
    ${d.canDouble?btn('翻倍领取',{kind:'grape',ad:true,act:'double-result',size:'lg',wide:true,sub:icon('coin')+num(d.coins*2),cls:'ract-double'}):''}
  </div>
</div>`
  }));
}
