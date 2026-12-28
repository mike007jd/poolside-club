'use strict';
// Each digit owns a local pose. Metacarpal abduction, opposition and flexion
// have different phase offsets; the last joint trails the middle phalanx.
const {sin,PI}=Math;
const {gate}=require('./turn.js');
const bump=t=>t>0&&t<1?sin(PI*t)**2:0;
const relax=[.153,.204,.304,.388],fan=[.094,.016,-.067,-.167];
const lead=[.044,.026,.012,0],linger=[0,.019,.047,.069];
const FLEX=[.391,.637,.337],DRIFT=[.46,.69,.41],TUCK=[.22,.31,.17],REACH=[.012,.023,.018],CLOSED=[-.081,-.019,.045,.112];
function fingers(s,i,brace,contact){
  const a=s.arms[i],time=s.time,t=a.phase,side=a.side;
  const bones=a.bones;
  const reach=side===s.touchSide?s.touch:s.scull&&!s.turn ? .96-.47*bump((t-.08)/.4) : s.streamline+contact;
  const grip=a.draw*.065+.055*(a.power-.79);
  const floating=gate(.161,0,Math.min(t,1-t));
  const flutter=1.79*time+side*1.14;
  const rest=s.turn?s.tuck:0;
  const glide=s.scull?0:Math.min(1,s.speed)*floating;
  const loose=1-.76*Math.max(brace,glide);
  const cup=s.scull?bump((t-.121)/.26):bump((t-.131)/.287);
  for(let f=0;f<4;f++){
    const o=f*5;
    const idle=relax[f]+(.086+.02*f)*sin(flutter-f*.773)+.039*sin(3.71*time+.81*f+side);
    const drift=floating*idle*loose*(1-reach);
    const loading=bump((t-.086-lead[f])/.29);
    const dorsal=bump((t-.009-lead[f])/.235);
    const trail=bump((t-.535-linger[f])/.321);
    const level=bump((t-.726-linger[f])/.193);
    const feel=floating*(.019*sin(flutter*1.147+f)+.021*idle);
    // The outside two fingers fold first on the catch and unroll last on entry.
    for(let j=0;j<3;j++){
      const q=t-j*(.012+.0018*f);
      const gather=bump((q-.074-lead[f])/(.27+.008*f));
      const release=bump((q-.484-linger[f])/.33);
      const sweep=bump((q-.285-lead[f])/.247);
      const soft=bump((q-.815-linger[f]*.35)/.174);
      const curl=(.367+.077*f+grip)*gather+(.58+.088*f)*release+.147*sweep+.207*soft+.087*cup;
      const flex=(.086+curl)*FLEX[j]*(.78+.081*f);
      const extend=(j===0?.134:.034)*(level+dorsal);
      const arch=j===0?.035*f*trail:.0;
      const free=drift*DRIFT[j]+flex*(1-floating*.88)-extend+arch+feel*(j===0?1:.35);
      const tuck=TUCK[j]*(.8+f*.084);
      bones[o+j]=(free*(1-rest)+tuck*rest)*(1-reach)+reach*REACH[j];
    }
    const spread=floating*(.354+.194*sin(flutter-.62*f))*loose+.995*dorsal+.826*trail-.42*loading-.332*bump((t-.27)/.204);
    const closed=CLOSED[f];
    bones[o+3]=side*((fan[f]*spread+.009*sin(1.51*time+f)*floating)*(1-reach)+closed*reach);
    bones[o+4]=side*((f-1.25)*.042*(loading+.77*trail)+f*.012*drift)*(1-reach);
  }
  // Opposition around the saddle joint is separate from the distal thumb bend.
  const thumb=floating*(.26+.14*sin(flutter+.92))*loose;
  const sweep=bump((t-.092)/.361),fold=bump((t-.512)/.284);
  const flex=thumb+.62*sweep+.83*fold+.57*rest;
  bones[20]=(.065+.29*flex)*(1-reach)+.14*reach;
  bones[21]=(.031+.373*flex)*(1-reach)+.13*reach;
  bones[22]=(.042+.37*fold+.167*sweep+.26*thumb)*(1-reach)+.055*reach;
  // Relax the thumb by the index as the hand takes the load. Leave room
  // between them at rest and let it open again on the way out.
  bones[23]=side*((-.082+.038*bump(t/.216)-.28*flex-.095*Math.max(brace,glide)-.083*rest)*(1-reach)-.156*reach);
  bones[24]=side*(.075+.38*flex*(1-reach)+.112*reach);
  // The stroke clock stops on an open turn. Blend from the actual
  // fingers at that instant even if a kick interrupted the catch.
  if(s.turn&&s.turn<.29){
    const source=s.entry.fingers[i],w=gate(0,.29,s.turn);
    for(let j=0;j<25;j++)bones[j]=source[j]+w*(bones[j]-source[j]);
  }
}
module.exports={fingers};
