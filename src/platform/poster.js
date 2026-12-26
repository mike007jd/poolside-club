'use strict';
// One local frame and text. Skip remote avatars so WebGL captures and exported posters stay origin-clean.
function nextFrame(win){
  return new Promise(done=>{
    if(typeof win.requestAnimationFrame==='function'&&!win.document?.hidden){
      let settled=false;
      const finish=()=>{if(settled)return;settled=true;clearTimeout(t);done();};
      const t=setTimeout(finish,50);
      win.requestAnimationFrame(finish);
    }else setTimeout(done,0);
  });
}
async function poster(win,report){
  const image=new win.Image();
  if(typeof image.decode==='function'){image.src=report.photo;await image.decode();}
  else await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=report.photo;});
  // Let the "saving" button state paint before compositing the 1280x720 canvas.
  await nextFrame(win);
  const w=1280,h=720,left=64,right=w-left;
  const canvas=win.document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
  const sw=w/scale,sh=h/scale;
  c.drawImage(image,(image.naturalWidth-sw)/2,(image.naturalHeight-sh)/2,sw,sh,0,0,w,h);
  const shade=c.createLinearGradient(0,0,0,h);
  for(const [offset,a] of [[0,.33],[.3,.06],[.55,.25],[1,.88]])shade.addColorStop(offset,'rgba(3,14,24,'+a+')');
  c.fillStyle=shade;c.fillRect(0,0,w,h);
  const edge=c.createLinearGradient(0,0,w*.73,0);
  edge.addColorStop(0,'rgba(6,20,30,.54)');edge.addColorStop(1,'rgba(8,16,20,0)');
  c.fillStyle=edge;c.fillRect(0,0,w,h);
  await nextFrame(win);
  // Crisp offset drop-shadow avoids multi-pass software Gaussian shadowBlur stalls on 1280x720 text.
  function text(line,x,y,size,weight=700,align='left',color='#fff',width=w-2*left){
    c.font=weight+' '+size+'px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", Arial, sans-serif';
    c.textAlign=align;
    c.fillStyle='rgba(0,12,22,.38)';c.fillText(line,x,y+3,width);
    c.fillStyle=color;c.fillText(line,x,y,width);
    return c.measureText(line).width;
  }
  function waves(dy,color,lineWidth){
    c.strokeStyle=color;c.lineCap='round';c.lineWidth=lineWidth;
    for(let j=0;j<3;j++){
      const y=62+j*12+dy;
      c.beginPath();c.moveTo(left,y);
      c.bezierCurveTo(left+19,y-15,left+29,y+15,left+49,y);c.stroke();
    }
  }
  waves(3,'rgba(0,12,22,.38)',7);
  waves(0,'#e0ff58',5);
  text('晴湾泳社',left+70,88,38,800);
  text(report.date,right,85,28,600,'right');
  let x=left;
  x+=text(report.title,x,359,40,750);
  if(report.medal)text('·  '+report.medal,x+22,359,34,750,'left','#e0ff58');
  const width=text(report.score,left-6,519,152,850,'left','#fff',925);
  text(report.unit,left+Math.min(925,width)+10,516,43);
  if(report.summary)text(report.summary,left,580,27,600);
  c.strokeStyle='rgba(0,12,22,.32)';c.lineWidth=2.4;
  c.beginPath();c.moveTo(left,612);c.lineTo(right,612);c.stroke();
  c.strokeStyle='rgba(255,255,255,.4)';c.lineWidth=1.7;
  c.beginPath();c.moveTo(left,610);c.lineTo(right,610);c.stroke();
  text(report.player,left,667,32,700,'left','#fff',670);
  text(report.venue,right,667,30,650,'right');
  await nextFrame(win);
  return new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.93));
}
module.exports={poster};
