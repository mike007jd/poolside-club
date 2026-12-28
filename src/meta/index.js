'use strict';
// Club facade. Game and interface code depend only on createClub().
// host: {load(), save(data), now()=Date.now, random()=Math.random, showAd(id,type)->Promise<true>, adReady(type)}
// Short vibration is the interface's to play (src/app); only the player's `vibrate` setting is kept here.
const {VENUES,GALLERY,venue:findVenue}=require('../venues.js');
const presets=require('../hands.js');
const faces=require('../avatars.js');
const {dayOf,weekOf,hourOf,nextDay}=require('./calendar.js');
const {createProfile,SWIM_SAVE_INTERVAL,obj,int,num,counters}=require('./profile.js');
const S=require('./stats.js'),A=require('./achievements.js'),T=require('./tasks.js');
const G=require('./signin.js'),P=require('./shop.js'),L=require('./level.js'),D=require('./ads.js');
const C=require('./competition.js'),H=require('./clubhouse.js');
const Business=require('./business.js');
const Milestones=require('./milestones.js');
const Season=require('./season.js');
const Trips=require('./voyages.js');
const Mail=require('./letters.js');
const Nature=require('./nature.js');
const Log=require('./logbook.js');
const Redeem=require('./redeem.js');
const {course}=require('../race.js');
const {FAUNA}=require('../swim-state.js');
const {validQuality,validFps,validScale}=require('../platform/quality.js');
const TICKET_CAP=3;
const LESSONS=['tap','pull','pair','turn','shore','done'];
// Mileage: a coin every COIN_METERS, a point of experience every metre.
const COIN_METERS=10;
const mileage=m=>Math.floor(m/COIN_METERS+1e-7);
const BOOST=D.PLACEMENT.swim_boost.reward,CUPS=D.PLACEMENT.group_order.reward.cups;
// Only interstitials on other hosts wait for two completed visits.
const EARLY_VISITS=2;
const PLAY=new Set(['sample','pause','kick','glide','duo','distance','time','speed','stroke','breath','turn','length','note','sighting','float']);
// Lacquer put on the first time a hand type is picked: an item every profile owns.
const FIRST_NAIL={female:'nail_nude'};
const META_KEYS=['level','meta.venues','meta.notes','shop.owned','shop.rare','shop.band','signin.total','signin.best'];
function normalize(raw,defaultScale=100){
  const o=obj(raw),set=obj(o.settings),passes={};
  for(const id of Object.keys(obj(o.passes)))if(findVenue(id))passes[id]=1;
  const trial=obj(o.trial).item,item=P.ITEMS[trial],v=obj(o.visit);
  const seen=FAUNA.filter(f=>Array.isArray(v.seen)&&v.seen.includes(f.id)).map(f=>f.id);
  const visit={seen,drill:o.active==='sunset'&&!v.event&&['dive','escort'].includes(v.drill)?v.drill:'',duos:int(v.duos),linked:int(v.linked),wallDuos:int(v.wallDuos),found:int(v.found),discovered:!!v.discovered,started:!!v.started,paid:['ticket','pass','voyage'].includes(v.paid)?v.paid:'',day:int(v.day),
    coins:int(v.coins),findCoins:Math.min(int(v.findCoins),int(v.coins)),boostCoins:Math.min(int(v.coins),int(v.boostCoins)),xp:int(v.xp),event:typeof v.event==='string'?v.event:'',
    task:typeof v.task==='string'&&v.task.length<=32?v.task:'',
    letter:Mail.LETTERS.some(x=>x.face===v.letter&&x.venue===o.active)?v.letter:'',
    breast:typeof v.breast==='boolean'?v.breast:!!set.breast};
  if(visit.drill){
    const p=obj(v.progress);
    visit.progress=visit.drill==='escort'?{partner:Math.min(25,num(p.partner)),together:Math.min(25,num(p.together))}:
      {pulls:int(p.pulls),grips:Math.min(int(p.grips),int(p.pulls)),flips:int(p.flips)};
  }
  const day=Number.isSafeInteger(o.day)&&Math.abs(o.day)<1e8?o.day:null;
  return {
    lesson:LESSONS.includes(o.lesson)?o.lesson:o.hand?'done':'tap',
    openedAt:num(o.openedAt),day,week:Number.isSafeInteger(o.week)?o.week:null,
    coins:int(o.coins),tickets:int(o.tickets),transactions:counters(o.transactions),
    active:findVenue(o.active)?o.active:'',passes,visit,competition:C.normalize(o.competition,day),house:H.normalize(o.house),letters:Mail.normalize(o.letters),
    // Lifetime distance where the bonus ends. Stops, venue changes and midnight keep the unused metres.
    boostTo:Math.min(num(o.boostTo),num(obj(obj(o.stats).all).meters)+BOOST.meters),
    // The day an ad's shop discount is good for, until it is spent.
    discount:Number.isSafeInteger(o.discount)&&Math.abs(o.discount)<1e8?o.discount:null,trial:item?{item:trial}:null,
    // '' until the player has picked a hand.
    hand:o.hand&&presets.hand(o.hand)===o.hand?o.hand:'',
    // '' until the player picks an avatar: 'host' is the account's own picture, anything else a preset id.
    avatar:o.avatar==='host'||faces.find(o.avatar)?o.avatar:'',
    settings:{quiet:!!set.quiet,music:set.music!==false,ambient:set.ambient!==false,calm:!!set.calm,zen:!!set.zen,breast:!!set.breast,analytics:set.analytics!==false,
      scale:validScale(set.scale)?set.scale:defaultScale,
      vibrate:set.vibrate!==false,quality:validQuality(set.quality)?set.quality:'auto',
      // Before the frame selector, an explicit eco choice also meant 30 fps.
      fps:validFps(set.fps)?set.fps:set.fps==null&&set.quality==='eco'?30:60},
    business:Business.normalize(o.business),voyages:Trips.normalize(o.voyages),stats:S.normalize(o.stats),level:L.normalize(o.level),achievements:A.normalize(o.achievements),
    season:Season.normalize(o.season),milestones:Milestones.normalize(o.milestones),nature:Nature.normalize(o.nature),log:Log.normalize(o.log),tasks:T.normalize(o.tasks),signin:G.normalize(o.signin),shop:P.normalize(o.shop),ads:D.normalize(o.ads,o),redeemed:Redeem.normalize(o.redeemed)
  };
}
// True for stat keys an achievement or task may reference.
function validKey(key){
  if(META_KEYS.includes(key))return true;
  const [scope,rest]=key.split(/\.(.*)/s);
  if(!S.SCOPES.includes(scope)||!rest)return false;
  const [name,v]=rest.split(':');
  return name in S.KEYS&&(v===undefined||!!findVenue(v));
}
const ROMAN=['Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ','Ⅵ','Ⅶ','Ⅷ','Ⅸ','Ⅹ','Ⅺ','Ⅻ','XIII','XIV','XV'];
function createClub(host={},preview=false){
  const now=()=>host.now?host.now():Date.now();
  const random=host.random||Math.random;
  let restored=false;
  const profile=createProfile(host,{preview,interval:SWIM_SAVE_INTERVAL,normalize:raw=>{
    const data=normalize(raw,host.defaultScale);
    restored=data.ads.freeEntry&&obj(raw.ads).freeEntry!==true;
    return data;
  }});
  const d=profile.data;
  const stats=S.createStats(d.stats),level=L.createLevel(d.level),shop=P.createShop(d.shop);
  const competition=C.createCompetition(d.competition),house=H.createHouse(d.house,read);
  const counter=Business.openCounter(d.business,read,Object.keys(d.house.served).length);
  const trips=Trips.createVoyages(d.voyages);
  const mail=Mail.mailbox(d.letters,H.GUESTS,read);
  const journal=Log.logbook(d.log,read);
  const wildlife=Nature.naturalist(d.nature);
  const signin=G.createSignin(d.signin),ads=D.createAds(d.ads);
  function read(key){
    switch(key){
      case 'level':return level.level();
      case 'meta.venues':return VENUES.filter(v=>stats.get('all','visits',v.id)>0).length;
      case 'meta.notes':return VENUES.filter(v=>stats.get('all','notes',v.id)>0).length;
      case 'shop.owned':return shop.owned();
      case 'shop.rare':return shop.rare();
      case 'shop.band':return shop.complete('band');
      case 'signin.total':return d.signin.total;
      case 'signin.best':return d.signin.best;
    }
    const dot=key.indexOf('.');
    if(dot<0)return 0;
    const scope=key.slice(0,dot),colon=key.indexOf(':',dot+1);
    return colon<0?stats.get(scope,key.slice(dot+1)):stats.get(scope,key.slice(dot+1,colon),key.slice(colon+1));
  }
  const islandPass=()=>d.signin.total>=2;
  const unlocked=id=>!!preview||level.unlocked(id)||id==='reef'&&islandPass();
  const shopOpen=()=>P.CATALOG.some(i=>shop.priceOf(i.id)!=null);
  const achievements=A.createAchievements(d.achievements,{read});
  const tasks=T.createTasks(d.tasks,{read,
    unlocked:()=>VENUES.filter(v=>unlocked(v.id)).map(v=>v.id),
    shopOpen,level:()=>level.level()});
  const notices=[];
  let serial=0,pending=false,boundary=-Infinity,settlement=null,race=null;
  const notify=(type,data)=>notices.push({id:++serial,type,...data});

  // Hold the current claim during video playback, including a video crossing midnight.
  function roll(t=now()){
    if(pending||t<boundary&&d.day!=null)return false;
    boundary=nextDay(t);
    const today=dayOf(t),week=weekOf(today);
    let changed=false;
    // Only forwards: a device clock set back keeps the day it had, with its ad counts, sign-in and tasks.
    // (Setting it forwards cannot be told from waiting without a server.)
    const keys=[];
    if(d.week==null||week>d.week){
      if(d.week!=null){
        for(const t of tasks.list().weekly)if(t.done&&!t.claimed){const c=tasks.claim('weekly',t.slot);if(c)applyReward(c.reward,1,1,keys);}
      }
      d.week=week;stats.resetWeek();tasks.rollWeek(week);competition.nextWeek();counter.nextWeek();changed=true;
    }
    if(d.day==null||today>d.day){
      if(d.day!=null){
        for(const t of tasks.list().daily)if(t.done&&!t.claimed){const c=tasks.claim('daily',t.slot);if(c)applyReward(c.reward,1,1,keys);}
        for(const ch of tasks.list().chests)if(ch.open&&!ch.claimed){const r=tasks.claimChest(ch.at);if(r)applyReward(r,1,1,keys);}
        const bi=counter.info(d.day);
        if(bi.ready){const r=counter.prize('opening',bi,d.day,true);if(r)applyReward(r,1,1,keys);}
        if(bi.target?.ready){const r=counter.prize('goal',{day:d.day,goal:bi.target.goal},d.day,true);if(r)applyReward(r,1,1,keys);}
      }
      journal.next(d.day,today);
      const oldCash=house.nextDay(today);
      if(d.day!=null&&oldCash>0)d.coins+=oldCash;
      counter.nextDay();trips.nextDay();
      d.day=today;d.milestones={};stats.resetDay();ads.rollDay();tasks.rollDay(today);competition.nextDay();
      // If a paused unstarted visit is waiting for a ticket refund and today's refill already covers it,
      // clear the reservation so leaving later does not duplicate the refilled ticket.
      if(d.active&&!d.visit.started&&d.visit.paid==='ticket'&&d.tickets<TICKET_CAP)d.visit.paid='';
      if(d.tickets<TICKET_CAP)d.tickets=TICKET_CAP;
      changed=true;
    }
    if(keys.length)settle(keys);
    if(changed)profile.touch();
    return changed;
  }
  // Re-check achievements and tasks against changed keys until nothing new happens.
  function settle(extra=[],checkTasks=false){
    let keys=[...stats.take(),...extra];
    if(!keys.length&&checkTasks){
      for(const t of tasks.refresh()){
        notify('task',{kind:t.kind,slot:t.slot,task:t.id});
        if(t.kind==='daily')stats.apply('task');
      }
      keys=stats.take();
    }
    while(keys.length){
      if(keys.some(k=>k.startsWith('all.visits')))keys.push('meta.venues');
      if(keys.some(k=>k.startsWith('all.notes')))keys.push('meta.notes');
      for(const r of achievements.refresh([...new Set(keys)]))notify('achievement',{achievement:r.id,from:r.from,to:r.to});
      for(const t of tasks.refresh()){
        notify('task',{kind:t.kind,slot:t.slot,task:t.id});
        if(t.kind==='daily')stats.apply('task');
      }
      keys=stats.take();
    }
  }
  function gainXp(n){
    const ups=level.add(n);
    for(const l of ups){
      notify('level',{level:l});
      for(const v of VENUES)if(v.unlockLevel===l&&!(v.id==='reef'&&islandPass()))notify('unlock',{venue:v.id});
    }
    return ups.length;
  }
  // Apply a reward without settling yet. Coins and tickets scale by `mult`, xp by `xpMult`; items never do.
  function applyReward(reward,mult,xpMult,extra){
    const r=reward||{},out={coins:Math.round((r.coins||0)*mult),xp:Math.round((r.xp||0)*xpMult),
      tickets:Math.round((r.tickets||0)*mult),items:[],refunds:[]};
    if(r.item&&P.ITEMS[r.item]){
      if(shop.grant(r.item)){
        if(d.trial?.item===r.item)clearTrial();
        out.items.push(r.item);notify('item',{item:r.item});
      }
      else{out.refunds.push(r.item);out.coins+=P.refund(P.ITEMS[r.item])*mult;}
    }
    d.coins+=out.coins;d.tickets+=out.tickets;
    if(out.items.length)extra.push('shop.owned','shop.rare','shop.band');
    if(out.xp&&gainXp(out.xp))extra.push('level');
    return out;
  }
  function grant(reward,mult=1,xpMult=mult,extra=[]){
    const keys=extra.slice();
    const out=applyReward(reward,mult,xpMult,keys);
    settle(keys);
    return out;
  }
  function grantAll(list,mult=1,xpMult=mult){
    const keys=[];
    const out=sum(list.map(r=>applyReward(r,mult,xpMult,keys)));
    settle(keys);
    return out;
  }
  const sum=list=>list.reduce((a,b)=>({coins:a.coins+b.coins,xp:a.xp+b.xp,tickets:a.tickets+b.tickets,
    items:a.items.concat(b.items),refunds:a.refunds.concat(b.refunds)}),{coins:0,xp:0,tickets:0,items:[],refunds:[]});
  // A completed video is applied once. Retries serialize the same state,
  // never replay reward(), the VIP threshold or the ad callback.
  let rewardPending=false,vipNotice=false;
  function saved(){
    rewardPending=false;
    if(vipNotice){vipNotice=false;notify('vip',{});}
    return true;
  }
  function save(){return profile.flush()&&saved();}
  async function retrySave(){
    return !profile.failed||save()||await profile.confirm()&&saved();
  }
  function countTransaction(key,amount=1){
    d.transactions[key]=(d.transactions[key]||0)+amount;
  }
  function clearTrial(){
    if(d.trial)countTransaction('trial:'+d.trial.item);
    d.trial=null;
  }
  // Reward as it would be paid now: unmodelled or owned items show as their coin refund.
  function payable(r){
    if(!r||!r.item)return r;
    const item=P.ITEMS[r.item];
    if(item&&!shop.owns(r.item))return r;
    const {item:id,...rest}=r;
    return {...rest,coins:(rest.coins||0)+(item?P.refund(item):0),refund:id};
  }

  // Entry and exit.
  function canEscort(){
    return !preview&&!d.active&&d.day===d.house.firstDay&&house.visitors(d.day).some(g=>g.face==='beam'&&g.ready);
  }
  function entryState(id,event='',letter='',drill=''){
    const v=findVenue(id);
    if(!v)return 'unknown';
    if(pending)return 'busy';
    if(d.active)return d.active===id?'active':'elsewhere';
    if(drill&&(!['dive','escort'].includes(drill)||id!=='sunset'||preview||event||letter))return 'unknown';
    if(drill==='escort')return canEscort()?'ok':'unknown';
    if(preview)return event||letter?'unknown':'ok';
    if(letter)return !event&&mail.accepts(letter,id,d.day)?'ok':'unknown';
    if(event)return course(event,d.day)?.venue===id?'ok':'unknown';
    if(d.passes[id]||trips.held(id))return 'ok';
    if(!unlocked(id))return 'locked';
    return ads.freeEntry||d.tickets>0?'ok':'tickets';
  }
  function entry(id,event='',letter='',drill=''){
    roll();
    return entryState(id,event,letter,drill);
  }
  function admit(id,event='',letter='',focus=null,drill=''){
    if(entry(id,event,letter,drill)!=='ok')return false;
    race=event?competition.start(event,d.day):null;
    const paid=preview||race||letter||drill==='escort'?'':trips.held(id)?'voyage':d.passes[id]?'pass':ads.freeEntry?'':'ticket';
    if(paid==='pass')delete d.passes[id];
    if(paid==='ticket')d.tickets--;
    d.active=id;settlement=null;
    // Suggestions made by a letter or task apply to this visit only.
    const skill=letter&&mail.letter(letter,d.day).stat;
    const task=focus?.venue===id&&!letter&&!event?focus.id:'';
    const breast=event||drill?false:task?(focus.breast??d.settings.breast):skill==='glides'||(skill!=='chain'&&skill!=='swift0'&&skill!=='sightings'&&d.settings.breast);
    d.visit={paid,event,drill,duos:0,linked:0,wallDuos:0,found:0,letter,task,breast,day:d.day,seen:[],discovered:false,started:false,coins:0,findCoins:0,boostCoins:0,xp:0};
    if(drill)d.visit.progress={};
    stats.resetSession();save();return true;
  }
  const boostLeft=()=>Math.max(0,Math.ceil(d.boostTo-stats.get('all','meters')-1e-7));
  function session(out){
    if(!d.active)return null;
    const dst=out||{};
    const ss=d.stats.session||{};
    dst.venue=d.active;
    dst.meters=ss.meters||0;dst.seconds=ss.seconds||0;dst.lengths=ss.lengths||0;dst.strokes=ss.strokes||0;
    dst.breaths=ss.breaths||0;dst.notes=ss.notes||0;dst.chain=ss.chain||0;dst.speed=ss.speed||0;dst.glides=ss.glides||0;
    Object.assign(dst,d.visit);
    dst.continuous=stats.continuous;
    dst.trial=d.trial&&d.trial.item;
    return dst;
  }
  // A valid free race can always get a player back into the water at zero tickets.
  const refillByRace=()=>!preview&&!ads.freeEntry&&!d.tickets;
  function leave(){
    if(!d.active||pending)return null;
    const s=session();
    if(!s.started){
      // Refund before midnight roll so tickets above TICKET_CAP are never dropped,
      // while tickets below TICKET_CAP still refill up to TICKET_CAP once.
      if(s.paid==='pass')d.passes[s.venue]=1;
      if(s.paid==='ticket')d.tickets++;
    }
    d.active='';
    roll();
    const event=competition.finish(race,s,d.day);
    const delivered=!!s.letter&&s.started&&mail.finish(s.letter,s.venue,d.day);
    stats.apply('leave');stats.resetSession();
    race=null;
    if(s.started)clearTrial();
    const prize=event?event.prize+event.milestone:0;
    d.coins+=prize;
    const voyage=s.paid==='voyage'&&s.started?trips.finish(s.venue,s.meters):null;
    if(voyage?.done)countTransaction('voyage:'+s.venue);
    settlement={...s,voyage,delivered,mode:s.event,event,coins:s.coins+prize,mileage:s.coins-s.findCoins,sponsor:0,interstitial:false};
    if(event?.valid){
      event.season=Season.finish(d.season,d.day,event.id);
      stats.apply('race',event,{venue:s.venue});settle([],true);
      if(refillByRace()){d.tickets++;settlement.ticket=true;}
      settlement.sponsor=Math.min(D.PLACEMENT.race_sponsor.reward.cap,40+event.tier*15+(event.record?15:0));
      if(offer('race_sponsor'))settlement.sponsor=0;
    }else{
      if(s.started)settle([],true);
      if(!s.event&&s.meters+1e-7>=D.PLACEMENT.swim_sponsor.reward.metres){
        const {min,cap}=D.PLACEMENT.swim_sponsor.reward;
        settlement.sponsor=Math.max(min,Math.min(cap,settlement.mileage));
        if(offer('swim_sponsor'))settlement.sponsor=0;
      }
    }
    settlement.interstitial=!s.drill&&!s.event&&!videoWait()&&!offer('leave_break');
    save();return {...settlement};
  }

  const trackCtx={venue:'',night:false};
  // A sample contains distance, time and speed for a single simulation step. One
  // calendar check, reward calculation and task pass regardless of frame rate.
  function track(type,data={}){
    if(pending||!PLAY.has(type)||!d.active||(data.venue&&data.venue!==d.active))return;
    const sample=type==='sample',distance=sample||type==='distance';
    if(!d.visit.started&&(type==='pause'||type==='speed'||(sample||type==='time')&&!data.moving&&!data.meters))return;
    const t=now();
    roll(t);
    trackCtx.venue=d.active;trackCtx.night=hourOf(t)<5;
    const ctx=trackCtx;
    if(!d.visit.started){
      if(d.visit.paid==='ticket')countTransaction('tickets');
      if(d.visit.paid==='pass')countTransaction('pass:'+d.active);
      stats.apply('enter',{},ctx);d.visit.started=true;
    }
    // A reload keeps this lap's discoveries. They reset at a real wall or lap boundary.
    if(type==='length'){d.visit.seen=[];d.visit.discovered=false;}
    if(type==='note')d.visit.discovered=true;
    if(type==='duo'){
      d.visit.duos++;
      if(data.wall)d.visit.wallDuos++;
      else if(data.linked)d.visit.linked++;
      profile.touch();return;
    }
    let added=false;
    if(type==='sighting'&&d.active==='reef'&&!race&&Array.isArray(data.seen)){
      d.visit.seen=data.seen.slice();
      for(const id of data.seen)if(wildlife.observe(id,d.day))added=true;
    }
    let up=false;
    if(distance&&data.meters>0&&Number.isFinite(data.meters)){
      const before=stats.get('all','meters');
      stats.apply('distance',data,ctx);
      const after=stats.get('all','meters');
      const extra=d.boostTo>before?(mileage(Math.min(d.boostTo,after))-mileage(before))*(BOOST.boost-1):0;
      const coins=mileage(after)-mileage(before)+extra;
      d.visit.boostCoins+=extra;
      const xp=Math.floor(after+1e-7)-Math.floor(before+1e-7);
      d.coins+=coins;d.visit.coins+=coins;d.visit.xp+=xp;
      up=xp&&gainXp(xp);
    }
    if(sample){
      // Save only progress, never touch IDs, pending gestures or transient animation state.
      const drill=data.drill,p=d.visit.progress;
      if(p&&drill?.kind===d.visit.drill){
        if(drill.kind==='escort'){p.together=drill.together;p.partner=drill.partner;}
        else{p.pulls=drill.pulls;p.grips=drill.grips;p.flips=drill.flips;}
      }
      stats.apply('time',data,ctx);
      if(data.mps!=null)stats.apply('speed',data,ctx);
    }else if(!distance)stats.apply(type,data,ctx);
    if(stats.changed||up)settle(up?['level']:[]);
    if(type==='length'||type==='note'||type==='pause'||added||up)save();
    else profile.touch();
    if(added)return wildlife.book().count;
  }

  // Claims. Internal helpers apply rewards without saving so ad flows and batches save once.
  function takeAchievement(id,mult=1){
    const c=achievements.claim(id);
    if(!c)return null;
    // The ad doubles the coins; the experience is earned once.
    const reward=grantAll(c.rewards,mult,1);
    return {id,from:c.from,to:c.to,reward};
  }
  function claimAchievement(id,mult=1){
    if(!atDesk())return null;
    const out=takeAchievement(id,mult);
    if(out)save();return out;
  }
  function takeAchievements(mult=1){
    return achievements.ids().map(id=>takeAchievement(id,mult)).filter(Boolean);
  }
  function claimAchievements(mult=1){
    if(!atDesk())return [];
    const out=takeAchievements(mult);
    if(out.length)save();return out;
  }
  // `mult` is the ad's: coins and tickets, never experience.
  function takeTask(kind,slot,mult=1){
    const c=tasks.claim(kind,slot);
    if(!c)return null;
    for(const at of c.chests)notify('chest',{at});
    const reward=grant(c.reward,mult,1);
    if(c.activity)reward.activity=c.activity;
    return reward;
  }
  function claimTask(kind,slot,mult=1){
    if(!atDesk())return null;
    const reward=takeTask(kind,slot,mult);
    if(reward)save();return reward;
  }
  function takeChest(at,mult=1){
    const r=tasks.claimChest(at);
    if(!r)return null;
    return grant(r,mult,1);
  }
  function claimChest(at,mult=1){
    if(!atDesk())return null;
    const reward=takeChest(at,mult);
    if(reward)save();return reward;
  }
  function setGoal(target){
    if(!atDesk()||!journal.set(target))return false;
    save();return true;
  }
  function takeGoal(day,target,mult){
    const value=journal.take(day,target,d.day);
    return value?grant({coins:value},mult):null;
  }
  function claimGoal(day,target){
    if(!atDesk())return null;
    const reward=takeGoal(day,target,1);
    if(reward)save();
    return reward;
  }
  function claimLevel(){
    if(!atDesk())return [];
    const keys=[];
    const list=level.claim().map(c=>({level:c.level,reward:applyReward(c.reward,1,1,keys)}));
    if(list.length){settle(keys);save();}
    return list;
  }
  function takeSignIn(mult=1){
    const c=signin.sign(d.day);
    if(!c)return null;
    const island=d.signin.total===2&&!level.unlocked('reef');
    const reward=grant(c.reward,mult,1,['signin.total','signin.best']);
    // Keep only the extra coins / tickets for a later opt-in. Never repeat XP, items or a stamp.
    d.signin.bonus=mult===1?{coins:reward.coins,tickets:reward.tickets}:null;
    return {day:c.day,reward,island};
  }
  function signIn(mult=1){
    if(!atDesk())return null;
    const out=takeSignIn(mult);
    if(out)save();
    return out;
  }
  function redeem(code){
    if(preview||pending)return {ok:false,reason:'unavailable'};
    roll();
    const parsed=Redeem.decode(code);
    if(!parsed)return {ok:false,reason:'invalid'};
    const key=String(parsed.batch);
    if(d.redeemed[key])return {ok:false,reason:'used',batch:parsed.batch};
    d.redeemed[key]=1;
    const out=grant(parsed.reward);
    save();
    return {ok:true,batch:parsed.batch,reward:out};
  }

  // The clubhouse's orders, upgrades and album are available out of the water.
  const atDesk=()=>{roll();return !preview&&!d.active&&!pending;};
  function booking(arg,sponsored){
    const order=counter.seat(arg,d.day);
    if(!order)return null;
    const bonus=sponsored?order.bonus:0;
    d.coins+=order.coins+bonus;
    return {coins:order.coins+bonus,bonus,likes:order.likes,size:order.size};
  }
  function receive(arg){
    if(!atDesk())return null;
    const sale=booking(arg,false);
    if(sale)save();
    return sale;
  }
  function payCounter(kind,arg,sponsored){
    const r=counter.prize(kind,arg,d.day,true);
    return r?grant({coins:r.coins+(sponsored?r.bonus:0),item:r.item}):null;
  }
  function claimBusiness(kind,arg){
    if(!atDesk())return null;
    const r=payCounter(kind,arg,false);
    if(r)save();
    return r;
  }
  function business(){
    roll();
    const b=counter.info(d.day);
    const prize=counter.prize('opening',b,d.day);
    return {...b,opening:prize&&payable(prize),voyage:trips.ready(d.day,b.served)};
  }
  function noticeBusiness(quiet){
    if(!atDesk())return;
    counter.seen();
    if(typeof quiet==='boolean')counter.mute(quiet);
    save();
  }
  function embark(arg){
    if(!atDesk())return null;
    const result=trips.book(arg,d.day,d.business.served,false);
    if(result)save();
    return result;
  }
  function serve(face){
    if(!atDesk())return null;
    const guest=house.serve(d.day,face);
    if(!guest)return null;
    guest.writing=mail.send(face,d.day);
    counter.sale(guest.coins,1);
    d.coins+=guest.coins;save();return guest;
  }
  function openLetter(face){
    if(!atDesk()||!mail.open(face,d.day))return false;
    save();return true;
  }
  function claimLetter(face){
    if(!atDesk())return null;
    const coins=mail.claim(face,d.day);
    if(!coins)return null;
    d.coins+=coins;save();return {coins};
  }
  function order(face){
    if(!atDesk())return null;
    const drink=house.order(d.day,face);
    if(!drink)return null;
    const guest=H.GUESTS.find(g=>g.face===face);
    const extra=offer('group_order',{face,day:d.day})?0:house.extra(face,CUPS);
    return {...drink,guest:guest.name,extra,cups:CUPS};
  }
  function pour(face,day,portion){
    if(!atDesk()||d.day!==day)return null;
    const receipt=house.finishDrink(day,face,portion);
    if(!receipt)return null;
    counter.sale(receipt.coins,receipt.perfect?2:1);
    d.coins+=receipt.coins;save();return receipt;
  }
  function upgrade(id,price){
    if(!atDesk()||!house.upgrade(id,d.coins,price))return false;
    if(id==='tank')trips.setGold(false);
    countTransaction('coins',price);d.coins-=price;save();return true;
  }
  function albumStamp(id){
    if(!atDesk())return null;
    const stamped=house.collect(id,d.day);
    if(!stamped)return null;
    d.coins+=stamped.coins;save();return stamped;
  }
  function decorate(kind,value){
    if(!atDesk())return false;
    if(kind==='fish'&&value===Trips.GOLD){
      if(!trips.setGold(true))return false;
    }else{
      if(!house.select(kind,value))return false;
      if(kind==='fish')trips.setGold(false);
    }
    save();return true;
  }
  function withdraw(){
    if(!atDesk()||!d.house.cash)return null;
    const r=grant({coins:house.withdraw()});save();return r;
  }

  // Shop.
  // The price today: an ad's discount takes a fifth off the next thing bought that day.
  const onSale=()=>d.discount!=null&&d.discount===d.day;
  function priceOf(id){
    const price=shop.priceOf(id);
    return price!=null&&onSale()?D.salePrice(price):price;
  }
  function wish(){
    if(!d.shop.wish)return null;
    roll();
    const {id,name,slot}=P.ITEMS[d.shop.wish],price=priceOf(id);
    return {id,name,slot,price,need:Math.max(0,price-d.coins)};
  }
  function setWish(id){
    if(!atDesk()||typeof id!=='string'||id===d.shop.wish||id!==''&&priceOf(id)==null)return false;
    d.shop.wish=id;save();return true;
  }
  function buy(id,quotedPrice){
    if(!atDesk())return false;
    const price=priceOf(id);
    if(price==null||price>d.coins||quotedPrice!=null&&quotedPrice!==price)return false;
    if(d.trial?.item===id)clearTrial();
    if(onSale())countTransaction('discount');
    countTransaction('coins',price);d.coins-=price;shop.grant(id);d.discount=null;
    stats.apply('buy');settle(['shop.owned','shop.rare','shop.band']);save();return true;
  }
  function equip(id){
    roll();
    if(preview||pending)return false;
    const item=P.ITEMS[id];
    if(!item||!shop.owns(id))return false;
    const cleared=P.ITEMS[d.trial?.item]?.slot===item.slot;
    if(cleared)clearTrial();
    if(d.shop.equipped[item.slot]===id){if(cleared)save();return true;}
    if(!shop.equip(id))return false;
    stats.apply('equip');settle();save();return true;
  }
  // Takes off what an optional slot wears: unequip('nail') goes back to bare nails.
  function unequip(slot){
    roll();
    if(preview||pending)return false;
    const trying=P.ITEMS[d.trial?.item]?.slot===slot;
    const removed=shop.unequip(slot);
    if(!removed&&!trying)return false;
    if(removed){stats.apply('equip');settle();}
    if(trying)clearTrial();
    save();return true;
  }
  // Swimmer. The hand stays '' until the first pick; render shows the male hand until then.
  // Only that first pick dresses the hand: picking the female hand with bare nails puts on
  // the free nude lacquer. Later changes of hand leave the nail slot alone.
  function setHand(id){
    if(pending||!id||presets.hand(id)!==id)return false;
    if(d.hand===id)return true;
    if(!d.hand&&FIRST_NAIL[id]&&!d.shop.equipped.nail)shop.equip(FIRST_NAIL[id]);
    d.hand=id;save();return true;
  }

  // Avatar: 'host' (the account picture, which only the interface can tell exists) or a preset
  // the player's level has reached.
  function setAvatar(id){
    if(preview||pending)return false;
    const a=faces.find(id);
    if(id!=='host'&&(!a||a.level>level.level()))return false;
    if(d.avatar!==id){d.avatar=id;save();}
    return true;
  }

  // Never use a client-supplied price or bonus. An offer is tied to the exact
  // outstanding cost and the day shown, so a stale button cannot spend a view.
  function funding(id,item){
    const p=D.PLACEMENT[id],w=id==='wish_fund';
    if(typeof item!=='string'||!item||!w&&id!=='build_fund'&&id!=='shop_gap')return 0;
    const cost=id==='build_fund'?house.facilities().find(f=>f.id===item)?.cost:priceOf(item);
    const gap=cost-d.coins;
    if(!(gap>0))return 0;
    if(w&&wholeMetres()<(p.daily-ads.left(id)+1)*p.reward.metres)return 0;
    return Math.min(gap,p.reward.cap);
  }
  const wholeMetres=()=>Math.floor(read('day.meters')+1e-7);
  function fund(id,item){
    roll();
    const amount=funding(id,item);
    if(!amount)return null;
    const arg={day:d.day,item,amount,left:ads.left(id)};
    return offer(id,arg)?null:arg;
  }

  function milestones(){
    roll();
    const metres=wholeMetres();
    return {day:d.day,metres,stops:Milestones.progress(d.milestones,metres)};
  }
  function milestoneValue({day,target},sponsored){
    if(day!==d.day)return 0;
    return Milestones.amount(d.milestones,wholeMetres(),target,sponsored);
  }
  function takeMilestone(arg,sponsored){
    const coins=milestoneValue(arg,sponsored);
    if(!coins)return null;
    d.milestones[arg.target]=sponsored?2:1;
    if(d.active)addVisitBonus(coins);
    return grant({coins});
  }
  function claimMilestone(arg){
    if(!atDesk())return null;
    const r=takeMilestone(arg,false);
    if(r)save();
    return r;
  }
  function claimSeason(){
    if(!atDesk()||!d.season.due)return null;
    const coins=d.season.due;
    d.season.due=0;
    const r=grant({coins});
    save();return r;
  }
  function addVisitBonus(coins){
    d.visit.coins+=coins;
    d.visit.findCoins+=coins;
  }
  // Distance windows follow the visit across pauses and reloads. Each can pay only once.
  function findAt(){
    if(!d.active||d.visit.event)return 0;
    const {first,interval,span}=D.PLACEMENT.swim_find.reward;
    const delta=stats.get('session','meters')+1e-7-first;
    return delta>=0&&delta%interval<span?1+Math.floor(delta/interval):0;
  }
  // A missed milestone remains on pause and on shore.
  function waterReward(paused=false){
    if(!d.active||preview||d.visit.event)return null;
    roll();
    const distance=wholeMetres();
    for(const m of Milestones.STOPS){
      if(distance<m.metres)break;
      if(d.milestones[m.metres]===2||!paused&&distance>=m.metres+15)continue;
      const arg={day:d.day,target:m.metres};
      if(!offer('swim_day',arg))return {id:'swim_day',arg,token:d.day+':'+m.metres,
        label:m.metres+' 米达成',includesBase:!d.milestones[m.metres],coins:milestoneValue(arg,true)};
    }
    if(!offer('swim_find'))return {id:'swim_find',arg:{},token:'find:'+findAt(),
      label:'水中惊喜',coins:D.PLACEMENT.swim_find.reward.coins};
    return null;
  }
  // Ads. Returns null when the placement can run now, otherwise the reason.
  function offer(id,arg={}){
    roll();
    if(preview)return 'preview';
    if(!D.PLACEMENT[id])return 'unknown';
    if(rewardPending&&profile.failed)return 'storage';
    if(!host.showAd||(host.adReady&&!host.adReady(D.PLACEMENT[id].type)))return 'unavailable';
    if(pending)return 'busy';
    if(id==='swim_find'){
      if(findAt()<=d.visit.found)return 'none';
    }else if(d.active&&(d.visit.event||!['swim_day','swim_boost'].includes(id)))return 'active';
    const why=ads.check(id,now());
    if(why)return why;
    // Allow a first 25 m booking, even on a single short swim. These
    // placements only exist after actual activity, never on a fresh account.
    if(id==='booking_sponsor')return counter.order(arg,d.day)?null:'invalid';
    if(id==='opening_gift'||id==='service_goal')return counter.prize(D.PLACEMENT[id].reward.prize,arg,d.day)?null:'invalid';
    if(id==='voyage')return wholeMetres()>=Business.METRES&&trips.mayBook(arg,d.day,d.business.served,true)?null:'invalid';
    if(id==='leave_break'&&stats.get('all','visits')<=EARLY_VISITS)return 'early';
    switch(id){
      case 'shop_gap':
      case 'build_fund':
      case 'wish_fund':return arg.day===d.day&&arg.left===ads.left(id)&&arg.amount>0&&funding(id,arg.item)===arg.amount?null:'invalid';
      case 'swim_day':return milestoneValue(arg,true)?null:'invalid';
      case 'swim_boost':return boostLeft()?'held':null;
      case 'shop_discount':return onSale()?'held':shopOpen()?null:'invalid';
      case 'task_double':{
        const t=tasks.list();
        const min=D.PLACEMENT.task_double.reward.min;
        if(arg.at!=null){const c=t.chests.find(c=>c.at===arg.at);return !(c&&c.open&&!c.claimed)?'invalid':(c.reward.coins||0)>=min?null:'small';}
        const x=(t[arg.kind]||[])[arg.slot];
        return !(x&&x.done&&!x.claimed)?'invalid':(x.reward.coins||0)>=min?null:'small';
      }
      case 'tickets':return ads.freeEntry?'vip':d.tickets>TICKET_CAP?'full':null;
      case 'house_double':return d.house.cash?null:'none';
      case 'group_order':return arg.day===d.day&&house.extra(arg.face,CUPS)?null:'invalid';
      case 'distance_double':return journal.available(arg.day,arg.goal,d.day)?null:'invalid';
      case 'letter_double':return mail.letter(arg.face,d.day)?.due?null:'invalid';
      case 'race_sponsor':return settlement?.event&&settlement.sponsor?null:'none';
      case 'swim_sponsor':return settlement?.sponsor&&!settlement.event?null:'none';
      case 'signin_double':return signin.can(d.day)||d.signin.last===d.day&&d.signin.bonus?null:'signed';
      case 'task_swap':return tasks.canSwap(arg.slot,d.day)?null:'invalid';
      case 'venue_trial':return findVenue(arg.venue)&&!unlocked(arg.venue)&&!d.passes[arg.venue]&&!trips.held(arg.venue)?null:'invalid';
      case 'try_on':{
        if(d.trial)return 'held';
        const item=P.ITEMS[arg.item];
        return item&&!shop.owns(arg.item)?null:'invalid';
      }
      // One achievement, or with `all` everything waiting; an ad is not offered for small change.
      case 'achievement_double':{
        const list=achievements.pendingRewards(arg);
        if(!list.length)return 'invalid';
        return list.reduce((n,r)=>n+(payable(r).coins||0),0)>=D.PLACEMENT.achievement_double.reward.min?null:'small';
      }
      case 'leave_break':
        return settlement&&settlement.seconds>=D.BREAK_AFTER?null:'short';
    }
    return null;
  }
  function reward(id,arg,endDay){
    switch(id){
      case 'voyage':return trips.book(arg,d.day,d.business.served,true);
      case 'booking_sponsor':return booking(arg,true);
      case 'opening_gift':
      case 'service_goal':return payCounter(D.PLACEMENT[id].reward.prize,arg,true);
      case 'shop_gap':
      case 'build_fund':
      case 'wish_fund':return grant({coins:arg.amount});
      case 'tickets':return grant(D.PLACEMENT.tickets.reward);
      case 'swim_day':return takeMilestone(arg,true);
      case 'swim_find':{
        d.visit.found=findAt();
        const {coins}=D.PLACEMENT.swim_find.reward;
        addVisitBonus(coins);
        return grant({coins});
      }
      case 'house_double':return grant({coins:house.withdraw()},2);
      case 'distance_double':return takeGoal(arg.day,arg.goal,2);
      case 'letter_double':return grant({coins:mail.claim(arg.face,d.day)},2);
      case 'group_order':return grant({coins:house.extra(arg.face,CUPS,true)});
      case 'swim_sponsor':
      case 'race_sponsor':{const coins=settlement.sponsor;settlement.sponsor=0;return grant({coins});}
      case 'signin_double':{
        if(signin.can(d.day))return takeSignIn(2);
        const bonus=d.signin.bonus;d.signin.bonus=null;
        return {day:d.signin.step+1,extra:true,reward:grant(bonus)};
      }
      case 'task_swap':return {swapped:tasks.swap(arg.slot,d.day)};
      case 'free_chest':{const [lo,hi]=D.PLACEMENT.free_chest.reward.coins;return grant({coins:lo+Math.floor(random()*(hi-lo+1))});}
      case 'venue_trial':d.passes[arg.venue]=1;return {pass:arg.venue};
      case 'try_on':d.trial={item:arg.item};return {trial:arg.item};
      case 'achievement_double':return arg.all?takeAchievements(2):takeAchievement(arg.id,2);
      case 'swim_boost':d.boostTo=stats.get('all','meters')+BOOST.meters;return {...BOOST};
      case 'shop_discount':d.discount=Math.max(d.day,endDay);return {discount:D.PLACEMENT.shop_discount.reward.discount};
      case 'task_double':return arg.at!=null?takeChest(arg.at,2):takeTask(arg.kind,arg.slot,2);
    }
    return null;
  }
  // On TapTap the first minute delays forced interstitials; voluntary rewarded videos stay open.
  let startedAt=Infinity;
  function videoWait(){
    const delay=host.firstVideoDelay;
    if(!d.openedAt||!delay)return 0;
    const t=now();
    // After a clock correction count from now, so the countdown keeps moving.
    // openedAt itself never changes: it tells one game from another.
    startedAt=Math.min(startedAt,d.openedAt,t);
    return Math.max(0,Math.ceil((startedAt+delay-t)/1000));
  }
  // Plays an ad through host.showAd. Only an explicit `true` completion pays.
  async function watch(id,arg={}){
    arg={...arg};
    const why=offer(id,arg);
    if(why)return {ok:false,reason:why,reward:null};
    const type=D.PLACEMENT[id].type;
    if(type==='interstitial'&&videoWait())return {ok:false,reason:'opening',reward:null};
    pending=true;
    let rolled=false;
    try{
      if(await host.showAd(id,type)!==true)return {ok:false,reason:host.adFailure?.()||'incomplete',reward:null};
      const end=now(),endDay=dayOf(end),beforeTickets=d.tickets;
      const out=reward(id,arg,endDay);
      if(type==='rewarded')countTransaction('ad:'+id);
      if(ads.record(id,end)){grant({coins:200,tickets:3});vipNotice=true;}
      const gainedTickets=Math.max(0,d.tickets-beforeTickets);
      pending=false;
      if(roll(end)){
        rolled=true;
        if(gainedTickets&&beforeTickets<TICKET_CAP)d.tickets=TICKET_CAP+gainedTickets;
      }
      if(!save()&&type==='rewarded'){
        rewardPending=true;pending=true;
        if(!await profile.confirm())return {ok:false,reason:'storage',reward:out};
        saved();
      }
      return {ok:true,reason:null,reward:out};
    }catch(_){return {ok:false,reason:'error',reward:null};}
    finally{
      pending=false;
      if(!rolled&&roll())save();
    }
  }

  // Plain-data views for interfaces.
  function venues(){
    roll();
    return GALLERY.map(v=>({id:v.id,name:v.name,en:v.en,length:v.length,loop:v.loop,hint:v.hint,note:v.note,
      unlockLevel:v.unlockLevel,signedOpen:v.id==='reef'&&islandPass(),unlocked:unlocked(v.id),voyage:trips.held(v.id),
      pass:!!d.passes[v.id]||trips.held(v.id),entry:entryState(v.id),
      visits:stats.get('all','visits',v.id),meters:stats.get('all','meters',v.id),
      notes:stats.get('all','notes',v.id),fastest:stats.get('all','fastest',v.id)??null}));
  }
  function badges(){
    roll();
    const b={achievements:achievements.ids().length,tasks:tasks.claimable(),chests:tasks.openChests(),
      signin:signin.can(d.day)?1:0,level:level.claimable()};
    b.total=b.achievements+b.tasks+b.chests+b.signin+b.level;
    return b;
  }
  function describe(n){
    switch(n.type){
      case 'achievement':{
        const a=A.BY_ID[n.achievement];
        return '成就  ·  '+a.name+' '+ROMAN[n.to-1]+(n.to-n.from>1?'（连升 '+(n.to-n.from)+' 档）':'');
      }
      case 'level':return '泳社等级提升至  '+n.level+'  级';
      case 'unlock':return '新场馆开放  ·  '+findVenue(n.venue).name;
      case 'task':return (n.kind==='daily'?'每日':'每周')+'任务完成  ·  可领取';
      case 'chest':return '活跃度 '+n.at+'  ·  宝箱可开启';
      case 'vip':return '泳社之友达成  ·  赠 200 金币与 3 泳券';
      case 'free':return '永久免券已恢复，感谢一直支持';
      case 'item':return (P.ITEMS[n.item].slot==='nail'?'获得美甲  ·  ':'获得腕饰  ·  ')+P.ITEMS[n.item].name;
    }
    return '';
  }
  const firstOpen=d.house.firstDay==null;
  roll();
  if(!d.tasks.daily.length){tasks.rollDay(d.day);profile.touch();}
  if(!d.tasks.weekly.length){tasks.rollWeek(d.week);profile.touch();}
  settle(META_KEYS);notices.length=0;
  if(restored){notify('free',{});profile.touch();}
  // A save from before opening days were kept already has its identity.
  if(firstOpen){d.house.firstDay=d.day;if(!d.hand)d.openedAt=host.openedAt||now();save();}
  // A ranked run cannot continue from a partial physics snapshot. Bank the real
  // metres but never manufacture a result. Ordinary swims resume at their position.
  if(d.active&&d.visit.event)leave();
  if(!preview&&profile.dirty)save();
  // Read-only view kept for rendering, try-on included: the platform passes `hand` and `nail` (ids in src/hands.js)
  // to render.setHand / setNail, and `band` / `watch` (model ids, '' for none) to render.setWear.
  const look=slot=>{const i=shop.worn(slot,d.trial&&d.trial.item);return i&&i.look||{};};
  const ledger={
    get band(){return look('band').model||'';},
    get watch(){return look('watch').model||'';},
    get hand(){return d.hand||'male';},
    get nail(){return look('nail').nail||'none';},
    get calm(){return d.settings.calm;},
    get breast(){return d.active?d.visit.breast:d.settings.breast;},
    get quality(){return d.settings.quality;},
    get scale(){return d.settings.scale;},
    get fps(){return d.settings.fps;},
    get zen(){return d.settings.zen;},
    get quiet(){return d.settings.quiet;},
    get fish(){
      if(preview||race)return 0;
      if(d.active&&d.visit.paid==='voyage')return trips.fish(d.active);
      return trips.gold?Trips.GOLD:d.house.fish;
    },
    get night(){return !preview&&!race&&d.house.night;},
    get tide(){return !preview&&!race&&d.nature.tide;}
  };
  const club={preview,notices,ledger,
    // Commands.
    canEscort,admit,leave,track,entry,claimAchievement,claimAchievements,claimTask,claimChest,claimLevel,signIn,redeem,
    serve,order,pour,upgrade,albumStamp,decorate,withdraw,
    business,receive,claimBusiness,noticeBusiness,fund,embark,
    voyages:()=>{roll();return trips.view(d.day,d.business.served);},
    voyageGoal:()=>d.active&&d.visit.paid==='voyage'?trips.goal(d.active,stats.get('session','meters')):null,
    announceBusiness:()=>atDesk()&&!d.settings.quiet&&counter.announce,
    clubhouse:()=>{
      roll();const h=house.info(d.day);
      if(trips.gold)h.fish=Trips.GOLD;
      h.golden=trips.unlocked;
      return h;
    },
    album:()=>house.album(),
    houseReady:()=>{roll();return house.ready(d.day)||!!mail.list(d.day).alert||wildlife.hasNews();},
    nature:wildlife.book,
    readSpecies(id){
      if(preview||pending||!wildlife.read(id))return false;
      save();return true;
    },
    setTide(on){
      if(preview||pending||race||!wildlife.setTide(on))return false;
      save();return true;
    },
    mailbox:()=>{roll();return mail.list(d.day);},openLetter,claimLetter,
    invitation:()=>d.active&&d.visit.letter?mail.letter(d.visit.letter,d.day):null,
    wish,setWish,buy,equip,unequip,setHand,setAvatar,watch,offer,describe,flush:save,retrySave,get saveFailed(){return profile.failed;},
    swapTask:slot=>watch('task_swap',{slot}),
    dismiss(){if(settlement&&!pending)settlement.sponsor=0;},
    competition:()=>{roll();return competition.view(d.day);},
    season:()=>{roll();return Season.view(d.season,d.day);},
    programme:quarter=>{roll();return Season.programme(d.season,d.day,quarter);},
    claimSeason,
    standings:()=>{roll();const r=d.competition.records;return {
      daily:r.daily.score,sprint:r.sprint.score,lake:r.lake.score,week:Math.floor(stats.get('week','meters')+1e-7),chain:stats.get('all','chain'),
      turnover:counter.sales,praise:counter.likes};},
    get race(){return race;},
    archive(){
      if(!d.hand||preview||d.active||pending)return null;
      roll();
      const info={level:level.level(),metres:Math.floor(read('all.meters')),coins:d.coins};
      return {data:JSON.parse(JSON.stringify(d)),info};
    },
    get lesson(){return preview?'done':d.lesson;},
    setLesson(step){
      if(preview||pending||step===d.lesson||!LESSONS.includes(step))return;
      d.lesson=step;save();
    },
    setSetting(key,value){
      if(pending)return;
      if(key==='quality'){if(!validQuality(value))return;}
      else if(key==='scale'){if(!validScale(value))return;}
      else if(key==='fps'){if(!validFps(value))return;}
      else if(typeof d.settings[key]==='boolean')value=!!value;
      else return;
      if(key==='breast'&&d.active){
        d.visit.breast=value;
        if(d.visit.letter||d.visit.task){save();return;}
      }
      if(d.settings[key]!==value){d.settings[key]=value;save();}
    },
    // Views.
    wallet:()=>(roll(),{coins:d.coins,tickets:d.tickets,ticketCap:TICKET_CAP,vip:ads.vip,freeEntry:ads.freeEntry,vipAds:Math.min(D.VIP_ADS,ads.rewarded),
      vipNeed:D.VIP_ADS,level:level.level()}),
    venues,session,badges,videoWait,milestones,claimMilestone,waterReward,
    // `reward` is the next tier's; `due` is what a claim pays now, every reached tier added up.
    achievements:()=>achievements.list().map(({pending,...a})=>({...a,reward:payable(a.reward),due:pending.map(payable).reduce((n,r)=>
      ({coins:n.coins+(r.coins||0),xp:n.xp+(r.xp||0),items:r.item?n.items.concat(r.item):n.items}),{coins:0,xp:0,items:[]})})),
    tasks:()=>{
      roll();const t=tasks.list();
      return {...t,chests:t.chests.map(c=>({...c,reward:payable(c.reward)})),swapLeft:ads.left('task_swap')};
    },
    logbook:()=>{roll();return journal.view(d.day);},setGoal,claimGoal,
    signin:()=>{
      roll();const g=signin.status(d.day);
      g.previewIsland=!unlocked('reef');
      if(g.signed&&d.signin.bonus)g.bonus={...d.signin.bonus};
      // Keep first-cycle gifts visible on their claimed days. Duplicates pay coins on subsequent cycles.
      for(const x of g.days)if(!x.claimed||g.total>7)x.reward=payable(x.reward);
      return g;
    },
    shop:()=>(roll(),{coins:d.coins,slots:P.SLOTS.map(s=>({...s,equipped:d.shop.equipped[s.id]||null})),items:shop.list(d.trial&&d.trial.item).map(i=>{
      // `was` is the list price while an ad's discount is on.
      const price=i.onSale&&!i.owned&&onSale()?priceOf(i.id):i.price;
      return price!==i.price?{...i,price,was:i.price}:i;
    })}),
    hands:()=>Object.entries(presets.HANDS).map(([id,h])=>({id,name:h.name,selected:d.hand===id})),
    avatars:()=>faces.AVATARS.map(a=>({id:a.id,level:a.level,locked:a.level>level.level()})),
    level:()=>{const l=level.info();if(islandPass())l.unlocks.find(v=>v.venue==='reef').unlocked=true;if(l.next)l.next.reward=payable(l.next.reward);return l;},
    // The lobby countdown only needs one placement. Keep its day, target and cooldown in sync.
    adStatus:(id,arg)=>({reason:offer(id,arg),left:ads.left(id),wait:ads.wait(id,now()),daily:D.PLACEMENT[id]?.daily||0}),
    totals:()=>({meters:stats.get('all','meters'),seconds:stats.get('all','seconds'),lengths:stats.get('all','lengths'),
      strokes:stats.get('all','strokes'),breaths:stats.get('all','breaths')}),
    read:key=>(roll(),read(key)),
    get settlement(){return settlement&&{...settlement};},
    get settings(){return {...d.settings};},
    get active(){return d.active;},
    // '' while the player has not picked a hand yet: the interface then opens the swimmer screen.
    get hand(){return d.hand;},
    // '' (not picked: the account picture if there is one, else the preset that goes with the hand) | 'host' | preset id.
    get avatar(){return d.avatar;},
    get coins(){return d.coins;},
    get tickets(){roll();return d.tickets;},
    get raceTicket(){roll();return refillByRace();},
    get boostLeft(){return boostLeft();},
    get vip(){return ads.vip;},
    get freeEntry(){return ads.freeEntry;},
    get busy(){return pending;},
    get continuous(){return stats.continuous;},
    get dayIndex(){roll();return Math.max(0,d.day-d.house.firstDay);},
    get today(){roll();return d.day;}
  };
  return club;
}
module.exports={createClub,validKey,TICKET_CAP,COIN_METERS,FIRST_NAIL,ROMAN,normalize};
