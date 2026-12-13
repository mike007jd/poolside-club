'use strict';
// One local frame and text. Skip remote avatars so WebGL captures and exported posters stay origin-clean.
async function poster(win,report){
  const image=new win.Image();
  image.src=report.photo;
  await image.decode();
  const canvas=win.document.createElement('canvas'),w=1280,h=720,left=64,right=w-left;
  canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d',{alpha:false});
  const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
  const sw=w/scale,sh=h/scale;
  c.drawImage(image,(image.naturalWidth-sw)/2,(image.naturalHeight-sh)/2,sw,sh,0,0,w,h);
  const shade=c.createLinearGradient(0,0,0,h);
  for(const [offset,a] of [[0,.33],[.3,.06],[.55,.25],[1,.88]])shade.addColorStop(offset,'rgba(3,14,24,'+a+')');
  c.fillStyle=shade;c.fillRect(0,0,w,h);
  const edge=c.createLinearGradient(0,0,w*.73,0);
  edge.addColorStop(0,'rgba(6,20,30,.54)');edge.addColorStop(1,'rgba(8,16,20,0)');
  c.fillStyle=edge;c.fillRect(0,0,w,h);
  function text(line,x,y,size,weight=700,align='left',color='#fff',width=w-2*left){
    c.font=weight+' '+size+'px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", Arial, sans-serif';
    c.fillStyle=color;c.textAlign=align;c.fillText(line,x,y,width);
    return c.measureText(line).width;
  }
  c.shadowColor='rgba(0,12,22,.45)';c.shadowBlur=12;c.shadowOffsetY=3;
  c.strokeStyle='#e0ff58';c.lineCap='round';c.lineWidth=5;
  for(let j=0;j<3;j++){
    const y=62+j*12;
    c.beginPath();c.moveTo(left,y);
    c.bezierCurveTo(left+19,y-15,left+29,y+15,left+49,y);c.stroke();
  }
  text('晴湾泳社',left+70,88,38,800);
  text(report.date,right,85,28,600,'right');
  let x=left;
  x+=text(report.title,x,359,40,750);
  if(report.medal)text('·  '+report.medal,x+22,359,34,750,'left','#e0ff58');
  const width=text(report.score,left-6,519,152,850,'left','#fff',925);
  text(report.unit,left+Math.min(925,width)+10,516,43);
  if(report.summary)text(report.summary,left,580,27,600);
  c.strokeStyle='rgba(255,255,255,.4)';c.lineWidth=1.7;
  c.beginPath();c.moveTo(left,610);c.lineTo(right,610);c.stroke();
  text(report.player,left,667,32,700,'left','#fff',670);
  text(report.venue,right,667,30,650,'right');
  return new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.93));
}
module.exports={poster};
