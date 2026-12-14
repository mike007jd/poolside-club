#!/usr/bin/env node
// node art/companions.cjs [dir] renders the actual swimming meshes and skin
// shaders. The portrait pass writes colour with transparency instead of depth.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {browser,findChrome}=require('../tools/closeup.cjs');
async function portraits(T,make,skin){
  const out=[],render=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
  const W=1024,H=552;
  render.setSize(W,H);render.setClearColor(0,0);
  const camera=new T.PerspectiveCamera(26,W/H,.02,30);
  const texture=new T.DataTexture(new Uint8Array([0,0,121,255]),1,1);
  texture.needsUpdate=true;
  const bitmap=await createImageBitmap(await (await fetch('data:image/webp;base64,'+skin)).blob());
  const koiSkin=new T.Texture(bitmap);
  koiSkin.flipY=false;koiSkin.needsUpdate=true;
  const uniforms={};
  uniforms.koiSkin={value:koiSkin};
  for(const [key,value] of Object.entries({eye:camera.position,mirror:0,night:0,lake:0,now:0,fish:0,fishBeat:0,waveMap:texture}))uniforms[key]={value};
  const team=make(T,(v,f)=>new T.RawShaderMaterial({glslVersion:'300 es',side:T.DoubleSide,uniforms,
    vertexShader:'#define attribute in\n#define varying out\n'+v,
    fragmentShader:'#define varying in\n#define texture2D texture\nout highp vec4 portrait;\n'+f.slice(0,f.indexOf('gl_FragColor'))+
      'portrait=vec4(pow(clamp(c,vec3(0.),vec3(1.)),vec3(.4545)),1.);}'
  }));
  for(const id of [1,2,3,4]){
    team.update({club:{ledger:{fish:id}},speed:.3,time:.65,distance:0,heading:1,z:0,body:0,y:0,venue:{loop:true}},uniforms);
    uniforms.fishBeat.value=id===2?4:id===4?2.48:.49;
    const fish=team.layer.children;
    camera.position.set(...(id===2?[-.9,1.8,-1.56]:[-.73,.30,-.245]));
    camera.lookAt(0,0,0);camera.rotateZ(id===2?-.1:-.045);
    fish.forEach((m,i)=>{
      m.visible=i<5;
      m.position.set(0,0,0);m.rotation.set(0,0,0);
      if(id===2)m.scale.setScalar(1.06);
      if(id===3){
        const [x,y,z,size]=[[-.14,-.017,0,.55],[.012,.105,-.06,.41],[.047,-.101,-.055,.37],[.141,.005,.02,.39],[.23,.091,-.12,.28]][i]||[0,0,0,0];
        m.position.set(x,y,z).applyQuaternion(camera.quaternion);m.scale.setScalar(size);m.rotation.set(.1*Math.sin(i),.19*Math.cos(i),0);
      }
    });
    render.render(team.layer,camera);
    out.push(render.domElement.toDataURL().split(',')[1]);
  }
  team.dispose();koiSkin.dispose();bitmap.close();render.dispose();
  return out;
}
async function main(){
  const base=path.join(__dirname,'..');
  const dir=process.argv[2]||path.join(base,'src/ui/img');
  fs.mkdirSync(dir,{recursive:true});
  const bin=await browser(findChrome(),1024,552);
  try{
    const {targetId}=await bin.send('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await bin.send('Target.attachToTarget',{targetId,flatten:true});
    const read=f=>fs.readFileSync(path.join(base,f),'utf8');
    const skin=fs.readFileSync(path.join(base,'assets/koi.webp')).toString('base64');
    const expression=require('../tools/bundle.cjs').threeScript(true)+'\nvar module={};\n'+read('src/companions.js')+'\n;('+portraits.toString()+')(PoolThree,module.exports.companions,"'+skin+'")';
    const r=await bin.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
    r.result.value.forEach((v,i)=>{
      const stem=path.join(dir,'guide-'+(i+1)),file=stem+'.'+process.pid+'.png';
      fs.writeFileSync(file,Buffer.from(v,'base64'));
      try{execFileSync('cwebp',['-quiet','-q','90','-m','6','-resize','512','276','-o',stem+'.webp',file]);}
      finally{fs.unlinkSync(file);}
    });
  }finally{await bin.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
