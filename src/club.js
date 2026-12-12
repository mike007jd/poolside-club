'use strict';
const BAY={name:'落日湾',id:'sunset',length:25,edge:5,origin:10/3.55,trial:0};
const GARDEN={name:'听雨庭',id:'rain',length:15,edge:3,origin:0,trial:60};
const BATHS={name:'蓝穹浴场',id:'baths',length:35,edge:9,origin:0,trial:70};
const VENUES=[BAY,GARDEN,BATHS];
const OPEN=50,SECOND=200,PASS=250;
const metres=n=>Number.isFinite(n)?Math.max(0,n):0;

// Trial distance belongs to a venue. The day pass belongs to the swimmer.
function createClub(host={},preview=false){
  const saved=preview?{}:host.load?host.load():{};
  const day=()=>host.date?host.date():'session';
  const ledger={
    total:metres(saved.total),today:metres(saved.today),used:Math.min(GARDEN.trial,metres(saved.used)),
    bathsUsed:Math.min(BATHS.trial,metres(saved.bathsUsed)),first:saved.first||(saved.used||saved.rain?'rain':''),
    date:saved.date,light:!!saved.light,rain:!!saved.rain,fish:!!saved.fish,calm:!!saved.calm
  };
  function flush(){if(!preview&&host.save)host.save({...ledger});}
  let current=BAY,carry=false,late=false;
  function visit(venue){
    current=venue;carry=false;
    if(venue!==BAY&&!ledger.first){ledger.first=venue.id;flush();}
  }
  function refresh(){
    const d=day();
    late=!!(host.late&&host.late());
    if(ledger.date!==d){
      carry=current!==BAY;ledger.date=d;ledger.today=0;flush();
    }
  }
  refresh();
  function record(delta){
    if(!(delta>0))return;
    const previous=Math.floor(ledger.total);
    if(current!==BAY&&!club.unlimited){
      const key=current===GARDEN?'used':'bathsUsed';
      ledger[key]=Math.min(current.trial,ledger[key]+delta);
    }
    ledger.total+=delta;ledger.today+=delta;
    if(previous!==Math.floor(ledger.total))flush();
  }
  function collect(key){if(!ledger[key]){ledger[key]=true;flush();}}
  function unlockAt(v){return !ledger.first||v.id===ledger.first?OPEN:SECOND;}
  function needed(v){return Math.max(0,Math.ceil(unlockAt(v)-ledger.total-1e-6));}
  function remaining(v){return Math.max(0,v.trial-(v===GARDEN?ledger.used:ledger.bathsUsed));}
  function admitted(v){
    return v===BAY||!!preview||(!needed(v)&&(late||club.pass||remaining(v)>1e-6));
  }
  const club={ledger,preview,record,collect,refresh,flush,visit,admitted,remaining,needed,
    get carry(){return carry;},
    get late(){return late;},
    get unlimited(){return !!preview||club.pass||late||carry;},
    get pass(){return ledger.today>=PASS-1e-6;},
    get toPass(){return Math.max(0,Math.ceil(PASS-ledger.today-1e-6));}
  };
  return club;
}
module.exports={createClub,BAY,GARDEN,BATHS,VENUES,OPEN,SECOND,PASS};
