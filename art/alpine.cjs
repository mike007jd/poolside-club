// Offline cylindrical terrain bake. Resolve self-occlusion along each line
// of sight once; the phone draws only the front and back skylines.
'use strict';
const fs=require('fs'),{execFileSync}=require('child_process');
const {columns,radii,rows,gutter,levels}=require('../src/ridge.js');
let seed=112331;
const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const {abs,sin,cos,sqrt,PI,max,min,exp,floor}=Math,TAU=2*PI;
const sat=x=>min(1,max(0,x)),ease=t=>t*t*(3-2*t),mix=(a,b,t)=>a+(b-a)*t;
const noise=Float32Array.from({length:65536},()=>2*rnd()-1);
function n(x,y){
  const i=floor(x),j=floor(y),u=ease(x-i),v=ease(y-j);
  const a=(i&255),b=(i+1)&255,c=(j&255)<<8,d=((j+1)&255)<<8;
  return mix(mix(noise[c+a],noise[c+b],u),mix(noise[d+a],noise[d+b],u),v);
}
function mountain(x,y){
  // Domain-warped ridges with smaller scree fans down in the valleys.
  let u=x+.61*n(.35*x,.35*y)+.12*n(x,y),v=y+.42*n(.43*x,.43*y);
  let h=0,a=1,w=1;
  for(let j=0;j<8;j++){
    const f=1-abs(n(u,v));
    h+=a*w*f*f;
    w=sat(.48+f*f);
    a*=.51;
    const t=u;
    u=1.69*u-1.14*v+143.32;v=1.14*t+1.69*v+27.3;
  }
  return h;
}
function save(name,width,height,buf,q){
  const ppm='out/'+name+'.'+process.pid+'.ppm';
  fs.writeFileSync(ppm,Buffer.concat([Buffer.from('P6\n'+width+' '+height+'\n255\n'),buf]));
  try{execFileSync('cwebp',['-quiet','-q',String(q),'-m','6','-sharp_yuv',ppm,'-o','assets/'+name+'.webp']);}
  finally{fs.rmSync(ppm,{force:true});}
}
function range(){
  const W=columns*5,H=385,dr=76/(H-1),dt=TAU/W;
  const heights=new Float32Array(W*H),lightMap=new Float32Array(W*H);
  for(let j=0;j<H;j++){
    const r=52+j*dr;
    for(let i=0;i<W;i++){
      const a=i*dt,x=r*cos(a),z=-r*sin(a),core=97+11*sin(5*a)+5*cos(13*a);
      const belt=sat(1.-abs(r-core)/41);
      const scale=.63+.14*sin(a*5.0+2.)+.16*cos(11*a+.73);
      // Peaks have long shoulders, separated by saddles and lower snowfields.
      const peak=max(0,1-abs(r-94)/34-abs(sin(a-1.91))*5.7);
      const massif=18*peak+7.1*max(0,1-abs(r-87)/21-abs(sin(a-1.1))*6.);
      const height=max(-1,(-2.84+massif+9.1*belt+scale*(6+10.9*belt)*mountain(x*.039+32,z*.039+24))*sat(j/80));
      heights[j*W+i]=height;
    }
  }
  const read=(i,j)=>heights[min(H-1,max(0,j))*W+((i+W)%W)];
  for(let j=0;j<H;j++){
    const r=52+j*dr;
    for(let i=0;i<W;i++){
      const a=i*dt,x=r*cos(a),z=-r*sin(a),h=read(i,j);
      const gx=.5*(read(i+1,j)-read(i-1,j))/(dt*r),gy=.5*(read(i,j+1)-read(i,j-1))/dr;
      const up=1/sqrt(1+gx*gx+gy*gy),dx=-sin(a+.81),dy=cos(a+.81);
      const sun=sat((.54-gx*dx-gy*dy)*up*.88);
      let shadow=0,ao=0;
      for(let k=.5;k<35;k*=1.52){
        const slope=(read(i+Math.round(dx*k/(dt*r)),j+Math.round(dy*k/dr))-h)/k;
        shadow=max(shadow,sat((slope-.48)*5));
        const u=Math.round(k/(dt*r)),v=Math.round(k/dr);
        ao+=sat((read(i+u,j)+read(i-u,j)+read(i,j+v)+read(i,j-v)-h*4)/k*.33);
      }
      const crags=n(x*1.2,z*1.2)*.12+.07*n(x*3,z*2);
      const snow=sat((up-.794+.027*(h-12)+crags+.09*n(.28*x,.28*z))*6+.49)*sat((h-4)/7);
      const light=(.22+.18*up+.77*sun*(1-shadow))*(1-.07*ao);
      lightMap[j*W+i]=sat((.161+.79*snow+crags*.76)*light);
    }
  }

  // Project a column from low to high. Once a pixel is covered by a nearer
  // ridge it stays covered, even when a farther wall continues behind it.
  const mesh=Buffer.alloc(columns*radii.length);
  const image=Buffer.alloc(3*W*rows*radii.length);
  const split=Math.round((80-52)/dr);
  const usable=rows-2*gutter;
  for(const [layer,radius] of radii.entries()){
    // Include the foothills under the back ridge. The observer can see
    // below its first visible slope from the opposite shore of the lake.
    const hi=layer?H:split+1;
    const slope=Array.from({length:hi},(_,j)=>{
      const ramp=layer?ease(sat((j-split+74)/78)):1.;
      return radius*ramp/(52+dr*j);
    });
    for(let i=0;i<W;i++){
      let peak=-1;
      for(let j=0;j<hi;j++)peak=max(peak,slope[j]*heights[j*W+i]);
      if(i%5===0){
        if((peak+1)*levels>255)throw Error('mountain height exceeds skyline range');
        mesh[columns*layer+i/5]=max(1,Math.round((1+peak)*levels));
      }
      const scale=(usable-1)/max(.01,peak+1);
      let row=0,last=0,shade=.085;
      for(let j=0;j<hi&&row<usable;j++){
        const height=(1+slope[j]*heights[j*W+i])*scale;
        const tone=lightMap[j*W+i];
        for(;row<=height+1e-5&&row<usable;row++){
          const t=sat((row-last)/max(.0001,height-last));
          const value=Math.round(255*mix(shade,tone,t)),b=((layer*rows+gutter+row)*W+i)*3;
          image[b]=image[b+1]=image[b+2]=value;
        }
        last=height;shade=tone;
      }
      // Fill both margins so lower mip levels do not sample the other ridge.
      if(row!==usable)throw Error('unfilled summit');
      const start=layer*rows;
      for(let j=0;j<gutter;j++){
        const bottom=3*((start+j)*W+i),top=3*((start+rows-1-j)*W+i);
        const l=image[3*((start+gutter)*W+i)],u=image[3*((start+gutter+row-1)*W+i)];
        image[bottom]=image[bottom+1]=image[bottom+2]=l;
        image[top]=image[top+1]=image[top+2]=u;
      }
    }
  }
  fs.writeFileSync('assets/ridges.bin',mesh);
  save('summits',W,rows*radii.length,image,83);
}
range();

// Project two procedurally grown firs. R stores illumination multiplied by
// coverage and G stores the coverage. Cards intersect along the real trunk.
function firs(){
  const W=1024,H=1024,img=Buffer.alloc(3*W*H);
  function dot(x,y,r,l){
    for(let i=floor(x-r);i<=x+r;i++)for(let j=floor(y-r);j<=y+r;j++){
      if(i<0||j<0||i>=W||j>=H)continue;
      const d=sat(r+.5-Math.hypot(i-x,j-y));
      if(!d)continue;
      const p=3*(j*W+i);
      img[p]=mix(img[p],255*sat(l),d);img[p+1]=mix(img[p+1],255,d);img[p+2]=img[p];
    }
  }
  for(let tree=0;tree<2;tree++){
    const cx=256+512*tree,shoots=[];
    for(let j=0;j<1000;j++)dot(cx,1018-j,10-j*.009,.12);
    for(let h=0;h<35;h++)for(let s=0;s<8;s++){
      const a=2.4*h+TAU*(s+.38*rnd())/8,t=(h+rnd())/35;
      const y=925-t*896,span=(226-tree*42)*(.45+.62*rnd())*Math.pow(1.045-t,.79);
      const tilt=(.14+.58*rnd()-t*.43);
      for(let k=0;k<32;k++){
        const u=(k+.4*rnd())/32,r=span*u;
        for(let sign of [-1,1]){
          const m=span*.245*(1.04-u)**.64*(.41+.59*rnd());
          const x=cx+cos(a)*r,b=y+r*(tilt-.37*u*u)+3*sin(6*u+a);
          const bright=(.27+.57*u+.14*t)*(.8+.22*cos(a))*(.66+.34*rnd());
          const snow=rnd()<.48+.29*u;
          shoots.push([r*sin(a),x,b,m,a+sign*(.43+.75*rnd()),bright,snow]);
        }
      }
    }
    shoots.sort((a,b)=>a[0]-b[0]);
    for(const [z,x,y,m,a,bright,snow] of shoots){
      const bend=.45+rnd()*.8;
      for(let i=0;i<=m;i+=1.25){
        const f=i/(m+.01),X=x+cos(a)*i,Y=y+i*(bend-.74*f),r=(1-f)*2.6+.6;
        dot(X,Y,r,.11+.18*bright);
        for(let k=0;k<3;k++)dot(X+7*(rnd()-.5),Y+9*rnd(),.6+rnd(),.05+.34*bright*rnd());
      }
      if(snow)for(let i=0;i<m;i+=1.31){
        const f=i/m,X=x+cos(a)*i,Y=y+i*(bend-.74*f);
        dot(X,Y-3,(1-f)*4.3+1.4*rnd(),.12+bright*(.4+.36*rnd()));
      }
    }
  }
  save('spruce',W,H,img,88);
}
if(!process.argv.includes('--range'))firs();
