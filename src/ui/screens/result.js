// 离馆结算。左边一张不加框的场馆照片，右边从上到下：这次游了多远（全屏最大的一个数）、本次表现、拿到的金币和经验、领取。
// 气氛靠数字自己跳上去和实物图，不靠光效：里程和金币入场时从 0 数到终值，经验条从领取前的位置长到领取后。
// 里程金币已到账。赞助金是完整观看后额外发放的一笔。
import {el,esc,num,clock,pct,cx,runCounts} from '../dom.js';
import {icon} from '../icons.js';
import {btn,count,board,returnLink,rewardsKey} from '../parts.js';

const stat=(value,unit,label,isNew)=>`<div class="${cx('res-stat',isNew&&'new')}"><b class="n">${value}<small>${unit}</small></b><span>${label}${isNew?'<i class="res-new">新纪录</i>':''}</span></div>`;

export function renderResult(d){
  const L=d.level,rec=d.records||{};
  const trip=d.voyage,next=d.rewards?.goal;
  const combo=d.practice?stat(d.practice.grips+'/'+d.practice.pulls,'','有效抱水'):d.wallDuos?stat(d.wallDuos,' 次','蹬壁接双划'):d.linked?stat(d.linked,' 次','连划爆发'):
    d.duos?stat(d.duos,' 次','双臂合划'):d.chain?stat(num(d.chain),' 划','最长连划'):'';
  const goal=next?`<span class="res-next">再游 ${num(next.left)} 米<b>${icon('coin')}+${next.coins}</b></span>`:'';

  const invitation=d.escorted?'<button class="tap photo-goto" data-act="mail" data-arg="beam">小满 · 明日来信 ›</button>':d.escort?'<button class="tap photo-goto" data-act="training" data-arg="escort">陪小满游 25 米 ›</button>':'';
  const above=trip?`<button class="tap photo-goto desk-link" data-act="voyages">${trip.unlocked?'流金锦鲤已解锁':trip.done?'巡游印记 '+trip.stamps+' / 3':'继续巡游'} ›<small>${trip.unlocked?'去选泳伴':trip.done?esc(trip.name):'下趟游满 '+trip.meters+' m，仍免券'}</small></button>`:
    d.letter?`<button class="tap photo-goto" data-act="mail" data-arg="${esc(d.letter)}">${d.delivered?'读回信':'查看邀约'} ›</button>`:
    d.venue.id==='reef'?'<button class="tap photo-goto" data-act="nature">观海手记 ›</button>':
    invitation||(d.desk?`<button class="tap photo-goto desk-link" data-act="business">${esc(d.desk.title)} ›<small>${esc(d.desk.note)}</small></button>`:
    d.ready?'<button class="tap photo-goto" data-act="club">去泳社领取 ›</button>':'');
  // The day-one companion invitation occupies the photo link after 50 m.
  // Keep the counter reachable without dropping that invitation or a video offer.
  const counter=!!(invitation&&d.desk&&!trip&&!d.letter&&d.venue.id!=='reef');
  const bonus=d.sponsor||d.escorted;
  const actions=[btn('回到泳馆',{kind:bonus||counter?'plain':'main',act:'claim-result',size:'lg',wide:!bonus||counter})];
  if(counter)actions.push(btn(bonus?'去营业台':d.desk.title,{kind:bonus?'plain':'main',act:'business',size:'lg',wide:true}));
  if(d.escorted)actions.push(btn('给小满调一杯',{act:'lemonade',size:'lg',wide:true}));
  else if(d.sponsor)actions.push(btn('视频再领',{ad:'swim_sponsor',act:'swim-sponsor',size:'lg',wide:true,sub:icon('coin')+'+'+num(d.sponsor)}));
  return runCounts(el(board({
    cls:'result',tools:rewardsKey(d.rewards),title:d.escorted?'小满 · 并肩游了 '+d.escorted.together+' 米':d.practice?'跳台训练 · 手动翻转 '+d.practice.flips+' 次':d.glides>0?'蛙泳 · 完美蹬腿 '+num(d.glides)+' 次':d.breast||d.glides===0?'蛙泳结算':'离馆结算',close:'',
    body:`<div class="res-photo" style="background-image:url('${esc(d.venue.thumb)}')"><button class="tap res-log" data-act="logbook"><b>${esc(d.venue.name)}</b>
        <span>${icon('checkin')} ${d.goal?.due?'里程达标 · 可领取':'我的泳历'} ${icon('next')}</span></button>${above}${returnLink(d)}</div>
<div class="res-main">
  <div class="res-hero">${count(d.distance,{cls:'res-dist',dur:900})}<span class="res-unit">m</span>${rec.distance?'<i class="res-new">新纪录</i>':''}${goal}</div>
  <div class="res-stats">${stat(num(d.laps),'',d.venue.loop?'圈数':'趟数')}${stat(d.topSpeed.toFixed(1),'m/s','最高速度',rec.topSpeed)}${stat(clock(d.seconds),'','时长')}${combo}</div>
  <div class="res-gain">
    <div class="res-coin">${icon('coin')}<div>${count(d.coins+(d.escorted?.coins||0),{prefix:'+',delay:350,dur:900})}${d.escorted?`<small>含接待 +${num(d.escorted.coins)}</small>`:d.boostCoins?`<small>含加倍 +${num(d.boostCoins)}</small>`:''}</div></div>
    <div class="res-xp">${icon('xp')}<b class="n">+${num(d.xp)}</b>
      <span class="res-lv"><b class="n">Lv.${L.from<L.level?L.from+' → ':''}${L.level}</b><span class="bar"><i class="bar-fill" style="width:${pct(L.xp,L.xpNext)};--from:${pct(L.start,L.xpNext)}"></i></span></span></div>
  </div>
  <div class="res-acts${actions.length===3?' res-three':''}">${actions.join('')}</div>
</div>`
  })));
}
