// 界面预览页：不启动 3D，用场馆图垫底逐个看界面。
// 地址参数：?screen=shop&state=legend&venue=rain&bg=live|concept&inset=44&capsule=1&hands=1&chrome=0
//   screen 界面；state 该界面的变体；venue 垫底的馆；bg 用 3D 实景截图还是概念图；
//   inset 模拟左右刘海安全区（px）；bottom 模拟底部横条安全区（px）；capsule=1 画出宿主右上角的菜单胶囊（88×34，离安全区 16）；capsule=0 按没有胶囊排版；
//   hands=1 叠一层泳中双手和拇指落点的示意（只为检查 HUD 让位）；chrome=0 隐藏顶部切换器；
//   still=1 关掉动画（截图用）；t=毫秒 把所有动画暂停在这一刻（逐帧看动效）；press=选择器 给匹配的元素加按下态。
// 点击任何按钮都会飘出它上报的动作名，部分动作在这里做了最小的串联，方便走查。
import * as UI from './ui/index.js';
import * as FX from './ui/fixtures.js';

const q=new URLSearchParams(location.search);
const S={screen:q.get('screen')||'lobby',state:q.get('state')||'',venue:q.get('venue')||'sunset',bg:q.get('bg')||'live',inset:+q.get('inset')||0,bottom:+q.get('bottom')||0,chrome:q.get('chrome')!=='0',still:q.get('still')==='1',
  capsule:q.get('capsule')||'',hands:q.get('hands')==='1',look:q.get('look')||'',t:q.has('t')?+q.get('t'):null,press:q.get('press')||''};
// look=v2：备选外观（暖金、徽章体图标、圆徽章场馆）；vsel=pin|photo、icons=line|badge 可单独覆盖其中一项
if(S.look==='v2'){UI.lobbyLook.venues='pin';UI.lobbyLook.icons='badge';document.getElementById('ui').classList.add('look-v2');}
if(q.get('vsel'))UI.lobbyLook.venues=q.get('vsel');
if(q.get('icons'))UI.lobbyLook.icons=q.get('icons');
let F;
const reset=()=>{F=JSON.parse(JSON.stringify({...FX}));};
reset();

const stage=document.getElementById('stage'),bgEl=document.getElementById('bg');
const ui=UI.createUI(document.getElementById('ui'),onAct);
const venueOf=id=>F.venues.find(v=>v.id===id)||F.venues[0];
const lobbyData=()=>{const d=F.lobby;d.selected=S.venue;return d;};
const hudData=()=>{const d=F.hud,v=venueOf(S.venue);d.venue={id:v.id,name:v.name,length:v.length,loop:v.loop};d.lap.length=v.length;d.lap.value=Math.min(d.lap.value,v.length);return d;};

// 每个界面：name 显示名；states 变体；view() 返回各层节点 {base, panel, pop}
const SCREENS={
  lobby:{name:'主界面',states:['','asis','trial','locked','noticket','vip','wait'],view(st){
    const d=lobbyData(),v=d.venues.find(x=>x.id===S.venue)||d.venues[0];   // 改的是大厅自己那份场馆数据
    if(st!=='asis'){v.state=st==='trial'?'trial':st==='locked'?'locked':'open';if(v.state!=='open'&&!v.unlock)v.unlock='泳社 14 级解锁';if(v.state==='open'&&!v.best&&st==='')v.best=860;}
    if(st==='noticket')d.wallet.tickets=0;
    if(st==='vip')d.vip=true;
    if(st==='wait')d.chest={state:'wait',coins:60,seconds:5025,left:2};
    return {base:UI.renderLobby(d)};
  }},
  // 默认态只看常驻的东西；intro 是刚入水（任务条亮几秒）；feedback 把五种偶发反馈一次全摆出来；sprint 带上可选的冲刺余量
  hud:{name:'泳中 HUD',states:['','feedback','intro','hint','sprint'],view(st){
    const d=hudData();
    if(st==='hint'){d.hint='左右交替轻点，或向下划水';d.combo=0;d.speed={...d.speed,value:0,spm:0,zone:'glide'};}
    if(st==='sprint'){d.combo=38;d.speed={...d.speed,value:2.7,spm:68,zone:'sprint',best:2.7,reserve:.62};}
    const base=UI.renderHud(d);
    base.querySelectorAll('.fx').forEach(n=>n.remove());
    if(st==='intro')UI.hudFeedback(base,{kind:'task',...d.task},{sticky:true});
    if(st==='feedback')d.feedback.concat({kind:'task',...d.task}).forEach(f=>UI.hudFeedback(base,f,{sticky:true}));
    return {base};
  }},
  result:{name:'离馆结算',states:['','plain','levelup'],view(st){
    const d=F.result,v=venueOf(S.venue);d.venue={id:v.id,name:v.name,thumb:v.thumb};
    if(st==='plain'){d.records={distance:false,topSpeed:false};d.distance=310;d.laps=12;d.coins=62;d.xp=40;d.level.gained=40;}
    if(st==='levelup'){d.xp=260;d.level.gained=260;}
    return {panel:UI.renderResult(d)};
  }},
  shop:{name:'商店',states:['','legend','watch','afford','source','owned','soon'],view(st){
    const d=F.wardrobe;d.mode='shop';
    if(st==='legend')d.selected='moon_well';
    if(st==='watch'){d.slot='watch';d.selected='tide_tourbillon';}
    if(st==='afford')d.selected='tide_chain';
    if(st==='source')d.selected='corona';
    if(st==='owned')d.selected='jade_ring';
    if(st==='soon')d.selected='sea_glass';
    return {base:UI.renderLobby(lobbyData()),panel:UI.renderWardrobe(d)};
  }},
  locker:{name:'更衣室',states:['','watch'],view(st){
    const d=F.wardrobe;d.mode='locker';
    if(st==='watch')d.slot='watch';
    if(!d.items.some(g=>g.id===d.selected&&g.owned&&g.slot===d.slot))d.selected=st===''?'jade_ring':'';
    return {base:UI.renderLobby(lobbyData()),panel:UI.renderWardrobe(d)};
  }},
  achievements:{name:'成就',states:['','secret','mid','skill'],view(st){
    const d=F.achievements;
    if(st==='secret')d.tab='secret';
    if(st==='skill')d.tab='skill';
    const panel=UI.renderAchievements(d);
    if(st==='mid')requestAnimationFrame(()=>{const s=panel.querySelector('.scroll');if(s)s.scrollTop=s.scrollHeight*.45;});
    return {base:UI.renderLobby(lobbyData()),panel};
  }},
  tasks:{name:'任务',states:['','weekly'],view(st){
    const d=F.tasks;
    if(st==='weekly'){d.tab='weekly';d.resetSeconds=273600;d.activity.value=20;d.activity.nodes.forEach((n,i)=>n.state=i?'locked':'ready');d.list=d.list.slice(2,6).map(t=>({...t,name:t.name.replace('200','3,000').replace('100','1,000')}));}
    return {base:UI.renderLobby(lobbyData()),panel:UI.renderTasks(d)};
  }},
  checkin:{name:'签到',states:['','claimed','day7'],view(st){
    const d=F.checkin;
    if(st==='claimed')d.days[3].state='claimed';
    if(st==='day7')d.days.forEach((x,i)=>x.state=i<6?'done':'today');
    return {base:UI.renderLobby(lobbyData()),panel:UI.renderCheckin(d)};
  }},
  swimmer:{name:'选手',states:['','edit'],view(st){
    const d=F.swimmer;if(st!=='keep')d.first=st!=='edit';
    return {panel:UI.renderSwimmer(d)};
  }},
  pause:{name:'暂停',states:['','trial'],view(st){
    const d=F.pause,v=venueOf(S.venue);d.venue={id:v.id,name:v.name};d.trial=st==='trial';
    return {base:UI.renderHud(hudData()),panel:UI.renderPause(d)};
  }},
  settings:{name:'设置',states:[''],view(){return {base:UI.renderLobby(lobbyData()),panel:UI.renderSettings(F.settings)};}},
  reward:{name:'奖励弹出',states:['','gear','levelup','single'],view(st){
    const d=st==='gear'?F.popGear:st==='levelup'?F.popLevel:F.popReward;
    if(st==='single'){d.rewards=d.rewards.slice(0,1);d.canDouble=false;}
    return {base:UI.renderLobby(lobbyData()),pop:UI.renderReward(d)};
  }},
  confirm:{name:'确认框',states:['','buy'],view(st){
    return st==='buy'?{base:UI.renderLobby(lobbyData()),panel:UI.renderWardrobe(F.wardrobe),pop:UI.renderConfirm(F.confirmBuy)}
      :{base:UI.renderHud(hudData()),pop:UI.renderConfirm(F.confirm)};
  }},
  topup:{name:'领金币/泳券',states:['','ticket'],view(st){
    const d=F.topup;d.kind=st==='ticket'?'ticket':'coin';
    return {base:UI.renderLobby(lobbyData()),pop:UI.renderTopup(d)};
  }},
  rank:{name:'排行榜',states:[''],view(){return {base:UI.renderLobby(lobbyData()),panel:UI.renderRank(F.rank)};}},
  toasts:{name:'飘字',states:[''],view(){
    setTimeout(()=>F.toasts.forEach(t=>{const n=ui.toast(t.text,{tone:t.tone,ic:t.icon,hold:0});n.style.animationPlayState='paused';n.style.animationDelay='-.5s';}),30);
    return {base:UI.renderLobby(lobbyData())};
  }}
};

function render(){
  const def=SCREENS[S.screen]||SCREENS.lobby;
  let v;
  try{v=def.view(S.state);}catch(e){console.error(e);v={};ui.toast('渲染出错：'+e.message,{tone:'warn'});}
  ui.show('base',v.base||null);ui.show('panel',v.panel||null);ui.show('pop',v.pop||null);
  const live='venues/live/'+S.venue+'.jpg';
  bgEl.style.backgroundImage=`url(${S.bg==='concept'&&S.venue!=='canyon'?'venues/'+S.venue+'.webp':live})`;
  document.getElementById('ui').style.setProperty('--inset',S.inset+'px');
  S.bottom?document.getElementById('ui').style.setProperty('--sb',S.bottom+'px'):document.getElementById('ui').style.removeProperty('--sb');
  document.body.classList.toggle('pv-still',S.still);
  stage.querySelectorAll('.pv-notch,.pv-edge,.pv-capsule,.pv-hands').forEach(n=>n.remove());
  // 宿主胶囊：默认按界面层自己的估计值排版；capsule=1 再把它画出来，capsule=0 告诉界面没有胶囊
  ui.setCapsule(S.capsule==='0'?null:undefined);
  if(S.capsule==='1')stage.insertAdjacentHTML('beforeend',`<i class="pv-capsule" style="right:${S.inset+16}px"><b></b><b></b></i>`);
  if(S.hands)stage.insertAdjacentHTML('beforeend',HANDS);
  if(S.inset){
    stage.insertAdjacentHTML('beforeend',`<i class="pv-notch l"></i><i class="pv-edge" style="left:${S.inset}px"></i><i class="pv-edge" style="right:${S.inset}px"></i>`);
  }
  const p=new URLSearchParams();
  p.set('screen',S.screen);if(S.state)p.set('state',S.state);p.set('venue',S.venue);
  if(S.bg!=='live')p.set('bg',S.bg);if(S.inset)p.set('inset',S.inset);if(S.bottom)p.set('bottom',S.bottom);if(S.capsule)p.set('capsule',S.capsule);if(S.hands)p.set('hands','1');if(S.look)p.set('look',S.look);
  if(!S.chrome)p.set('chrome','0');if(S.still)p.set('still','1');if(S.t!=null)p.set('t',S.t);if(S.press)p.set('press',S.press);
  history.replaceState(null,'','?'+p);
  drawer();
  freeze();
}
// 泳中画面里的双手（底部正中向前伸）和两只拇指的落点，按真实画面的大致位置画
const HANDS=`<svg class="pv-hands" viewBox="0 0 640 360" preserveAspectRatio="none"><g fill="rgba(255,120,90,.28)" stroke="rgba(255,120,90,.9)" stroke-width="1.5" stroke-dasharray="5 4"><path d="M250 360C250 300 262 235 292 178c8-14 24-12 26 4 4 44-4 118-10 178z"/><path d="M390 360c0-60-12-125-42-182-8-14-24-12-26 4-4 44 4 118 10 178z"/><ellipse cx="70" cy="282" rx="74" ry="62"/><ellipse cx="570" cy="282" rx="74" ry="62"/></g><g fill="#fff" font-size="11" text-anchor="middle"><text x="320" y="340">双手</text><text x="70" y="286">左拇指</text><text x="570" y="286">右拇指</text></g></svg>`;
// t=毫秒：等这一帧画完后把所有动画暂停并拨到同一时刻；press=选择器：加按下态
function freeze(){
  if(S.press)document.querySelectorAll(S.press).forEach(n=>n.classList.add('is-press'));
  if(S.t==null)return;
  requestAnimationFrame(()=>document.getAnimations().forEach(a=>{try{a.pause();a.currentTime=S.t;}catch(e){}}));
}
function go(screen,state=''){if(SCREENS[screen]){S.screen=screen;S.state=state;reset();render();}}

// 最小串联：让预览能点着走一圈。真正的规则在运营层，这里只是演示数据变了界面跟着变。
const OPEN={shop:'shop',locker:'locker',achievements:'achievements',tasks:'tasks',checkin:'checkin',rank:'rank',settings:'settings',swimmer:'swimmer'};
function onAct(act,arg){
  ui.toast(arg?act+' · '+arg:act);
  const w=F.wardrobe;
  if(act==='open'&&OPEN[arg])return go(OPEN[arg]);
  if(act==='close'||act==='cancel')return go(['pause'].includes(S.screen)||S.screen==='confirm'&&!S.state?'hud':S.screen==='confirm'?'shop':'lobby');
  if(act==='venue'){S.venue=arg;return S.screen==='lobby'?(S.state='asis',render()):render();}
  if(act==='join'||act==='resume'||act==='trial')return go('hud');
  if(act==='pause')return go('pause');
  if(act==='leave')return go(S.screen==='pause'?'confirm':'result');
  if(act==='claim-result'||act==='double-result'||act==='confirm-swimmer')return go('lobby');
  if(act==='topup')return go('topup',arg==='ticket'?'ticket':'');
  if(act==='slot'){w.slot=arg;w.selected='';return rerender();}
  if(act==='preview'){w.selected=arg;return rerender();}
  if(act==='equip'){const g=w.items.find(x=>x.id===arg);w.items.forEach(x=>{if(x.slot===g.slot)x.equipped=false;});g.equipped=true;return rerender();}
  if(act==='buy')return go('confirm','buy');
  if(act==='tab'){const d=F[S.screen];if(d&&d.tabs){d.tab=arg;return rerender();}}
  if(act==='pick'){F.swimmer.selected=arg;return rerender();}
  if(act==='skin'){F.swimmer.skin=arg;return rerender();}
  if(act==='toggle'){F.settings[arg]=!F.settings[arg];return rerender();}
  if(act==='quality'){F.settings.quality=arg;return rerender();}
  if(/^claim/.test(act)||act==='chest'||act==='checkin')return ui.show('pop',UI.renderReward(F.popReward));
  if(act==='ok'||act==='double')return ui.show('pop',null);
  function rerender(){
    // 保持当前变体之外的数据改动：直接用现有 F 重画，不走 reset
    const def=SCREENS[S.screen],v=def.view('keep');
    ui.show('base',v.base||null);ui.show('panel',v.panel||null);ui.show('pop',v.pop||null);
  }
}

// 顶部切换器
const pv=document.getElementById('pv'),drawerEl=document.getElementById('pv-drawer');
function drawer(){
  pv.style.display=S.chrome?'':'none';
  const b=(label,on,fn)=>`<button class="${on?'on':''}" data-fn="${fn}">${label}</button>`;
  drawerEl.innerHTML=`<h4>界面</h4><div class="row">${Object.entries(SCREENS).map(([k,v])=>b(v.name,k===S.screen,'screen:'+k)).join('')}</div>
<h4>变体</h4><div class="row">${(SCREENS[S.screen].states||['']).map(s=>b(s||'默认',s===S.state,'state:'+s)).join('')}</div>
<h4>场馆底图</h4><div class="row">${F.venues.map(v=>b(v.name,v.id===S.venue,'venue:'+v.id)).join('')}${b('3D 实景',S.bg==='live','bg:live')}${b('概念图',S.bg==='concept','bg:concept')}</div>
<h4>安全区</h4><div class="row">${[0,44,59].map(n=>b(n?n+'px 刘海':'无',S.inset===n,'inset:'+n)).join('')}${b('画出宿主胶囊',S.capsule==='1','capsule:'+(S.capsule==='1'?'':'1'))}${b('按无胶囊排版',S.capsule==='0','capsule:'+(S.capsule==='0'?'':'0'))}${b('双手示意',S.hands,'hands:'+(S.hands?'':'1'))}${b('隐藏切换器（chrome=0）',false,'chrome:0')}</div>`;
}
drawerEl.addEventListener('click',e=>{
  const t=e.target.closest('[data-fn]');if(!t)return;
  const [k,v]=t.dataset.fn.split(':');
  if(k==='screen')return go(v);
  if(k==='state'){S.state=v;reset();return render();}
  if(k==='inset')S.inset=+v;else if(k==='chrome')S.chrome=false;else if(k==='hands')S.hands=v==='1';else S[k]=v;
  if(k==='venue')reset();
  render();
});
document.getElementById('pv-toggle').onclick=()=>pv.classList.toggle('open');
render();
