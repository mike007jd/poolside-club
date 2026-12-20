// 界面审计的跑批：用本机 Chrome（无头）打开预览页，逐个视口、逐个画面量覆盖面积、查压线，并可顺手落盘截图。
//   node tools/ui-preview-audit.cjs <预览地址> [--shots <目录>] [--json <文件>] [--only <界面>[,<界面>]] [--list]
//   例：node tools/ui-preview-audit.cjs http://localhost:4173/ui-look-c/ --shots /Volumes/T5/out/poolside-club/ui-look-c/shots
// 需要全局装有 playwright（npm i -g playwright）和本机的 Google Chrome。量法见 tools/ui-preview-audit.js。
'use strict';
const fs=require('fs'),path=require('path');
const {execSync}=require('child_process');
let chromium;
try{({chromium}=require('playwright'));}
catch(e){({chromium}=require(path.join(execSync('npm root -g').toString().trim(),'playwright')));}

const args=process.argv.slice(2),flag=n=>{const i=args.indexOf(n);return i>=0?args[i+1]:'';};
const url=(args[0]||'').replace(/\/?$/,'/');
if(!/^https?:/.test(url)){console.error('用法：node tools/ui-preview-audit.cjs <预览地址> [--shots 目录] [--json 文件]');process.exit(1);}
const shots=flag('--shots'),jsonOut=flag('--json'),only=flag('--only'),list=args.includes('--list');

// 后两个是附加的最紧情形：16:9 再扣两侧刘海；小屏带刘海和底部横条（iPhone 横屏）
const VIEWS=[{w:568,h:320},{w:667,h:375},{w:932,h:430,inset:59,bottom:21},{w:1024,h:768,bottom:20},{w:1366,h:1024},{w:1920,h:1080},{w:1280,h:576},{w:640,h:320},{w:844,h:390,inset:47,bottom:21},{w:1280,h:720},{w:760,h:360},{w:1280,h:720,inset:44},{w:760,h:360,inset:44,bottom:21}];
// 全部界面的全部状态。noads = 广告不可用；launch = 真实首发状态（没有昵称、编号和外部链接）
const CASES={
  lobby:['escort','','trial','free','locked','noticket','vip','wait','launch','two','mail','none','noads','noads-noticket','launch-locked',['launch-locked','reef'],['trial','reef'],['noads','reef']],
  hud:['','feedback','find','mile','intro','hint','glide','boost','sprint','winded','fx-sprint','fx-winded','fx-rushed','fx-long','bare','live'],
  rewards:['','cleared'],
  result:['escort','escorted','practice','','plain','levelup','noads','wish','wish-ready','first','today'],
  shop:['','legend','afford','source','owned','stamp','nail','nail-owned','nail-worn','nail-bare','nail-none','watch','trying','noads','poor','wish','cover'],
  locker:['','nail','nail-bare'],
  achievements:['','secret','mid','skill','club','quiet'],
  tasks:['','weekly','noads'],
  logbook:['','empty','past','done','photo'],
  checkin:['','claimed','day7','noads'],
  swimmer:['','edit','male','bare','full'],
  avatar:['','photo','brokenphoto','low'],
  pause:['','trial','notask','reef','pc'],
  settings:['','launch','mute','novibrate'],
  reward:['','single','paid','chest','gear','nail','levelup','unlock','vip','noads'],
  confirm:['escort','dive','','buy','nail','danger','cover','funded'],
  topup:['','ticket','empty','refill'],
  busy:[''],
  rank:['','sprint','local','near','wide','week','turnover','praise'],
  business:['','gifts','wish','return','noads','noads-gifts','noads-wish','cover'],voyages:['','noads','start','gold'],
  calendar:['','spring','won','gift'],
  events:['','sprint','lake','pacer','ranked'],podium:['escort','','noads','wish','wish-ready','wish-guest','first','tomorrow','today'],report:['','log','nature'],
  nature:['','trial','part','full','active'],
  club:['','build','album','fund'],letters:['','tomorrow','gift','read'],postcards:[''],drink:['opening','','served'],camera:[''],fitting:['','bought','wish','cover'],
  portrait:[''],
  loading:['','progress','fail','fail-only'],
  toasts:['','panel','pop','reward']
};
// 有意叠放的（同一单元内）：红点、数字角标、文字小旗压在图标角上；选中勾压在卡片角上
const WHITE=['.dot','.flag','.tag','.gcard-check','.scard-ok','.avc-ok','.mirror-piece.worn > .ic'];
const SHOTS=[
  ['business','business',''],['opening','business','gifts'],['window','business','wish'],['voyages','voyages',''],
  ['lobby','lobby',''],['lobby-launch','lobby','launch'],['lobby-noads','lobby','noads'],['lobby-canyon','lobby','asis','&venue=canyon'],['lobby-rain','lobby','','&venue=rain'],
  ['hud','hud',''],['hud-hands','hud','','&hands=1'],['hud-feedback','hud','feedback','&hands=1'],['hud-boost','hud','boost'],['hud-sprint','hud','fx-sprint','&hands=1'],['hud-winded','hud','fx-winded','&hands=1'],['hud-rushed','hud','fx-rushed'],['hud-canyon','hud','','&venue=canyon'],
  ['result','result',''],['result-plain','result','plain'],['result-noads','result','noads'],
  ['shop','shop',''],['shop-legend','shop','legend'],['shop-nail','shop','nail'],['shop-noads','shop','poor'],
  ['locker','locker',''],['locker-nail','locker','nail'],
  ['achievements','achievements',''],['tasks','tasks',''],['tasks-noads','tasks','noads'],
  ['checkin','checkin',''],['checkin-day7','checkin','day7'],
  ['swimmer','swimmer',''],['avatar','avatar','photo'],['pause','pause',''],['settings','settings',''],['settings-launch','settings','launch'],
  ['reward','reward',''],['reward-gear','reward','gear'],['reward-nail','reward','nail'],['reward-levelup','reward','levelup'],['reward-unlock','reward','unlock'],['reward-vip','reward','vip'],
  ['confirm','confirm',''],['confirm-buy','confirm','buy'],['topup','topup',''],['topup-ticket','topup','ticket'],['busy','busy',''],
  ['rank','rank',''],['toasts','toasts',''],['toasts-panel','toasts','panel'],['toasts-pop','toasts','pop'],['toasts-reward','toasts','reward'],
  ['loading','loading',''],['load-fail','loading','fail'],['hud-live','hud','live'],['hud-say','hud','fx-long'],['tasks-weekly','tasks','weekly'],['achievements-skill','achievements','skill'],['shop-nail-none','shop','nail-none'],['swimmer-edit','swimmer','edit'],['settings-novibrate','settings','novibrate'],['lobby-noticket','lobby','noads-noticket']
];
const audit=fs.readFileSync(path.join(__dirname,'ui-preview-audit.js'),'utf8');

(async()=>{
  // macOS Chrome 的崩溃报告子进程会继承管道，页面全部关闭后仍可能阻塞 Node 退出。
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-crashpad-for-testing']});
  const out=[];let bad=0;
  for(const v of VIEWS){
    const ctx=await browser.newContext({viewport:{width:v.w,height:v.h},deviceScaleFactor:1});
    const page=await ctx.newPage();
    const open=async(screen,state,extra='')=>{
      const params=new URLSearchParams({screen,state,venue:'sunset',capsule:1,chrome:0,still:1,inset:v.inset||0,bottom:v.bottom||0});
      for(const [name,value] of new URLSearchParams(extra))params.set(name,value);
      await page.goto(url+'?'+params,{waitUntil:'load'});
      await page.evaluate(()=>document.fonts.ready);
      if(await page.locator('#ui[data-error]').count())throw Error(screen+' / '+state+' 渲染失败');
      await page.waitForTimeout(65);
    };
    for(const [screen,states] of Object.entries(CASES)){
      if(only&&!only.split(',').includes(screen))continue;
      for(const entry of states){
        const [state,venue]=Array.isArray(entry)?entry:[entry];
        await open(screen,state,venue?'&venue='+venue:'');
        await page.addScriptTag({content:audit});
        const r=await page.evaluate(o=>window.__uiAudit(o),{hands:screen==='hud',whitelist:WHITE});
        // 两条机械断言：没有取不到的图标；广告不可用的状态里一个广告标都不剩
        const extra=await page.evaluate(()=>({missing:document.querySelectorAll('#ui .ic-missing').length,ads:document.querySelectorAll('#ui .adtag').length}));
        if(extra.missing)r.issues.push({type:'icon',a:extra.missing+' 个图标取不到'});
        if(/noads|poor/.test(state)&&extra.ads)r.issues.push({type:'ad',a:extra.ads+' 个广告入口还在'});
        if(screen==='lobby'){
          // A second-day reward should be visible in the strip and the full unlock label must fit.
          const clipped=await page.evaluate(()=>{
            const strip=document.querySelector('.vsel-strip'),box=strip.getBoundingClientRect();
            const names=[...strip.children].filter(c=>{
              const r=c.getBoundingClientRect(),text=c.querySelector('.vcard-name').getBoundingClientRect();
              return r.x<box.x-.5||r.right>box.right+.5||text.right>r.right||!c.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            }).map(c=>c.dataset.arg);
            const join=document.querySelector('.join-btn');
            if(join.scrollWidth>join.clientWidth+1)names.push(join.dataset.act);
            return names;
          });
          for(const name of clipped)r.issues.push({type:'clipped',a:name});
        }
        const row={view:`${v.w}x${v.h}${v.inset?'+刘海'+v.inset:''}${v.bottom?'+底'+v.bottom:''}`,screen,state:venue?state+'-'+venue:state||'默认',coverage:r.coverage,units:r.units,issues:r.issues,acts:r.acts};
        // 逐像素对比：有界面 / 无界面（只对主界面和 HUD 做）
        if((screen==='lobby'||screen==='hud')&&!v.inset&&['','feedback','launch'].includes(state)){
          const a=(await page.screenshot()).toString('base64');
          await page.addStyleTag({content:'#ui{visibility:hidden!important}'});
          const b=(await page.screenshot()).toString('base64');
          row.pixels=await page.evaluate(([a,b])=>window.__uiDiff('data:image/png;base64,'+a,'data:image/png;base64,'+b),[a,b]);
        }
        out.push(row);bad+=r.issues.length;
      }
    }
    if(shots&&v.w===1280&&v.h===576&&!v.inset){
      fs.mkdirSync(shots,{recursive:true});
      const snap=async(name,screen,state,extra)=>{await open(screen,state,extra);await page.screenshot({path:path.join(shots,name+'.png')});};
      // 每个界面一张（文件名即界面名），外加值得单看的状态
      for(const [name,screen,state,extra] of SHOTS)await snap(name,screen,state,extra);
    }
    await ctx.close();
  }
  if(jsonOut)fs.writeFileSync(jsonOut,JSON.stringify(out,null,1));
  await browser.close();
  const pad=(s,n)=>String(s).padEnd(n);
  console.log(pad('视口',22)+pad('画面',16)+pad('包围盒%',10)+pad('底板%',9)+pad('暗角范围%',12)+pad('暗角折算%',12)+pad('像素改动%',12)+pad('像素折算%',12)+'压线');
  for(const r of out){
    const c=r.coverage,p=r.pixels||{};
    console.log(pad(r.view,22)+pad(r.screen+'/'+r.state,16)+pad(c.total,10)+pad(c.plates,9)+pad(c.scrimExtent,12)+pad(c.scrimWeighted,12)+pad(p.changed==null?'-':p.changed,12)+pad(p.weighted==null?'-':p.weighted,12)+r.issues.length);
    if(list||r.issues.length<=12)for(const i of r.issues)console.log('    '+pad(i.type,9)+i.a+(i.b?'  ×  '+i.b:'')+(i.px!=null?'  '+i.px+'px':'')+(i.rem!=null?' ('+i.rem+'rem，下限 '+i.need+')':''));
    else console.log('    （'+r.issues.length+' 条，加 --list 看全部）');
  }
  console.log(bad?`\n共 ${bad} 处压线`:'\n压线为零');
  process.exit(bad?2:0);
})().catch(e=>{console.error(e);process.exit(1);});
