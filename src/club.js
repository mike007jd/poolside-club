'use strict';
const BAY={name:'落日湾',id:'sunset',length:25,edge:5,origin:10/3.55};
const GARDEN={name:'听雨庭',id:'rain',length:15,edge:3,origin:0};
const OPEN=50,FREE=60,PASS=250;
const metres=n=>Number.isFinite(n)?Math.max(0,n):0;

// The host supplies the clock and persistence. The simulation owns the ledger.
// The isolated art preview has its own ledger and never touches the player's save.
function createClub(host={},preview=false){
  const saved=preview?{}:host.load?host.load():{};
  const day=()=>host.date?host.date():'session';
  const ledger={
    total:metres(saved.total),today:metres(saved.today),used:Math.min(FREE,metres(saved.used)),
    date:saved.date,light:!!saved.light,rain:!!saved.rain,calm:!!saved.calm
  };
  function flush(){
    if(!preview&&host.save)host.save({...ledger});
  }
  // An existing swim can cross midnight. Only the next visit needs a new ticket.
  let inGarden=false,carry=false,late=false;
  function visit(venue){inGarden=venue===GARDEN;carry=false;}
  function refresh(){
    const d=day();
    late=!!(host.late&&host.late());
    if(ledger.date!==d){
      carry=inGarden;ledger.date=d;ledger.today=0;flush();
    }
  }
  refresh();
  function record(garden,delta){
    if(!(delta>0))return;
    const previous=Math.floor(ledger.total);
    if(garden&&!club.unlimited)ledger.used=Math.min(FREE,ledger.used+delta);
    ledger.total+=delta;ledger.today+=delta;
    if(previous!==Math.floor(ledger.total))flush();
  }
  function collect(key){
    if(!ledger[key]){ledger[key]=true;flush();}
  }
  const club={ledger,preview,record,collect,refresh,flush,visit,
    get carry(){return carry;},
    get late(){return late;},
    get unlimited(){return preview||club.pass||late||carry;},
    get pass(){return ledger.today>=PASS-1e-6;},
    get built(){return preview||ledger.total>=OPEN-1e-6;},
    get remaining(){return Math.max(0,FREE-ledger.used);},
    get admitted(){return club.built&&(club.unlimited||club.remaining>1e-6);},
    get needed(){return Math.max(0,Math.ceil((club.built?PASS-ledger.today:OPEN-ledger.total)-1e-6));}
  };
  return club;
}
module.exports={createClub,BAY,GARDEN,OPEN,FREE,PASS};
