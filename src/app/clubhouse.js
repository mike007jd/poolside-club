'use strict';
const {venue,unlockHint}=require('../venues.js');
const {adsOn,funding,checkout}=require('./model.js');

function clubhouse(club,p,thumb,image){
  const h=club.clubhouse(),wallet=club.wallet();
  const album=club.album().map(c=>({...c,photo:image(c),venueName:venue(c.venue).name}));
  const cover=album.find(c=>c.id===h.cover);
  const places=club.venues().map(v=>{
    const cards=album.filter(c=>c.venue===v.id),ready=cards.find(c=>c.ready);
    return {id:v.id,name:v.name,photo:thumb(v.id),count:cards.filter(c=>c.collected).length,
      ready:!!ready,first:(ready||cards.find(c=>!c.collected)||cards[0]).id};
  });
  const signin=club.signin(),box=club.mailbox(),book=club.nature();
  return {...h,waiting:club.business().available,
    facilities:h.facilities.map(f=>({...f,cover:checkout(club,f,true)?.label,aid:f.cost>wallet.coins?funding(club,'build_fund',f.id):null})),
    observed:book.count,unread:book.unread,letters:box.items.length,mail:box.alert?.face,tomorrow:box.tomorrow?.name,
    checkin:signin.canSign&&h.visits>0&&signin.total<2,tab:p.tab||'guests',wallet,places,ready:!!book.unread||places.some(v=>v.ready),showVip:adsOn(club)||wallet.vipAds>0,
    coverName:cover?.name||'落日湾',photo:cover?.photo||thumb('sunset')};
}
// A locked venue may still open for one ad-paid visit. Passes and permanent free entry skip the ticket.
function gate(club,v){
  const trial=v.entry==='locked'&&!club.offer('venue_trial',{venue:v.id});
  return {trial,locked:v.entry==='locked'&&!trial,free:v.pass||club.freeEntry,needTicket:v.entry==='tickets'};
}
function postcards(club,p,image){
  const cards=club.album(),selected=cards.find(c=>c.id===p.card)||cards[0];
  const list=cards.filter(c=>c.venue===selected.venue).map(c=>({...c,photo:image(c)}));
  const h=club.clubhouse(),v=club.venues().find(v=>v.id===selected.venue);
  return {list,venue:v.name,selected:list.find(c=>c.id===selected.id),total:h.stamps,cover:h.cover,
    nightNeed:h.nightNeed,...gate(club,v),unlock:unlockHint(v)};
}
module.exports={clubhouse,postcards,gate};
