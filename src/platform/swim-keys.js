'use strict';
// Pull strength uses the same gesture path as touch. Dedicated dive and wall
// keys never consume an arm stroke. Hold strength is based on game time.
const {kick}=require('../swim-state.js');
const controls={
  KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',
  KeyW:'push',ArrowUp:'push',Space:'push',KeyS:'dive',ArrowDown:'dive',
  Escape:'pause',KeyP:'pause'
};
function createSwimKeys(s,app){
  const held=new Map();
  function clear(){held.clear();}
  function send(kind,h){
    const type=kind==='down'?h.action:kind==='up'&&h.action==='dive'?'surface':kind;
    app.pointer(type,h.x,h.y,'key-'+h.name);
  }
  function key(e){
    const code=e.code||({' ':'Space',a:'KeyA',d:'KeyD',s:'KeyS',w:'KeyW',p:'KeyP'}[e.key?.toLowerCase()]||e.key);
    const name=controls[code];
    if(!name)return false;
    const old=held.get(name);
    if(e.type==='keyup'){
      if(old?.code!==code)return false;
      held.delete(name);
      if(s.stage==='swim'&&s.arms===old.arms)send('up',old);
      return true;
    }
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.target?.isContentEditable||
        /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)||code==='Space'&&e.target?.closest?.('button,[role="button"]'))return false;
    if(s.portrait||s.club.busy)return false;
    if(code==='Escape'){
      if(e.repeat)return true;
      if(app.view.pop){
        if(app.handles?.('cancel')){clear();app.act('cancel');return true;}
        if(app.view.pop==='renderReward'&&app.handles?.('ok')){clear();app.act('ok');return true;}
        return false;
      }
      if(app.view.loading)return false;
      if(app.view.panel){
        if(app.view.panel==='pause'&&s.stage==='paused'){clear();app.act('resume');return true;}
        if(app.view.panel==='swimmer'&&!s.club.hand)return false;
        if(app.handles?app.handles('close'):app.view.panel!=='result'){clear();app.act('close');return true;}
        return false;
      }
      if(s.stage==='swim'){clear();app.act('pause');return true;}
      return false;
    }
    if(app.view.pop||app.view.loading)return false;
    const pause=name==='pause';
    if(s.stage!=='swim'&&!(pause&&s.stage==='paused'&&app.view.panel==='pause'))return false;
    if(e.repeat||old)return true;
    if(pause){
      clear();app.act(s.stage==='paused'?'resume':'pause');return true;
    }
    if(s.race?.done)return false;
    if(name==='dive'&&(!s.reef||s.race))return false;
    const atWall=s.mode==='turn'&&s.turn<kick&&!s.entry.tap;
    const training=s.drill?.kind==='dive'&&(s.drill.block||s.venue.length-s.advance<2.7);
    if(name==='push'&&!s.scull&&!atWall&&!training)return true;
    s.keyboard=true;
    const action=name==='dive'?'dive':name==='push'&&(atWall||training)?'push':'pull';
    const h={name,code,action,arms:s.arms,x:name==='right'?.75:.25,y:.32,age:0,load:action==='pull'&&!s.scull};
    held.set(name,h);send('down',h);
    return true;
  }
  function step(dt){
    if(!held.size)return;
    if(s.stage!=='swim'||s.portrait||s.club.busy||s.race?.done){clear();return;}
    for(const h of held.values()){
      if(h.arms!==s.arms){clear();return;}
      if(!h.load)continue;
      h.age+=dt;
      if(h.age<=.07)continue;
      const strength=Math.min(1,(h.age-.07)/.13);
      h.y=.32+.25*strength;
      send('move',h);
      if(strength===1)h.load=false;
    }
  }
  return {key,step,clear};
}
module.exports={createSwimKeys};
