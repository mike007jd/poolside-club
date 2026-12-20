// 界面审计（在预览页里运行）：覆盖面积 + 压线。由 tools/ui-preview-audit.cjs 注入并调用 window.__uiAudit(opts)。
// 量法不依赖界面自己的类名（只有「有意叠放」的白名单用选择器），所以新旧版本可以同法对比。
//
// 原子：某一层（base、panel 或 pop）里真正画出东西的最小单位——
//   text   文字（Range 的行框，竖向收到 1em，接近字面）
//   icon   <svg>
//   img    只有背景图、没有子内容的元素（图标位图、物品图、照片）
//   plate  自带底色 / 渐变 / 边框 / 投影的元素（底板、按钮面、进度条）
//   pseudo 画了东西的 ::before / ::after（按绝对定位推算位置）
//   scrim  铺满视口宽度（或 > 视口 25%）的纯渐变层：不进包围盒覆盖率，单独按「范围」和「按透明度折算」两个数报
// 祖先的 overflow 裁剪、opacity、visibility 都会生效。
//
// 单元：压线检查的比较对象——
//   每个可点元素（[data-act]）连同它里面的一切是一个单元；
//   其余原子向上并到「不含可点元素、且不比内容大出太多」的最高祖先（一行标题、一组读数）。
//   两个单元的间距 = 双方原子两两之间的最小距离（不是整块包围盒的距离）。
// 检查：
//   overlap  两个单元的包围盒相交（互为祖先后代的不算）
//   tight    两个单元的间距小于下限：同一父元素下的并列项（一排入口、一排卡片）0.6rem；
//            不同组之间（入口栏与场馆条、宝箱与入水……）1.2rem
//   inner    同一单元里两块内容（文字 / 图标 / 图）相交
//   edge     文字离它所在底板的边小于 pad（横向 0.3rem，竖向 0.12rem）
//   bounds   内容离视口边缘小于 0.5rem，或伸出视口
//   capsule  任何内容或可点元素进了宿主胶囊的区域（胶囊外扩 0.4rem）
//   taps     两个可点元素的点击区相交
//   clipped  不可滚动区域裁掉了按钮
//   hands    （HUD）单元进了双手 / 拇指区域
(function(){
'use strict';
const alphaOf=s=>{
  if(!s||s==='transparent')return 0;
  const m=s.match(/rgba?\(([^)]+)\)/);
  if(!m){const c=s.match(/\/\s*([\d.]+)\s*\)$/);return c?parseFloat(c[1]):1;}
  const p=m[1].split(/[,\/\s]+/).filter(Boolean);
  return p.length>3?parseFloat(p[3]):1;
};
const splitTop=s=>{const out=[];let d=0,cur='';for(const ch of s){if(ch==='(')d++;if(ch===')')d--;if(ch===','&&d===0){out.push(cur.trim());cur='';}else cur+=ch;}if(cur.trim())out.push(cur.trim());return out;};
const R=(l,t,r,b)=>({l,t,r,b});
const fromDom=r=>R(r.left,r.top,r.right,r.bottom);
const isect=(a,b)=>R(Math.max(a.l,b.l),Math.max(a.t,b.t),Math.min(a.r,b.r),Math.min(a.b,b.b));
const ok=r=>r.r-r.l>.5&&r.b-r.t>.5;
const area=r=>ok(r)?(r.r-r.l)*(r.b-r.t):0;
const union=(a,b)=>!a?b:!b?a:R(Math.min(a.l,b.l),Math.min(a.t,b.t),Math.max(a.r,b.r),Math.max(a.b,b.b));
const dist=(a,b)=>{const dx=Math.max(0,a.l-b.r,b.l-a.r),dy=Math.max(0,a.t-b.b,b.t-a.b);return dx&&dy?Math.hypot(dx,dy):Math.max(dx,dy);};
const label=el=>{
  if(!el)return '';
  const c=(typeof el.className==='string'?el.className:(el.className&&el.className.baseVal)||'').trim().split(/\s+/).filter(Boolean).slice(0,3).join('.');
  const t=(el.textContent||'').replace(/\s+/g,' ').trim().slice(0,10);
  return el.tagName.toLowerCase()+(c?'.'+c:'')+(el.dataset&&el.dataset.arg?'['+el.dataset.arg+']':'')+(t?'「'+t+'」':'');
};

function paintInfo(cs){
  const bg=alphaOf(cs.backgroundColor),img=cs.backgroundImage&&cs.backgroundImage!=='none'?cs.backgroundImage:'';
  let border=false;
  for(const s of ['Top','Right','Bottom','Left'])if(parseFloat(cs['border'+s+'Width'])>0&&cs['border'+s+'Style']!=='none'&&alphaOf(cs['border'+s+'Color'])>.03)border=true;
  const shadow=cs.boxShadow&&cs.boxShadow!=='none';
  return {bg,img,border,shadow,any:bg>.03||!!img||border||shadow};
}
// 渐变层的平均透明度（各色标 alpha 的平均）与层的尺寸
function scrimLayers(cs,box){
  const imgs=splitTop(cs.backgroundImage),sizes=splitTop(cs.backgroundSize),w=box.r-box.l,h=box.b-box.t;
  let ext=0,weighted=0;
  imgs.forEach((g,i)=>{
    const al=[];g.replace(/rgba?\([^)]+\)|transparent/g,c=>{al.push(alphaOf(c));return c;});
    if(!al.length)return;
    const mean=al.reduce((a,b)=>a+b,0)/al.length;
    const sz=(sizes[i]||sizes[sizes.length-1]||'auto').split(/\s+/);
    const dim=(v,full)=>!v||v==='auto'?full:/%$/.test(v)?full*parseFloat(v)/100:parseFloat(v);
    const lw=Math.min(w,dim(sz[0],w)),lh=Math.min(h,dim(sz[1],h));
    ext+=lw*lh;weighted+=lw*lh*mean;
  });
  return {ext,weighted};
}

function audit(opt){
  opt=opt||{};
  const W=innerWidth,H=innerHeight,rem=parseFloat(getComputedStyle(document.documentElement).fontSize);
  const GAP=(opt.gap==null?.6:opt.gap)*rem,GROUP=(opt.group==null?1.2:opt.group)*rem,PADX=.3*rem,PADY=.12*rem,EDGE=.5*rem;
  const host=document.querySelector('#ui')||document.body;
  const layerName=opt.layer||(host.classList.contains('has-pop')?'pop':host.classList.contains('has-panel')?'panel':'base');
  const layer=host.querySelector('[data-layer="'+layerName+'"]')||host;
  const view=R(0,0,W,H),white=opt.whitelist||[];
  const isWhite=el=>white.some(s=>el.closest&&el.closest(s));
  const atoms=[],scrims=[],clips=new Map(),clipped=[];

  function pseudo(el,which,clip,elRect,elCs){
    const cs=getComputedStyle(el,which);
    if(!cs.content||cs.content==='none'||cs.display==='none'||cs.visibility==='hidden'||parseFloat(cs.opacity)<.05)return;
    const p=paintInfo(cs);if(!p.any)return;
    if(cs.position!=='absolute'&&cs.position!=='fixed')return;
    let cb=elRect;
    if(elCs.position==='static'&&el.offsetParent)cb=fromDom(el.offsetParent.getBoundingClientRect());
    const l=parseFloat(cs.left),t=parseFloat(cs.top),w=parseFloat(cs.width),h=parseFloat(cs.height);
    if(![l,t,w,h].every(isFinite))return;
    const box=R(cb.l+l,cb.t+t,cb.l+l+w,cb.t+t+h),r=isect(box,clip);
    if(!ok(r))return;
    if((area(r)>W*H*.25||r.r-r.l>W*.9)&&p.bg<.03&&p.img&&!/url\(/.test(p.img))return scrims.push({el,which,r,box,...scrimLayers(cs,box)});
    atoms.push({kind:'pseudo',el,r,which});
  }
  function walk(el,clip,op){
    const cs=getComputedStyle(el);
    if(cs.display==='none')return;
    op*=parseFloat(cs.opacity);if(op<.05)return;
    const vis=cs.visibility==='visible',full=fromDom(el.getBoundingClientRect()),r=isect(full,clip);
    if(el.dataset?.act&&vis&&ok(full)){
      if(ok(r))clips.set(el,r);
      const cut=Math.max(r.l-full.l,r.t-full.t,full.r-r.r,full.b-r.b);
      if(cut>1&&!el.closest('.scroll')&&el.matches('button'))clipped.push({el,cut});
    }
    if(el.tagName.toLowerCase()==='svg'){if(vis&&ok(r))atoms.push({kind:'icon',el,r,full});return;}
    if(vis){
      const p=paintInfo(cs);
      if(p.any&&ok(r)){
        const leaf=!el.firstElementChild&&!(el.textContent||'').trim();
        if((area(r)>W*H*.25||r.r-r.l>W*.9)&&p.bg<.03&&!p.border&&p.img&&!/url\(/.test(p.img))scrims.push({el,which:'',r,box:full,...scrimLayers(cs,full)});
        else atoms.push({kind:leaf&&/url\(/.test(p.img)&&p.bg<.03?'img':'plate',el,r,paint:p,full});
      }
      pseudo(el,'::before',clip,full,cs);pseudo(el,'::after',clip,full,cs);
    }
    let c2=clip;
    if(cs.overflowX!=='visible'||cs.overflowY!=='visible')c2=isect(clip,full);
    if(vis){
      const fs=parseFloat(cs.fontSize);
      for(const n of el.childNodes){
        if(n.nodeType!==3||!n.nodeValue.trim())continue;
        const rg=document.createRange();rg.selectNodeContents(n);
        for(const q of rg.getClientRects()){
          let t=fromDom(q);const cut=Math.max(0,(t.b-t.t-fs)/2);
          const whole=R(t.l,t.t+cut,t.r,t.b-cut);
          t=isect(whole,c2);
          if(ok(t))atoms.push({kind:'text',el,r:t,node:n,whole});
        }
      }
    }
    for(const k of el.children)walk(k,c2,op);
  }
  for(const k of layer.children)walk(k,view,1);

  // —— 覆盖面积：栅格求并集 ——
  const grid=new Uint8Array(W*H);
  const paint=(r,bit)=>{const x0=Math.max(0,Math.round(r.l)),x1=Math.min(W,Math.round(r.r)),y0=Math.max(0,Math.round(r.t)),y1=Math.min(H,Math.round(r.b));for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)grid[y*W+x]|=bit;};
  atoms.forEach(a=>paint(a.r,a.kind==='plate'||a.kind==='pseudo'?1:2));
  let any=0,plate=0;for(let i=0;i<grid.length;i++){if(grid[i])any++;if(grid[i]&1)plate++;}
  const pc=v=>+(v/(W*H)*100).toFixed(2);
  const coverage={total:pc(any),plates:pc(plate),scrimExtent:pc(scrims.reduce((a,s)=>a+s.ext,0)),scrimWeighted:pc(scrims.reduce((a,s)=>a+s.weighted,0))};

  // —— 单元 ——
  const sub=new Map();                 // 元素 → 子树里所有原子的并集（按没被滚动容器裁切前的大小算：列表边上被裁掉一截的行，分组要和完整的行一样）
  atoms.forEach(a=>{const r=a.whole||a.full||a.r;for(let e=a.el;e&&e!==layer.parentNode;e=e.parentElement){sub.set(e,union(sub.get(e),r));if(e===layer)break;}});
  const screenRoot=layer.firstElementChild;
  const unitEl=a=>{
    const act=a.el.closest('[data-act]');
    if(act&&layer.contains(act))return act;
    let c=a.el;
    for(let p=c.parentElement;p&&p!==layer&&p!==screenRoot;p=p.parentElement){
      if(p.querySelector('[data-act]'))break;
      const pr=fromDom(p.getBoundingClientRect());
      if(area(pr)>3*area(sub.get(p)||pr)+1)break;
      c=p;
    }
    return c;
  };
  const units=new Map();
  atoms.forEach(a=>{const e=unitEl(a);a.unit=e;const u=units.get(e)||{el:e,r:null,atoms:[]};u.r=union(u.r,a.r);u.atoms.push(a);units.set(e,u);});
  const U=[...units.values()];
  const issues=[];
  const px=v=>+v.toFixed(1);
  const add=(type,a,b,extra)=>issues.push({type,a:label(a),b:b?label(b):'',...extra});
  for(const {el,cut} of clipped)if(!isWhite(el))add('clipped',el,null,{px:px(cut)});

  for(let i=0;i<U.length;i++)for(let j=i+1;j<U.length;j++){
    const a=U[i],b=U[j];
    if(a.el.contains(b.el)||b.el.contains(a.el))continue;
    if(isWhite(a.el)||isWhite(b.el))continue;
    const sib=a.el.parentElement===b.el.parentElement,need=sib?GAP:GROUP;
    if(dist(a.r,b.r)>=need)continue;
    let d=Infinity,ov=0;
    for(const p of a.atoms)for(const q of b.atoms){
      const x=isect(p.r,q.r);
      if(ok(x))ov=Math.max(ov,Math.min(x.r-x.l,x.b-x.t));else d=Math.min(d,dist(p.r,q.r));
    }
    if(ov)add('overlap',a.el,b.el,{px:px(ov)});
    else if(d<need-.25)add('tight',a.el,b.el,{px:px(d),rem:+(d/rem).toFixed(2),need:need/rem});
  }
  const content=a=>a.kind==='text'||a.kind==='icon'||a.kind==='img';
  U.forEach(u=>{
    const c=u.atoms.filter(content);
    for(let i=0;i<c.length;i++)for(let j=i+1;j<c.length;j++){
      const a=c[i],b=c[j];
      if(a.el===b.el&&a.kind===b.kind||a.el.contains(b.el)&&a.kind!=='text'||b.el.contains(a.el)&&b.kind!=='text')continue;
      if(a.node&&a.node===b.node)continue;
      // Check actual text and hit bounds independently. These three labels sit on their own illustration.
      const layered=(art,label)=>a.el.matches(art)&&b.el.closest(label)||b.el.matches(art)&&a.el.closest(label);
      if(layered('.scard-art','.scard-txt')||layered('.gstage-art .art','.g-look')||layered('.bar-glass','.bar-aim'))continue;
      if(isWhite(a.el)||isWhite(b.el))continue;
      const x=isect(a.r,b.r);
      if(x.r-x.l>1.5&&x.b-x.t>1.5)add('inner',a.el,b.el,{px:px(Math.min(x.r-x.l,x.b-x.t))});
    }
  });
  // 文字离底板的边
  const plates=atoms.filter(a=>a.kind==='plate'&&(a.paint.bg>.03||a.paint.img&&!/url\(/.test(a.paint.img)||a.paint.border));
  atoms.filter(a=>a.kind==='text').forEach(a=>{
    if(isWhite(a.el))return;
    let best=null;
    for(const p of plates)if(p.el===a.el||p.el.contains(a.el)){if(!best||best.el.contains(p.el))best=p;}
    if(!best)return;
    const full=fromDom(best.el.getBoundingClientRect());
    const dx=Math.min(a.r.l-full.l,full.r-a.r.r),dy=Math.min(a.r.t-full.t,full.b-a.r.b);
    if(dx<PADX-.25||dy<PADY-.25)add('edge',a.el,best.el,{px:px(Math.min(dx,dy))});
  });
  // 视口边缘、胶囊、点击区
  const cap=document.querySelector('.pv-capsule'),capR=cap?fromDom(cap.getBoundingClientRect()):null;
  const capZ=capR?R(capR.l-.4*rem,0,W,capR.b+.4*rem):null;
  atoms.filter(content).forEach(a=>{
    if(a.r.l<EDGE-.25||a.r.t<EDGE-.25||W-a.r.r<EDGE-.25||H-a.r.b<EDGE-.25){
      const full=a.kind==='text'?a.whole:fromDom(a.el.getBoundingClientRect());
      // 被滚动容器裁掉一截的内容不算贴边；还能往下滚的列表里，只是贴着底边（那里有渐隐）的内容也不算
      const sc=a.el.closest('.scroll'),more=sc&&sc.scrollHeight>sc.clientHeight+1&&a.r.l>=EDGE-.25&&a.r.t>=EDGE-.25&&W-a.r.r>=EDGE-.25;
      if(!more&&Math.abs(area(full)-area(a.r))<2)add('bounds',a.el,null,{px:px(Math.min(a.r.l,a.r.t,W-a.r.r,H-a.r.b))});
    }
    if(capZ&&ok(isect(a.r,capZ)))add('capsule',a.el,null,{});
  });
  const taps=[...clips].map(([el,r])=>({el,r}));
  taps.forEach(t=>{if(capZ&&ok(isect(t.r,capZ)))add('capsule',t.el,null,{tap:true});});
  for(let i=0;i<taps.length;i++)for(let j=i+1;j<taps.length;j++){
    const a=taps[i],b=taps[j];if(a.el.contains(b.el)||b.el.contains(a.el))continue;
    const x=isect(a.r,b.r);if(x.r-x.l>1&&x.b-x.t>1)add('taps',a.el,b.el,{px:px(Math.min(x.r-x.l,x.b-x.t))});
  }
  // 双手与拇指区域（与预览页 HANDS 同一份几何，viewBox 640×360 拉伸到视口）
  let hands=null;
  if(opt.hands){
    const cv=document.createElement('canvas').getContext('2d');
    const P=[new Path2D('M250 360C250 300 262 235 292 178c8-14 24-12 26 4 4 44-4 118-10 178z'),new Path2D('M390 360c0-60-12-125-42-182-8-14-24-12-26 4-4 44 4 118 10 178z'),new Path2D(),new Path2D()];
    P[2].ellipse(70,282,74,62,0,0,Math.PI*2);P[3].ellipse(570,282,74,62,0,0,Math.PI*2);
    const hit=(x,y)=>P.some(p=>cv.isPointInPath(p,x*640/W,y*360/H));
    hands=0;
    U.forEach(u=>{
      let n=0;
      for(const a of u.atoms)for(let y=a.r.t;y<=a.r.b;y+=3)for(let x=a.r.l;x<=a.r.r;x+=3)if(hit(x,y))n++;
      if(n){hands++;add('hands',u.el,null,{samples:n});}
    });
  }
  const acts=[...new Set([...layer.querySelectorAll('[data-act]')].map(e=>e.dataset.act+(e.dataset.arg?'|'+e.dataset.arg:'')))].sort();
  return {viewport:W+'x'+H,rem,layer:layerName,gapRem:GAP/rem,groupRem:GROUP/rem,coverage,atoms:atoms.length,units:U.length,issues,acts,
    boxes:opt.boxes?U.map(u=>({n:label(u.el),r:[px(u.r.l),px(u.r.t),px(u.r.r),px(u.r.b)]})):undefined};
}
// 两张同尺寸截图（有界面 / 无界面）逐像素比：被界面改动的像素占比，以及平均改动幅度（0–1）
async function diff(a,b){
  const load=src=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src;});
  const [ia,ib]=await Promise.all([load(a),load(b)]),w=ia.width,h=ia.height;
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;const cx=cv.getContext('2d',{willReadFrequently:true});
  cx.drawImage(ia,0,0);const da=cx.getImageData(0,0,w,h).data;
  cx.drawImage(ib,0,0);const db=cx.getImageData(0,0,w,h).data;
  let changed=0,sum=0;
  for(let i=0;i<da.length;i+=4){
    const d=Math.max(Math.abs(da[i]-db[i]),Math.abs(da[i+1]-db[i+1]),Math.abs(da[i+2]-db[i+2]));
    if(d>10)changed++;sum+=d/255;
  }
  const n=w*h;
  return {changed:+(changed/n*100).toFixed(2),weighted:+(sum/n*100).toFixed(2)};
}
window.__uiAudit=audit;window.__uiDiff=diff;
})();
