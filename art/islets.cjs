'use strict';
// Bake the unreachable limestone stacks. Work in a height field facing the
// channel, with a separate profile for each peak. The final texture contains
// the canopy, crevice shadows and torn skyline. Run with node art/islets.cjs.
const {execFileSync}=require('node:child_process');
const {sequence}=require('../src/reef/geometry.js');
const {sin,cos,pow,sqrt,floor,abs,max,min,round}=Math;
const W=448,H=384,cols=4,rows=2,image=Buffer.alloc(4*W*H*cols*rows);
const random=sequence(43209943);
const grid=Float32Array.from({length:65536},()=>random()*2-1);
const clamp=a=>min(1,max(0,a)),ease=a=>a*a*(3-2*a);
const mix=(a,b,t)=>a+t*(b-a);
function noise(x,y){
  const i=floor(x),j=floor(y),s=ease(x-i),t=ease(y-j);
  const l=i&255,r=(i+1)&255,b=(j&255)*256,u=((j+1)&255)*256;
  return mix(mix(grid[b+l],grid[b+r],s),mix(grid[u+l],grid[u+r],s),t);
}
// Foot centre, breadth, height, inclination, setback. Low columns overlap
// taller ones to break up the line where the limestone meets the waves.
const ranges=[
 [[.34,.22,.69,-.04,.02],[.54,.206,.94,.04,0],[.71,.18,.5,.027,.035],[.25,.126,.33,-.043,.12]],
 [[.26,.14,.85,.028,.004],[.55,.2,.59,.068,.053],[.66,.156,.74,-.063,0],[.78,.137,.32,.044,.11]],
 [[.24,.154,.68,-.035,.095],[.45,.236,.89,-.037,0],[.68,.194,.63,.045,.057],[.81,.099,.43,.004,.117]],
 [[.24,.132,.53,.024,.105],[.48,.27,.68,.034,.094],[.59,.172,.9,.035,0],[.742,.119,.66,.053,.05]],
 [[.31,.245,.62,.093,.08],[.52,.181,.9,-.128,.02],[.665,.159,.56,.034,.11],[.826,.068,.38,.01,.04]],
 [[.18,.064,.27,.03,.122],[.347,.154,.5,.015,.05],[.49,.178,.86,-.03,0],[.73,.164,.67,-.063,.057]],
 [[.26,.131,.35,-.032,.067],[.43,.206,.9,-.074,.046],[.63,.226,.69,-.012,0],[.832,.054,.42,-.036,.121]],
 [[.17,.068,.44,.035,.03],[.31,.136,.67,-.063,.046],[.62,.21,.87,-.052,.014],[.748,.14,.58,.048,.095]]
];
function bake(id){
  const salt=11.91*id,px=id%cols*W,py=floor(id/cols)*H;
  const depth=new Float32Array(W*H),green=new Float32Array(W*H),saltAir=new Float32Array(W*H);
  function get(i,j){return depth[min(H-1,max(0,j))*W+min(W-1,max(0,i))];}
  for(let j=0;j<H;j++)for(let i=7;i<W-7;i++){
    const u=i/W,v=j/H,k=j*W+i,x=u+salt,y=v+salt;
    // Vertical karst seams and softer sedimentary ledges. Warp both with
    // the large scale noise to prevent visibly repeating bands.
    const warp=x+.041*noise(x*3,2*y)+.013*noise(x*14,y*5);
    const bed=y+.027*noise(10*x,5*y)+.011*noise(39*x,12*y);
    const groove=noise(24*warp,3*bed)+.53*noise(66*warp,8*y)+.24*noise(120*x,18*y);
    const shelf=noise(8*x,24*bed)+.53*noise(13*x,62*bed)+.16*noise(44*x,153*bed);
    const grit=.53*noise(x*170,y*105)+.42*noise(x*347,y*239);
    const tangle=noise(13*warp,11*bed)+.68*noise(33*x,29*y)+.49*noise(70*x,74*y)+.52*grit;
    const left=u+.024*noise(5*x,7*y)+.008*shelf+.004*grit;
    const up=v+.043*noise(9*x,4*y)+.019*noise(22*x,12*y)+.008*groove-.011*tangle;
    let z=0,crown=0;
    for(const [at,rise,tall,lean,dist] of ranges[id]){
      const h=max(0,up/tall);
      if(h>=1)continue;
      const width=rise*(1.12-.34*h+.052*shelf+.066*groove)*pow(1-pow(h,5),.26);
      const dx=(left-at-h*lean)/width;
      if(abs(dx)>1)continue;
      const d=dist+width*sqrt(1-dx*dx);
      if(d>z){z=d;crown=h;}
    }
    if(!z)continue;
    depth[k]=max(.012,z+.019*groove+.004*shelf+.003*grit);
    saltAir[k]=.48*grit+.165*shelf+.25*groove;
    const bank=noise(4*x,4*y);
    green[k]=clamp((crown-.77)*8+.34*tangle+.51*bank)+clamp(tangle+.51*bank+.23*shelf-.60);
  }
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const k=j*W+i,z=depth[k];if(!z)continue;
    const dx=(get(i+1,j)-get(i-1,j))*W*.32,dy=(get(i,j+1)-get(i,j-1))*H*.32;
    const norm=1/sqrt(1+dx*dx+dy*dy);
    const sun=clamp((.35-.51*dx-.85*dy)*norm),slope=clamp(-dy*norm);
    let shadow=0,occ=0;
    for(let r=2;r<96;r*=1.78){
      const step=round(r),tilt=round(.57*r);
      shadow=max(shadow,clamp((get(i+tilt,j+step)-z)*H/r-.51));
      occ+=clamp((get(i+step,j)+get(i-step,j)+get(i,j+step)+get(i,j-step)-4*z)*.14*H/r);
    }
    const grain=saltAir[k],trees=ease(clamp(1.43*green[k]+.55*slope-.114+.42*grain));
    const warm=clamp(.58+grain*.21+.19*noise(i*.023,j*.018)+.18*noise(i*.164,j*.038)+.16*noise(i*.061,j*.049));
    const sunlit=sun*(1-shadow),air=(.50+.26*slope+.43*sunlit-.056*occ+.084*grain)*(.77+.23*clamp(j/33));
    const stone=.44+.56*warm;
    const leaf=.32+.57*random()+.18*grain+.16*slope;
    const base=4*((py+H-1-j)*cols*W+px+i);
    image[base]=255*clamp(air*mix(stone,leaf*(.313+.34*sunlit),trees));
    image[base+1]=255*clamp(air*mix(.971*stone,leaf*(.535+.24*sunlit),trees));
    image[base+2]=255*clamp(air*mix(.82*stone+.07,leaf*.29,trees));
    image[base+3]=255;
  }
}
for(let i=0;i<cols*rows;i++)bake(i);
const png=execFileSync('magick',['-size',cols*W+'x'+rows*H,'-depth','8','rgba:-','png:-'],{input:image,maxBuffer:1<<25});
execFileSync('cwebp',['-quiet','-q','82','-m','6','-o','assets/islets.webp','--','-'],{input:png});
