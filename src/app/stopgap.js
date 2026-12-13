'use strict';
// 临时补丁：界面层（src/ui）现在还表达不了的状态，先在它渲染出的节点上补。只在浏览器里跑，Node 测试不覆盖。
// 视图模型已经把对应的字段给出来了（括号里），界面层读了它们之后，这里对应的一条就该删掉：
//   1. 没有数据的入口照样画出来：排行榜（entries.rank）、金币泳券旁的「+」（topup.coin / topup.ticket）、
//      画质行（qualities 为空）、版本编号与隐私客服链接、肤色行（skins 为空）、不支持振动的设备上的振动开关（canVibrate）。
//   2. updateHud 不更新挡位、趟次文字、本次金币、任务条（speed.zone、pace.gearName、lap、coins、task）。
//   3. HUD 没有冲刺体力（pace.stamina、pace.winded）。
//   4. 大厅宝箱的倒计时是渲染时写死的（chest.seconds）。
//   5. 没有竖屏提示。
//   7. 美甲没有图（art.js 把它当成没上架的手环画剪影）：先按甲色画一片指甲（items[].color、gear.color）。
//   6. 面板没有就地更新：切页签、领一项奖励都要整块重画，新节点会把入场动画再播一遍（still）。
// 规则尽量只认动作（data-act / data-arg，这是和界面层的契约）。不得不认类名的地方，找不到元素就返回 false，
// 调用方（hud.js、controller.js）会退回成整块重建，不会留下过期的数字。
const sel=(act,arg)=>'[data-act="'+act+'"]'+(arg==null?'':'[data-arg="'+arg+'"]');
// 去掉某个动作的入口。up：连同往上几层只为它存在的外层一起去掉（那一行的图标和标题）；外层里还有别的可点元素就停。
function drop(node,act,arg,up=0){
  const q=sel(act,arg);
  for(const el of node.querySelectorAll(q)){
    let target=el;
    for(let i=0;i<up;i++){
      const parent=target.parentElement;
      if(!parent||parent===node||parent.querySelector('[data-act]:not('+q+')'))break;
      target=parent;
    }
    target.remove();
  }
}
// 货币胶囊保留数字，去掉「+」和点击。
function plain(node,act,arg){
  for(const el of node.querySelectorAll(sel(act,arg))){
    const add=el.querySelector('.pill-add');
    if(!add)continue;
    // 保留 .tap（按钮的外观重置在它上面），只是不再响应。
    add.remove();el.removeAttribute('data-act');el.disabled=true;el.style.pointerEvents='none';
  }
}
function wallet(node,d){
  const t=d.topup||{};
  if(!t.coin){plain(node,'topup','coin');drop(node,'topup','coin');}
  if(!t.ticket){
    plain(node,'topup','ticket');
    // 没券时入水处的「领泳券」是看广告补券：没有广告可看就如实写成券用完了（点了会说明明天补券）。
    for(const el of node.querySelectorAll(sel('topup','ticket'))){
      const main=el.querySelector('.join-col>span'),sub=el.querySelector('.join-col>small');
      if(!main||!sub)continue;
      main.textContent='泳券用完了';sub.textContent='明天打开时补满';
      el.classList.remove('btn-grape');el.classList.add('btn-off');
    }
  }
  return node;
}
function lobby(node,d){
  if(!d.entries||!d.entries.rank)drop(node,'open','rank');
  return wallet(node,d);
}
function settings(node,d){
  if(!d.qualities.length)for(const seg of node.querySelectorAll('.sseg:empty'))if(seg.parentElement)seg.parentElement.remove();
  drop(node,'link',null,1);
  if(!d.canVibrate)drop(node,'toggle','vibrate',1);
  return node;
}
function swimmer(node,d){
  if(!d.skins.length)for(const row of node.querySelectorAll('.sopt-row:empty'))if(row.parentElement)row.parentElement.remove();
  return node;
}
const clock=sec=>{
  const s=Math.max(0,Math.floor(sec)),h=Math.floor(s/3600),p=x=>String(x).padStart(2,'0');
  return h?h+':'+p(Math.floor(s%3600/60))+':'+p(s%60):Math.floor(s/60)+':'+p(s%60);
};
function lobbyTimer(node,d){
  const t=node.querySelector(sel('chest')+' .entry-timer');
  if(!t||!d.chest||d.chest.state!=='wait')return false;
  t.textContent=clock(d.chest.seconds);
  return true;
}

// ——— 泳中 HUD ———
const ZONES=['glide','cruise','sprint'];
const GEAR_COLOR=['#4fc8ea','#3ddc97','#ffc24a','#ff6a3d'];
function patchHud(node,d){
  const q=s=>node.querySelector(s);
  const spd=q('.spd'),zone=q('.spd-zone'),lap=q('.hud-lapt'),coins=q('.hud-tr .pill-v');
  if(!spd||!zone||!lap||!coins)return false;
  for(const z of ZONES)spd.classList.toggle('zone-'+z,z===d.speed.zone);
  spd.style.setProperty('--zc',d.pace.winded?'#ff8f7a':GEAR_COLOR[d.pace.gear]||GEAR_COLOR[0]);
  zone.textContent=d.pace.gearName;
  lap.textContent='第 '+d.lap.index+(d.venue.loop?' 圈 ':' 趟 ')+Math.floor(d.lap.value)+'/'+d.lap.length;
  coins.textContent='+'+d.coins;
  if(d.task){
    const fill=q('.hud-task .bar-fill'),text=q('.hud-task .bar-txt');
    if(!fill||!text)return false;
    fill.style.width=Math.max(0,Math.min(100,d.task.value/d.task.goal*100)).toFixed(1)+'%';
    text.textContent=Math.floor(d.task.value)+'/'+d.task.goal;
  }
  return true;
}
// 冲刺体力：速度表正下方一条细槽。
function stamina(node,d){
  let bar=node.querySelector('[data-stopgap="stamina"]');
  if(!bar){
    bar=document.createElement('div');
    bar.dataset.stopgap='stamina';
    bar.style.cssText='position:absolute;left:50%;top:11.1rem;width:13rem;margin-left:-6.5rem;display:flex;align-items:center;gap:.4rem;font:700 1rem/1 var(--font);color:#fff;text-shadow:0 .08rem .2rem rgba(0,8,14,.95);white-space:nowrap';
    bar.innerHTML='<span>体力</span><span style="flex:1;height:.6rem;border-radius:.3rem;overflow:hidden;background:rgba(4,16,24,.74);box-shadow:inset 0 0 0 .1rem rgba(255,255,255,.24)"><i style="display:block;height:100%;border-radius:.3rem"></i></span>';
    node.appendChild(bar);
  }
  const fill=bar.querySelector('i'),p=d.pace;
  fill.style.width=(p.stamina*100).toFixed(0)+'%';
  fill.style.background=p.winded?'#ff6a5a':p.gear===3?'#ffb13d':'#7fe3c0';
  bar.firstChild.textContent=p.winded?'岔气':'体力';
}
function hud(node,d){patchHud(node,d);stamina(node,d);return node;}

// 竖屏提示：盖在画布和界面之上的一整屏。
function portraitNotice(doc){
  const n=doc.createElement('div');
  n.style.cssText='position:fixed;left:0;top:0;right:0;bottom:0;z-index:100;display:none;flex-direction:column;align-items:center;justify-content:center;gap:1.2em;background:#072939;color:#fff9e6;font:600 5vw/1.3 "PingFang SC","Microsoft YaHei",sans-serif;text-align:center';
  n.innerHTML='<b>请旋转设备至横屏</b><span style="font-size:.6em;font-weight:400;color:#b2d3d8">横屏后自动继续</span>';
  doc.body.appendChild(n);
  return {show(on){n.style.display=on?'flex':'none';},remove(){n.remove();}};
}

// 同一个面板换了数据重画：去掉入场动画，否则每点一下都闪一次，动画的头几帧里按钮也不在原位。
function still(node){
  if(node.classList.contains('modal'))node.style.animation='none';
  for(const el of node.querySelectorAll('.board,.dialog,.pr-body,.pr-cell'))el.style.animation='none';
}
// ui: createUI() 的返回值。show 多认一个参数 again。
function container(ui){
  return {...ui,show(layer,node,again){if(again&&node)still(node);ui.show(layer,node);}};
}

// 一片涂了甲油的指甲，替掉 art.js 给美甲画的手环剪影。color 为空是本色。
function lacquer(el,color){
  el.classList.remove('g-soon','g-soon-band','g-soon-watch');
  el.style.cssText='width:38%;height:76%;margin:8% auto 0;border-radius:46% 46% 34% 34%/34% 34% 20% 20%;'
    +'background:linear-gradient(100deg,rgba(255,255,255,.6) 10%,rgba(255,255,255,0) 34%),linear-gradient(180deg,rgba(255,255,255,.14),rgba(0,0,0,.24)),'+(color||'#e9c9bb')+';'
    +'box-shadow:inset 0 0 0 .1rem rgba(255,255,255,.22),inset 0 -.5rem .6rem rgba(0,0,0,.16)';
}
function nails(node,d){
  const colors=new Map(d.items.filter(i=>i.slot==='nail').map(i=>[i.id,i.color]));
  if(!colors.size)return node;
  let shown='';
  for(const card of node.querySelectorAll(sel('preview'))){
    const id=card.dataset.arg,art=card.querySelector('.art-gear');
    if(!colors.has(id))continue;
    if(art)lacquer(art,colors.get(id));
    if(card.classList.contains('on'))shown=id;
  }
  const big=node.querySelector('.gstage-art .art-gear');
  if(big&&shown)lacquer(big,colors.get(shown));
  return node;
}
function gearPop(node,d){
  if(d.gear&&d.gear.slot==='nail')for(const art of node.querySelectorAll('.art-gear'))lacquer(art,d.gear.color);
  return node;
}

// UI: src/ui/index.js 的导出。返回控制器用的 screens。
function wrap(UI){
  return {...UI,
    renderLobby:d=>lobby(UI.renderLobby(d),d),
    renderWardrobe:d=>nails(wallet(UI.renderWardrobe(d),d),d),
    renderReward:d=>gearPop(UI.renderReward(d),d),
    renderConfirm:d=>gearPop(UI.renderConfirm(d),d),
    renderSettings:d=>settings(UI.renderSettings(d),d),
    renderSwimmer:d=>swimmer(UI.renderSwimmer(d),d),
    renderHud:d=>hud(UI.renderHud(d),d),
    updateHud(node,d){UI.updateHud(node,d);stamina(node,d);},
    patchHud,updateLobby:lobbyTimer};
}
module.exports={wrap,container,portraitNotice};
