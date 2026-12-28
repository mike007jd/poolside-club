#!/usr/bin/env node
'use strict';
// 离线兑换码批量生成与校验工具（输出 TapTap 签到/礼包可直接导入的无标题单列 UTF-8 CSV）。
// 用法：
//   node tools/redeem-codes.cjs --batch 1 --coins 200 --count 1500 --out out/运营/sign1-day1.csv
//   node tools/redeem-codes.cjs --batch 2 --coins 300 --tickets 3 --count 1500 --out out/运营/sign1-day3.csv
//   node tools/redeem-codes.cjs --batch 3 --item coral_cord --count 1500 --out out/运营/sign1-day7.csv
//   node tools/redeem-codes.cjs --verify <码或CSV文件路径>
//   node tools/redeem-codes.cjs --list-items
const fs=require('node:fs');
const path=require('node:path');
const {CATALOG,ITEMS}=require('../src/meta/shop.js');
const {ACTIVE_CAMPAIGNS,PUBLIC_PROMOS,MAX_COINS,MAX_TICKETS,decode,generateBatch}=require('../src/meta/redeem.js');

function arg(name){
  const i=process.argv.indexOf('--'+name);
  return i>=0?process.argv[i+1]:undefined;
}
function has(name){return process.argv.includes('--'+name);}

function describeReward(r){
  const parts=[];
  if(r.coins)parts.push(r.coins+' 金币');
  if(r.tickets)parts.push(r.tickets+' 泳券');
  if(r.item){
    const entry=ITEMS[r.item];
    parts.push((entry?entry.name+' ('+r.item+')':r.item));
  }
  return parts.join(' + ');
}

if(has('help')||process.argv.length<=2){
  console.log([
    '用法：',
    '  生成 CSV：node tools/redeem-codes.cjs --batch <'+(Array.from(ACTIVE_CAMPAIGNS).join(','))+'> [--coins <10-'+MAX_COINS+'>] [--tickets <1-'+MAX_TICKETS+'>] [--item ID] --count <N> --out <file.csv> [--seed N]',
    '  校验码/CSV：node tools/redeem-codes.cjs --verify <code-or-csv>',
    '  查看外观列表：node tools/redeem-codes.cjs --list-items'
  ].join('\n'));
  process.exit(0);
}

if(has('list-items')){
  for(const i of CATALOG)console.log(`${i.id.padEnd(18)} ${i.slot.padEnd(6)} R${i.rarity} ${i.name}`);
  process.exit(0);
}

const verifyTarget=arg('verify');
if(verifyTarget){
  if(fs.existsSync(verifyTarget)&&fs.statSync(verifyTarget).isFile()){
    const lines=fs.readFileSync(verifyTarget,'utf8').replace(/^\ufeff/,'').split(/\r?\n/).filter(Boolean);
    const seen=new Set();
    let first=null;
    for(let idx=0;idx<lines.length;idx++){
      const line=lines[idx].trim();
      if(seen.has(line))throw Error(`第 ${idx+1} 行存在重复码：${line}`);
      seen.add(line);
      const parsed=decode(line);
      if(!parsed)throw Error(`第 ${idx+1} 行校验失败：${line}`);
      if(!first)first=parsed;
      else if(parsed.batch!==first.batch||JSON.stringify(parsed.reward)!==JSON.stringify(first.reward)){
        throw Error(`第 ${idx+1} 行批次或奖励与首行不一致`);
      }
    }
    if(!first)throw Error('文件为空');
    console.log(`校验通过：共 ${lines.length} 个唯一兑换码 · 批次 ${first.batch} · 奖励：${describeReward(first.reward)}`);
    process.exit(0);
  }
  const parsed=decode(verifyTarget);
  if(!parsed){
    console.error('无效兑换码：'+verifyTarget);
    process.exit(1);
  }
  console.log(`有效兑换码 · 批次 ${parsed.batch} · 奖励：${describeReward(parsed.reward)}`);
  process.exit(0);
}

const batch=Number(arg('batch'));
const reserved=Object.values(PUBLIC_PROMOS).find(row=>row.batch===batch);
if(reserved){
  console.error('批次 '+batch+' 已登记为社区福利 '+reserved.id+'，请使用原库存，禁止重复生成。');
  process.exit(1);
}
const count=Number(arg('count')||1500);
const seed=Number(arg('seed')||1);
const outFile=arg('out');
const spec={batch};
if(arg('coins')!==undefined)spec.coins=Number(arg('coins'));
if(arg('tickets')!==undefined)spec.tickets=Number(arg('tickets'));
if(arg('item')!==undefined)spec.item=arg('item');

const codes=generateBatch(spec,count,seed);
const sample=decode(codes[0],{allowInactive:true});
if(!ACTIVE_CAMPAIGNS.has(sample.batch))console.warn(`警告：批次 ${sample.batch} 不在客户端 ACTIVE_CAMPAIGNS 白名单内，玩家无法兑换`);
const body=codes.join('\n')+'\n';
if(outFile){
  fs.mkdirSync(path.dirname(path.resolve(outFile)),{recursive:true});
  fs.writeFileSync(outFile,body,'utf8');
  console.log(`已写入 ${outFile}（${codes.length} 个唯一码 · 批次 ${sample.batch} · 奖励：${describeReward(sample.reward)}）`);
}else{
  process.stdout.write(body);
}
