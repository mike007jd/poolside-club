'use strict';
const {dateText}=require('../meta/calendar.js');
const {venue}=require('../venues.js');

// Natural history sources, separate from the fictional island route.
// NOAA Fisheries species pages green-turtle, common-bottlenose-dolphin, giant-manta-ray, humpback-whale.
// Monterey Bay Aquarium moon-jelly. Smithsonian Q?rius taxonomy/term/12174 on fishes' senses.
const NOTES={
  turtle:['出发就长按下潜，望向左侧浅滩。','绿海龟名字里的「绿」，来自它体内脂肪的颜色。它的主食是海草和藻类。'],
  dolphin:['石拱门前松手上浮，等它跃出水面。','水里光线很暗时，宽吻海豚也能找到食物。它会听声音，还能靠高频回声定位。'],
  ray:['潜过第一片珊瑚，留意右前方。','蝠鲼嘴边的两只小角是头鳍。进食时，头鳍像漏斗一样把海水和食物一起引向嘴里。'],
  jelly:['潜到石柱旁，向左看。','海月水母真的上过太空。1991 年，近 2,500 个处于早期发育阶段的个体随航天飞机进入轨道。'],
  whale:['听到低沉的鲸歌就下潜，向右看。','有些座头鲸会合作捕鱼。它们吐出的气泡连成一圈，把小鱼聚在一起，再从下方冲上来。'],
  school:['绕过鲸歌湾，潜入回程的浅滩。','鱼的侧线能感知附近的水压变化。即使挤进密密的鱼群，也能跟着同伴一起转弯。']
};

function guidePage(club,p,image,photos=[]){
  const book=club.nature();
  const f=book.list.find(x=>x.id===p.animal)||book.list.find(x=>x.unread)||book.list.find(x=>x.first==null)||book.list[0];
  const [hint,fact]=NOTES[f.id];
  const pictures=photos.filter(x=>x.venue==='reef'&&x.subject===f.id).map(x=>x.src);
  pictures.push(image({id:'guide_'+f.id,venue:'reef'}));
  const frame=(p.frame||0)%pictures.length;
  const entry=club.entry('reef'),trial=entry==='locked'&&!club.offer('venue_trial',{venue:'reef'});
  return {...book,animal:f,hint,fact,date:dateText(f.first),personal:frame<pictures.length-1,multiple:pictures.length>1,
    frame,photo:pictures[frame],active:!!club.active,trial,locked:entry==='locked'&&!trial,
    needTicket:entry==='tickets',free:club.vip||club.venues().find(v=>v.id==='reef').pass};
}
function speciesCard(data,player){
  const {animal:f,count,list,date,photo,fact}=data;
  return {id:'nature',day:f.first,title:'观海手记 · '+f.name,score:count+' / '+list.length,unit:'种',photo,date,
    value:count,venue:venue('reef').name,player:player?.name||'晴湾泳友',summary:fact,
    message:'《晴湾泳社》我在鲸歌岛遇见了'+f.name+'，已经发现 '+count+' 种海洋生物。'+fact};
}
function naturePanel({s,host,view,club,audio,open,close,top,image,goFromClub,record,say,refresh}){
  const page=()=>guidePage(club,top(),image,host.photos?.list());
  function select(id){
    if(!club.nature().list.some(f=>f.id===id))return;
    top().animal=id;top().frame=0;
    if(club.readSpecies(id))record('nature',{action:'read',subject:id});
  }
  function enter(){
    if(club.active&&(!s.reef||s.race))return;
    open('nature');
    const p=top();
    select(s.reef&&s.sighting?.id||page().animal.id);
    host.photos?.open().then(()=>{if(top()===p)refresh();});
  }
  const actions={close,select,
    tide(){
      if(!club.setTide(!club.ledger.tide))return;
      view.invalidate?.();
      if(s.reef)audio();
      say(club.ledger.tide?'鲸歌岛已入夜':'鲸歌岛已切回白天','good');
      record('nature',{action:'tide',enabled:club.ledger.tide});
    },
    photo(){top().frame=page().frame+1;},
    card(){
      const d=page();
      if(d.animal.first!=null)open('report',{data:speciesCard(d,host.player?.())});
    },
    swim(){
      if(!club.active&&!page().locked)goFromClub('reef');
    }
  };
  return {enter,actions,screen:()=>['renderNature',page()]};
}
module.exports={naturePanel,guidePage,speciesCard};
