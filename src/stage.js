'use strict';
// The gallery and a paused visit work immediately. Install the swimmer, arm kinematics
// and water simulation into this same state when the local 3D runtime is available.
const {BAY,GARDEN,BATHS,STATION,LAKE,CANYON,REEF,VENUES}=require('./venues.js');
const {MAX_SPEED}=require('./race.js');
const {newScull,reefState,newDrill}=require('./swim-state.js');
function createStage(sound,club){
  const settings=club.settings;
  const s={club,music:settings.music,ambient:settings.ambient,clock:0,
    get soundscape(){return this.reef&&club.ledger.tide?'tide':this.venue.id;}};
  let motion;
  function install(create){
    if(!motion)motion=create(sound,s);
  }
  function cancel(){motion?.cancel();}
  // Back to the start of the venue the club says the player is in. A preview is always in its pool;
  // a saved visit comes back paused, anything else is the gallery.
  function standby(){
    const active=club.active;
    const venue=VENUES.find(v=>v.id===(active||club.preview))||BAY;
    enter(venue);
    if(club.preview&&!active)club.admit(venue.id);
    if(active&&!club.preview){
      const v=club.session(),m=v.meters;
      s.race=club.race;
      s.drill=newDrill(v.drill,m,v.progress);
      s.distance=m;s.lengths=Math.floor(m/venue.length);s.advance=m-s.lengths*venue.length;
      s.heading=venue.loop||s.lengths%2===0?1:-1;
      s.body=s.heading<0?Math.PI:0;s.yaw=s.body;
      s.z=venue.loop?-m:s.heading*(venue.length/2-.82)*(1-2*s.advance/venue.length);
      if(v.drill==='escort'&&m>=venue.length){
        s.heading=1;s.body=s.yaw=0;s.advance=venue.length;s.z=.643-venue.length/2;
      }
      s.pace.top=v.speed;
      if(v.discovered)s.sceneLength=s.glintLength=s.lengths;
      if(s.reef){s.seen=v.seen.slice();s.dove=!!v.discovered;}
      s.water?.reset(s);
    }
    s.stage=club.preview?'swim':active?'paused':'gallery';
    sound.stop();
  }
  // Gallery camera on `venue`. Its meshes and textures must be loaded (render.prepare).
  function show(venue){
    if(sound.depth)sound.depth(0);
    enter(venue);s.stage='gallery';
    sound.layers(s.ambient,s.music,s.soundscape);
  }
  // Into the water of the venue on screen, or back into it from a pause. The club must have admitted the player.
  function dive(){
    if(!motion||club.active!==s.venue.id||s.stage==='swim')return false;
    if(s.stage==='gallery'){
      s.age=0;s.race=club.race;
      s.drill=newDrill(club.session()?.drill);
      // Ranked runs all use the same alternating stroke and wall rules.
      s.scull=!s.race&&club.ledger.breast?newScull():null;
      s.water.tick(s,0);
    }
    cancel();s.stage='swim';
    sound.layers(s.ambient,s.music,s.soundscape);
    return true;
  }
  function pause(){
    if(s.stage!=='swim')return false;
    cancel();club.track('pause',{venue:s.venue.id});s.stage='paused';
    return true;
  }
  function switchStroke(){
    if(s.stage!=='paused'||s.mode==='turn'||s.race||s.drill||club.preview)return false;
    cancel();
    club.setSetting('breast',!s.scull);
    s.scull=club.ledger.breast?newScull():null;
    s.styleAt=s.time;
    s.chain=0;motion?.resetStroke();
    for(const a of s.arms){a.phase=1;a.active=a.hit=false;a.track=a.draw=a.drag=a.steer=0;a.probes.length=0;}
    s.pace.duoAt=-10;s.pace.gear=s.pace.spm=s.pace.rhythm=0;s.pace.tempo=1;s.pace.zone='glide';s.pace.winded=s.pace.perfect=false;
    s.water?.tick(s,0);
    return true;
  }
  // Re-reads the sound settings.
  function audio(){
    const set=club.settings;
    s.ambient=set.ambient;s.music=set.music;
    // Settings can be opened before the first venue or swimmer exists.
    if(s.stage==='gallery'&&!club.hand)return;
    sound.layers(s.ambient,s.music,s.soundscape);
  }
  function enter(venue){
    const end=venue.length/2-.82;
    Object.assign(s,{
      venue,rain:venue===GARDEN,baths:venue===BATHS,station:venue===STATION,lake:venue===LAKE,canyon:venue===CANYON,reef:venue===REEF,
      ...reefState(),
      scull:club.active&&!club.race&&club.ledger.breast?newScull():null,styleAt:-10,fitting:null,
      chain:0,breaths:0,sceneAt:-12,sceneLength:-1,
      stillness:0,quietAt:-10,age:0,
      mode:'idle',drill:null,race:null,photo:null,seek:'',time:0,x:0,baseY:.186,y:.186,z:venue.loop?0:end,yaw:0,body:0,roll:0,pitch:-.085,
      lessonStart:null,distance:0,lengths:0,speed:0,advance:0,turn:0,heading:1,
      started:-1,glintAt:-10,glintLength:-1,glint:0,
      bank:0,burst:0,touch:0,touchSide:0,somersault:0,twist:0,tuck:0,streamline:0,entry:null,
      arms:[-1,1].map(side=>({side,bones:new Float32Array(25),phase:1,active:false,power:0,queued:0,serial:0,variant:0,track:0,steer:0,draw:0,drag:0,probes:[]})),
      beads:Array.from({length:16},()=>({x:0,y:0,r:0,a:0,length:1,life:2,fall:0,seed:0})),
      dive:0,wet:false,sunk:-10,emerged:-10,breathe:0,
      // Read by the interface every frame. `*At` are s.time stamps of one-shot cues, each with a counter.
      pace:{gear:0,zone:'glide',spm:0,top:0,max:MAX_SPEED,tempo:1,stamina:1,winded:false,rhythm:0,perfect:false,
        duoAt:-10,duo:'',duoLimit:0,perfectAt:-10,perfects:0,sprintAt:-10,sprints:0,windedAt:-10,rushedAt:-10}
    });
    motion?.reset();
  }
  function tick(dt){
    if(s.portrait||club.busy)return;
    s.clock+=dt;
    if(s.stage!=='swim'){
      if(s.stage==='gallery')s.time+=dt;
      return;
    }
    motion.tick(dt);
  }
  standby();
  return {s,install,standby,show,dive,pause,switchStroke,audio,tick,cancel,
    startRound(){motion?.startRound();},input(type,x,y,id){motion?.input(type,x,y,id);}};
}
module.exports={createStage};
