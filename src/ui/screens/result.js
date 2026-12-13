// 离馆结算。左边一张不加框的场馆照片，右边从上到下：这次游了多远（全屏最大的一个数）、三项小成绩、拿到的金币和经验、领取。
// 气氛靠数字自己跳上去和实物图，不靠光效：里程和金币入场时从 0 数到终值，经验条从领取前的位置长到领取后。
// 动作：claim-result（普通领取）/ double-result（看广告翻倍，d.canDouble 为真才有；按钮上写的是 d.double：看完再发多少金币，有封顶，不一定等于 coins）
import {el,esc,num,clock,pct,cx,runCounts} from '../dom.js';
import {icon} from '../icons.js';
import {btn,count,board} from '../parts.js';

const stat=(value,unit,label,isNew)=>`<div class="${cx('res-stat',isNew&&'new')}"><b class="n">${value}<small>${unit}</small></b><span>${label}${isNew?'<i class="res-new">新纪录</i>':''}</span></div>`;

export function renderResult(d){
  const L=d.level,after=L.xp+L.gained,up=!L.maxed&&after>=L.xpNext,rec=d.records||{};
  return runCounts(el(board({
    cls:'result',title:'离馆结算',close:'',
    body:`<div class="res-photo" style="background-image:url('${esc(d.venue.thumb)}')"><b>${esc(d.venue.name)}</b>${d.ready?'<button class="tap photo-goto" data-act="club">去泳社领取 ›</button>':''}</div>
<div class="res-main">
  <div class="res-hero">${count(d.distance,{cls:'res-dist',dur:900})}<span class="res-unit">m</span>${rec.distance?'<i class="res-new">新纪录</i>':''}</div>
  <div class="res-stats">${stat(num(d.laps),'','趟数')}${stat(d.topSpeed.toFixed(1),'m/s','最高速度',rec.topSpeed)}${stat(clock(d.seconds),'','时长')}</div>
  <div class="res-gain">
    <div class="res-coin">${icon('coin')}${count(d.coins,{prefix:'+',delay:350,dur:900})}</div>
    <div class="res-xp">${icon('xp')}<b class="n">+${num(d.xp)}</b>
      <span class="res-lv"><b class="n">Lv.${L.level}</b><span class="bar"><i class="bar-fill" style="width:${pct(Math.min(after,L.xpNext),L.xpNext)};--from:${pct(L.xp,L.xpNext)}"></i></span>${up?'<i class="res-up">升级</i>':''}</span></div>
  </div>
  <div class="res-acts">${btn('领取',{kind:d.canDouble?'plain':'main',act:'claim-result',size:'lg',wide:!d.canDouble,sub:icon('coin')+num(d.coins)})}${d.canDouble?btn(d.double>0?'再领':'翻倍领取',{ad:'settle_double',act:'double-result',size:'lg',wide:true,sub:d.double>0?icon('coin')+'+'+num(d.double):''}):''}</div>
</div>`
  })));
}
