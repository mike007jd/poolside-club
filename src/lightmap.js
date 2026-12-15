'use strict';
// The three imported halls already have light charts. The procedural rooms
// replay the same rectangular layout here and in art/irradiance.cjs. No UV
// table to download. Leave one texel of padding on each side of a chart.
const layouts={
  station:[768,7,[30,31,52,53]],
  aurora:[640,10,[56,57,58,59,73]],
  canyon:[768,9,[30,31,41,42,44,63,64]],
  reef:[640,14,[5,6,15,17,24,25,26,28]]
};
// One quarter of a lantern, laid sideways in the Rain Garden atlas.
const paper={width:160,height:70,ribs:16};
function charts(id){
  const [size,density,materials]=layouts[id],shelves=new Map();
  let bottom=2;
  const pieces=[];
  function add(k,p,start,cols,rows){
    if(!materials.includes(k))return;
    const stride=cols+1;
    function length(step,count){
      let sum=0;
      for(let i=0,a=3*start;i<count;i++,a+=3*step){
        const b=a+3*step;
        sum+=Math.hypot(p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]);
      }
      // Snap to centimetres with a small tie tolerance. A last-bit
      // difference in hypot/trig must not move every subsequent chart.
      const cm=Math.round(sum*100+1e-5);
      return Math.max(1,Math.round(cm*density/100));
    }
    const w=length(1,cols),h=length(stride,rows);
    const wide=Math.max(w,h)+3,high=Math.min(w,h)+3;
    const bucket=high<12?high:Math.ceil(high/4)*4;
    let row=shelves.get(bucket);
    if(!row||row.x+wide>size){
      row={x:0,y:bottom};
      shelves.set(bucket,row);bottom+=bucket;
    }
    if(bottom>size||wide>size)throw Error(id+' lightmap overflow '+bottom);
    pieces.push([start,cols,rows,row.x+1.5,row.y+1.5,w,h]);
    row.x+=wide;
  }
  function write(out,range=1){
    for(const [start,m,n,left,top,w,h] of pieces){
      let i=start*2;
      for(let y=0;y<=n;y++)for(let x=0;x<=m;x++){
        out[i++]=(left+(w>=h?w*x/m:h*y/n))*range/size;
        out[i++]=(top+(w>=h?h*y/n:w*x/m))*range/size;
      }
    }
    pieces.length=0;
  }
  return {add,write,get used(){return pieces.length>0;}};
}
module.exports={charts,layouts,paper};
