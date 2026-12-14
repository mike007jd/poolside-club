'use strict';
// Event edges, not pointer events. A buffered arm doesn't make a second splash
// until it actually starts moving. The two arms of one beat share one haptic.
function swimFeedback({club,host,sound,screens}){
  let arms,lastCue,duo,perfect,sprint,chain,started,strong,previousBuzz,lastBell;
  const tone=(s,key,gain,pitch=1)=>{if(s.ambient)sound.play?.(key,gain,pitch);};
  function frame(s,node,zen=false){
    const p=s.pace,t=s.time;
    if(arms!==s.arms){
      arms=s.arms;started=[0,0];strong=[0,0];
      lastCue=null;duo=perfect=sprint=previousBuzz=lastBell=-10;chain=0;
    }
    let haptic='',burst='',mask=0,hard=0;
    const cue=s.race?.cue||(s.mode==='swim'&&s.scull?s.scull.cue:s.entry?.tap);
    if(cue&&lastCue!==cue){
      lastCue=cue;
      if(cue.kind!=='miss'&&t-cue.at<.35){
        const hit=cue.perfect||cue.grade===2;
        haptic=hit?'heavy':'medium';
        if(cue.grade===2){
          burst='kick';
          if(!zen){tone(s,'beat',.76,1.25);lastBell=t;}
        }
      }
    }
    for(let i=0;i<2;i++){
      const a=arms[i];
      if(started[i]!==a.serial){
        started[i]=a.serial;
        if(a.active){mask|=1<<i;haptic||='light';}
      }
      if(!s.scull&&a.active&&a.phase<.48&&a.power>=1.04&&strong[i]!==a.serial){
        strong[i]=a.serial;hard|=1<<i;
      }
    }
    if(sprint!==p.sprintAt){
      sprint=p.sprintAt;
      if(t-sprint<.25){burst='sprint';haptic||='medium';}
    }
    if(duo!==p.duoAt){
      duo=p.duoAt;
      if(t-duo<.25){burst='duo';haptic='medium';}
    }
    if(!zen&&burst&&burst!=='kick')tone(s,'jet',burst==='duo'?.8:.61,s.mode==='turn'?.91:1.06);
    const level=s.chain>=4&&s.chain%4===0&&chain!==s.chain;
    if(!zen&&(level||p.perfectAt!==perfect&&t-p.perfectAt<.25)&&t-lastBell>.58&&!burst&&!s.race?.marks?.length){
      // Major triad up to the octave. Long swims stay at the last pitch after 16 strokes.
      tone(s,'beat',level?.37:.55,[1,1.26,1.5,2][Math.min(3,Math.max(0,Math.floor(s.chain/4)-1))]);
      lastBell=t;
    }
    perfect=p.perfectAt;chain=s.chain;
    if(haptic&&t-previousBuzz>.095){
      if(host.vibrate&&club.settings.vibrate)host.vibrate(haptic);
      previousBuzz=t;
    }
    if(!zen&&(mask||hard||burst||level))screens.strokeFx?.(node,{mask,hard,burst,level,calm:club.ledger.calm});
  }
  return frame;
}
module.exports={swimFeedback};
