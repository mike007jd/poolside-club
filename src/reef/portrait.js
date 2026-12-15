'use strict';
// The game is paused when the shutter opens. Compare the same frame with and without the
// nearest subject. The normal depth, pose, water and arm passes decide what actually shows.
// Only sample on an explicit shutter press, never in the swim loop.
const WIDTH=160,HEIGHT=90;
function inFrame(before,after){
  let changed=0,centre=0;
  for(let y=2;y<HEIGHT-2;y++)for(let x=2;x<WIDTH-2;x++){
    const k=(y*WIDTH+x)*4;
    const diff=Math.abs(after[k]-before[k])+Math.abs(after[k+1]-before[k+1])+Math.abs(after[k+2]-before[k+2]);
    if(diff<26)continue;
    changed++;
    if(x>=22&&x<WIDTH-22&&y>=10&&y<HEIGHT-10)centre++;
  }
  return changed>=22&&centre>=8;
}
function photograph(groups,s,draw,mark){
  const span=s.venue?.length||150,half=span*.5;
  const candidates=[];
  for(const g of groups){
    let x=Math.abs(g.f.at-s.advance);
    if(x>half)x=span-x;
    if(g.meshes.some(m=>m.visible))candidates.push({g,x});
  }
  if(!candidates.length)return draw();
  candidates.sort((a,b)=>a.x-b.x);
  let c;
  const before=[];
  const pixels=canvas=>{
    c.drawImage(canvas,0,0,WIDTH,HEIGHT);
    return c.getImageData(0,0,WIDTH,HEIGHT).data;
  };
  try{
    const small=document.createElement('canvas');
    small.width=WIDTH;small.height=HEIGHT;
    c=small.getContext('2d',{willReadFrequently:true});
    if(c){
      for(const {g} of candidates){
        try{
          for(const m of g.meshes)m.layers.disable(0);
          before.push([g.f.id,pixels(draw())]);
        }finally{for(const m of g.meshes)m.layers.enable(0);}
      }
    }
  }catch(_){/* Capturing a normal photograph still works without a canvas readback. */}
  const canvas=draw();
  if(before.length)try{
    const after=pixels(canvas);
    for(const [id,prev] of before)if(inFrame(prev,after)){mark(id);break;}
  }catch(_){}
  return canvas;
}
module.exports={inFrame,photograph};
