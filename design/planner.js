'use strict';

const venues = [
  {
    key: 'sunset', name: '落日湾', en: 'Sunset Bay', style: '现代海滨', length: 25, width: 10,
    title: '把夕阳划碎', admission: '免费畅游',
    description: '在 8 至 18 米间侧头吸气。指尖划开的波峰，把落日拉成一条金线。',
    alt: '海滨无边泳池，落日倒映在波峰上'
  },
  {
    key: 'rain', name: '听雨庭', en: 'Rain Garden', style: '东方庭院', length: 15, width: 6,
    title: '停在雨幕下', admission: '首次试游 4 趟，共 60 米',
    description: '游到 5 米松手，顺着惯性浮出雨帘。听檐水从两侧落下，看月洞门的倒影慢慢合拢。',
    alt: '一方青瓦庭院，檐下的雨水落在池面'
  },
  {
    key: 'baths', name: '蓝穹浴场', en: 'Azure Baths', style: '西式穹顶', length: 35, width: 18,
    title: '唤醒池底的金鱼', admission: '首次试游 2 趟，共 70 米',
    description: '在 19 米高的穹顶下潜过中拱，左右交替划两次。金鱼从池底的镶嵌画里游了出来。',
    alt: '金色天光穿过高耸的罗马柱廊，照进碧蓝的泳池'
  },
  {
    key: 'station', name: '悬海站', en: 'Ocean Station', style: '深海科幻', length: 50, width: 12,
    title: '和鳐并肩', admission: '首次试游 2 趟，共 100 米',
    description: '翻滚蹬离端墙后，叠手滑行两秒。巨鳐从透明池底掠过，在另一侧的深海窗前追上你。',
    alt: '深海观测站半圆拱形玻璃外，一条鳐掠过泳道上方'
  },
  {
    key: 'aurora', name: '极光环湖', en: 'Aurora Lake', style: '梦幻浮岛', length: 100, width: 8, loop: true,
    title: '游一圈，天亮一次', admission: '首次试游 1 圈，共 100 米',
    description: '沿着 8 米宽的环道绕岛游。三次换气依次点亮三道极光，过水门时天光和倒影接成一环。',
    alt: '极光照亮雪山与湖面，弧形泳道绕过雪松岛'
  }
];
const $ = id => document.getElementById(id);
const put = (id, text) => { $(id).textContent = text; };
const val = id => Number($(id).value);
const countText = n => Math.round(n).toLocaleString('zh-CN');
let original = false;
const picture = key => (original ? 'venues/base/' : 'venues/') + key + '.webp';
const gallery = $('gallery');
const detail = $('detail');
const planner = $('planner');
let index = 0;
let exactSample = false;

const first = $('scenery').firstElementChild;
const scenes = venues.map((venue, i) => {
  const frame = i === 0 ? first : document.createElement('picture');
  const portrait = i === 0 ? frame.querySelector('source') : document.createElement('source');
  const photo = i === 0 ? frame.querySelector('img') : new Image();
  if (i) {
    frame.className = 'scene';
    frame.append(portrait, photo);
    portrait.media = first.querySelector('source').media;
    portrait.srcset = picture(venue.key + '-portrait');
    photo.src = picture(venue.key);
    photo.alt = venue.alt;
    $('scenery').append(frame);
  }

  const button = document.createElement('button');
  button.className = 'thumb';
  button.setAttribute('aria-label', venue.name);
  const media = document.createElement('span');
  const thumb = new Image();
  thumb.alt = '';
  thumb.src = picture('thumbs/' + venue.key);
  media.append(thumb);
  button.append(media, venue.name);
  button.onclick = () => select(i);
  $('thumbs').append(button);
  return { frame, button, thumb, portrait, photo };
});

function showOriginal(on) {
  if (on === original) return;
  original = on;
  $('original').setAttribute('aria-pressed', String(on));
  $('polished').setAttribute('aria-pressed', String(!on));
  scenes.forEach(({portrait, photo, thumb}, i) => {
    const key = venues[i].key;
    portrait.srcset = picture(key + '-portrait');
    photo.src = picture(key);
    thumb.src = picture('thumbs/' + key);
  });
}
$('original').onclick = () => showOriginal(true);
$('polished').onclick = () => showOriginal(false);

function select(next) {
  index = (next + venues.length) % venues.length;
  const venue = venues[index];
  scenes.forEach(({frame, button}, i) => {
    button.setAttribute('aria-pressed', String(index === i));
    frame.classList.toggle('visible', index === i);
    frame.setAttribute('aria-hidden', String(index !== i));
  });
  put('number', String(index + 1).padStart(2, '0'));
  put('name', venue.name);
  $('swim').hidden = !['sunset', 'rain'].includes(venue.key);
  $('swim').firstChild.nodeValue = venue.key === 'rain' ? '独立试玩' : '下水试玩';
  put('english', venue.en);
  put('style', venue.style);
  put('size', venue.loop ? '100 m / 圈' : venue.length + ' × ' + venue.width + ' m');
  updatePace();
  if (detail.open) showDetails();
}

function updatePace() {
  const venue = venues[index];
  const speed = val('speed');
  const unit = venue.loop ? '单圈' : '单程';
  const seconds = Math.round(venue.length / speed);
  const fmt = (total, large = false) => {
    const part = (n, suffix) => (large ? '<i>' + n + '</i>' : n) + ' ' + suffix;
    const pieces = [];
    if (total >= 60) pieces.push(part(Math.floor(total / 60), '分'));
    if (total % 60) pieces.push(part(total % 60, '秒'));
    return pieces.join(' ');
  };
  put('time', unit + ' ' + fmt(seconds));
  put('period', unit + '用时');
  put('duration', fmt(seconds));
  put('pace', speed.toFixed(2) + ' 米/秒');
  put('session', venue.name + ' · ' + unit);
  $('bigTime').innerHTML = fmt(seconds, true);
  const milestones = [[50,'庭院或浴场'],[200,'另一座馆'],[500,'悬海站'],[1000,'极光环湖']];
  $('milestones').innerHTML = milestones.map(([distance, label]) =>
    '<li><span><em>' + distance + '</em> 米</span><span>' + label + '</span><span>' +
    fmt(Math.round(distance / speed)) + '</span></li>').join('');
}

function showDetails() {
  const venue = venues[index];
  put('detailName', venue.name);
  put('detailEnglish', venue.en);
  $('photo').src = picture(venue.key);
  $('photo').alt = venue.alt;
  put('moment', venue.title);
  put('action', venue.description);
  put('admission', venue.admission);
  put('nextName', venues[(index+1) % venues.length].name);
  drawPlan(venue);
  detail.scrollTop = 0;
}

// Fit each pool into the sheet without changing its length-to-width ratio.
function drawPlan(venue) {
  const {length, width, loop} = venue;
  const scale = loop ? 6 : Math.min(12, 300 / length, 112 / width);
  const radius = scale * length / (2 * Math.PI);
  const breadth = width * scale;
  const half = loop ? radius + breadth / 2 : length * scale / 2;
  const h = loop ? half : breadth / 2;
  const zone = $('plan');
  const x = -half - 26;
  const y = h + 26;
  zone.setAttribute('viewBox', loop ? '-210 -148 420 320' : '-222 -89 420 188');
  zone.setAttribute('aria-label', loop ? '环形泳道，宽 8 米，中心线一圈 100 米' :
    '泳池平面图，长 ' + length + ' 米，宽 ' + width + ' 米');
  const outline = margin => loop ?
    '<circle r="' + radius + '" fill="none" stroke-width="' + (breadth+margin*2) + '"/>' :
    '<rect x="' + (-half-margin) + '" y="' + (-h-margin) + '" width="' + (2*(half+margin)) + '" height="' + (2*(h+margin)) + '"/>';
  const layer = (margin, color) => '<g ' + (loop?'stroke':'fill') + '="' + color + '">' + outline(margin) + '</g>';
  const line = (x1,y1,x2,y2) => '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'"/>';
  const lane = loop ?
    '<circle r="' + radius + '" stroke-dasharray="1 7"/><path d="M-3 -5l7 5-7 5" transform="translate(0 -'+radius+')"/>' :
    '<path d="M'+(-half+8)+' 0H'+(half-10)+'" stroke-dasharray="1 7"/><path d="M'+(half-15)+' -5l6 5-6 5"/>';
  const lounger = px => '<rect x="'+px+'" y="'+(-h-20)+'" width="11" height="17" fill="#fff7df" stroke="#756d58"/>' +
    '<path d="M'+px+' '+(-h-15)+'h11" stroke="#756d58"/>';
  const plant = (px,py) => '<use href="#shrub" x="'+px+'" y="'+py+'"/>';
  const garden = index < 2 ? plant(-half-6,-h-9) + plant(half-8,-h-15) + plant(half+8,-h-6) +
    plant(half-25,-h-8) + plant(-half+8,h+9) + plant(-half+20,h+8) : '';
  const deck = index === 0
    ? '<rect x="-128" y="-80" width="112" height="24" fill="url(#tile)" stroke="#9f977e"/>' +
      lounger(-112) + lounger(-98) + lounger(-63) + lounger(-49) : '';
  const vertical = loop ? '8 m' : width+' m';
  const label = loop ? '外径约 40 m' : length+' m';
  zone.innerHTML = `
    <defs>
      <pattern id="tile" patternUnits="userSpaceOnUse" width="7" height="7">
        <rect width="7" height="7" fill="#e8ddc7"/><path d="M0 7V0H7" fill="none" stroke="#cbbda4"/>
      </pattern>
      <pattern id="water" x="-175" y="-132" width="350" height="264" patternUnits="userSpaceOnUse">
        <rect width="350" height="264" fill="#006065"/>
        <svg viewBox="30 675 1460 316" width="350" height="264" preserveAspectRatio="xMidYMid slice">
          <image href="${picture(venue.key)}" width="1586" height="992" opacity=".64"/>
        </svg>
      </pattern>
      <g id="shrub" fill="#a4af84" stroke="#66704d" stroke-width=".6">
        ${Array.from({length:10},(_,i)=>'<ellipse transform="rotate('+i*36+')" cy="-6" rx="2.2" ry="6"/>').join('')}
        <circle r="3" fill="#4b6c4a"/>
      </g>
    </defs>
    ${layer(13,'#786e5e')}${layer(12,'url(#tile)')}${layer(2,'#a89a80')}${layer(1,'#285458')}${layer(0,'url(#water)')}
    ${deck}${garden}
    <g stroke="white" fill="none" stroke-width="2" stroke-linecap="round">${lane}</g>
    <g stroke="#4a5652" stroke-width=".9">
      ${line(-half,y,-half+half*.5,y)}${line(half,y,half-half*.5,y)}
      ${line(-half,y-5,-half,y+5)}${line(half,y-5,half,y+5)}
      ${loop ? line(-half,0,-half+breadth,0)+line(-half,0,-half-19,0) : line(x,-h,x,h)+line(x-5,-h,x+5,-h)+line(x-5,h,x+5,h)}
    </g>
    <g font-size="15" text-anchor="middle" fill="#183435">
      <text y="${y+5}">${label}</text>
      <text x="${x-7}" y="5" text-anchor="end">${vertical}</text>
    </g>`;
}

function budget() {
  // Compare whole bytes before rounding the published MB figures for display.
  const n = val('count');
  const cost = exactSample ? 4386519 : Math.round(1e6 * val('cost'));
  const extra = (n-1) * cost;
  const base = 8607032 + 4000000;
  const total = base + extra;
  const cap = 50000000;
  const remaining = cap - total;
  const mb = amount => (amount/1e6).toFixed(2);
  put('n', n + ' 座');
  put('avg', (exactSample ? '4.386519' : mb(cost)) + ' MB');
  put('mb', mb(total));
  put('space', remaining === 0 ? '已触及上限' : (remaining > 0 ? '余量 ' : '超出 ') + mb(Math.abs(remaining)) + ' MB');
  put('maximum', '最多 ' + (1+Math.floor((cap-base-1)/cost)) + ' 座');
  $('extra').style.width = extra/cap*100 + '%';
  $('capacity').classList.toggle('over', remaining <= 0);
  $('target').setAttribute('aria-pressed', String(cost === 3300000));
  $('sample').setAttribute('aria-pressed', String(exactSample));
  $('twelve').setAttribute('aria-pressed', String(n === 12));
  put('formula','公共资源与首馆共 8.61 MB，预留 4 MB，另加 ' + (n-1) + ' 座新馆共 ' +
    mb(extra) + ' MB。所有发布文件合计需小于 50 MB。');
}

function income() {
  const dau = val('dau');
  const eligible = dau * val('reach')/100;
  const requests = eligible * val('optIn')/100;
  const plays = requests * .9;
  const rewards = plays * .9;
  for (const [id,n] of Object.entries({users:dau,eligible,requests,plays,rewards})) put(id, countText(n));
  put('reachOut', val('reach')+'%');
  put('optInOut', val('optIn')+'%');
}

function refresh() {
  updatePace();
  budget();
  income();
  for (const input of document.querySelectorAll('input')) {
    input.style.setProperty('--fill', (input.value-input.min)/(input.max-input.min)*100+'%');
    input.setAttribute('aria-valuetext', input.parentNode.querySelector('output').textContent);
  }
}

planner.oninput = event => {
  if (event.target.id === 'cost') exactSample = false;
  refresh();
};
$('target').onclick = () => { exactSample = false; $('cost').value = 3.3; refresh(); };
$('sample').onclick = () => { exactSample = true; $('cost').value = 4.39; refresh(); };
$('twelve').onclick = () => { $('count').value = 12; refresh(); };
$('reset').onclick = () => {
  const panel = planner.querySelector('[role="tabpanel"]:not([hidden])');
  for (const input of panel.querySelectorAll('input')) input.value = input.defaultValue;
  if (panel.id === 'capacity') exactSample = false;
  refresh();
  put('message','已重置当前页参数');
};

const tabs = [...planner.querySelectorAll('[role="tab"]')];
function activate(tab) {
  tabs.forEach(item => {
    item.setAttribute('aria-selected',String(item===tab));
    item.tabIndex = item===tab ? 0 : -1;
    $(item.getAttribute('aria-controls')).hidden = item!==tab;
  });
  tab.focus({preventScroll:true});
  planner.scrollTop = 0;
}
tabs.forEach((tab,i) => {
  tab.onclick = () => activate(tab);
  tab.onkeydown = event => {
    const j = {ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1}[event.key];
    if (j === undefined) return;
    event.preventDefault();
    activate(tabs[(j+tabs.length)%tabs.length]);
  };
});

$('swim').onclick = () => { location.href = venues[index].key === 'rain' ? '../out/听雨庭.html' : '../out/落日湾.html'; };
$('details').onclick = () => { showDetails(); detail.showModal(); };
$('tools').onclick = () => { planner.showModal(); planner.scrollTop = 0; };
$('nextDetail').onclick = () => select(index+1);
for (const dialog of [detail,planner]) {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target === dialog && event.clientX < dialog.getBoundingClientRect().left) dialog.close();
  };
}

function immersive(on) {
  gallery.classList.toggle('clear', on);
  for (const item of gallery.querySelectorAll('.bottom,#tools')) item.inert = on;
  $('versions').hidden = !on;
  const button = $('immerse');
  button.setAttribute('aria-pressed',String(on));
  button.title = on ? '显示选馆界面' : '欣赏场馆，对比 3D 原图和轻修版';
  button.setAttribute('aria-label',button.title);
  button.querySelector('use').setAttribute('href',on ? '#shrink' : '#expand');
  if (!on) button.focus({preventScroll:true});
}

$('immerse').onclick = () => immersive(!gallery.classList.contains('clear'));
$('back').onclick = () => select(index-1);
$('forward').onclick = () => select(index+1);
document.addEventListener('keydown', event => {
  if (detail.open || planner.open || event.metaKey || event.altKey || event.ctrlKey) return;
  if (event.key === 'Escape') { immersive(false); return; }
  if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  select(index + (event.key==='ArrowRight' ? 1 : -1));
  if (document.activeElement.classList.contains('thumb')) scenes[index].button.focus();
});

let start;
let suppressClick = false;
gallery.addEventListener('pointerdown', event => {
  suppressClick = false;
  start = event.isPrimary && event.button===0 ? {x:event.clientX,y:event.clientY,id:event.pointerId} : null;
});
gallery.addEventListener('pointercancel', () => { start = null; });
gallery.addEventListener('pointerup', event => {
  if (!start || start.id!==event.pointerId) return;
  const dx = event.clientX-start.x, dy = event.clientY-start.y;
  start = null;
  if (Math.abs(dx)>40 && Math.abs(dx)>1.35*Math.abs(dy)) {
    suppressClick = true;
    select(index+(dx<0 ? 1 : -1));
  }
});
gallery.addEventListener('click', event => {
  if (suppressClick && event.detail) {
    event.stopImmediatePropagation();
    event.preventDefault();
    suppressClick = false;
  } else if (gallery.classList.contains('clear') && !event.target.closest('button')) immersive(false);
},true);
select(0);
refresh();
