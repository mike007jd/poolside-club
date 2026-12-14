#!/usr/bin/env node
'use strict';
// node tools/d3.cjs [每格路径数] [输出目录] [--matrix] [--focus] [--render]
// Compare a matched shopper with and without the business desk. D1–D3 weights
// always use the entire D0 cohort. Nothing here calls an ad or a live service.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {simulate}=require('./retention.cjs');
const ACTIVITY=[1,.25,.15,.10];
const measures=['offers','requests','shown','completed','swum','video','elapsed','metres','orders','served','opening','awards','income','spend','purchases','sessions','races','cups'];
function average(list){
  assert(list.length>0);
  return Array.from({length:4},(_,i)=>{
    const all=list.map(rows=>rows[i]);
    const result=Object.fromEntries(measures.map(k=>[k,all.reduce((n,r)=>n+r[k],0)/all.length]));
    result.viewers=all.filter(r=>r.shown>0).length/all.length;
    result.funnel={};
    for(const r of all)for(const [id,row] of Object.entries(r.funnel)){
      const bucket=result.funnel[id]??={offers:0,requests:0,shown:0,completed:0};
      for(const k of Object.keys(bucket))bucket[k]+=row[k]/all.length;
    }
    return result;
  });
}
// Used both by the CLI and the standalone calculator. A share of zero-income
// first opens can be stress-tested separately from later retention.
function forecast(rows,active,ecpm,metric='shown',short=0){
  if(rows?.length!==4||active?.length!==4||active[0]!==1||!active.every(v=>v>=0&&v<=1)||
    !(ecpm>0&&Number.isFinite(ecpm))||!['completed','shown'].includes(metric)||!(short>=0&&short<=1))throw Error('请检查参与率与净 eCPM');
  let views=0,net=0,video=0,water=0,elapsed=0;
  const funnel={},target=1000/ecpm;
  const days=rows.map((r,i)=>{
    const weight=i?active[i]:1-short;
    const units=r[metric]*weight;
    views+=units;net+=units*ecpm/1000;
    video+=r.video*weight;water+=r.swum*weight;elapsed+=r.elapsed*weight;
    for(const [id,a] of Object.entries(r.funnel)){
      const line=funnel[id]??={offers:0,requests:0,shown:0,completed:0};
      for(const k of Object.keys(line))line[k]+=weight*a[k];
    }
    return {weight,units,views,net,dayNet:units*ecpm/1000};
  });
  return {days,net,views,target,water,video,elapsed,funnel,needed:Math.max(0,target-views),requiredEcpm:views?1000/views:null};
}
function actual(cohort,rows){
  if(!Number.isSafeInteger(cohort)||cohort<1||rows.length<1||rows.length>4)throw Error('请输入 D0 新增人数与已结算天数');
  let net=0,views=0;
  return rows.map(({active,paid,revenue},d)=>{
    if(!Number.isSafeInteger(active)||active<0||active>cohort||(!d&&active!==cohort)||!Number.isSafeInteger(paid)||paid<0||
      !Number.isFinite(revenue)||revenue<0||!active&&(paid||revenue))throw Error('请检查 D'+d+' 的活跃、计费展示与收入');
    net+=revenue;views+=paid;
    return {retention:active/cohort,perActive:active?paid/active:0,units:views/cohort,arpu:net/cohort,
      ecpm:views?net*1000/views:null,shortfall:Math.max(0,cohort-net)};
  });
}
async function cell(minutes,accept,reach,operations,count){
  const list=[];
  for(let n=1;n<=count;n++){
    // Spread launch weekdays across a full week and alternate first swim routes.
    const start=Date.UTC(2026,0,5+(n-1)%7,4);
    const row=await simulate({minutes,days:4,shopping:true,operations,reach,accept,seed:n*48271,freeFirst:n%2===0,start});
    list.push(row);
  }
  return {minutes,accept,reach,operations,count,days:average(list)};
}
const label=row=>[row.minutes,row.accept,row.reach,+row.operations].join('-');
function grid(full){
  const set=[];
  const add=(minutes,accept,reach)=>{
    for(const ops of [true,false]){
      const job=[minutes,accept,reach,ops];
      if(!set.some(row=>row.join()===job.join()))set.push(job);
    }
  };
  for(const job of [[15,.35,.65],[15,.5,.85],[20,.35,.65],[10,.35,.65],[15,.35,1],[5,.35,.65]])add(...job);
  if(full)for(const reach of [.65,.85,.4,1])for(const minutes of [15,10,20,5,25])for(const accept of [.35,.5,.2,.65])add(minutes,accept,reach);
  return set;
}
function write(dir,rows,focus=[]){
  const encode=list=>JSON.stringify(list,(_,v)=>typeof v==='number'?+v.toFixed(6):v);
  // Refined cells replace their smaller samples, never add the same seeds twice.
  const extra=new Map(focus.map(row=>[label(row),row]));
  const best=rows.map(row=>{
    const expanded=extra.get(label(row));
    return expanded&&expanded.count>=row.count?expanded:row;
  });
  const body=fs.readFileSync(path.join(__dirname,'d3.html'),'utf8')
    .replace('/* MODEL */',()=>forecast.toString()+'\n'+actual.toString())
    .replace('/* RECORDS */',()=>encode(best))
    .replace('/* FOCUS */',()=>encode(focus.filter(x=>x.operations)));
  fs.writeFileSync(path.join(dir,'晴湾泳社-D3测算.html'),body);
  const lines=[['时长分钟','自选率','菜单触达','启用经营','样本数','日龄','决策机会','主动请求','展示','完播','水中秒','视频秒','订单人数','购入饰品','金币获得','金币支出']];
  for(const row of [...best,...focus.filter(x=>!best.some(r=>label(r)===label(x)))])row.days.forEach((d,i)=>
    lines.push([row.minutes,row.accept,row.reach,+row.operations,row.count,i,d.offers,d.requests,d.shown,d.completed,d.swum,d.video,d.served,d.purchases,d.income,d.spend]));
  fs.writeFileSync(path.join(dir,'D3路径均值.csv'),'\ufeff'+lines.map(line=>line.map(v=>typeof v==='number'?+v.toFixed(4):v).join(',')).join('\r\n')+'\r\n');
}
async function main(){
  const args=process.argv.slice(2),matrix=args.includes('--matrix'),merge=args.includes('--render');
  const [n='8',dir='out/运营']=args.filter(x=>!x.startsWith('--'));
  const count=Number(n),jobs=grid(matrix),rows=[];
  assert(Number.isInteger(count)&&count>=1&&count<=500);
  fs.mkdirSync(dir,{recursive:true});
  const data=path.join(dir,'d3-paths.jsonl');
  const raw=merge&&fs.existsSync(data)?fs.readFileSync(data,'utf8').trim():'';
  const previous=raw?raw.split('\n').map(line=>JSON.parse(line)):[];
  for(const args of jobs){
    const id=args.map(Number).join('-');
    const row=merge?previous.find(r=>label(r)===id):await cell(...args,count);
    if(!row){console.warn('缺少该组',id);continue;}
    if(!merge)fs.writeFileSync(data,JSON.stringify(row)+'\n',{flag:rows.length?'a':'w'});
    rows.push(row);
    const f=forecast(row.days,ACTIVITY,60),g=forecast(row.days,ACTIVITY,60,'completed');
    console.log(rows.length+'/'+jobs.length,id,'D0–D2',f.days[2].net.toFixed(3),'D0–D3',f.net.toFixed(3),'仅计完播',g.net.toFixed(3));
  }
  const spot=path.join(dir,'d3-focus.json');
  const focus=[];
  if(args.includes('--focus')){
    if(merge)focus.push(...JSON.parse(fs.readFileSync(spot,'utf8')));
    else{
      for(const accept of [.35,.4,.45,.5,.55])focus.push(await cell(15,accept,.65,true,64));
      for(const accept of [.35,.5])focus.push(await cell(15,accept,.65,false,64));
      fs.writeFileSync(spot,JSON.stringify(focus));
    }
  }
  write(dir,rows,focus);
}
module.exports={average,cell,grid,forecast,actual,write};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
