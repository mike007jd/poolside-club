'use strict';
function makeHud(T,makeCanvas){
  const sheet=makeCanvas(720,1280),c=sheet.getContext('2d'),texture=new T.CanvasTexture(sheet);
  texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;
  const white='#fffdf4',PI=Math.PI;
  let W,H,unit,portrait,left,right,top,key='';
  function resize(w,h,dpr){
    portrait=w/h<.92;
    const px=portrait?Math.min(w/720,h/940):Math.min(w/1080,Math.max(h/1000,Math.min(.52,h/720)));
    W=w/px;H=h/px;unit=Math.min(1.74,Math.max(.88,px*dpr),Math.sqrt(2050000/(W*H)));
    const width=Math.round(W*unit),height=Math.round(H*unit);
    if(sheet.width!==width||sheet.height!==height){texture.dispose();sheet.width=width;sheet.height=height;}
    left=portrait?50:58;right=W-72;top=portrait?Math.max(87,H*.078):69;
    key='';
  }
  function control(x,y){
    if(Math.abs(y*H-top)>43)return '';
    if(Math.abs(x*W-right)<42)return 'ambient';
    if(Math.abs(x*W-right+92)<43)return 'music';
    return '';
  }
  function line(points,size,fill=false){
    c.lineWidth=size;c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    if(fill){c.closePath();c.fill();}else c.stroke();
  }
  function arc(x,y,r,start,end,size){
    c.lineWidth=size||1;c.beginPath();c.arc(x,y,r,start,end);if(size)c.stroke();else c.fill();
  }
  function text(str,x,y,weight,size,align='center'){
    c.font=weight+' '+size+'px sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(str,x,y);
  }
  function speaker(on){
    c.save();c.translate(right,top);c.scale(.83,.83);
    line([-20,-6,-12,-6,-2,-16,-2,16,-12,6,-20,6,-20,-6],3.5);
    if(on){arc(-4,0,13,-.803,.803,3.75);arc(-4,0,23,-.815,.815,3.75);}
    else{line([7,-7,20,7],3.64);line([20,-7,7,7],3.64);}
    c.restore();
  }
  function music(on){
    c.save();c.translate(right-92,top);c.scale(.81,.81);
    if(!on)c.globalAlpha=.65;
    line([-8,11,-8,-11,15,-17,15,6],3.8);
    line([-8,-5,15,-11],3.1);
    arc(-13,12,6.43,0,2*PI);arc(10,7,6.43,0,2*PI);
    if(!on){c.globalAlpha=1;line([-19,-18,20,19],3.35);}
    c.restore();
  }
  function paint(s){
    const message=s.mode==='idle',distance=Math.floor(s.distance+.0001);
    const note=message?1:Math.max(0,1-(s.time-s.started)/.29);
    const turning=s.mode==='turn'&&s.turn>1.74;
    const lit=s.glintLength>=0;
    const sig=[message,Math.round(note*14),lit,turning,s.music,s.ambient,distance,W,H].join('-');
    if(key===sig)return;
    key=sig;
    c.clearRect(0,0,sheet.width,sheet.height);
    c.save();c.scale(unit,unit);
    const topShade=c.createLinearGradient(0,0,0,top+132);
    topShade.addColorStop(0,'rgba(0,21,37,.265)');topShade.addColorStop(1,'rgba(0,21,37,0)');
    c.fillStyle=topShade;c.fillRect(0,0,W,top+132);
    c.fillStyle=c.strokeStyle=white;c.lineCap='round';c.lineJoin='round';
    c.shadowColor='rgba(8,24,33,.73)';c.shadowBlur=5*unit;c.shadowOffsetY=1.9*unit;
    c.save();c.translate(left,top-20);c.scale(.76,.76);
    if(lit)c.strokeStyle='#ffda92';
    arc(40,38,20.5,PI+.185,2*PI-.185,2.7);
    for(const p of [[40,2,40,11],[18,8,23,16],[4,24,12,27],[62,8,57,16],[76,24,68,27]])line(p,2.7);
    for(let j=0;j<2;j++){
      const pts=[];
      for(let i=0;i<=(j?51:76);i++)pts.push(2+i+3*j,40+j*10-3*Math.sin(i*.085));
      line(pts,2.7);
    }
    c.restore();
    if(message){
      c.textBaseline='middle';c.textAlign='left';
      c.font='600 38px "Songti SC","STSong","Noto Serif SC",serif';
      c.fillText('落 日 湾',left+77,top+1);
    }else{
      text(String(distance),left+76,top,500,39,'left');
      const size=c.measureText(String(distance)).width;
      text('m',left+size+84,top+4,400,27,'left');
    }
    speaker(s.ambient);music(s.music);
    if(note>0||turning){
      const y=H*(portrait?.583:turning?.56:.655);
      c.shadowBlur=8*unit;c.shadowColor='rgba(0,24,36,.95)';
      c.globalAlpha=turning?.92:note;
      text(turning?(s.lengths%2?'蹬壁滑行   ·   返程':'完成往返   ·   '+s.lengths*25+' m'):'左右交替轻点，或向下划水',W/2,y,500,portrait?30:26);
    }
    c.restore();texture.needsUpdate=true;
  }
  return {resize,control,paint,texture};
}
module.exports={makeHud};
