'use strict';
const {VENUES}=require('./venues.js');
const gold='#ffda8f',milk='#fff9e6',muted='#b2d3d8',ink='#072939',mint='#87ffe1',PI=Math.PI;
const pad=x=>String(Math.floor(x)).padStart(2,'0');
const duration=t=>Math.floor(t/60)+':'+pad(t%60);
const metric=(a,v)=>v==null?'—':a.unit==='s'?duration(v):a.unit==='m/s'?v.toFixed(2)+' m/s':Math.floor(v)+' '+a.unit;
// Wearable bands shown in the workshop, in catalog order.
const bands=club=>club.shop().items.filter(i=>i.slot==='band'&&i.ready);
function makeHud(T,makeCanvas){
  const sheet=makeCanvas(1200,800),c=sheet.getContext('2d'),texture=new T.CanvasTexture(sheet);
  texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;
  let W,H,U,zones=[],key='',last='';
  function resize(w,h,dpr){
    const scale=Math.min(w/1200,h/800);
    W=w/scale;H=h/scale;U=Math.min(2,Math.max(.75,scale*dpr),Math.sqrt(2250000/(W*H)));
    const x=Math.round(U*W),y=Math.round(U*H);
    if(x!==sheet.width||y!==sheet.height){texture.dispose();sheet.width=x;sheet.height=y;}
    key='';
  }
  function hit(id,x,y,w,h){zones.push({id,x,y,w,h});}
  function control(x,y,s){
    if(last!==s.menu)paint(s);
    for(let i=zones.length-1;i>=0;i--){
      const r=zones[i];
      if(Math.abs(r.x-x*W)<r.w/2&&Math.abs(r.y-y*H)<r.h/2)return r.id;
    }
    return '';
  }
  function fill(color){c.fillStyle=color;c.fill();}
  function stroke(color,w){c.strokeStyle=color;c.lineWidth=w;c.stroke();}
  function box(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h);}
  function text(label,x,y,sz,col=milk,align='center',weight=600,serif=false){
    c.font=weight+' '+sz+'px '+(serif?'"Songti SC",STSong,"Noto Serif CJK SC",serif':'"Avenir Next","PingFang SC","Microsoft YaHei",sans-serif');
    c.fillStyle=col;c.textAlign=align;c.textBaseline='middle';c.fillText(label,x,y);
  }
  function grad(y,h,...colors){
    const g=c.createLinearGradient(0,y,0,y+h);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
  }
  function ring(x,y,r,col,w=0,a=0,b=2*PI){
    c.beginPath();c.arc(x,y,r,a,b);if(w)stroke(col,w);else fill(col);
  }
  function path(points,col,w=0){
    c.beginPath();c.moveTo(points[0],points[1]);
    for(let j=2;j<points.length;j+=2)c.lineTo(points[j],points[j+1]);
    if(w)stroke(col,w);else{c.closePath();fill(col);}
  }
  function diamond(x,y,r,col){path([x,y-r,x+r*.72,y,x,y+r,x-r*.72,y],col);}
  function plaque(x,y,w,h,col,edge,cut=12){
    const l=x-w/2,r=x+w/2,t=y-h/2,b=y+h/2;
    path([l+cut,t,r-cut,t,r,t+cut,r,b-cut,r-cut,b,l+cut,b,l,b-cut,l,t+cut],col);
    if(edge)stroke(edge,1.7);
  }
  function bar(x,y,w,u){
    box(x,y,w,6,'#031824');box(x,y,w*Math.min(1,u),6,grad(y,6,'#c5fff1','#4ddabc'));
    diamond(x+w*Math.min(1,u),y+3,6,milk);
  }
  function coin(x,y,r=16){
    ring(x,y+3,r,'#9a5324');ring(x,y,r,grad(y-r,2*r,'#fffabc','#ffb335'));
    ring(x,y,r-3,'#d47719',1.6);diamond(x,y,r*.61,'#d67c20');diamond(x-1,y-2,r*.36,'#fff2a0');
  }
  function ticket(x,y,scale=1){
    c.save();c.translate(x,y);c.rotate(-.25);c.scale(scale,scale);
    plaque(0,0,43,27,grad(-14,28,'#dffff1','#49d7b9'),milk,5);
    ring(-21,0,5,ink);ring(21,0,5,ink);diamond(-4,0,9,'#0c8179');
    for(let i=-9;i<12;i+=6)box(10,i,2,3,'#13887d');
    c.restore();
  }
  function crest(x,y,r,color){
    ring(x,y-r*.13,r*.6,color,3,PI,2*PI);
    for(let i=-2;i<=2;i++){
      const a=i*.53;
      path([x+Math.sin(a)*.78*r,y-r*(.13+Math.cos(a)*.78),x+Math.sin(a)*.97*r,y-r*(.13+Math.cos(a)*.97)],color,2.8);
    }
    for(let i=0;i<3;i++){
      const line=[],w=r*(1-.15*i);
      for(let j=-16;j<=16;j++)line.push(x+w*j/16,y+(i*.23+.04-.08*Math.sin(j*.29+i*.76))*r);
      path(line,color,3);
    }
  }
  function button(id,label,x,y,w,main=false){
    const h=main?80:70;
    plaque(x,y+5,w,h,main?'#864423':'#031725',ink,16);
    plaque(x,y,w,h,main?grad(y-40,80,'#fff3b0','#ffd572','#f4a845'):grad(y-35,70,'#255566','#0c3543'),main?'#fff5c7':'#7caaaa',16);
    if(main){
      plaque(x,y,w-10,h-10,'rgba(0,0,0,0)','#c68738',13);
      diamond(x-w/2+25,y,6,'#ab6626');diamond(x+w/2-25,y,6,'#ab6626');
    }
    text(label,x,y,main?31:26,main?'#492813':milk,'center',700);
    hit(id,x,y,w+4,h+12);
  }
  function round(id,x,y,r,label){
    ring(x,y+3,r+3,'#051e2abb');ring(x,y,r,grad(y-r,r*2,'#2e6770','#0b3241','#092434'));
    ring(x,y,r,gold,2);ring(x,y,r-5,'#ffffff42',1);
    const k=gold;
    if(id==='settings'){
      for(let i=0;i<8;i++){
        const a=i*PI/4;path([x+11*Math.cos(a),y+11*Math.sin(a),x+16*Math.cos(a),y+16*Math.sin(a)],k,5);
      }
      ring(x,y,10,k,4);
    }else if(id==='shop'){
      c.save();c.translate(x,y);c.rotate(-.48);c.scale(1,.68);
      ring(0,3,21,'#9b532c',9);ring(0,-2,21,k,8);ring(0,-4,21,milk,2);c.restore();
      diamond(x+8,y+11,11,milk);diamond(x+8,y+11,8,'#29d2bc');
    }else if(id==='medals'){
      path([x-19,y-21,x-6,y-21,x+5,y-4,x-6,y+3],'#f28c59');
      path([x+19,y-21,x+6,y-21,x-5,y-4,x+6,y+3],'#68d8ce');
      ring(x,y+7,17,k);ring(x,y+7,13,'#995f2e',1.8);diamond(x,y+7,10,'#b2752c');
    }else if(id==='pause'){
      for(const j of [-1,1])box(x+j*7-3.5,y-12,7,24,milk);
    }else path([x+6,y-13,x-7,y,x+6,y+13],milk,4);
    if(label)text(label,x,y+r+21,23);
    hit(id,x,y+(label?10:0),2*r+20,2*r+(label?45:20));
  }
  // Each enamel pin has the silhouette and sky of its own venue.
  function pin(v,x,y,chosen){
    c.save();c.translate(x,y);const r=chosen?45:38;
    const [a,b]=[['#b76a65','#ffcb6e'],['#17414c','#81bdb1'],['#16497b','#88dbfc'],['#062144','#1681a8'],['#17134b','#29daa6'],['#ce5241','#ffde89']][v.index];
    ring(0,3,r+3,'#031521c9');ring(0,0,r+1,chosen?gold:'#87b5b9',chosen?4:2);
    ring(0,0,r-3,grad(-r,r*2,a,b));
    c.scale((r-3)/36,(r-3)/36);
    const col='#082d3d';
    if(v.index===0){ring(0,0,16,'#fff6bb');path([-34,-7,-29,-5,-10,12,-33,12],col);}
    if(v.index===1){
      for(const j of [-15,15])box(j-2,-11,5,28,col);
      path([-31,-13,-16,-15,0,-26,16,-15,31,-13,18,-7,-18,-7],col);box(-21,-5,42,3,col);
      for(const j of [-10,0,10])box(j-1,0,2,9,gold);
    }
    if(v.index===2){
      ring(0,-3,21,col);box(-25,-3,50,19,col);diamond(0,-27,6,milk);
      for(const j of [-15,0,15]){ring(j,4,5,gold);box(j-5,4,10,9,gold);}
    }
    if(v.index===3){
      for(let j=0;j<3;j++)ring(0,7,13+10*j,'#91fff6',2.6,PI,2*PI);
      box(-26,0,52,2,mint);diamond(0,-6,8,milk);
    }
    if(v.index>=4){
      path(v.index===4?[-33,12,-24,-13,-15,-7,1,-22,17,0,27,-9,33,12]:[-34,-10,-23,-24,-17,-22,-12,6,6,9,15,-12,28,-16,34,-10,33,12,-33,12],col);
      if(v.index===4)path([-11,-11,1,-22,10,-10,0,-14,-3,-10],milk);
      else ring(1,-12,7,milk);
    }
    ring(0,0,36,'#125268',0,.31,PI-.31);box(-33,11,66,2,'#fff9d1');box(-12,18,28,2,b);box(-8,24,14,2,b);
    c.restore();
    if(chosen)diamond(x,y-r-6,9,milk);
    hit(v.index,x,y,100,110);
  }
  function purse(s){
    const w=s.club.wallet();
    const x=W-373;
    plaque(x,64,145,48,'#082737db','#c8a765');coin(x-48,63);
    text(w.coins,x+17,64,w.coins>9999?19:25);
    hit('shop',x,64,148,82);
    plaque(W-208,64,141,48,'#082737db',w.vip?gold:'#60d3bf');
    ticket(W-245,64,.92);text(w.vip?'VIP':w.tickets,W-190,64,26,w.vip?gold:milk);
    if(!w.vip){
      bar(W-270,93,124,w.vipAds/w.vipNeed);
      c.save();c.shadowBlur=6*U;c.shadowColor='#051624';
      text('VIP  '+w.vipAds+' / '+w.vipNeed,W-208,119,19,milk);
      c.restore();
    }
    hit('tickets',W-208,75,151,110);
    round('settings',W-75,64,31);
  }
  function lobby(s){
    const v=s.venue,i=v.index;
    box(0,0,W,188,grad(0,188,'#031623ba','#03162300'));
    box(0,H-430,W,430,grad(H-430,430,'#03152400','#0315248f','#031524f7'));
    crest(84,71,30,gold);text('晴 湾 泳 社',132,59,29,milk,'left',700,true);
    text('P O O L S I D E   C L U B     ·     L V  '+s.club.wallet().level,133,88,13,gold,'left',700);
    purse(s);
    c.save();c.shadowBlur=8*U;c.shadowColor='#041724';
    round('medals',W-83,H*.38,40,'成就');
    round('shop',W-83,H*.38+142,40,'腕饰');
    const x=59;
    text('0'+(i+1)+'    /    '+v.en.split('').join(' '),x+3,H-322,20,gold,'left',700);
    text(v.name,x,H-257,77,milk,'left',800,true);
    const end=x+v.name.length*77+20;
    text((v.loop?'环湖  ':'')+v.length+' m',end,H-247,29,gold,'left');
    text(v.hint,x+3,H-186,24,milk,'left',500);
    c.restore();
    const step=Math.min(126,(W-484)/5.7);
    for(const a of VENUES)pin(a,100+a.index*step,H-90,v===a);
    const j=W-212,state=s.club.entry(v.id),open=v.unlockLevel<=s.club.wallet().level;
    const free=s.club.vip,ready=state==='ok'||state==='active';
    button('join',state==='locked'?'看 广 告 试 游':ready?'入 水 畅 游':'补 充 泳 券',j,H-100,310,true);
    text(state==='locked'?'泳社 '+v.unlockLevel+' 级开放   ·   可试游一次':!open&&ready?'试游   ·   本次免券':
      free?'V I P    ·    永久免券':ready?'入馆消耗  1  张   ·   剩余  '+s.club.tickets+'  张':'看完广告领取  3  张游泳券',j,H-169,22,free||state==='locked'?gold:milk);
  }
  function bracelet(look,x,y,r){
    const {base,trim}=look;
    c.save();c.translate(x,y);c.rotate(-.36);c.scale(r/60,r/88);
    ring(0,15,52,ink,26);ring(0,7,52,grad(-60,123,trim,base,base,trim),24);
    ring(0,15,64,trim,3);ring(0,-4,55,trim,2);
    for(let j=0;j<48;j++){
      const a=j*PI/24;
      path([54*Math.cos(a),8+54*Math.sin(a),62*Math.cos(a),8+62*Math.sin(a)],'#06192365',2.1);
    }
    diamond(0,63,25,trim);diamond(0,63,16,base);diamond(0,57,6,milk);
    c.restore();
  }
  function panel(s){
    const x=W/2,y=H/2,club=s.club,menu=s.menu;
    box(0,0,W,H,grad(0,H,'#031622ba','#062433ec','#031722ef'));
    const titles={pause:s.venue.name,resume:'上次的游程',medals:'潮汐勋章',shop:'腕饰工坊',settings:'泳社设置',tickets:'畅游通行证'};
    const back=menu!=='pause'&&menu!=='resume';
    if(back)round('back',80,72,36);
    else round('settings',W-80,72,36);
    text(titles[menu],x,y-282,53,milk,'center',700,true);
    for(const z of [-1,1]){box(x+(z>0?158:-335),y-282,177,1,'#e2bc7788');diamond(x+158*z,y-282,7,gold);}
    if(menu==='pause'||menu==='resume'){
      const resume=menu==='resume';
      text(resume?s.venue.name+'    ·    已持入场券，继续不扣券':s.venue.en.split('').join(' '),x,y-213,21,gold);
      const t=club.totals(),visit=club.session();
      const vals=resume?[Math.floor(t.meters)+' m',duration(t.seconds),club.coins]:[Math.floor(s.distance)+' m',s.lengths,'+'+(visit?visit.coins:0)];
      vals.forEach((a,i)=>{
        text(a,x+(i-1)*268,y-97,53,milk);
        text((resume?['累计里程','累计游时','金币']:['本次游程',s.lake?'完成环湖':'蹬壁转身','本次金币'])[i],x+(i-1)*268,y-32,23,muted);
      });
      text(s.venue.hint,x,y+49,24,gold);
      button('medals','成 就',x-150,y+151,260);button('shop','腕 饰',x+150,y+151,260);
      if(!s.club.preview)button('leave','结束并离馆',x-172,y+275,304);
      button('continue','继 续 游 泳',s.club.preview?x:x+172,y+275,306,true);
    }else if(menu==='tickets'){
      const w=club.wallet(),vip=w.vip,qty=w.tickets;
      ticket(x,y-148,2.5);
      text(vip?'VIP   ·   永久免券':'剩余  '+qty+'  张游泳券',x,y-40,41,gold);
      text(vip?'已开放的场馆可自由进出':'每天首次打开补满 '+w.ticketCap+' 张，单次入馆不限时长',x,y+27,25);
      text('激励广告  '+w.vipAds+' / '+w.vipNeed+'  次    ·    '+(vip?'VIP 已达成':'看满 '+w.vipNeed+' 次永久免券、免插屏'),x,y+110,24);
      bar(x-336,y+155,672,w.vipAds/w.vipNeed);
      if(vip||qty)button('back',vip?'自由畅游':'返 回 选 馆',x,y+272,332,true);
      else button('ad',club.busy?'加载中…':'看广告   +3 张券',x,y+272,418,true);
    }else if(menu==='settings'){
      const labels=[['ambient','水声与环境音'],['music','场馆配乐'],['calm','舒缓镜头']];
      labels.forEach(([id,label],i)=>{
        const j=y-140+i*120,enabled=club.settings[id];
        text(label,x-274,j,30,milk,'left');button(id,enabled?'开 启':'关 闭',x+168,j,206,enabled);
      });
      text('舒缓镜头会减弱转头和翻滚时的画面晃动',x,y+208,23,muted);
      button('back','返 回',x,y+303,245);
    }else if(menu==='shop'){
      coin(W-203,72,20);text(club.coins,W-164,72,30,milk,'left');
      const list=bands(club),item=list.find(g=>g.id===s.selected)||list[0];
      const label=g=>g.equipped?'佩戴中':g.owned?'已拥有':g.price!=null?g.price:'签到获得';
      bracelet(item.look,x-143,y-125,109);
      text(item.name+'  ·  '+item.rarityName,x+15,y-150,38,milk,'left');
      text(item.equipped?'佩戴中':item.owned?'已收藏':item.price!=null?item.price+'  金币':'七日签到第 7 天获得',x+16,y-94,26,gold,'left');
      list.forEach((g,k)=>{
        const j=x+(k-(list.length-1)/2)*151,on=g===item;
        ring(j,y+59,60,on?'#245563':'#041d2c');ring(j,y+59,60,on?gold:'#54828c',on?4:1.4);
        bracelet(g.look,j,y+55,39);
        text(label(g),j,y+150,22,g.equipped?mint:gold);
        hit('item:'+g.id,j,y+74,145,165);
      });
      text('每游 5 m 获得 1 金币，任务、签到与成就另有奖励',x,y+216,22,muted);
      if(item.equipped||!item.owned&&item.price==null)button('back','完 成',x,y+302,322,true);
      else button('buy',item.owned?'佩 戴':item.price<=club.coins?'购买并佩戴':'还差 '+(item.price-club.coins)+' 金币',x,y+302,328,true);
    }else if(menu==='medals'){
      // Claimable achievements first, then the table order.
      const all=club.achievements(),list=all.filter(a=>a.claimable).concat(all.filter(a=>!a.claimable));
      const pages=Math.ceil(list.length/3),ready=all.reduce((n,a)=>n+a.claimable,0);
      text('已达成  '+all.reduce((n,a)=>n+a.tier,0)+' / '+all.reduce((n,a)=>n+a.tiers,0)+'  档   ·   '+(s.page+1)+' / '+pages,x,y-211,23,gold);
      for(let k=0;k<3;k++){
        const a=list[s.page*3+k];
        if(!a)continue;
        const j=x+(k-1)*340,tier=a.tier,v=a.value;
        ring(j,y-86,64,tier?'#1e666d':ink);ring(j,y-86,64,tier?gold:'#5d8790',3);
        ring(j,y-86,56,tier?gold:'#5d8790',1.5);
        if(tier)text(tier+' / '+a.tiers,j,y-85,30,gold,'center',700,true);
        else crest(j,y-80,27,'#508493');
        text(a.name,j,y+18,32,milk);
        text(a.desc,j,y+62,a.desc.length>12?17:21,muted);
        text(a.secret?'？？？':metric(a,v)+'  /  '+metric(a,a.goal),j,y+104,24,milk);
        bar(j-125,y+138,250,a.secret||v==null?0:a.order==='min'?a.goal/v:v/a.goal);
        text(a.claimable?'可领取  '+a.claimable+'  档':a.done?'已集齐':'下一档  +'+a.reward.coins+' 金币',j,y+189,22,a.claimable?mint:gold);
      }
      if(ready){button('claim','全部领取',x-180,y+302,300,true);button('more','下一页',x+180,y+302,300);}
      else button('more','下一页    '+(s.page+1)+' / '+pages,x,y+302,320);
    }
  }
  function swim(s){
    box(0,0,W,155,grad(0,155,'#021c2d88','#021c2d00'));
    round('pause',74,65,33);
    text(s.venue.name,132,50,23,milk,'left');
    text(Math.floor(s.distance)+' m',132,85,29,milk,'left');
    bar(132,109,157,s.advance/s.venue.length);
    if(!s.club.preview){
      coin(W-154,62,16);text(s.club.coins,W-119,64,26,milk,'left');
    }
    if(s.chain>=3)text(s.chain+' 连划',W/2,62,27,s.chain>=8?gold:milk);
    if(s.mode==='idle'||s.mode==='turn'&&s.turn>2){
      const idle=s.mode==='idle';
      plaque(W/2,H-75,idle?452:264,56,'#031d2db0');
      text(idle?'左右交替轻点，或向下划水':'蹬壁滑行',W/2,H-74,25);
    }
  }
  function paint(s){
    const club=s.club,w=club.wallet(),set=club.settings,settled=club.settlement,bonus=settled?settled.double:0;
    const notice=s.loading?s.loading:s.clock<s.toastEnd?s.toast:!s.menu&&s.time-s.sceneAt<2.25?'发现  ·  '+s.venue.note:'';
    const id=[s.portrait,s.menu,s.venue.index,club.ledger.gear,w.coins,w.tickets,w.vip,w.vipAds,w.level,set.music,set.ambient,set.calm,s.selected,s.page,club.busy,bonus,notice,s.mode,s.chain,Math.floor(s.distance*4),s.turn>2].join('/');
    if(id===key)return false;
    key=id;zones=[];last=s.menu;
    c.save();c.scale(U,U);c.clearRect(0,0,W+2,H+2);c.lineCap='round';c.lineJoin='round';
    if(s.portrait){
      box(0,0,W,H+2,ink);crest(W/2,H/2-135,78,gold);
      text('请旋转设备至横屏',W/2,H/2+29,60,milk,'center',700,true);
      text('横屏后自动继续',W/2,H/2+135,34,muted);
    }else{
      if(!s.menu)swim(s);
      else if(s.menu==='lobby')lobby(s);
      else panel(s);
      if(!notice&&s.menu==='lobby'&&bonus){
        const x=W/2,y=150;
        plaque(x,y,456,67,'#062532ed','#e1c284',17);
        coin(x-186,y,16);
        text('看广告  ·  再领 '+bonus+' 枚里程金币',x-12,y,24,gold);
        hit('bonus',x-39,y,370,85);
        for(const d of [-1,1])path([x+177,y+10*d,x+197,y-10*d],milk,3);
        hit('dismiss',x+187,y,80,84);
      }
      if(notice){
        const y=s.menu&&s.menu!=='lobby'?H-34:s.menu?158:134;
        const w=Math.max(304,notice.length*25+68);
        plaque(W/2,y,w,54,'#041e2cef','#efca81',14);
        text(notice,W/2,y,23,gold);
      }
    }
    c.restore();texture.needsUpdate=true;return true;
  }
  return {resize,control,paint,texture};
}
module.exports={makeHud};
