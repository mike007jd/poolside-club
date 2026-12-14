'use strict';
const assert=require('node:assert/strict');
const {createAnalytics}=require('../src/platform/analytics.js');
const {createAds}=require('../src/platform/ads.js');
const {fresh}=require('../tools/economy.cjs');
const next=()=>new Promise(resolve=>setImmediate(resolve));
async function verify(){
  const logged=[],initial={screen:'lobby',ms:302,video:true};
  let ack,reads=0;
  const tap={getTapDBDataAnalysisManager(){
    reads++;
    return {initialize({success}){ack=success;},logEvent({eventName,properties}){logged.push([eventName,properties]);}};
  }};
  createAnalytics(tap,false).start(0,initial);assert.equal(reads,0);
  createAnalytics({},true).start(0,initial);
  createAnalytics({getTapDBDataAnalysisManager(){throw Error('unsupported');}},true).start(0,initial);
  const p=createAnalytics(tap,true);p.event('enter',{mode:'sprint'});p.start(1,initial);
  p.start(1,initial);assert.equal(reads,1);assert(!logged.length);ack();ack();
  assert.deepEqual(logged,[['pool_open',{...initial,cohort_day:1}],['pool_enter',{mode:'sprint',cohort_day:1}]]);
  // Promise-only TapDB initialize (resolving without invoking success callback) still flushes queued events.
  const promLogged=[];
  const promTap={getTapDBDataAnalysisManager:()=>({initialize:()=>Promise.resolve(),logEvent({eventName,properties}){promLogged.push([eventName,properties]);}})};
  const prom=createAnalytics(promTap,true);prom.start(0,initial);await next();
  assert.equal(promLogged.length,1);assert.equal(promLogged[0][0],'pool_open');
  p.tick(.1,false);p.tick(.7,true);p.tick(180,false);p.flush();p.flush();
  assert.deepEqual(logged[2],['pool_play',{active_ms:800,swim_ms:700,cohort_day:1}]);
  p.tick(.6,true);p.calendar(2,'continuous');p.calendar(2,'resume');
  assert.deepEqual(logged[3],['pool_play',{active_ms:600,swim_ms:600,cohort_day:1}]);
  assert.deepEqual(logged[4],['pool_calendar',{source:'continuous',cohort_day:2}]);
  p.close();p.event('start');assert.equal(logged.length,5);
  const held=createAnalytics(tap,true);
  held.start(2,initial);held.calendar(4,'resume');held.event('load',{stage:'swim',ms:3021});ack();
  assert.deepEqual(logged.slice(-3).map(([name,p])=>[name,p.cohort_day]),[['pool_open',2],['pool_calendar',4],['pool_load',4]]);
  // No IntersectionObserver on this host. A fast tap still counts one impression and one selection.
  let suspended=false;
  const offers=held.offers({querySelectorAll:()=>[]},()=>suspended);
  offers.select('tickets');offers.select('tickets');
  suspended=true;offers.select('free_chest');
  offers();suspended=false;offers.select('tickets');offers.dispose();
  assert.deepEqual(logged.filter(([name])=>name==='pool_ad').map(([,p])=>[p.placement,p.step]),
    ['offer','select','offer','select'].map(step=>['tickets',step]));
  const rack=[{dataset:{placement:'service_goal',arg:'goal:today:1'}}];
  const grants=held.offers({querySelectorAll:()=>rack},()=>false);
  const beforeOffers=logged.length;
  for(const goal of [1,1,3,3]){
    const data=rack[0].dataset;
    data.arg='goal:today:'+goal;
    grants();grants.select(data.placement,data.arg);
  }
  grants.dispose();
  assert.deepEqual(logged.slice(beforeOffers).map(([,p])=>p.step),['offer','select','offer','select']);
  assert(!JSON.stringify(logged).includes('goal:today'));
  const {validate}=require('../tools/tap-events.cjs');
  for(const [name,props] of logged)validate(name.slice(5),props);
  assert.throws(()=>validate('enter',{goal:true}));
  const calendar=fresh();
  assert.equal(calendar.club.dayIndex,0);
  calendar.wait(86400);assert.equal(calendar.club.dayIndex,1);
  calendar.wait(86400*3);assert.equal(calendar.club.dayIndex,4);

  let action='empty',closed,failed,loaded=0;
  const ad={onClose(cb){closed=cb;},onError(cb){failed=cb;},
    async show(){if(action==='empty')throw {errno:'1004'};if(action==='hang')return new Promise(()=>{});},
    async load(){loaded++;}
  };
  const events=[],win={setTimeout,clearTimeout,addEventListener(){},removeEventListener(){},
    tap:{createRewardedVideoAd(o){assert.deepEqual(o,{orientation:'landscape'});return ad;}}};
  const host=createAds({win,event:(name,d)=>{assert.equal(name,'ad');events.push(d);}});
  const w=fresh({ads:true});
  w.host.showAd=host.show;w.host.adFailure=host.failure;
  const c=w.club;c.admit('sunset');c.track('distance',{meters:52});c.leave();
  const before=c.coins;
  assert.equal((await c.watch('free_chest')).reason,'no_fill');assert.equal(loaded,0);
  action='hang';
  let result=c.watch('free_chest');await next();
  failed({errCode:1004,errno:-1,errMsg:'private note'});assert.equal((await result).reason,'no_fill');
  action='ok';
  result=c.watch('free_chest');await next();closed({isEnded:false});assert.equal((await result).reason,'incomplete');
  assert.equal(c.coins,before);
  result=c.watch('free_chest');await next();closed({isEnded:true});closed({isEnded:true});
  assert((await result).ok&&c.coins>before);
  assert.equal(c.wallet().vipAds,1);
  assert.deepEqual(events.map(d=>d.step),['request','no_fill','request','no_fill','request','shown','incomplete','request','shown','complete']);
  assert(!JSON.stringify(events).includes('private'));
  console.log('Verified optional TapDB analytics, foreground play time, cohort day, ad failures and single payouts');
}
module.exports=verify;
if(require.main===module)verify().catch(e=>{console.error(e);process.exitCode=1;});
