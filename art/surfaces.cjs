// Offline packing only. Poly Haven CC0 1k JPEG inputs from the model's files API.
// node art/surfaces.cjs [source-folder] (requires ImageMagick and cwebp)
'use strict';
const {execFileSync:run}=require('node:child_process');
const fs=require('node:fs');
const folder=process.argv[2]||'out/terrain/res';
function raster(id,channel,size,mode){
  const name=folder+'/'+id+'_'+channel+'_1k.jpg';
  return run('magick',[name,'-resize',size+'x'+size,'-depth','8',mode+':-'],{maxBuffer:8e6});
}
function save(name,size,px,quality){
  const file=folder+'/'+name+'.'+process.pid+'.ppm';
  fs.writeFileSync(file,Buffer.concat([Buffer.from('P6\n'+size+' '+size+'\n255\n'),px]));
  try{run('cwebp',['-quiet','-sharp_yuv','-m','6','-q',String(quality),file,'-o','assets/'+name+'.webp']);}
  finally{fs.rmSync(file,{force:true});}
}
// R contains diffuse luminance modulated by cavity occlusion, GB hold
// tangent-space normal XY. WebP preserves sharpness in the luma channel.
for(const [id,name,size,contrast,quality] of [
  ['cliff_side','strata',832,1.38,87],['rock_face_04','gneiss',640,1.62,86],
  ['marble_cliff_04','mineral',640,.87,88]
]){
  const albedo=raster(id,'Diffuse',size,'gray'),ao=raster(id,'AO',size,'gray');
  const normal=raster(id,'nor_gl',size,'rgb');
  for(let i=0;i<albedo.length;i++){
    const x=normal[i*3],y=normal[i*3+1];
    normal[i*3]=Math.min(255,Math.round(contrast*albedo[i]*(.18+.82*ao[i]/255)));
    normal[i*3+1]=x;normal[i*3+2]=y;
  }
  save(name,size,normal,quality);
}
