'use strict';
// The first time each guest is received, they write back the following club morning.
// No expiry or streak reset. A visit is free to retry until the specific request is met.
const {obj,whole}=require('./profile.js');
const {venue}=require('../venues.js');
const LETTERS=[
  ['beam','reef',1,'海龟也会等人','sightings',2,'同一圈遇见两种海洋动物',
    '第一次游到五十米那天，你等了我好久。今天换我在灯塔下面等你。先潜下去看看，海龟还在那里。',
    '海龟先到了。我们浮上来的时候，又有一双鳍划开了水面。原来我也能带路了。'],
  ['bob','baths',0,'信封里的蓝','notes',1,'在中拱下连续划水，点亮星纹',
    '我寄出去的那张照片，收信人说没见过这样的蓝。去穹顶下游一趟吧，这次我想把星星也装进去。',
    '这次我只寄了一张空信封。等她到这里，我们一起把眼前的蓝填进去。'],
  ['veteran','rain',1,'老位置','float',6,'在庭院中央松手静浮 6 秒',
    '老搭档出院了。他还不能下水，说想坐在廊下听听雨。游到中间，停一会儿，就能听到他敲着拐杖打拍子。',
    '他说，雨停了就轮到他下水。你听，廊下那根拐杖已经不响了。'],
  ['goggles','sunset',1,'离墙的瞬间','kicks',1,'双圈重合时轻点，完美蹬壁 1 次',
    '接力那天，教练说我的转身终于像样了。落日湾的最后一条道空着，来试试脚底发力的那一刻。',
    '我们看了两遍回放。最漂亮的地方，是两个人都没再划水，却还在往前走。'],
  ['ponytail','aurora',0,'给雪山的台词','breaths',6,'在极光环湖换气 6 次',
    '试镜过了。导演问我，停顿的时候在想什么。我说在等下一口气。今晚带着这段台词，去雪山下念给你听。',
    '念到最后一句的时候，天忽然亮起来。我什么都没说，你却笑了。'],
  ['whitecap','baths',1,'水底节拍器','chain',16,'用自由泳左右交替连划 16 次',
    '新曲缺一段前奏。我把录音笔放在蓝穹浴场的池边，你能像那天一样，连着给我十六拍吗？',
    '前奏留下了你的水声，还有最后那句很轻的“再来一次”。'],
  ['curls','canyon',0,'停电后的傍晚','strokes',32,'在温泉里划水 32 次',
    '电工问我还要不要加装一盏灯。先来峡谷游到傍晚吧。我想让你看看，石头自己发亮的样子。',
    '工作室最后装了一扇窗。日落前的几分钟，桌上也是这种颜色。'],
  ['dawn','station',1,'寄到海底','turns',2,'在悬海站折返 2 次',
    '听说这座车站从来不发车。要不要陪我来回游一趟，看看尽头的灯到底是给谁留的？',
    '原来那些灯一路亮回来，是为了告诉水面上的人，我们平安到站了。'],
  ['freckles','reef',0,'长大一点的海','meters',115,'沿鲸歌岛游到 115 米',
    '弟弟把灯塔画在了本子上。可他画的鲸比岛还大。我想去听一听它的声音，看看他有没有夸张。',
    '有那么一瞬间，整座岛都安静了。翻开画册，我悄悄把鲸又画大了一点。'],
  ['lifeguard','sunset',0,'把力气留给水','glides',5,'蛙泳时双圈重合松手，完美蹬腿 5 次',
    '这张训练单只有一行字。双手伸出去，把身体交给水。按住，等圈合上再松手，看看能滑多远。',
    '学员都来问，为什么今天下课这么早。我说你已经学会放慢了。'],
  ['racer','canyon',1,'峡谷里的回声','swift0',12,'保持均速 1.8 m/s 游 12 米',
    '我还欠你一杯咖啡。今天不带秒表，听两边石壁的回声，听它们什么时候连成一片。',
    '回程我绕了一点远路，给你带了那杯咖啡。你没发觉，我手里一直握着两只杯子。'],
  ['medal','aurora',2,'没有终点线','laps',1,'在极光环湖绕岛一圈',
    '我把奖牌留在家里了。绕过松林，再绕过雪山。跑道都有终点，只有这里还可以再往前。',
    '再回到出发的地方，我们谁也没问成绩。明天，还是这里见。']
].map(([face,place,index,title,stat,goal,task,body,ending],i)=>({
  face,venue:place,card:place+'_'+index,title,stat,goal,task,body,ending,coins:60+10*Math.floor(i/3)
}));
const BY_FACE=Object.create(null);
for(const l of LETTERS)BY_FACE[l.face]=l;
function normalize(raw){
  const store={};
  for(const {face} of LETTERS){
    const entry=obj(obj(raw)[face]);
    if(!Number.isSafeInteger(entry.day))continue;
    const done=Number.isSafeInteger(entry.done)&&entry.done>=entry.day?entry.done:null;
    store[face]={day:entry.day,opened:!!entry.opened,done,claimed:done!=null&&!!entry.claimed};
  }
  return store;
}
function mailbox(state,guests,read){
  const names=Object.create(null);
  for(const g of guests)names[g.face]=g.name;
  function send(face,day){
    if(!BY_FACE[face]||state[face])return false;
    state[face]={day:day+1,opened:false,done:null,claimed:false};
    return true;
  }
  function letter(face,day){
    const def=BY_FACE[face],entry=def&&state[face];
    if(!entry)return null;
    const ready=entry.day<=day,complete=entry.done!=null;
    return {...def,...entry,name:names[face],place:venue(def.venue).name,
      ready,complete,unread:ready&&!entry.opened,due:complete&&!entry.claimed,
      progress:Math.min(def.goal,whole(read('session.'+def.stat+':'+def.venue)))};
  }
  function open(face,day){
    if(!letter(face,day)?.unread)return false;
    state[face].opened=true;return true;
  }
  function accepts(face,place,day){
    const item=letter(face,day);
    return !!item&&item.ready&&!item.complete&&item.venue===place;
  }
  function finish(face,place,day){
    if(!accepts(face,place,day))return false;
    const item=letter(face,day);
    if(item.progress<item.goal)return false;
    Object.assign(state[face],{done:day,opened:true});
    return true;
  }
  function claim(face,day){
    const item=letter(face,day);
    if(!item?.due)return 0;
    state[face].claimed=true;return item.coins;
  }
  function list(day){
    const group=x=>x.due?0:x.unread?1:x.complete?4:x.ready?2:3;
    const items=Object.keys(state).map(face=>letter(face,day)).sort((a,b)=>group(a)-group(b)||b.day-a.day);
    return {items,total:LETTERS.length,completed:items.filter(x=>x.complete).length,
      alert:items.find(x=>x.unread||x.due),tomorrow:items.find(x=>!x.ready)};
  }
  return {send,open,accepts,finish,claim,list,letter};
}
module.exports={LETTERS,normalize,mailbox};
