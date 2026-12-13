'use strict';
// Wrist and nail catalog, inventory and one equipped item per slot.
// `look.model` names a wrist model (art/gear/<id>, worn on the left wrist for bands, the right for watches),
// `look.gear` one of the two procedural bands drawn with the arm (0 deep weave, 1 coral cord) and `look.nail`
// a lacquer in src/hands.js.
const {obj}=require('./profile.js');
// `wrist` slots make up the wrist collection that achievements count; an `optional` slot may be left empty.
// The wardrobe opens with the always-worn band.
const SLOTS=[{id:'band',name:'手环',wrist:true},{id:'watch',name:'手表',wrist:true,optional:true},{id:'nail',name:'美甲',optional:true}];
const RARITY=['','普通','精良','稀有','史诗','传说'];
const SOURCES=['starter','shop','signin','achievement','level','chest'];
const CATALOG=[
  // id, slot, name, rarity, source, price (shop) or coin value, look
  ['deep_weave','band','深海织带',1,'starter',0,{gear:0}],
  ['coral_cord','band','珊瑚红绳',1,'shop',60,{gear:1}],
  ['jade_ring','band','碧玉金环',2,'shop',180,{model:'jade_ring'}],
  ['tide_chain','band','潮汐银链',2,'shop',360,{model:'tide_chain'}],
  ['corona','band','日冕腕甲',3,'signin',900,{model:'corona'}],
  ['aurora_trail','band','极光星轨',4,'shop',2400,{model:'aurora_trail'}],
  ['shell_braid','band','贝壳编绳',1,'shop',40,{model:'shell_braid'}],
  ['sea_glass','band','海玻璃串',2,'signin',240,{model:'sea_glass'}],
  ['lantern_cord','band','渔火绳结',2,'chest',200,{model:'lantern_cord'}],
  ['ember_thread','band','赤岩焰绳',3,'shop',1200,{model:'ember_thread'}],
  ['lighthouse','band','灯塔铜环',3,'achievement',800,{model:'lighthouse'}],
  ['koi_scale','band','锦鲤鳞环',4,'level',2000,{model:'koi_scale'}],
  ['moon_well','band','月井玉镯',5,'shop',6000,{model:'moon_well'}],
  ['dive_basic','watch','浅滩潜水表',1,'shop',80,{model:'dive_basic'}],
  ['lap_timer','watch','计圈秒表',2,'shop',260,{model:'lap_timer'}],
  ['rain_dial','watch','听雨表盘',3,'shop',1000,{model:'rain_dial'}],
  ['reef_chrono','watch','珊瑚计时码表',3,'chest',900,{model:'reef_chrono'}],
  ['abyss_gauge','watch','深海压力表',4,'shop',3000,{model:'abyss_gauge'}],
  ['aurora_compass','watch','极光罗盘表',4,'achievement',2500,{model:'aurora_compass'}],
  ['tide_tourbillon','watch','潮汐陀飞轮',5,'shop',8000,{model:'tide_tourbillon'}],
  ['dawn_regatta','watch','晨赛冠军表',5,'level',5000,{model:'dawn_regatta'}],
  // Nail lacquers: `nail` is the preset the renderer paints, `color` a swatch for interfaces and
  // `finish` how that swatch is drawn ('pearl' adds an iridescent sheen; plain gloss otherwise).
  ['nail_nude','nail','裸粉',1,'starter',0,{nail:'nude',color:'#e9a3a6'}],
  ['nail_tea','nail','奶茶',2,'shop',180,{nail:'tea',color:'#b08b7e'}],
  ['nail_red','nail','正红',2,'shop',280,{nail:'red',color:'#cc2a31'}],
  ['nail_haze','nail','雾霾蓝',2,'shop',360,{nail:'haze',color:'#8fa3b8'}],
  ['nail_green','nail','墨绿',3,'shop',900,{nail:'green',color:'#1f5143'}],
  ['nail_cherry','nail','车厘子',3,'shop',1100,{nail:'cherry',color:'#7d1a2e'}],
  ['nail_pearl','nail','珠光白',4,'shop',2400,{nail:'pearl',color:'#f1ece6',finish:'pearl'}],
  ['nail_mermaid','nail','人鱼姬',4,'shop',3000,{nail:'mermaid',color:'#4fc4b4',finish:'pearl'}]
].map(([id,slot,name,rarity,source,value,look])=>({
  id,slot,name,rarity,source,value,price:source==='shop'?value:null,look
}));
const ITEMS=Object.create(null);
for(const item of CATALOG)ITEMS[item.id]=item;
const STARTER='deep_weave';
// Owned by every profile from the start.
const STARTERS=CATALOG.filter(i=>i.source==='starter').map(i=>i.id);
const SLOT=Object.fromEntries(SLOTS.map(s=>[s.id,s]));
// Coins paid instead of an item already owned.
const refund=item=>Math.max(10,Math.round(item.value*.02)*10);
function normalize(raw){
  const o=obj(raw),owned=Object.fromEntries(STARTERS.map(id=>[id,1])),equipped={};
  for(const id of Object.keys(obj(o.owned)))if(ITEMS[id])owned[id]=1;
  for(const s of SLOTS){
    const id=obj(o.equipped)[s.id],item=ITEMS[id];
    if(item&&item.slot===s.id&&owned[id])equipped[s.id]=id;
  }
  if(!equipped.band)equipped.band=STARTER;
  // A wish points to one purchasable item. No currency is reserved for it.
  const wish=typeof o.wish==='string'&&ITEMS[o.wish]?.price&&!owned[o.wish]?o.wish:'';
  return {owned,equipped,wish};
}
function createShop(state){
  const owns=id=>Object.prototype.hasOwnProperty.call(state.owned,id);
  // Adds an item. Returns false when the caller should pay `refund(item)` instead.
  function grant(id){
    const item=ITEMS[id];
    if(!item||owns(id))return false;
    state.owned[id]=1;
    if(state.wish===id)state.wish='';
    return true;
  }
  function priceOf(id){
    const item=ITEMS[id];
    return item&&item.price!=null&&!owns(id)?item.price:null;
  }
  function equip(id){
    const item=ITEMS[id];
    if(!item||!owns(id))return false;
    state.equipped[item.slot]=id;return true;
  }
  // Empties an optional slot. False for the band, which is always worn, and for a slot already empty.
  function unequip(slot){
    if(!SLOT[slot]||!SLOT[slot].optional||!state.equipped[slot])return false;
    delete state.equipped[slot];return true;
  }
  function worn(slot,trial){
    const t=ITEMS[trial];
    return t&&t.slot===slot?t:ITEMS[state.equipped[slot]]||null;
  }
  // The wrist collection: lacquers are owned and worn like the rest but are not counted here.
  const ownedItems=()=>CATALOG.filter(i=>owns(i.id)&&SLOT[i.slot].wrist);
  function list(trial){
    return CATALOG.map(i=>({
      id:i.id,slot:i.slot,name:i.name,rarity:i.rarity,rarityName:RARITY[i.rarity],source:i.source,
      price:i.price,onSale:i.price!=null,owned:owns(i.id),
      equipped:state.equipped[i.slot]===i.id,trial:trial===i.id,wished:i.id===state.wish,look:{...i.look}
    }));
  }
  return {owns,grant,priceOf,equip,unequip,worn,list,
    owned:()=>ownedItems().length,
    rare:()=>ownedItems().filter(i=>i.rarity>=3).length,
    complete:slot=>CATALOG.filter(i=>i.slot===slot&&owns(i.id)).length};
}
module.exports={createShop,normalize,CATALOG,ITEMS,SLOTS,RARITY,SOURCES,STARTER,STARTERS,refund};
