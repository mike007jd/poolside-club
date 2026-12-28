'use strict';
const assert=require('node:assert/strict');
const os=require('node:os');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const Redeem=require('../src/meta/redeem.js');
const {createClub}=require('../src/meta/index.js');
const {VERSION}=require('../src/meta/profile.js');
const {ITEMS,refund}=require('../src/meta/shop.js');

module.exports=function testRedeem(visit){
  // 1. Round-trip all 4 reward kinds & tamper detection.
  const samples=[
    {batch:1,coins:200,salt:0},
    {batch:2,tickets:5,salt:42},
    {batch:3,item:'coral_cord',salt:999},
    {batch:4,coins:350,tickets:3,salt:65535},
    {batch:5,coins:500,tickets:10,salt:12345}
  ];
  for(const spec of samples){
    const code=Redeem.encode(spec);
    assert.match(code,/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    const decoded=Redeem.decode(code);
    assert(decoded,'valid code must decode: '+code);
    assert.equal(decoded.batch,spec.batch);
    assert.equal(decoded.salt,spec.salt);
    if(spec.coins)assert.equal(decoded.reward.coins,spec.coins);
    if(spec.tickets)assert.equal(decoded.reward.tickets,spec.tickets);
    if(spec.item)assert.equal(decoded.reward.item,spec.item);
    // Lowercase, spaces, underscores, full-width chars, and missing hyphens normalize cleanly.
    const loose=code.toLowerCase().replace(/-/g,' ');
    assert.deepEqual(Redeem.decode('  '+loose+'  '),decoded);
    const wide=code.replace(/-/g,'_').replace(/[0-9A-Z]/g,ch=>String.fromCharCode(ch.charCodeAt(0)+0xFEE0));
    assert.deepEqual(Redeem.decode('\u3000'+wide+'\u3000'),decoded);
    // Flipping any character invalidates the MAC.
    const raw=code.replace(/-/g,'');
    for(let i=0;i<raw.length;i++){
      const alt=Redeem.ALPHA[(Redeem.ALPHA.indexOf(raw[i])+1)%Redeem.ALPHA.length];
      const bad=raw.slice(0,i)+alt+raw.slice(i+1);
      assert.equal(Redeem.decode(bad),null,'tampered char '+i+' must fail');
    }
  }
  for(const bad of ['','ABCD','0000-0000-0000','OOOO-1111-IIII','2222-2222-2222'])assert.equal(Redeem.decode(bad),null);
  // Unwhitelisted batches are rejected unless explicitly allowed offline; oversized coin packs are blocked.
  const inactive=Redeem.encode({batch:99,coins:200,salt:1});
  assert.equal(Redeem.decode(inactive),null,'unwhitelisted batch must fail client decode');
  assert.equal(Redeem.decode(inactive,{allowInactive:true}).batch,99);
  assert.throws(()=>Redeem.encode({batch:1,coins:600,salt:0}));
  // SHA-256 hash-based public promo code verification without plaintext in client.
  const promoHash=Redeem.sha256Hex('POOL2026');
  const promo=Redeem.decode('pool 2026',{promos:{[promoHash]:{batch:31,reward:{coins:80}}}});
  assert(promo&&promo.public&&promo.batch===31&&promo.reward.coins===80);

  // Public inventory is fixed by digest. No plaintext or replacement codes in tests.
  const entries=Object.entries(Redeem.PUBLIC_PROMOS);
  const rewards=[{coins:100},{tickets:2},{coins:200,tickets:2}];
  for(let n=0;n<24;n++){
    const batch=200+n,id='reserve-'+String(n+1).padStart(2,'0');
    const matches=entries.filter(([,v])=>v.id===id||v.batch===batch);
    assert.equal(matches.length,1);
    const [digest,row]=matches[0];
    assert.match(digest,/^[a-f0-9]{64}$/);
    assert.deepEqual(row,{batch,id,reward:rewards[n%3]});
    assert(!Redeem.ACTIVE_CAMPAIGNS.has(batch));
  }
  for(const batch of [200,223]){
    assert.throws(()=>execFileSync(process.execPath,[path.join(__dirname,'../tools/redeem-codes.cjs'),
      '--batch',String(batch),'--coins','100','--count','1'],{stdio:'pipe'}),/已登记为社区福利/);
  }

  // 2. Batch generation yields unique TapTap-ready codes.
  const batchCodes=Redeem.generateBatch({batch:7,coins:150,tickets:2},2000,19);
  assert.equal(batchCodes.length,2000);
  assert.equal(new Set(batchCodes).size,2000);
  for(const c of [batchCodes[0],batchCodes[999],batchCodes[1999]]){
    const d=Redeem.decode(c);
    assert(d&&d.batch===7&&d.reward.coins===150&&d.reward.tickets===2);
  }

  // 3. Club redemption, duplicate batch rejection, gear refund, and v4 save compatibility.
  let saved={v:VERSION,hand:'female',coins:100,tickets:3};
  const host={load:()=>saved,save:d=>{saved=JSON.parse(JSON.stringify(d));}};
  let club=createClub(host);
  const c1=Redeem.encode({batch:10,coins:250,tickets:2,salt:1});
  const c1Dup=Redeem.encode({batch:10,coins:250,tickets:2,salt:2});
  const r1=club.redeem(c1);
  assert(r1.ok&&r1.batch===10&&r1.reward.coins===250&&r1.reward.tickets===2);
  assert.equal(club.coins,350);
  assert.equal(club.tickets,5);
  assert.equal(club.redeem(c1Dup).reason,'used');
  // Reload from saved profile preserves redeemed state.
  club=createClub(host);
  assert.equal(club.redeem(c1Dup).reason,'used');
  assert.equal(club.coins,350);
  // Gear code grants item first time, refunds coins if already owned in another batch.
  const g1=Redeem.encode({batch:11,item:'coral_cord',salt:3});
  const g2=Redeem.encode({batch:12,item:'coral_cord',salt:4});
  const gr1=club.redeem(g1);
  assert(gr1.ok&&gr1.reward.items.includes('coral_cord'));
  const coinsBefore=club.coins;
  const gr2=club.redeem(g2);
  assert(gr2.ok&&!gr2.reward.items.length&&gr2.reward.refunds.includes('coral_cord')&&gr2.reward.coins===refund(ITEMS.coral_cord));
  assert.equal(club.coins,coinsBefore+refund(ITEMS.coral_cord));
  // Preview mode cannot redeem.
  assert.equal(createClub({},true).redeem(c1).reason,'unavailable');

  // 4. Controller settings -> redeem dialog -> reward popup flow.
  const uiClub=createClub({load:()=>({v:VERSION,hand:'female',coins:100,tickets:3})});
  const t=visit(uiClub);
  t.press('open','settings');
  assert(t.layer('panel').d.links.some(l=>l.id==='redeem'),'settings must show redeem link');
  t.press('link','redeem');
  assert.equal(t.view.pop,'renderRedeem');
  t.press('redeem','');
  assert.equal(t.view.pop,'renderRedeem');
  assert(t.layer('pop').d.error.includes('请输入'));
  t.press('redeem','AAAA-BBBB-CCCC');
  assert.equal(t.view.pop,'renderRedeem');
  assert(t.layer('pop').d.error.includes('无效'));
  const uiCode=Redeem.encode({batch:21,coins:120,salt:7});
  const uiDup=Redeem.encode({batch:21,coins:120,salt:8});
  t.press('redeem',uiCode);
  assert.equal(t.view.pop,'renderReward');
  assert.equal(t.layer('pop').d.title,'兑换奖励');
  assert.equal(uiClub.coins,220);
  t.press('ok');
  assert.equal(t.view.pop,'');
  t.press('link','redeem');
  t.press('redeem',uiDup);
  assert.equal(t.view.pop,'renderRedeem');
  assert(t.layer('pop').d.error.includes('领过'));
  t.press('cancel');

  // 5. CLI CSV generation & verification smoke test.
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pool-redeem-'));
  try{
    const csv=path.join(tmp,'day1.csv');
    execFileSync(process.execPath,[path.join(__dirname,'../tools/redeem-codes.cjs'),'--batch','31','--coins','200','--count','50','--out',csv],{encoding:'utf8'});
    const out=execFileSync(process.execPath,[path.join(__dirname,'../tools/redeem-codes.cjs'),'--verify',csv],{encoding:'utf8'});
    assert(out.includes('50 个唯一兑换码')&&out.includes('200 金币'));
  }finally{
    fs.rmSync(tmp,{recursive:true,force:true});
  }
  console.log('Verified offline redeem codes, batch uniqueness, save compatibility, UI flow and CSV CLI');
};
