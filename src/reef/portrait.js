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
  let gap=Infinity,group;
  for(const g of groups){
    const x=Math.abs(g.f.at-s.advance);
    if(x<=g.f.near+3&&x<gap){group=g;gap=x;}
  }
  if(!group)return draw();
  let c,before;
  const pixels=canvas=>{
    c.drawImage(canvas,0,0,WIDTH,HEIGHT);
    return c.getImageData(0,0,WIDTH,HEIGHT).data;
  };
  try{
    const small=document.createElement('canvas');
    small.width=WIDTH;small.height=HEIGHT;
    c=small.getContext('2d',{willReadFrequently:true});
    if(c){
      for(const m of group.meshes)m.layers.disable(0);
      before=pixels(draw());
    }
  }catch(_){/* Capturing a normal photograph still works without a canvas readback. */}
  finally{for(const m of group.meshes)m.layers.enable(0);}
  const canvas=draw();
  if(before)try{if(inFrame(before,pixels(canvas)))mark(group.f.id);}catch(_){}
  return canvas;
}
module.exports={inFrame,photograph};
