'use strict';
function letterPanel({club,top,open,close,join,record,image,claimOrDouble}){
  function page(face){
    const box=club.mailbox();
    const current=box.items.find(x=>x.face===face)||box.items[0];
    return {items:box.items.map(({name,face,due,ready,unread,complete})=>({name,face,due,ready,unread,complete})),
      completed:box.completed,total:box.total,letter:current&&{...current,photo:image({id:current.card,venue:current.venue})}};
  }
  function select(face){
    const letter=page(face).letter;
    if(!letter)return;
    top().face=letter.face;
    if(club.openLetter(letter.face))record('letter',{action:'open',guest:letter.face});
  }
  function enter(face){
    if(club.active||!club.mailbox().items.length)return;
    open('letters');select(face);
  }
  const actions={close,select,
    accept(){
      const l=page(top().face).letter;
      if(l?.ready&&!l.complete)join(l.venue,'','',null,l.face);
    },
    gift(){
      const l=page(top().face).letter;
      if(l?.due)claimOrDouble('来自'+l.name+'的回礼',{coins:l.coins},'letter_double',{face:l.face},()=>club.claimLetter(l.face),undefined,{source:'letter',id:l.face,count:1});
    }
  };
  return {enter,actions,screen:p=>['renderLetters',page(p.face)]};
}
module.exports={letterPanel};
