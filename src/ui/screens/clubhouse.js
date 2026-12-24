import {el,esc,cx,num,dateText as date} from '../dom.js';
import {icon} from '../icons.js';
import {faceArt} from '../art.js';
import {board,btn,badge,bar,gain,backKey,scrim} from '../parts.js';

const scene=(url,strength=.84)=>scrim(url,`linear-gradient(0deg,rgba(4,13,19,${strength}),rgba(3,18,24,.04) 90%)`);
const line=(text,iconName)=>`<span class="house-line">${icon(iconName)}${esc(text)}</span>`;

function counter(d){
  const detail=d.today?'明日营收 '+num(d.today)+' 金币':'今天游满 25 米，明日领 '+num(d.base)+' 金币';
  return `<div class="house-counter" style="${scene(d.photo)}">
    <div class="house-cash">${icon('coin')}<b class="n">${num(d.wallet.coins)}</b>
      ${d.letters?`<button class="tap mail-link" data-act="mail" data-arg="${esc(d.mail||'')}">${icon('letter')}${d.tomorrow&&!d.mail?'明日来信':'来信'}${badge(!!d.mail)}</button>`:''}</div>
    <button class="tap house-brand" data-act="business"><span>营业台 ${icon('next')}</span><small>${d.waiting?'待接待 '+num(d.waiting)+' 位':esc(d.coverName)+' · 去接单'}</small></button>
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
          ${!g.served?`<div class="guest-goal">${esc(g.task)} · ${num(g.value)}/${num(g.goal)} ${!g.ready?gain('coin',g.reward,'+'):''}</div>`:''}
        </div>${action}</div>`;
    }).join('')}</div>
    <span class="house-note">${d.showVip?(d.wallet.freeEntry?'会员畅游 · 入馆永久免券':d.wallet.vip?'已获泳社之友徽章 · 感谢支持':'观看视频 '+d.wallet.vipAds+' / '+d.wallet.vipNeed+' 次，达成领 200 金币与 3 泳券'):'每次接待或调饮，明日营收再加 10 金币'}</span>
  </div>`;
}
function facilities(d){
  const pick=(name,i)=>`<button class="${cx('tap htab',d.fish===i&&'on')}" data-act="fish" data-arg="${i}">${esc(name)}</button>`;
  const choices=d.choices.map(pick).join('')+(d.golden?pick('流金锦鲤',4):'');
  return `<div class="house-column">
    <div class="house-summary"><b>泳社设施</b><button class="tap trip-panel" data-act="voyages">${icon('drop')} 泳伴巡游 ${icon('next')}</button></div>
    <div class="house-list scroll" data-key="build">${d.facilities.map(f=>`<div class="house-row">
      <div class="house-ic">${icon(f.icon)}</div>
      <div class="guest-main">
        <div class="guest-head"><b>${esc(f.name)}</b><small>${f.level} / ${f.max}</small></div>
        <div class="guest-ask">${f.next?(f.aid?'升级需 '+num(f.cost)+' 金币 · ':'升级后 · ')+esc(f.next):esc(f.benefit)}</div>
      </div>
      ${f.cover?btn(f.cover,{act:'upgrade',arg:f.id,ad:true,kind:'plain',sub:'差 '+gain('coin',f.cost-d.wallet.coins)}):
        f.aid?btn('视频补贴',{act:'fund',arg:f.aid.token,ad:'build_fund',kind:'plain',sub:gain('coin',f.aid.amount,'+')}):f.cost?btn('升级',{act:'upgrade',arg:f.id,kind:'plain',sub:gain('coin',f.cost)}):line('已满级','check')}
    </div>`).join('')}</div>
    ${d.choices.length>1||d.golden?`<span class="fish-switch htabs">${choices}</span>`:'<span class="house-note">升级水族廊，解锁休闲游专属泳伴</span>'}
  </div>`;
}
function album(d){
  const photos=d.places.map(v=>`<button class="tap place-cover" style="${scene(v.photo,.73)}" data-act="cards" data-arg="${v.first}">
    <b>${esc(v.name)}${badge(v.ready)}</b><span class="n">${v.count}/3</span></button>`).join('');
  const night=d.stamps>=d.nightNeed?btn(d.night?'切回落日':'夜泳亮灯',{act:'night',kind:'plain'}):
    `<span>再收录 ${d.nightNeed-d.stamps} 张，解锁落日湾夜泳</span>`;
  return `<section class="album"><div class="album-grid">${photos}${d.album?`<button class="tap album-personal" data-act="photos">${icon('camera')}我的相册</button>`:''}</div>
    <div class="album-foot"><b>已收录 ${d.stamps} / ${d.places.length*3}</b><button class="tap sea-link" data-act="nature">${icon('drop')}观海手记 ${d.observed||0}/6${badge(!!d.unread)}</button>${night}</div></section>`;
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
    d.locked?btn(d.unlock,{kind:'off',disabled:true}):
    btn(d.trial?'试游寻景':d.needTicket?'去补泳券':'入水寻景',{act:'swim',arg:c.venue,ad:d.trial&&'venue_trial',sub:!d.trial&&!d.needTicket&&!d.free?icon('ticket')+' ×1':''});
  const body=`<section class="page-wrap">
    <div class="page-picture" style="${scene(c.photo)}">
      <h3>${esc(c.name)}</h3>
      <div>${esc(c.collected?c.text:c.hint)}</div>
      ${c.collected?`<span class="page-date n">${date(c.date)} 收录</span>`:`<span class="page-progress">${bar(c.value,c.goal)} ${num(c.value)} / ${num(c.goal)}</span>`}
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
    ${backKey}
    <section><small>晴湾泳社　/　${esc(d.place)}　·　${date(d.date)}</small>
      <b>${esc(d.name)}</b><span>${esc(d.text)}</span></section>
  </div>`);
}

export function renderLetters({items,letter:l,total,completed}){
  if(!l)return el(board({cls:'letters',title:'泳友来信',body:''}));
  const stamp=(x)=>x.due?'可领回礼':x.complete?'已赴约':x.unread?'新来信':x.ready?'待赴约':'明日寄到';
  const list=items.map(x=>`<button class="tap mail-from ${x.face===l.face?'on':''}" data-act="select" data-arg="${x.face}">
    <span class="guest-av">${faceArt(x.face)}</span><span><b>${esc(x.name)}</b><small>${stamp(x)}</small></span>${badge(x.unread||x.due)}
  </button>`).join('');
  const action=!l.ready?'':l.due?btn('收回礼',{act:'gift',sub:gain('coin',l.coins,'+')}):
    l.complete?line('回礼已收下','check'):btn('赴约',{act:'accept',ic:'stroke',sub:'免券'});
  const note=!l.ready?'明天寄到，错过也会为你保留':l.complete?'一起游过 · '+date(l.done):l.task;
  const text=l.ready?l.complete?l.ending:l.body:'谢谢你今天的招待。明天，换我在'+l.place+'等你。';
  const node=el(board({cls:'letters',title:'泳友来信',body:`
    <div class="mail-wrap"><aside><div>已赴约 <b class="n">${completed} / ${total}</b></div>
      <div class="mail-list scroll" data-key="mail">${list}</div></aside>
      <section class="mail-sheet" style="${scene(l.photo,.94)}">
        <div class="postmark">${icon('letter')} ${esc(l.place)}<span>${l.ready?date(l.day):'在路上'}</span></div>
        <h2>${l.ready?esc(l.title):'来自'+esc(l.name)+'的邀约'}</h2>
        <p>${esc(text)}</p>
        <div class="mail-action"><b>${esc(note)}</b>${action}</div>
      </section>
    </div>`}));
  // The first read and collecting a gift both move a letter in the list.
  queueMicrotask(()=>{if(node.isConnected)node.querySelector('.mail-from.on')?.scrollIntoView({block:'nearest'});});
  return node;
}

export function renderNature(d){
  const f=d.animal,seen=f.first!=null;
  const tiles=d.list.map(x=>`<button class="tap sea-choice ${f.id===x.id?'on':''}" data-act="select" data-arg="${x.id}" aria-pressed="${f.id===x.id}">
    <b>${esc(x.name)} ${badge(x.unread)}</b>
    <span class="n">${x.at} m ${x.first!=null?icon('check'):x.surface?'水面':'水下'}</span>
  </button>`).join('');
  const go=d.active?'':d.locked?'<span class="sea-locked">签到 2 天或泳社 5 级开放</span>':
    btn(d.trial?'试游寻访':d.needTicket?'去补泳券':'去鲸歌岛',{act:'swim',ad:d.trial&&'venue_trial',
      sub:!d.trial&&!d.needTicket&&!d.free?icon('ticket')+' ×1':''});
  const night=d.complete?btn(d.tide?'切回白天':'开启星潮夜游',{act:'tide',kind:'plain',ic:'eye'}):'';
  const text=seen?d.fact:d.hint;
  const label=seen?d.date+' 初见':(f.surface?'水面':'水下')+' · 约 '+f.at+' m';
  return el(board({title:'观海手记',cls:'nature',body:`
    <div class="sea-wrap">
      <section class="sea-photo" style="${scene(d.photo,.97)}">
        <div class="sea-date"><span class="n">${label}</span>${d.multiple?btn('换照片',{act:'photo',kind:'plain',ic:'camera',size:'sm'}):''}</div>
        <h2>${esc(f.name)}</h2><div class="sea-fact">${esc(text)}</div>
        <div class="sea-tail">${seen?btn('纪念卡',{act:'card',kind:'plain',ic:'camera',size:'sm'}):''}
          <span>${d.personal?'我的照片':seen?d.active?'返回暂停页可取景':'游泳时暂停可取景':'遇见后收录手记'}</span></div>
      </section>
      <section class="sea-list">
        <div class="sea-count">鲸歌岛 <span class="n">已遇见 ${d.count} / ${d.list.length}</span></div>
        <div class="sea-grid">${tiles}</div>
        ${d.complete?'':'<span class="sea-note">集齐六种，解锁星潮夜游 · 可分次完成</span>'}
        ${night||go?`<div class="sea-go">${night}${go}</div>`:''}
      </section>
    </div>`}));
}
