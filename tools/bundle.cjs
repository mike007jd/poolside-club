// esbuild 打包：游戏脚本（CommonJS 源码与 src/ui 的 ES module 混用，按解析后的路径识别模块）和界面样式。
// build.cjs 写盘，check.cjs 在内存里打包做断言。
//
// CSS 以 ui/ 为基准编译，page.cjs 内联时改写图片路径，界面图片原样放在 ui/img/。
'use strict';
const fs=require('fs'),path=require('path'),esbuild=require('esbuild');
const {deflateRawSync}=require('node:zlib');
const root=path.join(__dirname,'..'),src=path.join(root,'src');
const IMAGE=/\.(webp|png|jpe?g|gif|svg|avif)$/i;

const common={bundle:true,write:false,charset:'utf8',legalComments:'none',logLevel:'silent'};
// 压缩会去掉普通注释：把 tiny-inflate 的 MIT 许可证头放在脚本开头。
const inflateLicense=fs.readFileSync(path.join(root,'libs','tiny-inflate.js'),'utf8').match(/^\/\*[\s\S]*?\*\//)[0].replace(/^\/\*/,'/*!');
const imageLoaders=Object.fromEntries(['.webp','.png','.jpg','.jpeg','.gif','.svg','.avif'].map(e=>[e,'file']));

// The resource manifest travels with the club, after the standalone selector.
// 试玩版在入口前多一行模拟广告宿主；发行入口里没有这一行，playtest.cjs 不会进入发行脚本。
// 开发版（dev）把 boot 函数交给逐帧步进句柄 tools/debug-handle.cjs，取景工具 tools/closeup.cjs 靠它定格；
// 发行入口同样没有这一层，句柄不会进入发行脚本。
function entry(config,playtest,dev){
  const boot="require('./platform-web.js').boot({..."+JSON.stringify({...config,playtest:!!playtest})+",assets:PoolPage.assets,UI:PoolShell.UI,early})";
  const mock=playtest?"require('../playtest.cjs')();":'';
  if(!dev)return 'module.exports=early=>{'+mock+'return '+boot+';};';
  return 'const early=null;'+mock+"require('../tools/debug-handle.cjs')(()=>"+boot+');';
}
// Pack the SVG glyph map in src/ui/icons.js via PoolPage.decode when running inside the page shell.
function packIconsPlugin(){
  return {
    name:'pack-icons',
    setup(build){
      build.onLoad({filter:/[/\\]src[/\\]ui[/\\]icons\.js$/},({path:file})=>{
        const code=fs.readFileSync(file,'utf8');
        const m=code.match(/const F='([^']+)';\nconst G=(\{[\s\S]*?\n\});/);
        if(!m)return null;
        const F=m[1];
        const G=Function('F','return '+m[2])(F);
        // Strip redundant trailing zeros in SVG coordinates (icon() already strips them on output).
        for(const k of Object.keys(G))G[k]=G[k].replace(/(\d\.\d)00\b/g,'$1');
        const packed='const G=PoolPage.decode('+packedJSON(G)+');';
        return {contents:code.slice(0,m.index)+packed+code.slice(m.index+m[0].length),loader:'js'};
      });
    }
  };
}
// 返回 {js, inputs, files}；files 是 JS 里 import 的图片（相对产物根目录的路径与内容）。
async function script(contents,{minify=true,globalName,dir=src,define,packIcons=false}={}){
  dir=fs.realpathSync(dir);
  const out=await esbuild.build({...common,define,stdin:{contents,resolveDir:dir,sourcefile:'boot.js',loader:'js'},
    format:'iife',globalName,target:'es2019',minify,metafile:true,
    plugins:packIcons?[packIconsPlugin()]:[],
    outdir:'/dist',outbase:dir,entryNames:'game',assetNames:'[dir]/[name]',loader:{...imageLoaders,'.wasm':'binary'}});
  const js=out.outputFiles.find(f=>f.path==='/dist/game.js');
  const files=out.outputFiles.filter(f=>f!==js).map(f=>({path:path.relative('/dist',f.path),contents:f.contents}));
  const inputs=Object.keys(out.metafile.inputs);
  return {js:(inputs.includes('libs/tiny-inflate.js')?inflateLicense+'\n':'')+js.text,inputs,files};
}
// 首屏和附加面板各一份样式。两份都以 ui/ 为基准编译，写入页面时改为相对页面的路径。
async function styles({minify=true,dir=src,files=['ui','screens','competition']}={}){
  // Without CSS targets esbuild folds even explicit screen edges into inset. Older
  // WebViews then collapse the entire menu, leaving the launch background on top.
  const out=await esbuild.build({...common,minify,target:['chrome61','safari11','ios11'],external:['*.webp','*.png','*.jpg','*.jpeg','*.gif','*.svg','*.avif'],
    stdin:{contents:files.map(f=>"@import './ui/"+f+".css';").join('\n'),resolveDir:dir,sourcefile:'ui-bundle.css',loader:'css'}});
  const css=out.outputFiles[0].text;
  if(/[;{]\s*(?:inset|translate|rotate|scale)\s*:/.test(css))throw Error('Use explicit edges and transform functions for older WebViews');
  return css;
}
function packedJSON(value){
  const bytes=Buffer.from(JSON.stringify(value));
  return JSON.stringify([deflateRawSync(bytes,{level:9}).toString('base64'),bytes.length]);
}
function sheetData(css,assets){
  const paths=css.replace(/url\((["']?)img\//g,'url($1ui/img/');
  return packedJSON([paths,assets]);
}
// Strip GLSL comments and redundant indentation/whitespace without altering
// preprocessor lines, template interpolation boundaries, or clean single-spaced lines.
function stripGlsl(s,firstQuasi){
  // Strip /* ... */ block comments (keep a space if separating identifier chars).
  let out=s.replace(/\/\*[\s\S]*?\*\//g,(m,off,str)=>{
    const prev=str[off-1]||'',next=str[off+m.length]||'';
    return /\w/.test(prev)&&/\w/.test(next)?' ':'';
  });
  // Strip // line comments (keep trailing newline).
  out=out.replace(/\/\/[^\n]*/g,'');
  // Trim trailing horizontal spaces before newlines.
  out=out.replace(/[ \t]+\n/g,'\n');
  // Trim leading indentation after newlines (and at start only for the first quasi).
  out=out.replace(/\n[ \t]+/g,'\n');
  if(firstQuasi)out=out.replace(/^[ \t]+/,'');
  // Collapse blank lines and redundant internal spaces.
  out=out.replace(/\n{2,}/g,'\n');
  out=out.replace(/[ \t]{2,}/g,' ');
  return out;
}
// The zip can be served without HTTP compression. Pack only long GLSL text
// fragments. Keep the script itself a normal, directly executable JS file.
function packShaders(source){
  const tree=require('acorn').parse(source,{ecmaVersion:'latest'});
  if(source.includes('PoolShaders'))throw Error('PoolShaders 名称冲突');
  const parts=[],values=[];
  function collect(node){
    if(!node?.type||node.type==='TaggedTemplateExpression')return;
    if(node.type==='TemplateLiteral'){
      node.quasis.forEach((q,idx)=>{
        const s=q.value.cooked;
        if(s?.length>150&&s.includes('\n')&&/(?:\b(?:float|vec[234]|uniform|varying|texture2D|mat[234]|void)\b|#include)/.test(s))parts.push({node:q,first:idx===0});
      });
      node.expressions.forEach(collect);
      return;
    }
    for(const child of Object.values(node)){
      if(Array.isArray(child))child.forEach(collect);
      else if(child?.type)collect(child);
    }
  }
  collect(tree);
  if(!parts.length)return source;
  let offset=0,js='';
  for(const {node:{start,end,value},first} of parts.sort((a,b)=>a.node.start-b.node.start)){
    js+=source.slice(offset,start)+'${PoolShaders['+values.length+']}';
    values.push(stripGlsl(value.cooked,first));
    offset=end;
  }
  return 'var PoolShaders=PoolPage.decode('+packedJSON(values)+');\n'+js+source.slice(offset);
}
// dir/ui/img 下的界面图片（目录可能还不存在或正被写入：缺失时为空，跳过点开头的临时文件）。
function uiImages(dir=src){
  const base=path.join(dir,'ui','img'),list=[];
  (function walk(d){
    let entries;
    try{entries=fs.readdirSync(d,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return;throw e;}
    for(const e of entries){
      if(e.name.startsWith('.'))continue;
      const p=path.join(d,e.name);
      if(e.isDirectory())walk(p);
      else if(e.isFile()&&IMAGE.test(e.name))list.push({path:path.join('ui','img',path.relative(base,p)).split(path.sep).join('/'),file:p});
    }
  })(base);
  return list;
}
async function panelScript(){
  const [extra,css]=await Promise.all([script("module.exports=require('./ui/panels.js');",{globalName:'PoolPanels'}),
    styles({files:['panels','clubhouse','cafe']})]);
  return {...extra,js:'PoolPage.install('+sheetData(css)+');\n'+extra.js};
}
// Production uses only scene graph, geometry and maths. The offline portrait
// tool also draws into a transparent canvas with Three's own WebGL renderer.
function threeScript(portraits=false){
  const contents=`export { REVISION, BufferAttribute, InstancedBufferAttribute, BufferGeometry, Camera, DataTexture,
    DoubleSide, Euler, Float32BufferAttribute, LinearFilter, Matrix4, Mesh, NearestFilter,
    NoBlending, PerspectiveCamera, Quaternion, RGBAFormat, RedFormat, RGFormat, DepthFormat,
    RawShaderMaterial, RepeatWrapping, Scene, Texture, Vector2, Vector3, Vector4,
    WebGLRenderTarget${portraits?', WebGLRenderer':''} } from 'three/src/${portraits?'Three':'Three.Core'}.js'`;
  return esbuild.buildSync({...common,stdin:{contents,resolveDir:root},format:'iife',
    globalName:'PoolThree',target:'es2019',minify:true}).outputFiles[0].text;
}
function three(){
  return require('node:vm').runInNewContext(threeScript()+';PoolThree');
}
async function worldScript({minify=true}={}){
  return script(`module.exports={T:PoolThree,...require('./render.js'),
    createMotion:require('./game-core.js').createMotion,
    hud:{...require('./app/hud.js'),...require('./ui/screens/hud.js'),...require('./ui/screens/race-hud.js')},
    ...require('./world.js'),...require('./unpack.js'),...require('./ktx2.js'),...require('./platform/poster.js')};`,{globalName:'PoolWorld',minify});
}
async function bundle({config={},assets={},playtest=false,dev=false,minify=true}={}){
  const define={__TAPDB_URL__:JSON.stringify(config.directUrl||null)};
  const [game,shell,css,compCss]=await Promise.all([script(entry(config,playtest,dev),{define,minify,globalName:dev?undefined:'PoolClub',packIcons:true}),
    script("module.exports=require('./platform/opening.js');",{define,globalName:'PoolShell',minify,packIcons:true}),
    styles({minify,files:['ui','screens']}),styles({minify,files:['competition','archive']})]);
  // Generate first-visit options with the same wardrobe rules as the live menu.
  const club=require('../src/meta/index.js').createClub();
  const defaults=Object.fromEntries(club.hands().map(({id})=>[id,require('../src/app/model.js').swimmer(club,{first:true,selected:id})]));
  const js='PoolPage.install('+sheetData(compCss)+');\nPoolPage.assets=PoolPage.decode('+packedJSON(assets)+');\n'+game.js;
  return {...game,js,css,compCss,opening:shell.js,defaults,shellInputs:shell.inputs,inputs:[...new Set([...shell.inputs,...game.inputs])],files:[...shell.files,...game.files]};
}

// 发行包里不得出现的内容：试玩版模拟广告、开发版的逐帧步进句柄，以及界面预览用的假数据 src/ui/fixtures.js。
// 假数据按它独有的中文字面量识别（别处源码也用到的词不算）。
const PLAYTEST_MARKS=['本地试玩 · 广告测试','模拟激励广告','模拟插屏广告','模拟 TapTap 账号'];
// 句柄对象的 kind 字段，压缩后仍在。
const DEV_MARKS=['poolside-frame-stepper'];
// 源码在一次进程内不变：只扫一遍 src，发行构建和 check.cjs 多次调 forbidden() 共用结果。
let marks;
function fixtureMarks(){return marks??=scanFixtureMarks();}
function scanFixtureMarks(){
  const fixtures=path.join(src,'ui','fixtures.js'),text=fs.readFileSync(fixtures,'utf8');
  const others=[];
  (function walk(dir){
    for(const e of fs.readdirSync(dir,{withFileTypes:true})){
      const p=path.join(dir,e.name);
      if(e.isDirectory())walk(p);
      else if(/\.c?js$/.test(e.name)&&p!==fixtures)others.push(fs.readFileSync(p,'utf8'));
    }
  })(src);
  const marks=new Set();
  for(const [,s] of text.matchAll(/'([^'\\\n]{4,})'/g))
    if(/[一-鿿]/.test(s)&&!others.some(o=>o.includes(s)))marks.add(s);
  if(marks.size<10)throw Error('fixtures.js 的特征字面量太少，检查规则需要更新');
  return [...marks];
}
function forbidden(code){
  const found=[];
  for(const m of PLAYTEST_MARKS)if(code.includes(m))found.push('试玩模拟广告：'+m);
  for(const m of DEV_MARKS)if(code.includes(m))found.push('开发版逐帧步进句柄：'+m);
  for(const m of fixtureMarks())if(code.includes(m))found.push('界面假数据 fixtures.js：'+m);
  return found;
}
module.exports={bundle,three,threeScript,worldScript,panelScript,script,styles,sheetData,packedJSON,packShaders,uiImages,entry,forbidden,inflateLicense,PLAYTEST_MARKS,DEV_MARKS};
