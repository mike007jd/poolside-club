'use strict';
// Wrist catalog, inventory and one equipped item per slot.
// `look.gear` selects the band shader variant; items without a model are `ready:false`.
const {obj}=require('./profile.js');
const SLOTS=[{id:'band',name:'手环'},{id:'watch',name:'手表'}];
const RARITY=['','普通','精良','稀有','史诗','传说'];
const SOURCES=['starter','shop','signin','achievement','level','chest'];
const CATALOG=[
  // id, slot, name, rarity, source, price (shop) or coin value, look
  ['deep_weave','band','深海织带',1,'starter',0,{gear:0,base:'#283d4c',trim:'#c5d9de'}],
  ['coral_cord','band','珊瑚红绳',1,'shop',60,{gear:1,base:'#d4352c',trim:'#ffd176'}],
  ['jade_ring','band','碧玉金环',2,'shop',180,{gear:2,base:'#159e86',trim:'#ffdb83'}],
  ['tide_chain','band','潮汐银链',2,'shop',360,{gear:3,base:'#ccddea',trim:'#4483a9'}],
  ['corona','band','日冕腕甲',3,'signin',660,{gear:4,base:'#dc8b24',trim:'#ffeda7'}],
  ['aurora_trail','band','极光星轨',4,'shop',1400,{gear:5,base:'#493f96',trim:'#5bf9ea'}],
  ['shell_braid','band','贝壳编绳',1,'shop',40,null],
  ['sea_glass','band','海玻璃串',2,'shop',240,null],
  ['lantern_cord','band','渔火绳结',2,'chest',200,null],
  ['ember_thread','band','赤岩焰绳',3,'shop',820,null],
  ['lighthouse','band','灯塔铜环',3,'achievement',600,null],
  ['koi_scale','band','锦鲤鳞环',4,'level',1200,null],
  ['moon_well','band','月井玉镯',5,'shop',3600,null],
  ['dive_basic','watch','浅滩潜水表',1,'shop',80,null],
  ['lap_timer','watch','计圈秒表',2,'shop',260,null],
  ['rain_dial','watch','听雨表盘',3,'shop',720,null],
  ['reef_chrono','watch','珊瑚计时码表',3,'chest',700,null],
  ['abyss_gauge','watch','深海压力表',4,'shop',1800,null],
  ['aurora_compass','watch','极光罗盘表',4,'achievement',1500,null],
  ['tide_tourbillon','watch','潮汐陀飞轮',5,'shop',4800,null],
  ['dawn_regatta','watch','晨赛冠军表',5,'level',3000,null]
].map(([id,slot,name,rarity,source,value,look])=>({
  id,slot,name,rarity,source,value,price:source==='shop'?value:null,look,ready:!!look
}));
const ITEMS=Object.fromEntries(CATALOG.map(i=>[i.id,i]));
const STARTER='deep_weave';
// Coins paid instead of an item already owned or not yet modelled.
const refund=item=>Math.max(10,Math.round(item.value*.05)*10);
function normalize(raw){
  const o=obj(raw),owned={[STARTER]:1},equipped={};
  for(const id of Object.keys(obj(o.owned)))if(ITEMS[id]&&ITEMS[id].ready)owned[id]=1;
  for(const s of SLOTS){
    const id=obj(o.equipped)[s.id],item=ITEMS[id];
    if(item&&item.slot===s.id&&owned[id])equipped[s.id]=id;
  }
  if(!equipped.band)equipped.band=STARTER;
  return {owned,equipped};
}
function createShop(state){
  const owns=id=>!!state.owned[id];
  // Adds an item. Returns false when the caller should pay `refund(item)` instead.
  function grant(id){
    const item=ITEMS[id];
    if(!item||!item.ready||owns(id))return false;
    state.owned[id]=1;return true;
  }
  function priceOf(id){
    const item=ITEMS[id];
    return item&&item.ready&&item.price!=null&&!owns(id)?item.price:null;
  }
  function equip(id){
    const item=ITEMS[id];
    if(!item||!owns(id)||!item.ready)return false;
    state.equipped[item.slot]=id;return true;
  }
  function worn(slot,trial){
    const t=ITEMS[trial];
    return t&&t.slot===slot&&t.ready?t:ITEMS[state.equipped[slot]]||null;
  }
  const ownedItems=()=>CATALOG.filter(i=>owns(i.id));
  const readyIn=slot=>CATALOG.filter(i=>i.slot===slot&&i.ready);
  function list(trial){
    return CATALOG.map(i=>({
      id:i.id,slot:i.slot,name:i.name,rarity:i.rarity,rarityName:RARITY[i.rarity],source:i.source,
      price:i.price,ready:i.ready,onSale:i.ready&&i.price!=null,owned:owns(i.id),
      equipped:state.equipped[i.slot]===i.id,trial:trial===i.id,look:i.look&&{...i.look}
    }));
  }
  return {owns,grant,priceOf,equip,worn,list,readyIn,
    owned:()=>ownedItems().length,
    rare:()=>ownedItems().filter(i=>i.rarity>=3).length,
    complete:slot=>readyIn(slot).filter(i=>owns(i.id)).length};
}
module.exports={createShop,normalize,CATALOG,ITEMS,SLOTS,RARITY,SOURCES,STARTER,refund};
