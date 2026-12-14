#!/usr/bin/env node
// 用 node build.cjs --dev 的产物回放同一组操作。计时窗口不含加载、着色器编译、截图和等待 GPU。
// node tools/render-bench.cjs [--dir out/dist/poolside-club-dev] [--venues sunset,reef] [--size 1920x1080] [--frames 240] [--out 文件.json]
// 追加 --reference 旧版开发包目录 --rounds 2 在同一台浏览器依次跑 AB、BA，校验游程和用时。
// 默认逐帧同步。--batch 8 可让 GPU 连续工作，每组结束后再取回各帧的查询结果。
'use strict';
const fs=require('node:fs');
const {serve,findChrome,browser}=require('./closeup.cjs');
const {VENUES}=require('../src/venues.js');

async function measure({width,height,warm,frames,batch=1}){
  const d=game.debug,s=d.state;
  await d.ready;
  d.render.resize(width,height,1,width*height);
  const gl=document.getElementById('drift').getContext('webgl2');
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2'),device=gl.getExtension('WEBGL_debug_renderer_info');
  const timer=ext&&gl.getQuery(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT)>0;
  const results={venue:s.venue.id,renderer:device?gl.getParameter(device.UNMASKED_RENDERER_WEBGL):'WebGL2',
    isolated:crossOriginIsolated,timer:!!timer,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,samples:[]};
  if(results.width!==width||results.height!==height)throw Error('绘制分辨率不匹配');
  const points=[],queries=Array.from({length:batch},()=>timer&&gl.createQuery()),pixel=new Uint8Array(4);
  // Let Chrome publish query results on the next task. Never include a blocking fence in the CPU sample.
  const channel=new MessageChannel();
  const yieldGPU=()=>new Promise(done=>{channel.port1.onmessage=()=>done();channel.port2.postMessage(1);});
  function advance(i){
    const k=i%35;
    if(!k)points.push(Math.floor(i/35)%2?.26:.74);
    if(!k&&i%175===70)points.push(1-points[0]);
    for(let j=0;j<points.length;j++){
      const y=.34+Math.min(k,9)*.043;
      d.input(k===0?'down':k<10?'move':'up',points[j],y,j+1);
    }
    if(k===10)points.length=0;
    if(s.reef&&i===warm+Math.floor(frames*.5))d.input('down',.09,.56,7);
    d.tick(1/60);
  }
  for(let i=0;i<160;i++)d.tick(1/60);
  for(let i=0;i<warm;i++){
    advance(i);d.draw();
    if(i%16===15)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  }
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  if(timer)gl.getParameter(ext.GPU_DISJOINT_EXT);
  for(let i=0;i<frames;i+=batch){
    const n=Math.min(frames-i,batch);
    let t;
    for(let j=0;j<n;j++){
      const a=performance.now();
      advance(i+j+warm);
      const sim=performance.now()-a;
      if(timer)gl.beginQuery(ext.TIME_ELAPSED_EXT,queries[j]);
      t=performance.now();
      d.draw();
      const cpu=performance.now()-t;
      if(timer)gl.endQuery(ext.TIME_ELAPSED_EXT);
      results.samples.push({cpu,gpu:null,sim,work:cpu+sim,wet:s.y<0});
    }
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    if(batch===1)results.samples[i].sync=performance.now()-t;
    if(timer){
      do{
        await yieldGPU();
        if(performance.now()-t>2000)throw Error('GPU 计时查询超时');
      }while(!gl.getQueryParameter(queries[n-1],gl.QUERY_RESULT_AVAILABLE));
      if(!gl.getParameter(ext.GPU_DISJOINT_EXT))for(let j=0;j<n;j++){
        results.samples[i+j].gpu=gl.getQueryParameter(queries[j],gl.QUERY_RESULT)/1e6;
      }
    }
  }
  if(timer)for(const query of queries)gl.deleteQuery(query);
  channel.port1.close();channel.port2.close();
  if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL 报错');
  results.distance=s.distance;results.time=s.time;
  return results;
}
function summary(rows){
  const stats={};
  for(const field of ['cpu','gpu','sim','work','sync']){
    const v=rows.map(r=>r[field]).filter(Number.isFinite).sort((a,b)=>a-b);
    if(!v.length)continue;
    const pct=p=>v[Math.ceil(p*v.length)-1];
    stats[field]={n:v.length,median:pct(.5),p90:pct(.9),mean:v.reduce((a,b)=>a+b,0)/v.length};
  }
  return stats;
}
function compare(rows){
  const report={};
  for(const id of new Set(rows.map(r=>r.venue))){
    const here=rows.filter(r=>r.venue===id);
    const {time,distance}=here[0];
    if(here.some(r=>r.time!==time||r.distance!==distance))throw Error('回放的用时或里程不一致 '+id);
    const measureGroup=name=>summary(here.filter(r=>r.build===name).flatMap(r=>r.samples));
    const before=measureGroup('before'),after=measureGroup('after'),speed={};
    for(const k of Object.keys(before))if(after[k])speed[k]=before[k].median/after[k].median;
    report[id]={before,after,speed};
  }
  return report;
}
async function run(dir,opts,reference){
  const chrome=await browser(findChrome(),opts.width,opts.height);
  const rows=[],sites=[];
  try{
    for(const folder of reference?[reference,dir]:[dir])sites.push(await serve(folder,{isolated:true}));
    const {targetId}=await chrome.send('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await chrome.send('Target.attachToTarget',{targetId,flatten:true});
    const page=(name,params)=>chrome.send(name,params,sessionId);
    const errors=[];
    chrome.on(m=>{
      if(m.sessionId===sessionId&&m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
      if(m.sessionId===sessionId&&m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(x=>x.value).join(' '));
    });
    await page('Runtime.enable');await page('Page.enable');
    await page('Emulation.setDeviceMetricsOverride',{width:opts.width,height:opts.height,deviceScaleFactor:1,mobile:false});
    const evaluate=async expression=>{
      const r=await page('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
      return r.result.value;
    };
    async function trial(id,site,round){
      const url=site.url+'?hold&venue='+id+'&hand='+encodeURIComponent(opts.hand)+'&trial='+round;
      await page('Page.navigate',{url});
      const start=Date.now();
      while(!await evaluate('location.href==='+JSON.stringify(url)+'&&!!globalThis.game?.debug').catch(()=>false)){
        if(errors.length||Date.now()-start>45000)throw Error(errors[0]||'没有找到开发版逐帧接口');
        await new Promise(done=>setTimeout(done,40));
      }
      const result=await evaluate('('+measure.toString()+')('+JSON.stringify(opts)+')');
      if(errors.length)throw Error(errors[0]);
      if(result.venue!==id)throw Error('场馆不匹配 '+id);
      result.round=round;
      result.build=reference&&site===sites[0]?'before':'after';
      result.stats=summary(result.samples);
      if(!rows.length)console.log(result.renderer,result.width+'x'+result.height,'GPU timer',result.timer);
      rows.push(result);
      console.log(id,result.build,...Object.entries(result.stats).map(([k,s])=>k+' '+s.median.toFixed(3)+'/'+s.p90.toFixed(3)+' ms'));
    }
    for(let i=0;i<(opts.rounds||1);i++)for(const id of opts.venues){
      for(const site of i%2?sites.slice().reverse():sites)await trial(id,site,i+1);
    }
  }finally{for(const site of sites)site.close();await chrome.close();}
  return rows;
}
async function main(){
  const args=process.argv.slice(2);
  const option=(k,fallback)=>args.includes(k)?args[args.indexOf(k)+1]:fallback;
  const [width,height]=option('--size','1920x1080').split('x').map(Number);
  const ids=VENUES.map(v=>v.id);
  const reference=option('--reference');
  const opts={width,height,venues:option('--venues',ids.join(',')).split(','),hand:option('--hand','female'),rounds:+option('--rounds',reference?2:1),
    warm:+option('--warm',140),frames:+option('--frames',240),batch:+option('--batch',1)};
  if(!opts.venues.every(id=>ids.includes(id))||![width,height,opts.frames,opts.warm,opts.rounds,opts.batch].every(n=>Number.isInteger(n)&&n>0)||opts.batch>64)throw Error('检查场馆、分辨率、帧数和每批帧数 (1–64)');
  const rows=await run(option('--dir','out/dist/poolside-club-dev'),opts,reference);
  const comparison=reference?compare(rows):undefined;
  if(comparison)for(const [id,{speed}] of Object.entries(comparison)){
    console.log(id,...Object.entries(speed).map(([k,v])=>k+' '+v.toFixed(2)+'x'));
  }
  if(option('--out'))fs.writeFileSync(option('--out'),JSON.stringify({opts,rows,comparison},null,2));
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={measure,run,summary,compare};
