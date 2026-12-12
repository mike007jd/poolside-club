'use strict';
const {BAY,GARDEN,VENUES,OPEN,SECOND}=require('./club.js');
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
  const others=s=>VENUES.filter(v=>v!==s.venue);
  function offer(s){
    if(s.menu||s.mode==='turn'||s.club.preview||!(s.mode==='idle'&&s.venue===BAY||s.offer))return false;
    return others(s).some(v=>v!==BAY&&s.club.admitted(v));
  }
  function control(x,y,s){
    const dx=x*W-W/2,py=y*H;
    if(s.menu){
      if(Math.abs(py-H*.562)<H*.066&&Math.abs(dx)<302){
        const v=others(s)[dx>0?1:0];
        return s.club.admitted(v)?v:'';
      }
      if(Math.abs(py-H*.736)<49&&Math.abs(dx)<166)return s.landed?BAY:'close';
      if(!s.landed&&Math.abs(py-H*.867)<46&&Math.abs(dx)<194)return 'calm';
      if(py<.45*H&&!s.landed)return 'close';
      return '';
    }
    if(offer(s)&&Math.abs(dx)<165&&Math.abs(py-.555*H)<49)return 'menu';
    if(py<top+49&&py>top-54&&x*W<left+285)return 'menu';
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
  function serif(str,x,y,size){
    c.textAlign='center';c.textBaseline='middle';
    c.font='600 '+size+'px "Songti SC","STSong","Noto Serif SC",serif';
    c.fillText(str,x,y);
  }
  function button(x,y,w,label){
    c.save();c.shadowColor='transparent';
    c.fillStyle='#fff1cd';
    c.beginPath();c.arc(x+w/2-40,y,40,-.5*PI,.5*PI);
    c.arc(x-w/2+40,y,40,.5*PI,1.5*PI);c.closePath();c.fill();
    c.fillStyle='#102d31';serif(label,x,y+1,30);c.restore();
  }
  function panel(s){
    const x=W/2,club=s.club,p=club.ledger;
    const tint=c.createLinearGradient(0,0,0,H);
    tint.addColorStop(0,'rgba(3,18,22,.06)');
    tint.addColorStop(.63,'rgba(4,24,28,.79)');
    tint.addColorStop(1,'rgba(2,22,25,.92)');
    c.fillStyle=tint;c.fillRect(0,0,W,H);
    c.fillStyle=c.strokeStyle=white;
    const number=Math.floor(p.total+.00001);
    let subtitle='今天再游 '+club.toPass+' m，领取畅游券';
    if(club.pass)subtitle='今日畅游  ·  已开放场馆不限次数';
    else if(club.late)subtitle='晚间畅游  ·  午夜前可自由入馆';
    else if(club.carry)subtitle='跨日畅游  ·  本次可游至离馆';
    else if(p.total<OPEN)subtitle='再游 '+club.needed(GARDEN)+' m，任选一馆开放';
    else if(!p.first&&p.total<SECOND)subtitle='首次扩建  ·  任选一馆，200 m 时再开一馆';
    else if(s.venue!==BAY&&!s.landed)subtitle='试游剩余 '+Math.ceil(club.remaining(s.venue))+' m   ·   '+subtitle;
    if(club.preview)subtitle='独立预览  ·  里程不计入存档';
    text('累计  '+number+' m     /     今日  '+Math.floor(p.today+.00001)+' m',x,H*.217,400,24);
    serif(s.landed?'试游完成':s.venue.name,x,H*.307,57);
    text(subtitle,x,H*.406,400,25);
    others(s).forEach((v,i)=>{
      const cx=x+(i?154:-154),enabled=club.admitted(v);
      const need=club.needed(v);
      let status=need?'还差 '+need+' m':'今日券可入馆';
      if(enabled)status=(v===BAY||club.preview||club.pass||club.late)?'畅游':'试游 '+Math.ceil(club.remaining(v)-1e-6)+' m';
      c.fillStyle=enabled?'#ffe7b4':'#c2cccc';
      serif(v.name+(enabled?'  →':''),cx,H*.535,36);
      text(v.length+' m   ·   '+status,cx,H*.61,400,22);
    });
    c.strokeStyle='rgba(248,228,190,.36)';
    line([x,H*.502,x,H*.623],1.5);
    c.fillStyle=white;
    button(x,H*.736,312,s.landed?'返回主池':'继续游');
    if(!s.landed)text('轻动效    '+(p.calm?'开':'关'),x,H*.867,400,25);
    if(p.light||p.rain||p.fish){
      c.fillStyle='#f1d8a4';
      text('已遇见    '+[p.light?'拾光':'',p.rain?'檐下':'',p.fish?'金鳞':''].filter(Boolean).join('   ·   '),x,H*.952,400,21);
    }
  }
  function paint(s){
    const message=s.mode==='idle',distance=Math.floor(s.distance+.0001);
    const note=message?1:Math.max(0,1-(s.time-s.started)/.29);
    const turning=s.mode==='turn'&&s.turn>1.74;
    const p=s.club.ledger,lit=s.baths?p.fish:s.rain?p.rain:p.light;
    const shoal=s.baths&&s.time-s.fishNotice<1.36&&s.y>.055;
    const invite=offer(s),quiet=s.rain&&s.time-s.quietAt<2.3&&s.stillness>.4;
    const earned=s.passNotice>0&&s.y>.045&&s.mode!=='turn'&&s.club.pass;
    const complete=s.mode==='turn'&&s.turn>1.74&&s.lengths%2===0;
    const sig=[s.venue.id,shoal,invite,earned,quiet,s.menu,s.landed,p.calm,s.club.toPass,s.club.pass,s.club.late,s.club.carry,message,Math.round(note*14),lit,turning,s.music,s.ambient,distance,W,H].join('-');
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
    if(s.baths){
      for(const r of [33,26,11])arc(39,38,r,PI,2*PI,2.3);
      for(let j=0;j<9;j++)line([39,38,39+33*Math.cos(PI*j/8),38-33*Math.sin(PI*j/8)],2.1);
      line([4,44,74,44],2.7);
      line([17,51,61,51],2.4);
    }else if(s.rain){
      line([2,24,21,19,40,6,59,19,78,24],3);
      line([10,29,70,29],2.35);
      for(const x of [18,39,60])line([x,38,x-4,49+(x===39?7:0)],2.95);
    }else{
      arc(40,38,20.5,PI+.185,2*PI-.185,2.7);
      for(const p of [[40,2,40,11],[18,8,23,16],[4,24,12,27],[62,8,57,16],[76,24,68,27]])line(p,2.7);
      for(let j=0;j<2;j++){
        const pts=[];
        for(let i=0;i<=(j?51:76);i++)pts.push(2+i+3*j,40+j*10-3*Math.sin(i*.085));
        line(pts,2.7);
      }
    }
    c.restore();
    if(message){
      c.textBaseline='middle';c.textAlign='left';
      c.font='600 38px "Songti SC","STSong","Noto Serif SC",serif';
      c.fillText(s.venue.name.split('').join(' '),left+77,top+1);
      const x=left+97+c.measureText(s.venue.name.split('').join(' ')).width;
      line([x,top-4,x+8,top+4,x+16,top-4],2.35);
    }else{
      text(String(distance),left+76,top,500,39,'left');
      const size=c.measureText(String(distance)).width;
      text('m',left+size+84,top+4,400,27,'left');
      const x=left+size+131;
      line([x,top-4,x+8,top+4,x+16,top-4],2.35);
    }
    speaker(s.ambient);music(s.music);
    if(invite)button(W/2,H*.555,305,s.offer?'新馆开放   →':'选馆下水   →');
    if(s.menu)panel(s);
    else if(note>0||turning||quiet||shoal||earned){
      const y=H*(portrait?.632:turning?.56:s.baths?.745:.655);
      c.shadowBlur=8*unit;c.shadowColor='rgba(0,24,36,.95)';
      c.globalAlpha=turning||quiet||shoal||earned?.92:note;
      let label='左右交替轻点，或向下划水';
      if(s.rain)label='游到庭中，松手听雨';
      if(s.baths)label='潜过中拱，左右划水唤醒金鳞';
      if(shoal)label='金 鳞   ·   蓝穹浴场';
      if(quiet)label='檐 下   ·   听雨庭';
      if(earned)label='已获今日畅游券   ·   已开放场馆随时可游';
      if(turning)label=complete?'完成往返   ·   '+s.lengths*s.venue.length+' m':'蹬壁滑行   ·   返程';
      if(turning&&s.offer)label='新馆已开放';
      if(turning&&s.venue===BAY&&p.total<OPEN-1e-6)label='再游 '+s.club.needed(GARDEN)+' m，任选一馆开放';
      if(!invite||!message)text(label,W/2,y,500,portrait?30:26);
    }
    c.restore();texture.needsUpdate=true;
  }
  return {resize,control,paint,texture};
}
module.exports={makeHud};
