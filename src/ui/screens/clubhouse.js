import {el,esc,cx,num} from '../dom.js';
import {icon} from '../icons.js';
import {faceArt} from '../art.js';
import {board,btn,badge,bar,gain} from '../parts.js';

const scene=(url,strength=.84)=>`background-image:linear-gradient(0deg,rgba(4,13,19,${strength}),rgba(3,18,24,.04) 90%),url('${esc(url)}')`;
const date=day=>new Date(day*86400000).toISOString().slice(0,10).replace(/-/g,'.');
const line=(text,iconName)=>`<span class="house-line">${icon(iconName)}${esc(text)}</span>`;

function counter(d){
  const detail=d.today?'明日营收 '+d.today+' 金币':'今天游满 25 米，明日领 '+d.base+' 金币';
  return `<div class="house-counter" style="${scene(d.photo)}">
    <div class="house-cash">${icon('coin')}<b class="n">${num(d.wallet.coins)}</b></div>
    <div class="house-brand"><span>晴湾泳社</span><small>${esc(d.coverName)}</small></div>
    <div class="house-ret">${esc(detail)}</div>
    ${d.cash?btn('领取营收',{act:'collect',sub:gain('coin',d.cash,'+')}):d.checkin?btn('去签到',{act:'checkin',ic:'checkin',kind:'plain'}):''}
  </div>`;
}
function guests(d){
  return `<div class="house-column">
    <div class="house-summary"><b>今日接待 ${d.occupied} / ${d.seats}</b><span>累计接待 ${num(d.visits)} 人次</span></div>
    <div class="house-list scroll" data-key="guests">
    ${d.guests.map(g=>{
      const action=g.drink?btn(g.drink.receipt?'已上桌':'调一杯',{kind:'plain',act:'drink',arg:g.face,
        ic:g.drink.receipt?'check':'coffee'}):g.full?
        btn('扩建',{kind:'plain',act:'tab',arg:'build'}):g.ready?
        btn('接待',{act:'serve',arg:g.face,sub:gain('coin',g.reward,'+')}):
        btn('去游泳',{act:'swim',kind:'plain'});
      return `<div class="house-row ${g.served?'served':''}">
        <div class="guest-av">${faceArt(g.face)}</div>
        <div class="guest-main">
          <div class="guest-head"><b>${esc(g.name)}</b>${g.tier?`<span>${'★'.repeat(g.tier)}</span>`:''}</div>
          <div class="guest-ask">${esc(g.served?g.reply:g.request)}</div>
          ${!g.served?`<div class="guest-goal">${esc(g.task)} · ${g.value}/${g.goal} ${!g.ready?gain('coin',g.reward,'+'):''}</div>`:''}
        </div>${action}</div>`;
    }).join('')}</div>
    <span class="house-note">${d.showVip?(d.wallet.vip?'会员畅游 · 自由泳永久免券':'完整观看视频 '+d.wallet.vipAds+' / '+d.wallet.vipNeed+' 次，达成后永久免券'):'每次接待或调饮，明日营收再加 10 金币'}</span>
  </div>`;
}
function facilities(d){
  const choices=d.choices.map((name,i)=>`<button class="${cx('tap htab',d.fish===i&&'on')}" data-act="fish" data-arg="${i}">${esc(name)}</button>`).join('');
  return `<div class="house-column">
    <div class="house-summary"><b>泳社设施</b><span>认识 ${d.friends} 位泳友 · 调饮 ${d.cups} 杯</span></div>
    <div class="house-list scroll" data-key="build">${d.facilities.map(f=>`<div class="house-row">
      <div class="house-ic">${icon(f.icon)}</div>
      <div class="guest-main">
        <div class="guest-head"><b>${esc(f.name)}</b><small>${f.level} / ${f.max}</small></div>
        <div class="guest-ask">${f.next?'升级后 · '+esc(f.next):esc(f.benefit)}</div>
      </div>
      ${f.cost?btn('升级',{act:'upgrade',arg:f.id,kind:'plain',sub:gain('coin',f.cost)}):line('已满级','check')}
    </div>`).join('')}</div>
    ${d.choices.length>1?`<span class="fish-switch htabs">${choices}</span>`:'<span class="house-note">升级水族廊，解锁自由泳专属泳伴</span>'}
  </div>`;
}
function album(d){
  const photos=d.places.map(v=>`<button class="tap place-cover" style="${scene(v.photo,.73)}" data-act="cards" data-arg="${v.first}">
    <b>${esc(v.name)}${badge(v.ready)}</b><span class="n">${v.count}/3</span></button>`).join('');
  const night=d.stamps>=d.nightNeed?btn(d.night?'切回落日':'夜泳亮灯',{act:'night',kind:'plain'}):
    `<span>再收录 ${d.nightNeed-d.stamps} 张，解锁落日湾夜泳</span>`;
  return `<section class="album"><div class="album-grid">${photos}${d.album?`<button class="tap album-personal" data-act="photos">${icon('camera')}我的相册</button>`:''}</div>
    <div class="album-foot"><b>已收录 ${d.stamps} / ${d.places.length*3}</b>${night}</div></section>`;
}
export function renderClubhouse(d){
  const tabs=[['guests','泳友',d.cash||d.canServe||d.canMix],['build','设施'],['album','水景册',d.ready]];
  const tools=`<span class="htabs house-nav">${tabs.map(([id,name,ready])=>`<button class="${cx('tap htab',d.tab===id&&'on')}" data-act="tab" data-arg="${id}">${name}${badge(!!ready)}</button>`).join('')}</span>`;
  const body=d.tab==='album'?album(d):`<div class="house-wrap">${counter(d)}${d.tab==='build'?facilities(d):guests(d)}</div>`;
  return el(board({title:'我的泳社',cls:'clubhouse',tools,body}));
}

export function renderPostcards(d){
  const c=d.selected;
  const choose=d.list.map(x=>`<button class="${cx('tap page-pick',x.id===c.id&&'on')}" data-act="card" data-arg="${x.id}">
    <i style="background-image:url('${esc(x.photo)}')"></i>
    <b>${esc(x.name)}</b>${x.collected?icon('check'):x.ready?badge(true):icon('lock')}</button>`).join('');
  const action=c.collected?btn(c.id===d.cover?'当前封面':'设为封面',{act:'cover',kind:'plain',arg:c.id,disabled:c.id===d.cover}):
    c.ready?btn('收录水景',{act:'stamp',arg:c.id,sub:gain('coin',c.coins,'+')}):
    d.locked?btn(c.venue==='reef'?'签到 2 天或泳社 5 级':'泳社 '+d.unlock+' 级开放',{kind:'off',disabled:true}):
    btn(d.trial?'试游寻景':'入水寻景',{act:'swim',arg:c.venue,ad:d.trial&&'venue_trial',sub:!d.trial&&!d.free?icon('ticket')+' ×1':''});
  const body=`<section class="page-wrap">
    <div class="page-picture" style="${scene(c.photo)}">
      <h3>${esc(c.name)}</h3>
      <div>${esc(c.collected?c.text:c.hint)}</div>
      ${c.collected?`<span class="page-date n">${date(c.date)} 收录</span>`:`<span class="page-progress">${bar(c.value,c.goal)} ${c.value} / ${c.goal}</span>`}
    </div>
    <aside class="page-aside">${choose}
      <div class="page-act">${c.collected?btn('看大图',{act:'photo',ic:'camera'}):''}${action}</div>
    </aside>
  </section>`;
  return el(board({title:d.venue+' · 水景册',cls:'postcards',body}));
}

export function renderPhoto(d){
  return el(`<div class="modal full-card">
    <div class="photo-bg" style="${scene(d.photo,.62)}"></div>
    <button class="tap ibtn ibtn-close" data-act="close" aria-label="返回">${icon('back')}</button>
    <section><small>晴湾泳社　/　${esc(d.place)}　·　${date(d.date)}</small>
      <b>${esc(d.name)}</b><span>${esc(d.text)}</span></section>
  </div>`);
}
