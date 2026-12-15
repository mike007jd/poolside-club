'use strict';
const {paper}=require('./lightmap.js');
// Photographic trim and decorative inlays for the three baked buildings.
// Keep the Cycles light maps as the source of occlusion and bounce light.
const patterns=`
// The source is a 2x2 chart. Reflect neighbouring pieces at each edge
// and give the sampler the gradient before wrapping, including on tiles.
vec3 blockFace(vec2 q,vec2 tile){
  vec2 f=1.-abs(mod(q,2.)-1.);
  return textureGrad(cladding,tile*.5+.006+.488*f,.488*dFdx(q),.488*dFdy(q)).rgb;
}
vec3 carving(float u,float v,float y0,float y1){
  vec2 p=vec2(u*.49,mix(y0,y1,sat(v)));
  return textureGrad(cladding,vec2(.505+.49*fract(u),p.y),dFdx(p),dFdy(p)).rgb;
}
float grout(vec2 p){
  vec2 border=min(fract(p),1.-fract(p));
  vec2 width=fwidth(p)*.54;
  vec2 gaps=1.-smoothstep(.003-width,.006+width,border);
  return max(gaps.x,gaps.y);
}
`;
const bay=`
    if(k==0.){
      vec2 tile=vec2(abs(n.x)>.71?p.z:p.x,abs(n.y)>.71?p.z:p.y);
      // Stagger joints down the bearing walls. Leave the slender upper edge intact.
      vec2 cut=tile*vec2(.67,1.77);
      cut.x+=.5*mod(floor(cut.y),2.);
      vec3 travertine=blockFace(vec2(tile.x,-tile.y)*vec2(.74,.91),vec2(0.));
      vec3 warmth=travertine*vec3(1.09,1.14,1.23);
      c*=mix(vec3(1.),warmth*warmth,.56);
      c*=1.-.245*grout(cut);
      float edge=1.-smoothstep(.64,1.81,p.y);
      c+=vec3(.081,.039,.015)*(.27+edge)*sunVis*nl;
      c*=1.-.27*smoothstep(3.63,4.29,p.y)*(1.-smoothstep(4.25,4.41,p.y));
    }else if(k==3.){
      vec2 timber=abs(n.y)>.79?vec2(.41*p.z,2.*p.x):vec2(p.y*.57,1.15*(p.z+p.x));
      vec3 veneer=blockFace(timber,vec2(0.,1.));
      c*=vec3(.6,.59,.6)+veneer*vec3(1.26,1.42,1.16);
      c+=veneer*vec3(.153,.049,.017)*exp(-1.63*abs(abs(p.x-2.8169)-5.21));
    }
    if(p.z>15.)c+=vec3(.82,.382,.129)*exp(-7.2*abs(length(p.xy-vec2(2.8169,2.53))-2.19));
`;
const lantern=`
  else if(k==22.){
    // Quarter turns meet behind the four corner posts. Sample from the
    // model normal so the paper stays fixed during turns and reflections.
    float h=sat((p.y-(p.z>5.35?2.31:2.13))/.53);
    float panel=fract(atan(n.z,n.x)*.63661977+.5);
    vec2 st=vec2(h,panel)*vec2(${paper.width-1}.,${paper.height-1}.)+.5;
    vec2 paper=texture2D(indirectMap,st/vec2(textureSize(indirectMap,0))).rg;
    float footprint=max(${paper.ribs}.*fwidth(h),3.*length(fwidth(n.xz)));
    float light=mix(paper.r,paper.g,smoothstep(.135,.45,footprint));
    light*=.75+.25*abs(dot(n,V));
    c=vec3(.15,.047,.019)+vec3(3.68,1.03+.83*light,.88*light)*sq(light);
  }`;
const rain=`
    vec2 irradiance=texture2D(indirectMap,L).rg;
    float shade=clamp(1.27*irradiance.r-.078,.27,1.055);
    vec3 paperLight=vec3(.34,.142,.047)*sq(irradiance.g);
    if(k==3.){
      vec3 cedar=blockFace(board*vec2(1.,1.22),vec2(0.,1.));
      float under=smoothstep(.19,1.52,p.y);
      c=c*(.52+cedar*vec3(.99,1.03,1.01))+cedar*vec3(.034,.019,.012)*under;
      paperLight*=.59+1.12*cedar.r;
    }else if(k==0.){
      vec2 q=vec2(abs(n.x)>.6?p.z:p.x,-p.y);
      vec3 plaster=blockFace(q*.47,vec2(0.));
      float age=1.-smoothstep(.4,1.18+.67*vein.r,p.y);
      c*=vec3(1.28,1.33,1.36)*pow(plaster*1.08,vec3(1.78))*(1.-.46*age);
      float arch=length(p.xy-vec2(0.,2.05));
      if(p.z< -9.2)c*=.36+.64*smoothstep(1.73,2.06,arch);
    }else if(k==4.||k==20.){
      vec3 slate=blockFace(vec2(T.x,-T.y)*vec2(.69,.82),vec2(1.,0.));
      float gleam=sat(.51*slate.b+.43*slate.r);
      c*=vec3(.24,.31,.33)+2.08*slate;
      c+=vec3(.043,.059,.066)*gleam;
      if(n.y>.73)c+=pow(1.-facing,2.7)*vec3(.078,.117,.13)*(.41+1.4*gleam);
    }
    c=c*shade+paperLight;
`;

const tiles=`
    // Replace the three blind alcoves and the return rose with glazing.
    // Keep the deep jambs, bronze centre posts and spokes in front.
    bool front=p.z< -20.37;
    vec2 rose=vec2(p.x,p.y-3.97);
    vec2 sideLight=abs(vec2(abs(p.x)-6.946,p.y-3.91));
    bool side=sideLight.x<1.47&&sideLight.y<2.50;
    if(k==23.&&((front&&p.y>.642&&p.y<6.26)||(p.z>22.1&&(length(rose)<2.59||side)))){
      float u=p.x-6.08*clamp(floor(p.x/6.08+.5),-1.,1.);
      float edge=front?min(p.y-.64,2.026-length(vec2(u,max(0.,p.y-4.16)))):
        side?min(1.47-sideLight.x,2.5-sideLight.y):2.59-length(rose);
      float bar=front?min(abs(fract(u+.5)-.5),abs(abs(p.y-2.81)-1.35)):
        side?min(abs(sideLight.x-.49),abs(sideLight.y-.846)):min(abs(rose.x),abs(rose.y));
      float aa=.52*max(fwidth(p.x),fwidth(p.y));
      float frame=smoothstep(.022-aa,.036+aa,min(.44*edge,bar));
      vec3 glass=lakeside(-V)*vec3(.92,.955,.963);
      glass+=vec3(.073,.108,.147)*pow(1.-facing,3.);
      glass+=vec3(.11,.125,.103)*smoothstep(.0,.12,edge)*(1.-smoothstep(.12,.34,edge));
      c=mix(vec3(.067,.041,.018)*(.61+.31*abs(R.y)),glass,frame);
    }else{
      vec2 facingUV=abs(n.y)>.8?p.xz:vec2(abs(n.x)>.74?p.z:p.x,-p.y);
      vec3 marble=blockFace(facingUV*.39,vec2(1.,0.));
      c*=mix(vec3(1.),vec3(1.19,1.22,1.32)*marble*marble,.58);
      c*=1.-.083*grout(facingUV*vec2(.52,1.13));
      float radial=length(vec2(p.x,p.y-8.22));
      float bay=mod(p.z+3.,7.)-3.5;
      float axis=abs(p.x)-10.63;
      bool capital=length(vec2(axis,bay))<.848&&p.y>6.966&&p.y<7.35;
      bool lunette=p.z< -19.98&&p.y>7.68&&p.y<8.156;
      bool eave=p.y>7.11&&p.y<7.61&&abs(p.x)>11.25&&abs(p.x)<13.41&&abs(n.y)>.8;
      bool arch=p.y>8.26&&abs(bay)<.416&&abs(radial-10.15)<.07;
      if(capital||lunette||eave||arch){
        float u=capital?atan(bay,axis)*1.273:eave?p.z*.49:arch?atan(p.x,p.y-8.22)*6.04:p.x*.67;
        float v=capital?(7.35-p.y)/.384:eave?(abs(p.x)-11.25)/2.16:arch?(bay+.416)/.832:(8.156-p.y)/.476;
        vec3 gilt=carving(u,v,.606,.862);
        c=mix(c*(.67+.24*gilt.g),gilt*gilt*(.63+.24*nl+.31*abs(R.y)+.42*sat(c.g)),.47);
      }
      // Directional stripes of the glazed clerestory on the column shafts.
      if(p.y<7.1&&p.y>1.25&&abs(axis)<.71){
        float daylight=eastWindow(p);
        c*=.84+.32*daylight;
        c+=vec3(.38,.31,.211)*nl*daylight;
      }
    }
`;
const trees=`
  else if(k==13.&&garden>.5){
    vec4 leaf=texture2D(plantMap,T,-.48);
    if(leaf.a<.32)discard;
    vec3 foliage=leaf.rgb/leaf.a;
    float soft=.17+.29*abs(n.y)+.23*smoothstep(.73,2.7,p.y);
    float speckle=.69+.31*noise(p.xz*8.);
    c=foliage*foliage*vec3(.43,.615,.66)*soft*speckle;
  }
  else if(k==13.||k==14.){
    float s=hash(floor(p.xy*6.1));
    float back=sat(dot(-n,sun));
    vec3 green=mix(vec3(.004,.042,.034),vec3(.063,.152,.047),sat(T.y*.28+T.x*.39));
    green*=.72+.42*s;
    c=green*(vec3(.15,.25,.28)+.35*abs(n.y)+.68*key*nl);
    c+=back*vec3(.126,.099,.011)*(.41+.59*pow(sat(dot(-V,sun)),2.))*T.x;
    float midrib=exp(-abs(fract(T.y)-.5)*34.);
    c*=.747+.287*noise(p.xz*5.5)+.22*midrib+.107*sin(T.y*79.);
    c+=vec3(.091,.136,.021)*back*sat(T.x)*.51;
    c*=garden>.5?vec3(.31,.53,.308):vec3(.204,.219,.207);
    if(k==14.){
      float cork=texture2D(teakMap,vec2(p.x+p.z,p.y*.87)).r;
      float bark=fract(p.y*7.4+s*.21+.11*cork);
      c=vec3(.046,.021,.011)*(.42+.56*bark)*pow(cork/.52,2.)*(key*nl*sunVis+.18);
    }
  }
`;
const roof=`
    float arch=length(p.xy-vec2(0.,2.05));
    if(abs(arch-1.752)<.174&&p.z< -9.25){
      float u=atan(p.x,p.y-2.05)*2.56;
      vec3 meander=carving(u,(arch-1.69)/.165,.521,.641);
      c=meander*meander*vec3(.89,.97,1.01)*(.47+.49*nl+.31*abs(R.y));
    }else{
      float row=fract((p.z+.093)*3.42);
      vec3 clay=blockFace(vec2(p.x*.44,-p.z*.63),vec2(1.,0.));
      c=clay*clay*vec3(.36,.47,.53)*(.61+nl+.27*abs(n.y));
      c*=.51+.49*smoothstep(.0,.071,row);
      c+=vec3(.008,.014,.021)*(.36+.57*sat(n.y));
      if(p.z> -8.4&&p.y>4.05&&p.y<4.53){
        vec3 ends=carving(p.x/1.14,(4.45-p.y)/.34,.825,.998);
        c=ends*ends*(.52+.37*nl);
      }
    }
`;
module.exports={patterns,bay,rain,lantern,tiles,trees,roof};
