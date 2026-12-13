// 界面审计的跑批：用本机 Chrome（无头）打开预览页，逐个视口、逐个画面量覆盖面积、查压线，并可顺手落盘截图。
//   node tools/ui-preview-audit.cjs <预览地址> [--shots <目录>] [--json <文件>] [--only lobby|hud|shop] [--list]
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
const VIEWS=[{w:1280,h:576},{w:1280,h:720},{w:760,h:360},{w:1280,h:720,inset:44},{w:760,h:360,inset:44,bottom:21}];
const CASES={
  lobby:['','trial','locked','noticket','vip','wait','@v2','locked@v2','trial@v2'],   // @v2：备选外观（look=v2）
  hud:['','feedback','intro','hint','sprint'],
  shop:['','legend','watch','afford','source','owned','soon']
};
// 有意叠放的（同一单元内）：红点、数字角标、文字小旗压在图标角上；选中勾压在卡片角上
const WHITE=['.dot','.flag','.tag','.gcard-check','.vpin-st'];   // .vpin-st：场馆徽章右下角的锁 / 播放标
const audit=fs.readFileSync(path.join(__dirname,'ui-preview-audit.js'),'utf8');

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const out=[];let bad=0;
  for(const v of VIEWS){
    const ctx=await browser.newContext({viewport:{width:v.w,height:v.h},deviceScaleFactor:1});
    const page=await ctx.newPage();
    const open=async(screen,state,extra='')=>{
      await page.goto(`${url}?screen=${screen}${state?'&state='+state:''}&venue=${/venue=/.test(extra)?extra.match(/venue=(\w+)/)[1]:'sunset'}&capsule=1&chrome=0&still=1${v.inset?'&inset='+v.inset:''}${v.bottom?'&bottom='+v.bottom:''}${extra}`,{waitUntil:'networkidle'});
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForTimeout(120);
    };
    for(const [screen,states] of Object.entries(CASES)){
      if(only&&only!==screen)continue;
      for(const state of states){
        const [st,alt]=state.split('@');
        await open(screen,st,alt?'&look='+alt:'');
        await page.addScriptTag({content:audit});
        const r=await page.evaluate(o=>window.__uiAudit(o),{hands:screen==='hud',whitelist:WHITE});
        const row={view:`${v.w}x${v.h}${v.inset?'+刘海'+v.inset:''}${v.bottom?'+底'+v.bottom:''}`,screen,state:state||'默认',coverage:r.coverage,units:r.units,issues:r.issues,acts:r.acts};
        // 逐像素对比：有界面 / 无界面（只对主界面和 HUD 做）
        if(screen!=='shop'&&!v.inset&&['','feedback','@v2'].includes(state)){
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
      await snap('lobby','lobby','');
      await snap('hud','hud','');
      await snap('hud-hands','hud','','&hands=1');
      await snap('hud-feedback','hud','feedback','&hands=1');
      await snap('hud-sprint','hud','sprint');
      await snap('shop','shop','');
      await snap('shop-legend','shop','legend');
      await snap('lobby-rain','lobby','','&venue=rain');
      await snap('lobby-canyon','lobby','asis','&venue=canyon');
      await snap('hud-canyon','hud','','&venue=canyon');
      fs.mkdirSync(path.join(shots,'v2'),{recursive:true});
      await snap('v2/lobby','lobby','','&look=v2');
      await snap('v2/lobby-canyon','lobby','asis','&venue=canyon&look=v2');
      await snap('v2/hud-sprint','hud','sprint','&look=v2');
      await snap('v2/shop-legend','shop','legend','&look=v2');
    }
    await ctx.close();
  }
  await browser.close();
  if(jsonOut)fs.writeFileSync(jsonOut,JSON.stringify(out,null,1));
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
