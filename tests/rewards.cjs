'use strict';
const assert=require('node:assert/strict');
const {fresh}=require('../tools/economy.cjs');
const {createClub}=require('../src/meta/index.js');
const flush=()=>new Promise(setImmediate);
function earn(c,meters){
  assert(c.admit('sunset'));
  c.track('distance',{meters});c.track('note');c.track('stroke');
  c.leave();
}
async function ledger(){
  const w=fresh({ads:true}),c=w.club,day=c.today;
  const {VERSION}=require('../src/meta/profile.js');
  const {rewardPop}=require('../src/app/model.js');
  const restoredMax=createClub({...w.host,load:()=>({v:VERSION,level:{xp:999999},signin:{last:day,step:-1}})});
  assert.equal(restoredMax.signin().day,1);assert(!restoredMax.signin().canSign);
  assert.equal(rewardPop(restoredMax,'签到',{xp:20}).totals.remain,0);
  const arg={day,target:25};
  assert(!c.claimMilestone(arg));assert.equal(c.offer('swim_day',arg),'invalid');
  earn(c,25);
  const before=c.coins;
  assert.equal(c.claimMilestone(arg).coins,10);assert(!c.claimMilestone(arg));
  assert.equal(c.offer('swim_day',{...arg,target:75}),'invalid');
  assert.equal(c.offer('swim_day',{...arg,day:day-1}),'invalid');
  assert((await c.watch('swim_day',arg)).ok);assert.equal(c.coins,before+70);
  assert(!(await c.watch('swim_day',arg)).ok&&!c.claimMilestone(arg));
  const restored=createClub(w.host);assert.equal(restored.milestones().stops[0].sponsored,true);
  assert(restored.admit('sunset'));restored.track('distance',{meters:50});
  const offer=restored.waterReward();
  assert.equal(offer.coins,90);
  restored.setSetting('quiet',true);assert.equal(restored.waterReward(),null);
  assert(!(await restored.watch('swim_day',offer.arg)).ok);
  restored.setSetting('quiet',false);
  let close;
  w.host.showAd=()=>new Promise(resolve=>close=resolve);
  const watch=restored.watch(offer.id,offer.arg);
  assert(!restored.leave());w.wait(86405);close(true);
  assert.equal((await watch).reward.coins,90);
  assert.equal(restored.session().coins,95);assert.equal(restored.today,day+1);
  assert(!restored.milestones().stops.some(x=>x.ready||x.claimed));
  assert.equal(restored.leave().sponsor,40);
  assert.equal(restored.standings().turnover,0);
}
async function center(visit,ads){
  const w=fresh({ads}),c=w.club;
  const calls=[];
  if(ads)w.host.showAd=id=>{calls.push(id);return true;};
  c.setHand('female');earn(c,165);
  const t=visit(c,{host:{now:w.host.now}}),panel=()=>t.layer('panel').d;
  t.ok();
  const count=t.layer('base').d.rewards.count;
  t.press('rewards');
  assert.equal(t.view.panel,'rewards');assert.equal(panel().count,count);assert(count>=6);
  const row=part=>panel().rows.find(x=>x.token===c.today+':'+part);
  assert(row('sign').take&&row('desk').link&&row('mile:25').take&&row('card:sunset_0').take);
  assert.equal(!!row('sign').video,ads);
  const day=c.today;
  t.press('all',day);t.ok();
  assert(!calls.length);assert.equal(panel().count,0);
  assert.equal(c.signin().total,1);assert(!c.album().some(x=>x.ready));assert.equal(c.logbook().due,0);
  assert.equal(c.badges().tasks+c.badges().chests+c.badges().achievements,0);
  assert.equal(c.business().served,0);assert.equal(c.clubhouse().occupied,0);
  const balance=c.coins;t.press('all',day);assert.equal(balance,c.coins);
  if(ads){
    assert(!row('mile:25').take);t.press('extra',row('mile:25').token);await flush();
    assert.equal(c.coins,balance+60);assert(!row('mile:25'));
    t.press('extra',c.today+':mile:25');await flush();assert.equal(calls.length,1);
    const stamp=row('sign').token;
    w.host.showAd=()=>false;t.press('extra',stamp);await flush();
    assert.equal(c.coins,balance+60);assert(row('sign'));
    w.host.showAd=()=>true;t.press('extra',stamp);await flush();
    assert.equal(c.coins,balance+90);assert.equal(c.signin().total,1);
  }else assert(!panel().rows.some(x=>x.video));
  t.press('take',row('desk').token);assert.equal(t.view.panel,'business');
  t.press('serve',panel().orderToken);t.press('close');
  assert(row('opening')&&panel().rows.some(r=>r.token.includes(':order:')));
  t.press('all',day);t.ok();assert.equal(c.business().stamps,1);assert(!c.business().target?.ready);
  const purse=c.coins;
  w.wait(86400);t.press('all',day);assert.equal(c.coins,purse);assert(c.signin().canSign);
}
module.exports=async visit=>{
  await ledger();await center(visit,true);await center(visit,false);
  console.log('Verified one-tap rewards, choices, optional top-ups, missed and duplicate claims, quiet mode and midnight');
};
