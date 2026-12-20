'use strict';
// A coach follows the real swim. Faster players can skip ahead by performing a
// later gesture. The race clock, the automatic turn and the pause key stay live.
const {kick}=require('../swim-state.js');
function advance(s,c,next,meta){
  const prev=c.lesson;
  if(prev===next)return;
  c.setLesson(next);
  if(c.lesson!==prev)s.onLesson?.(prev,c.lesson,meta);
}
function lesson(s,c){
  if(s.drill||c.preview||c.lesson==='done'||c.ledger.zen&&!s.race||s.race?.done||s.race?.id==='daily'||s.reef)return '';
  const start=s.lessonStart,lengths=s.lengths-(start?.lengths||0),distance=s.distance-(start?.distance||0);
  if(c.lesson==='shore'){
    if(!s.race&&s.mode==='swim'&&lengths===1&&s.advance<9)return 'pause';
    return '';
  }
  if(s.mode==='turn'){
    if(s.turn<.38)return 'wall';
    if(!s.entry.tap&&s.turn<kick)return 'kick';
    if(s.entry.pullAt!=null)return s.pace.duoAt>=s.time-s.turn?'linked':'';
    return s.scull?'again':'link';
  }
  if(lengths){
    advance(s,c,'shore',c.lesson!=='turn'?{skipped_ahead:true}:undefined);
    return s.race?'':'pause';
  }
  if(!s.venue.loop&&s.advance>s.venue.length-3.5)return s.speed<.3?'continue':'wall';
  if(s.scull){
    if(s.scull.grade>0&&(!start||s.scull.at>start.time))return s.time-s.scull.at<1.6?'':s.venue.loop?'again':'glide';
    if(s.scull.holding!=null)return 'release';
    return 'hold';
  }
  const left=s.arms[0].serial>(start?.serial[0]||0),right=s.arms[1].serial>(start?.serial[1]||0);
  if(c.lesson==='tap'&&left&&right)advance(s,c,'pull');
  if(c.lesson==='pull'&&s.arms.some(a=>a.drag>=.58))advance(s,c,'pair');
  if(s.pace.duoAt>(start?.time??-1)||distance>=10){
    const jumped=c.lesson==='tap'||c.lesson==='pull';
    advance(s,c,'turn',jumped?{skipped_ahead:true}:undefined);
  }
  switch(c.lesson){
    case 'tap':return left?'right':right?'left':'alternate';
    case 'pull':return 'pull';
    case 'pair':return 'pair';
    case 'turn':
      if(s.time-s.pace.duoAt<1.15)return 'success';
      if(s.speed<.4)return 'continue';
      return distance<14&&!s.venue.loop?'glide':'';
  }
  return '';
}
module.exports={lesson};
