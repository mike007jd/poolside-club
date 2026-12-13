// 参数化插画：手（选手/头像）、腕饰（手环/手表）、宝箱。
// 与 icons.js 同一套语言：粗墨线、色块、少量高光。颜色全部来自数据。
const K='#0b2540';
const rr=(x,y,w,h,r,extra='')=>`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${r.toFixed(1)}" ${extra}/>`;

/**
 * 手背朝向玩家、指尖向上的手。
 * hand: 'male' | 'female'；skin: 肤色；nail: 甲色（美甲预留）；band: 腕带色（可选）。
 */
export function handArt({hand='female',skin='#f7cba4',nail,band,cls=''}={}){
  const f=hand==='female';
  const w=f?[11.5,12,11.5,10]:[14,14.5,14,12.5];          // 食指→小指的宽度
  const top=f?[24,12,19,37]:[31,21,26,42];                 // 指尖 y
  const palmW=f?54:63,palmX=60-palmW/2,palmY=66,palmH=f?50:52;
  const gap=(palmW-w.reduce((a,b)=>a+b,0))/3;
  let x=palmX;const fingers=w.map((fw,i)=>{const r={x,y:top[i],w:fw,h:palmY+16-top[i]};x+=fw+gap;return r;});
  const tw=f?12:15,th=f?38:40,tx=palmX-tw*.45,ty=palmY+2;
  const wristW=palmW-(f?18:16),wristX=60-wristW/2;
  const shapes=[
    ...fingers.map(r=>rr(r.x,r.y,r.w,r.h,r.w/2)),
    rr(palmX,palmY,palmW,palmH,f?19:20),
    rr(wristX,palmY+palmH-18,wristW,60,8),
    rr(tx,ty,tw,th,tw/2,`transform="rotate(${f?-30:-33} ${(tx+tw/2).toFixed(1)} ${ty+th})"`)
  ].join('');
  const nailC=nail||(f?'#ff7d8e':'#ffe6d2');
  const nails=fingers.map(r=>rr(r.x+2.2,r.y+2.6,r.w-4.4,f?9.5:7.5,(r.w-4.4)/2,`fill="${nailC}"`)).join('');
  const creases=fingers.slice(1).map(r=>`<path d="M${(r.x-gap/2).toFixed(1)} ${palmY-6}v${f?15:16}"/>`).join('');
  const knuckles=fingers.map(r=>`<path d="M${(r.x+2.5).toFixed(1)} ${palmY+11}q${(r.w/2-2.5).toFixed(1)}-4 ${(r.w-5).toFixed(1)} 0"/>`).join('');
  const by=palmY+palmH+7;
  const bandSvg=band?`<rect x="${wristX-4}" y="${by}" width="${wristW+8}" height="13" rx="5" fill="${band}" stroke="${K}" stroke-width="3.6"/><path d="M${wristX+2} ${by+4}h${wristW-4}" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>`:'';
  return `<svg class="art art-hand${cls?' '+cls:''}" viewBox="0 0 120 150" aria-hidden="true">
<g fill="${K}" stroke="${K}" stroke-width="8" stroke-linejoin="round">${shapes}</g>
<g fill="${skin}">${shapes}</g>
<path d="M${palmX+3} ${palmY+palmH-14}q${palmW/2-3} 16 ${palmW-6} 0v4q-${palmW/2-3} 14-${palmW-6} 0z" fill="#000" opacity=".1"/>
<g fill="none" stroke="#000" stroke-opacity=".18" stroke-width="2.4" stroke-linecap="round">${creases}${knuckles}</g>
${nails}
<g fill="#fff" opacity=".5">${fingers.map(r=>rr(r.x+3.4,r.y+4,2,4.5,1)).join('')}</g>
${bandSvg}</svg>`;
}

const RING='cx="60" cy="58" rx="40" ry="27" transform="rotate(-20 60 58)" fill="none"';
const charm=(kind,c)=>({
  gem:`<path d="M72 78l12 2 6 11-10 13-13-11z" fill="${c}" stroke="${K}" stroke-width="4" stroke-linejoin="round"/><path d="M72 78l12 2-4 9-13 4z" fill="#fff" opacity=".55"/>`,
  star:`<path d="M78 72l5.200 10.500 11.600 1.700-8.400 8.200 2 11.500-10.400-5.400-10.400 5.400 2-11.500-8.400-8.200 11.600-1.700z" fill="${c}" stroke="${K}" stroke-width="4" stroke-linejoin="round"/><circle cx="75" cy="86" r="3" fill="#fff" opacity=".7"/>`,
  shell:`<path d="M62 92c0-12 8-19 17-19s17 7 17 19c-4 6-9 9-17 9s-13-3-17-9z" fill="${c}" stroke="${K}" stroke-width="4" stroke-linejoin="round"/><path d="M79 76v22M71 79l4 19M87 79l-4 19" stroke="${K}" stroke-width="2.200" opacity=".45"/>`,
  buoy:`<circle cx="79" cy="88" r="13" fill="#fff" stroke="${K}" stroke-width="4"/><circle cx="79" cy="88" r="13" fill="none" stroke="${c}" stroke-width="8" stroke-dasharray="10.200 10.200"/><circle cx="79" cy="88" r="13" fill="none" stroke="${K}" stroke-width="4"/><circle cx="79" cy="88" r="5" fill="#fff" stroke="${K}" stroke-width="3.400"/>`,
  none:''
}[kind]||'');

function bandArt({shape='woven',colors=['#ff7a59','#ffe37a'],charm:ch='none'}){
  const [base,trim,accent=trim]=colors;
  const ring=(c,w,extra='')=>`<ellipse ${RING} stroke="${c}" stroke-width="${w}" ${extra}/>`;
  let body;
  if(shape==='beads')body=ring(K,23,'stroke-linecap="round" stroke-dasharray="0.1 17.400"')+ring(base,16,'stroke-linecap="round" stroke-dasharray="0.1 17.400"')+ring(trim,16,'stroke-linecap="round" stroke-dasharray="0.1 52.200"')+ring('#fff',5,'stroke-linecap="round" stroke-dasharray="0.1 17.400" stroke-dashoffset="2" opacity=".55" transform="rotate(-20 60 58) translate(-2 -3)"');
  else if(shape==='chain')body=ring(K,19,'stroke-linecap="round" stroke-dasharray="11 12"')+ring(base,12,'stroke-linecap="round" stroke-dasharray="11 12"')+ring(K,11,'stroke-linecap="round" stroke-dasharray="7 16" stroke-dashoffset="-13.500"')+ring(trim,5,'stroke-linecap="round" stroke-dasharray="7 16" stroke-dashoffset="-13.500"');
  else if(shape==='cuff')body=ring(K,31)+ring(base,24)+ring(trim,5,'stroke-dasharray="14 6"')+`<ellipse cx="60" cy="58" rx="46" ry="33" transform="rotate(-20 60 58)" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="26 200" stroke-dashoffset="-150" stroke-linecap="round" opacity=".7"/>`;
  else if(shape==='ring')body=ring(K,21)+ring(base,14)+`<ellipse cx="60" cy="58" rx="43" ry="30" transform="rotate(-20 60 58)" fill="none" stroke="${trim}" stroke-width="4"/><ellipse cx="60" cy="58" rx="42" ry="29" transform="rotate(-20 60 58)" fill="none" stroke="#fff" stroke-width="3.400" stroke-dasharray="30 200" stroke-dashoffset="-140" stroke-linecap="round" opacity=".85"/>`;
  else body=ring(K,24)+ring(base,17)+ring(trim,17,'stroke-dasharray="4 9" opacity=".7"')+ring('#000',3,'opacity=".14" transform="rotate(-20 60 58) translate(0 6)"');
  return body+charm(ch,accent);
}

function watchArt({shape='round',colors=['#35c2ee','#ffc526','#fffdf4']}){
  const [strap,casec,face='#fffdf4']=colors;
  const dark=/^#[0-3]/.test(face);
  const hand=dark?'#7dffe9':K;
  const strapSvg=`<rect x="41" y="3" width="38" height="114" rx="9" fill="${strap}" stroke="${K}" stroke-width="5"/><path d="M48 10v100" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".35"/><g fill="${K}" opacity=".55"><circle cx="60" cy="100" r="2.600"/><circle cx="60" cy="108" r="2.600"/><circle cx="60" cy="13" r="2.600"/></g>`;
  let c;
  if(shape==='square')c=`<rect x="92" y="52" width="9" height="16" rx="3" fill="${casec}" stroke="${K}" stroke-width="4"/><rect x="29" y="29" width="62" height="62" rx="17" fill="${casec}" stroke="${K}" stroke-width="5"/><rect x="37" y="37" width="46" height="46" rx="10" fill="${face}" stroke="${K}" stroke-width="3.600"/><path d="M44 66q4-7 8 0t8 0 8 0 8 0" fill="none" stroke="${hand}" stroke-width="3.600" stroke-linecap="round"/><path d="M46 48h10M46 55h18" stroke="${hand}" stroke-width="3.600" stroke-linecap="round" opacity=".8"/><circle cx="73" cy="50" r="4" fill="#ff5a47"/>`;
  else c=`<rect x="92" y="53" width="10" height="14" rx="3" fill="${casec}" stroke="${K}" stroke-width="4"/><circle cx="60" cy="60" r="34" fill="${casec}" stroke="${K}" stroke-width="5"/>${shape==='dive'?`<circle cx="60" cy="60" r="28" fill="none" stroke="${K}" stroke-width="7" stroke-dasharray="3 11.660" opacity=".55"/>`:`<path d="M34 47a29 29 0 0 1 20-15" fill="none" stroke="#fff" stroke-width="3.600" stroke-linecap="round" opacity=".7"/>`}<circle cx="60" cy="60" r="23" fill="${face}" stroke="${K}" stroke-width="3.600"/><g stroke="${hand}" stroke-width="3" stroke-linecap="round" opacity=".6"><path d="M60 41v4M60 75v4M41 60h4M75 60h4"/></g><path d="M60 47v13l9 6" fill="none" stroke="${hand}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="60" cy="60" r="3" fill="#ff5a47"/>`;
  return `<g transform="rotate(-12 60 60)">${strapSvg}${c}</g>`;
}

/** 腕饰插画。item 需要 slot('band'|'watch')、shape、colors[]，手环可带 charm。 */
export function gearArt(item,cls=''){
  const body=item.slot==='watch'?watchArt(item):bandArt(item);
  return `<svg class="art art-gear${cls?' '+cls:''}" viewBox="0 0 120 120" aria-hidden="true">${body.replace(/(\d\.\d)00\b/g,'$1')}</svg>`;
}

const CHEST=[['#b9793a','#8a5524','#e9d2a6'],['#9fb6cc','#6d88a3','#f1f7fb'],['#ffb52e','#d67a10','#fff0a8'],['#b783ff','#7b46d6','#ffe37a']];
/** 宝箱。tier 0 木 / 1 银 / 2 金 / 3 紫；open 为已开启。 */
export function chestArt(tier=0,open=false,cls=''){
  const [a,b,c]=CHEST[Math.min(3,tier)];
  const S=`stroke="${K}" stroke-width="3" stroke-linejoin="round"`;
  const lid=open
    ?`<path d="M6 21l3-13c1-4 5-5 9-5h12c4 0 8 1 9 5l3 13z" fill="${b}" ${S}/><path d="M9 21h30v5H9z" fill="#fff6c9" ${S}/><path d="M17 20l2-9M24 20V8M31 20l-2-9" stroke="#fff06a" stroke-width="3" stroke-linecap="round"/>`
    :`<path d="M4 25c0-11 6-17 12-17h16c6 0 12 6 12 17z" fill="${a}" ${S}/><path d="M11 10.500v15M37 10.500v15" stroke="${c}" stroke-width="5"/><path d="M4 25c0-11 6-17 12-17h16c6 0 12 6 12 17z" fill="none" ${S}/>`;
  return `<svg class="art art-chest${cls?' '+cls:''}" viewBox="0 0 48 48" aria-hidden="true">
${open?lid:''}<path d="M4 25h40v15a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill="${b}" ${S}/><path d="M11 25v19M37 25v19" stroke="${c}" stroke-width="5"/><path d="M4 25h40v15a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill="none" ${S}/>
${open?'':lid}<rect x="18.500" y="20" width="11" height="12" rx="3" fill="${c}" ${S}/><path d="M24 24.500v3.500" stroke="${K}" stroke-width="3" stroke-linecap="round"/></svg>`.replace(/(\d\.\d)00\b/g,'$1');
}
