'use strict';
const VENUES=[
  ['sunset','落日湾','SUNSET BAY',25,5,'迎着夕阳换气，拾起海面碎金'],
  ['rain','听雨庭','RAIN GARDEN',15,3,'游到庭中，松手听一场檐雨'],
  ['baths','蓝穹浴场','AZURE BATHS',35,9,'在中拱交替划水，点亮穹顶星纹'],
  ['station','悬海站','PELAGIC STATION',50,6,'蹬壁后滑行，让灯带追上你'],
  ['aurora','极光环湖','AURORA LAKE',100,4,'随水道绕岛，三次换气点亮极光'],
  ['canyon','赤岩温泉','AMBER SPRINGS',40,5,'连划八次，让霞光穿过峡谷']
].map(([id,name,en,length,edge,hint],index)=>({id,name,en,length,edge,hint,index,origin:index===0?10/3.55:0,loop:index===4}));
const [BAY,GARDEN,BATHS,STATION,LAKE,CANYON]=VENUES;
const VIP=50,PACK=3;
const GEAR=[
 ['深海织带',0,'#283d4c','#c5d9de'],['珊瑚红绳',25,'#d4352c','#ffd176'],
 ['碧玉金环',55,'#159e86','#ffdb83'],['潮汐银链',95,'#ccddea','#4483a9'],
 ['日冕腕甲',155,'#dc8b24','#ffeda7'],['极光星轨',240,'#493f96','#5bf9ea']
];
const BADGES=[
 ['total','逐浪', [25,100,500,1500,5000,15000],'m'],
 ['seconds','水中时光',[60,300,900,1800,3600,10800],'s'],
 ['longest','一气呵成',[30,90,180,360,600,1200],'s'],
 ['chain','左右开弓',[8,16,32,64,128,256],'划'],
 ['turns','破浪折返',[1,5,12,30,60,150],'次'],
 ['places','巡游六境',[1,2,3,4,5,6],'馆'],
 ['moments','水光收藏',[1,2,3,4,5,6],'景'],
 ['laps','越过星门',[1,2,4,8,16,32],'圈'],
 ['styles','腕间藏家',[1,2,3,4,5],'件']
];
const NOTES=['拾光','檐下','穹顶星芒','深海脉冲','极昼','流霞'];
const num=n=>Number.isFinite(n)?Math.max(0,n):0;
const count=m=>m.toString(2).split('1').length-1;
function createClub(host={},preview=false){
  const saved=preview?{}:host.load&&host.load()||{};
  const earned=PACK*Math.floor(num(saved.packs))+PACK;
  const ledger={
    packs:(earned-PACK)/PACK,spent:Math.min(earned,Math.floor(num(saved.spent))),
    total:num(saved.total),seconds:num(saved.seconds),longest:num(saved.longest),chain:num(saved.chain),
    turns:num(saved.turns),laps:num(saved.laps),venues:saved.venues&63,scenes:saved.scenes&63,
    coins:Math.floor(num(saved.coins)),owned:(saved.owned&63)|1,gear:saved.gear|0,
    medals:BADGES.map(([k,,steps],i)=>Math.min(steps.length,num((saved.medals||[])[i])|0)),
    calm:!!saved.calm,music:saved.music!==false,ambient:saved.ambient!==false,active:saved.active||''
  };
  if(!GEAR[ledger.gear]||!(ledger.owned&(1<<ledger.gear)))ledger.gear=0;
  if(!VENUES.some(v=>v.id===ledger.active))ledger.active='';
  const notifications=[];
  let uninterrupted=0,rest=0,visitMeters=0,bonus=0;
  function flush(){if(!preview&&host.save)host.save({...ledger,medals:ledger.medals.slice()});}
  function progress(i){
    const key=BADGES[i][0];
    return key==='places'?count(ledger.venues):key==='moments'?count(ledger.scenes):
      key==='styles'?count(ledger.owned)-1:ledger[key];
  }
  function settle(){
    let bonus=0;
    for(let i=0;i<BADGES.length;i++){
      const [,name,goals]=BADGES[i];
      while(progress(i)+1e-7>=goals[ledger.medals[i]]){
        const tier=++ledger.medals[i],prize=4+tier*2;
        bonus+=prize;
        notifications.push(name+'  '+['Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ','Ⅵ'][tier-1]+'    +'+prize+' 金币');
      }
    }
    ledger.coins+=bonus;
    if(bonus)flush();
  }
  function admit(v){
    if(!VENUES.includes(v)||ledger.active||pending)return false;
    if(!club.vip&&!preview){
      if(!club.tickets)return false;
      ledger.spent++;
    }
    ledger.active=v.id;
    visitMeters=bonus=uninterrupted=rest=0;
    flush();return true;
  }
  function leave(){
    if(!ledger.active)return;
    // Offer only once, for distance earned this visit. Medal rewards never multiply.
    if(host.mileageBonus&&!preview&&!club.vip&&visitMeters>=25-1e-7)
      bonus=Math.min(30,Math.floor((visitMeters+1e-7)/5));
    ledger.active='';uninterrupted=rest=visitMeters=0;flush();
  }
  function record(v,delta,dt,moving,chain,turn){
    if(ledger.active!==v.id)return;
    const before=ledger.total,sec=ledger.seconds,venues=ledger.venues,best=ledger.longest;
    ledger.total+=num(delta);visitMeters+=num(delta);
    const crossed=Math.floor((ledger.total+1e-7)/5)-Math.floor((before+1e-7)/5);
    ledger.coins+=crossed;
    if(moving){
      ledger.seconds+=dt;uninterrupted+=dt;rest=0;
      ledger.longest=Math.max(uninterrupted,ledger.longest);
      ledger.venues|=1<<v.index;
    }else if((rest+=dt)>3)uninterrupted=0;
    if(turn)ledger[v.loop?'laps':'turns']++;
    if(turn||venues!==ledger.venues||Math.floor(best)!==Math.floor(ledger.longest)||chain>ledger.chain||Math.floor(ledger.total)!==Math.floor(before)||Math.floor(sec)!==Math.floor(ledger.seconds)||crossed){
      ledger.chain=Math.max(ledger.chain,chain);settle();
      if(turn||crossed||Math.floor(sec/5)!==Math.floor(ledger.seconds/5))flush();
    }
  }
  function collect(v){
    if(ledger.active!==v.id||ledger.scenes&(1<<v.index))return;
    ledger.scenes|=1<<v.index;settle();flush();
  }
  function equip(i){
    if(!GEAR[i])return false;
    if(!(ledger.owned&(1<<i))){
      const price=GEAR[i][1];
      if(price>ledger.coins)return false;
      ledger.coins-=price;ledger.owned|=1<<i;
    }
    ledger.gear=i;settle();flush();return true;
  }
  let pending=false;
  async function reward(mileage=false){
    if(pending||ledger.active||club.vip||preview||!host.showAd)return false;
    if(mileage?!bonus:club.tickets)return false;
    const extra=bonus;
    pending=true;
    try{
      if(await host.showAd(mileage?'swim_mileage':'swim_pass')!==true)return false;
      if(mileage){ledger.coins+=extra;bonus=0;}
      else{ledger.packs++;if(club.vip)bonus=0;}
      flush();return true;
    }catch(_){return false;}finally{pending=false;}
  }
  const club={ledger,preview,flush,admit,leave,record,collect,equip,reward,progress,notifications,
    get bonus(){return bonus;},
    dismiss(){if(!pending)bonus=0;},
    get earned(){return PACK*(1+ledger.packs);},
    get tickets(){return club.earned-ledger.spent;},
    get vip(){return club.earned>=VIP;},
    get continuous(){return uninterrupted;},
    get busy(){return pending;}
  };
  return club;
}
module.exports={createClub,VENUES,BAY,GARDEN,BATHS,STATION,LAKE,CANYON,VIP,PACK,GEAR,BADGES,NOTES};
