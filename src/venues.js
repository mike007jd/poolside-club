'use strict';
// Venue registry. `index` selects per-venue tables in render; `note` names the water moment.
const VENUES=[
  ['sunset','落日湾','SUNSET BAY',25,5,'迎着夕阳换气，拾起海面碎金','拾光',1],
  ['rain','听雨庭','RAIN GARDEN',15,3,'游到庭中，松手听一场檐雨','檐下',2],
  ['baths','蓝穹浴场','AZURE BATHS',35,9,'在中拱交替划水，点亮穹顶星纹','穹顶星芒',4],
  ['station','悬海站','PELAGIC STATION',50,6,'蹬壁后滑行，让灯带追上你','深海脉冲',6],
  ['aurora','极光环湖','AURORA LAKE',100,4,'随水道绕岛，三次换气点亮极光','极昼',9],
  ['canyon','赤岩温泉','AMBER SPRINGS',40,5,'连划八次，让霞光穿过峡谷','流霞',12],
  ['reef','鲸歌岛','WHALESONG ISLE',150,12,'在自由泳中长按下潜，听见鲸歌','鲸歌',5]
].map(([id,name,en,length,edge,hint,note,unlockLevel],index)=>
  ({id,name,en,length,edge,hint,note,unlockLevel,index,origin:index===0?10/3.55:0,loop:id==='aurora'||id==='reef'}));
// Photo strip, swipe selection and album follow unlocks. Keep rendering and daily course indices stable.
const GALLERY=VENUES.slice().sort((a,b)=>a.unlockLevel-b.unlockLevel);
const unlockHint=v=>v.id==='reef'?'签到 2 天或泳社 '+v.unlockLevel+' 级':'泳社 '+v.unlockLevel+' 级开放';
const BY_ID=Object.fromEntries(VENUES.map(v=>[v.id,v]));
const [BAY,GARDEN,BATHS,STATION,LAKE,CANYON,REEF]=VENUES;
const venue=id=>typeof id==='string'&&Object.prototype.hasOwnProperty.call(BY_ID,id)?BY_ID[id]:null;
module.exports={VENUES,GALLERY,BY_ID,venue,unlockHint,BAY,GARDEN,BATHS,STATION,LAKE,CANYON,REEF};
