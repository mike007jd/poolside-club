#!/usr/bin/env node
// node tools/launch-check.cjs [out/dist/poolside-club] [每组次数] [0,10,4] [CPU 降速倍数] [回访存档 JSON]
// 无缓存、无 HTTP 压缩，每次建立本地页。记录真实按钮命中、3D 首帧、第一划和可操作耗时。
// 0 为本机，10 和 4 分别为 10 Mbps / 50 ms、4 Mbps / 100 ms。真实宿主还受解包和设备性能影响。
'use strict';
const assert=require('node:assert/strict');
const {serve,browser,findChrome}=require('./closeup.cjs');
const {storageKey,VERSION}=require('../src/meta/profile.js');

async function sample(chrome,url,mbps,data,cpu,holdPortrait=false){
  // Separate storage per sample. Disabling the network cache alone leaves the
  // previous player's paused swim in localStorage for the next cold launch.
  const {browserContextId}=await chrome.send('Target.createBrowserContext',{disposeOnDetach:true});
  try{
    const {targetId}=await chrome.send('Target.createTarget',{url:'about:blank',browserContextId});
    const {sessionId}=await chrome.send('Target.attachToTarget',{targetId,flatten:true});
    const page=(op,args)=>chrome.send(op,args,sessionId);
    const evaluate=async expr=>{
      const r=await page('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
      return r.result.value;
    };
    await page('Page.enable');await page('Network.enable');
    // Leave one optional portrait pending until the first trusted tap.
    if(holdPortrait)await page('Fetch.enable',{patterns:[{urlPattern:'*/swimmer-male.webp'}]});
    await page('Network.setCacheDisabled',{cacheDisabled:true});
    await page('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:2,mobile:true});
    await page('Emulation.setTouchEmulationEnabled',{enabled:true});
    if(cpu>1)await page('Emulation.setCPUThrottlingRate',{rate:cpu});
    if(mbps)await page('Network.emulateNetworkConditions',{offline:false,latency:mbps<=4?100:50,
      downloadThroughput:mbps*125000,uploadThroughput:1000000});
    await page('Page.addScriptToEvaluateOnNewDocument',{source:`
      if(location.origin===${JSON.stringify(new URL(url).origin)}){
        ${data?`localStorage.setItem(${JSON.stringify(storageKey(false))},${JSON.stringify(JSON.stringify(data))});`:''}
        window.times=[];
        window.tap={reportScene({sceneId,costTime,success}){times.push({sceneId,costTime});success({});}};
      }`});
    await page('Page.navigate',{url});
    const at=key=>evaluate(`new Promise((resolve,reject)=>{
      function poll(){
        const e=performance.getEntriesByName('pool:${key}')[0];
        if(e)resolve(Math.round(e.startTime));
        else if(performance.now()>30000)reject(Error('等待 ${key} 超时'));
        else setTimeout(poll,12);
      }
      poll();
    })`);
    const tap=async(x,y)=>{
      await page('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      await page('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    if(holdPortrait){
      await evaluate(`new Promise((resolve,reject)=>{
        const poll=()=>document.querySelector('[data-act=first-swim]')?resolve(true):
          performance.now()>3500?reject(Error('选手页未就绪')):setTimeout(poll,16);
        poll();
      })`);
      assert.equal(await evaluate('window.times.length'),0);
    }else await at('interactive');
    const {x,y,action}=await evaluate(`(()=>{
      const button=document.querySelector('[data-act=first-swim],[data-act=resume]')||document.querySelector('[data-act=join]');
      const r=button.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      const action=document.elementFromPoint(x,y).closest('button')?.dataset.act;
      return {x,y,action};
    })()`);
    assert.equal(action,!data?'first-swim':data.active?'resume':'join');
    await tap(x,y);
    if(holdPortrait){
      assert.equal(await evaluate('window.times.length'),1,'点按不应等待选手照片');
      await page('Fetch.disable');
    }
    const interactive=await at('interactive');
    const swim=await at('swim');
    await tap(200,245);
    const result=await evaluate(`({
      times:window.times,
      fcp:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime),
      hud:!!document.querySelector('.hud'),
      firstInput:Math.round(performance.getEntriesByName('pool:firstInput')[0]?.startTime),
      world:Math.round(performance.getEntriesByName('pool:world')[0]?.startTime)
    })`);
    assert(result.hud&&result.firstInput&&result.world);
    assert.equal(result.times.length,1);
    assert.equal(result.times[0].sceneId,7);
    assert(Math.abs(result.times[0].costTime-interactive)<=5);
    return {fcp:result.fcp,interactive,firstInput:result.firstInput,world:result.world,swim};
  }finally{await chrome.send('Target.disposeBrowserContext',{browserContextId});}
}
async function main(){
  const [dir='out/dist/poolside-club',count='3',rates='0,10,4',scale='1',profile]=process.argv.slice(2);
  const cpu=Number(scale);
  assert(cpu>=1&&cpu<=20);
  const save=profile?JSON.parse(require('fs').readFileSync(profile,'utf8')):{v:VERSION,coins:55,tickets:3,hand:'male'};
  assert(save.v===VERSION&&save.hand);
  console.log('CPU 倍数',cpu,'回访存档字节',Buffer.byteLength(JSON.stringify(save)));
  assert(+count>=1&&+count<=100);
  const site=await serve(dir);
  let chrome;
  try{
    chrome=await browser(findChrome(),844,390);
    await sample(chrome,site.url,0,null,1,true);
    for(const rate of rates.split(',').map(Number))for(const returning of [false,true]){
      const group=[];
      for(let i=0;i<+count;i++)group.push(await sample(chrome,site.url,rate,returning?save:null,cpu));
      const keys=Object.keys(group[0]),summary={};
      for(const key of keys){
        const sorted=group.map(x=>x[key]).sort((a,b)=>a-b);
        summary[key]=[sorted[0],sorted[Math.floor(sorted.length/2)],sorted.at(-1)];
      }
      console.log(rate?rate+' Mbps':'本机',returning?'回访':'新玩家','毫秒 [最小, 中位, 最大]',JSON.stringify(summary));
    }
  }finally{site.close();await chrome?.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
