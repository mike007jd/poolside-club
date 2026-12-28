'use strict';
const {GIFTS}=require('../meta/business.js');
const {ITEMS}=require('../meta/shop.js');
const {weekOf}=require('../meta/calendar.js');
const M=require('./model.js');
// A rotating display, not a discount. A pinned wish stays in its slot even
// when the day rolls over. Don't recommend a purchase that's about to be gifted.
function showcase(club){
  const {items,slots}=club.shop();
  return slots.map(({id},i)=>{
    const options=items.filter(x=>x.slot===id&&x.onSale&&!x.owned);
    const display=options.filter(x=>!GIFTS.includes(x.id)&&x.price>=800);
    const pick=options.find(x=>x.wished)||(display.length&&display[(club.today+i)%display.length])||options.find(x=>!GIFTS.includes(x.id));
    return pick&&{...M.gear(pick),price:pick.price,cover:M.checkout(club,pick)?.label,wished:!!pick.wished,trying:!!pick.trial,trial:!club.offer('try_on',{item:pick.id})};
  }).filter(Boolean);
}
function operations({club,open,close,top,ad,say,buzz,chime,record,ranking,submit,scenic,race,award,now}){
  const gifts=GIFTS.map(id=>M.gear(ITEMS[id]));
  let pursuit=null;
  function current(b){
    if(pursuit&&(pursuit.board==='praise'?weekOf(pursuit.day)!==weekOf(b.day):pursuit.day!==b.day))pursuit=null;
    return pursuit;
  }
  function link(){
    const b=club.business(),g=gifts[b.stamps],target=current(b);
    if(target&&b.available)return {title:'追第 '+target.rank+' 名',note:'待接待 '+b.available+' 位'};
    if(b.ready||b.target?.ready)return {title:'领取营业礼',note:b.opening?.item?g.name:'接待奖励已达成'};
    if(!b.available)return null;
    const title='接待 '+b.available+' 位客人';
    if(M.learningBusiness(club,b))return {title,first:true,note:'每游 '+b.unit+' 米，新增 1 位客人'};
    return {title,note:g&&!b.gift?'开张领'+g.name:'去营业台'};
  }
  function giftHint(item){
    const index=GIFTS.indexOf(item);
    if(index<0)return '';
    const b=club.business();
    if(index<b.stamps)return '';
    return index===b.stamps&&b.ready?'营业台已有同款可领':'开业礼第 '+(index+1)+' 天也可领取';
  }
  function log(action,fields={}){
    const b=club.business();
    record('business',{action,waiting:b.available,served:b.served,sales:b.sales,likes:b.likes,...fields});
  }
  function enter(source,goal){
    const b=club.business();
    if(source==='rank')pursuit=goal||null;
    const target=current(b);
    const showGifts=b.ready||b.target?.ready||source==='arrival'&&!b.available;
    const ordersFirst=source==='voyage'||source==='rewards'||source==='cafe'&&b.available;
    club.noticeBusiness();
    open('business',{tab:!target&&showGifts&&!ordersFirst?'gifts':'orders'});
    log('open',{source});
  }
  function screen(p){
    const b=club.business(),orders=b.orders.map(o=>({...o,need:Math.max(0,(b.served+o.size)*b.unit-b.metres)}));
    const target=current(b);
    const sales=target?.board==='turnover',gap=target?target.score+1-(sales?b.sales:b.likes):0;
    const best=gap>0&&(orders.find(o=>(sales?o.coins:o.likes)>=gap)||orders[sales?2:1]);
    const ready=orders.filter(o=>!o.need);
    const choice=orders.find(o=>o.id===p.choice)||best||ready[ready.length-1]||orders[0];
    const arg={day:b.day,served:b.served,id:choice.id},goal={day:b.day,goal:b.target?.goal};
    const orderToken=[arg.id,arg.day,arg.served].join(':'),goalToken='goal:'+b.day+':'+goal.goal,openingToken='opening:'+b.day;
    p.quote=arg;p.goal=goal;p.orderToken=orderToken;p.goalToken=goalToken;p.openingToken=openingToken;
    const h=club.clubhouse();
    const wish=club.wish(),rack=p.tab==='wish'?showcase(club):[];
    const focus=rack.find(x=>x.id===p.item)||rack.find(x=>x.wished)||rack[0];
    const fund=focus?.wished?M.funding(club,'wish_fund',focus.id):null;
    const rival=target&&(gap>0?'追第 '+target.rank+' 名 · 本机还差 '+gap+(sales?' 金币':' 赞'):'已超过目标成绩 · 查看榜单');
    return ['renderBusiness',{...b,orders,choice,gifts,tab:p.tab,wallet:club.wallet(),cash:h.cash,visits:h.canServe,canMix:h.canMix,orderToken,goalToken,openingToken,
      wish,rack,focus,fund,
      rival,board:target?.board,receipt:p.receipt?.day===b.day?p.receipt.text:'',
      photo:scenic(['sunset','reef','baths','aurora'][Math.min(3,b.stamps)]),
      sponsor:!club.offer('booking_sponsor',arg),extra:!club.offer('opening_gift',goal),
      match:!club.offer('service_goal',goal)}];
  }
  // A receipt can put a completely different button under the same finger.
  function debounce(p){
    if(now()<p.until)return true;
    p.until=now()+420;
    return false;
  }
  function serve(paid,token){
    const p=top(),arg=p.quote;
    if(!arg||arg.day!==club.today||token!==p.orderToken)return say('请重新查看订单','warn');
    if(debounce(p))return;
    const done=r=>{
      if(!r)return say('请重新选择订单','warn');
      submit();log('book',{mode:arg.id,sponsored:paid,coins:r.coins});
      if(!paid)chime();
      buzz('light');
      p.choice='';
      const b=club.business();
      if(b.ready||b.target?.ready)p.tab='gifts';
      p.receipt={day:arg.day,text:'本单 +'+r.coins+' 金币  +'+r.likes+' 赞'};
      p.until=now()+420;
    };
    if(paid)ad('booking_sponsor',arg,done);
    else done(club.receive(arg));
  }
  function collect(token,paid){
    const p=top(),arg=p.goal;
    const kind=token===p.openingToken?'opening':'goal';
    if(!arg||arg.day!==club.today||kind==='goal'&&token!==p.goalToken)return say('今日奖励已刷新','warn');
    if(debounce(p))return;
    const done=r=>{
      if(!r)return say('这档奖励已领取','warn');
      if(!paid)chime();
      const fields={sponsored:paid,coins:r.coins};
      if(kind==='goal'&&arg.goal)fields.goal_tier=arg.goal;
      if(kind==='opening'&&r.items?.[0])fields.item=r.items[0];
      log(kind,fields);
      const b=club.business();
      if(!b.ready&&!b.target?.ready&&b.available)p.tab='orders';
      p.receipt={day:arg.day,text:'奖励到账  +'+r.coins+' 金币'};
      p.until=now()+420;
      if(r.items?.length)award(r);
    };
    if(paid)ad(kind==='opening'?'opening_gift':'service_goal',arg,done);
    else done(club.claimBusiness(kind,arg));
  }
  const actions={
    close,
    tab(tab){
      if(!['orders','gifts','wish'].includes(tab))return;
      top().tab=tab;
      if(tab==='wish')log('window');
    },
    focus(id){top().item=id;},
    shop(id){const item=ITEMS[id];open('shop',item?{selected:id,slot:item.slot}:{});},
    select(id){top().choice=id;},
    serve(token){serve(false,token);},sponsor(token){serve(true,token);},
    prize(token){collect(token,false);},extra(token){collect(token,true);},
    rank(id){if(id==='turnover'||id==='praise')ranking(id);},
    swim(id){const mode=id==='lake'?'lake':'sprint';log('swim',{mode});race(mode);},
    club(tab){open('club',{tab:tab==='build'?'build':'guests'});},
    quiet(){
      const next=!club.business().quiet;
      club.noticeBusiness(next);log('mute',{enabled:next});
      say(next?'已关闭每日提醒，仍可从大厅进入':'已恢复每日提醒');
    }
  };
  return {actions,enter,screen,link,giftHint};
}
module.exports={operations,showcase};
