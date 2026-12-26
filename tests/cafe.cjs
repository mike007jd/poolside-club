'use strict';
const assert=require('node:assert/strict');
const {fresh}=require('../tools/economy.cjs');
const {run}=require('../tools/race-check.cjs');
const {createClub}=require('../src/meta/index.js');
const {fill,order,judge,RECIPES}=require('../src/meta/cafe.js');
const {GUESTS}=require('../src/meta/clubhouse.js');
const {PLACEMENT}=require('../src/meta/ads.js');

function drinks(){
  const list=new Set();
  for(const g of GUESTS){
    const d=order(3762,g.face,1);
    list.add(d.id);
    assert.equal(judge(d,d.target).coins,35);
    assert.equal(judge(d,d.target+.06).coins,25);
    for(const value of [-1,1,1.1,0,NaN,.23,Infinity,''])assert(!judge(d,value));
    let last=0,hit=0;
    for(let i=0;i<300;i++){
      const fraction=fill(i/60,d.duration);
      assert(fraction>=last-1e-7&&fraction<=1+1e-6);last=fraction;
      if(judge(d,fraction))hit++;
    }
    assert(hit>=25&&hit<56,'at least 0.4 seconds to stop');
  }
  assert.deepEqual([...list].sort(),RECIPES.map(x=>x.id).sort());
}

async function verify(visit){
  drinks();
  const w=fresh({ads:true}),c=w.club;
  assert(!c.order('beam')&&!c.pour('beam',c.today,.78));
  run(w,'sprint','casual');
  assert(c.serve('beam'));
  const first=c.order('beam'),arg={face:first.face,day:first.day};
  assert(!first.extra&&c.offer('group_order',arg)==='invalid');
  const before=c.coins,morning=c.clubhouse().today;
  assert(!c.pour('beam',c.today-1,first.target));
  assert(!c.pour('beam',c.today,1));
  assert(c.clubhouse().canMix&&!c.clubhouse().cups&&c.coins===before);
  const win=c.pour('beam',c.today,first.target);
  assert(win.perfect&&win.coins===30);
  assert(!c.pour('beam',c.today,first.target)&&c.coins===before+win.coins);
  const again=createClub(w.host),extra=win.coins*PLACEMENT.group_order.reward.cups;
  assert(!again.clubhouse().canMix&&again.clubhouse().cups===1&&again.clubhouse().perfect===1);
  assert.equal(again.clubhouse().today,morning+10);
  assert.equal(again.order('beam').extra,extra);
  const base=again.coins;
  w.host.showAd=()=>false;
  assert(!(await again.watch('group_order',arg)).ok);
  assert(again.coins===base&&again.order('beam').extra===extra);
  w.host.showAd=()=>true;
  assert((await again.watch('group_order',arg)).ok&&again.coins===base+extra);
  assert(!(await again.watch('group_order',arg)).ok&&again.coins===base+extra);
  assert(createClub(w.host).order('beam').receipt.extra);
  w.wait(86400);
  assert.equal(again.clubhouse().cash,morning+10);
  assert(!again.order('beam')&&!again.pour('beam',arg.day,.64));
  assert.equal(again.clubhouse().cups,1);
  const plain=fresh(),free=plain.club;
  run(plain,'sprint','casual');
  free.serve('beam');const ticket=free.order('beam');
  assert(free.pour('beam',free.today,ticket.target)&&!free.order('beam').extra);
  if(visit){
    const appWorld=fresh(),club=appWorld.club;
    club.setHand('female');run(appWorld,'sprint','casual');
    const t=visit(club),serve=()=>{t.press('open','club');t.press('serve','beam');t.press('drink','beam');};
    serve();
    assert.equal(t.view.panel,'bar');
    const key=club.order('beam');
    const hold=key.duration*((.57+key.target*.129)**3-.57**3)/(.699**3-.57**3)+.18;
    t.press('pour','down');t.advance(36);t.press('pour','up');
    assert(t.layer('panel').d.miss&&!club.clubhouse().cups);
    t.press('pour','down');t.advance(31);t.app.interrupt();t.advance(410);t.press('pour','up');
    assert(!club.clubhouse().cups);
    // 轻触松手也停，下一次按下不能把上一次的量当成成绩。
    const frames=Math.round(hold*60);
    t.press('pour','down');t.advance(1);t.press('pour','up');t.advance(frames-1);
    t.press('pour','down');
    assert(!club.clubhouse().cups&&!t.layer('panel').d.order.receipt);
    t.advance(frames);t.press('pour','cancel');t.press('pour','up');
    assert(!club.clubhouse().cups);
    // 按住期间的重复按下、合成 click 不能提前出杯。只认主动松手一次。
    t.press('pour','down');t.advance(frames);t.press('pour','down');t.press('pour');
    assert(!club.clubhouse().cups);
    t.press('pour','up');t.press('pour','up');
    assert(club.clubhouse().perfect===1&&t.layer('panel').d.order.receipt.coins===30);
    t.press('close');t.press('drink','beam');appWorld.wait(86400);t.advance(3);
    assert.equal(t.view.panel,'club');
  }
  console.log('Verified all four drink recipes, optional tips, hold and release, interruption, sponsorship and midnight');
}
module.exports=verify;
if(require.main===module)verify().catch(e=>{console.error(e);process.exitCode=1;});
