'use strict';
// Sections of the four photographic cutouts, in the 1254 px source
// chart. Follow the trunk up to the crown to avoid shading empty sky.
const plants=[
  {root:225,base:550,rows:[[106,252,442],[197,193,518],[309,189,550],[440,219,552],[465,208,296],[565,175,274]]},
  {root:1042,base:558,rows:[[80,696,1095],[216,652,1111],[316,641,1134],[449,684,1120],[482,747,1067],[495,969,1077],[577,988,1088]]},
  {root:273,base:1120,rows:[[745,87,506],[845,61,586],[965,61,586],[1077,83,513],[1147,100,420]]},
  {root:915,base:875,rows:[[712,685,1135],[840,631,1173],[957,630,1192],[1083,690,1198],[1216,703,1125]]}
];
function plant(surface,p,type,h,width,light){
  const {root,base,rows}=plants[type],last=rows.length-1;
  const scale=h/(rows[last][0]-rows[0][0]);
  surface(27,null,1,last,(u,v,i,j)=>{
    const [y,l,r]=rows[j],x=i?r:l;
    return [p[0]+(x-root)*scale*width,p[1]+(base-y)*scale,p[2],
      [p[0],p[2],light*(type<2?1-.3*v:1.15-.7*v)],[x/1254,y/1254]];
  });
}
module.exports={plant};
