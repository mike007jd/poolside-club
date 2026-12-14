#!/usr/bin/env node
// 取景工具：把开发构建定格在五个时刻，各拍一张全画面和一张同一眼位拉近的手部特写，用来做改前改后对比。
// 五个时刻：entry 伸手入水、catch 抱水中段、recover 出水移臂、float 静止漂浮、turn 蹬壁滑行。
//
// 用法（先出一份带逐帧步进句柄的开发构建；发行包里没有这个句柄，拍不了）：
//   node build.cjs --dev --out out/arm-v2/dist
//   node tools/closeup.cjs --dir out/arm-v2/dist/poolside-club-dev --hand female --nail red --out out/arm-v2/shots
//
// 参数（--venue --hand --nail --moment --arm 可用逗号写多个值，逐个组合都拍）：
//   --dir <目录>        开发构建的产物目录（含 index.html）。工具在 127.0.0.1 的随机端口上临时把它服务出来。
//   --url <地址>        或者给一个已经在服务的开发构建地址，如 http://localhost:4173/arm-v2/dist/poolside-club-dev/ 。与 --dir 二选一。
//   --venue <id>        场馆，默认 sunset。id 见 src/venues.js（sunset rain baths …）。
//   --hand <id>         手型，默认 female。male / female。
//   --nail <id>         甲色，默认 none（不涂）。id 见 src/hands.js 的 NAILS（nude red tea green pearl …）。
//   --moment <名>       默认五个全拍：entry,catch,recover,float,turn。
//                       breath 侧头换气、flip 前滚翻中途，须点名才拍；
//                       pNN 定格在划臂相位 0.NN（如 p05,p20,p35），连拍几张看一整个周期；
//                       另有查蒙皮的定格手型 fist 握拳、wrap 同一只拳但拇指尽量往指背上扣、curl 半卷、splay 张开、rest 骨架静止姿态，须点名才拍；
//                       配 --view back|palm|side|edge 把手背、手心、拇指侧、小指侧翻向镜头（默认 back）。
//   --band <物品 id>    左腕戴哪件手环（src/meta/shop.js 的 id，如 jade_ring、deep_weave），默认预览里的初始织带。
//   --watch <物品 id>   右腕戴哪块表（如 rain_dial），默认不戴。两项都可用逗号写多个值。
//   --arm <L|R>         划水相位和特写对准哪只手，默认 L。
//   --zoom <倍数>       特写的拉近倍数，默认用每个时刻各自的值（2.4 或 2.6）。
//   --ahead <米>        特写瞄准点从手腕沿手的指向前移多少，默认每个时刻各自的值（0.10 或 0.12）。
//                       看指尖和甲周可以加大，例如 --zoom 5 --ahead 0.15。
//   --out <目录>        输出目录，默认 out/closeup。
//                       文件名 <场馆>_<手型>_<甲色>[_<手环>][_<手表>]_<序号><时刻>_<L|R>_full.png 和 …_close.png。
//   --size <宽x高>      视口，默认 1280x640，须横屏。--scale <数> 设备像素比，默认 2。
//                       画布像素受游戏 1920×1080 总像素上限约束，默认得到 2036×1018。
//   --format <png|jpg>  默认 png（无损，便于逐像素对比）。
//   --chrome <路径>     Chrome / Chromium 可执行文件。默认依次找环境变量 CHROME、macOS 上的 Google Chrome 与 Chromium、
//                       PATH 里的 google-chrome / chromium。
//
// 依赖与运行方式：
//   - Node 22 及以上（用自带的 WebSocket 走 Chrome DevTools 协议），没有 npm 依赖。
//   - 一份支持 WebGL2 的 Chrome / Chromium。工具自己以无头模式（--headless=new）启动并关闭它，用临时的用户目录，
//     不碰日常浏览器的配置；不需要 Claude 的浏览器面板，也不需要显示器。启动后会打印 WebGL 渲染器名称，
//     是 SwiftShader（软件渲染）也能拍，只是慢。
//   - 每张图都重新打开页面（?venue=&hand=&nail=&hold），从模拟第 0 步起逐帧走到该时刻再拍，与拍摄顺序和机器快慢无关，
//     同一份构建重复运行得到同一姿态、同一眼位。画面取自游戏自己的画布，不是窗口截图。
//   - 页面用 ?venue= 预览打开，不读写存档。
//   - 复现的噪声底：同一份构建连拍两遍，落日湾各帧逐字节相同，蓝穹浴场个别帧有 4～21 个像素不同（约十万分之一）。
//     改前改后对比请用带阈值的图像比较（如 magick compare -metric AE -fuzz 2%），不要用 cmp。
//   - 只在 macOS 的 Google Chrome（ANGLE Metal，Apple M2 Max）上跑过；SwiftShader 和 Linux 没有实测。
//   - 来历：这套取景逻辑最初是注入到 Claude 桌面端浏览器面板里的一段页面脚本（out/arm-spike/harness.js，已删），
//     画布 toBlob 后 POST 给本机一个接收脚本落盘。现在的工具不再依赖面板。
'use strict';
const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),{spawn}=require('child_process');
const MOMENTS=['entry','catch','recover','float','turn'];
// 查蒙皮用的定格手型，不在默认的五个时刻里，要用 --moment 点名。
const POSES=['fist','wrap','curl','splay','rest'];
const EXTRA=['breath','flip','palm'];
const sleep=ms=>new Promise(done=>setTimeout(done,ms));

// 以下函数在页面里执行（源码经 DevTools 协议注入），只能用页面里的全局：game.debug 与 PoolThree。
async function capture(opt){
  const d=game.debug,s=d.state,T=PoolThree;
  await Promise.race([d.ready,new Promise(done=>setTimeout(done,3000))]);
  d.hold(true);
  // 镜头：渲染器每帧自己算视角，这里在投影矩阵更新时把视角收窄 zoom 倍，眼位和着色都不变。
  const proto=T.PerspectiveCamera.prototype,update=proto.updateProjectionMatrix;
  let zoom=1,camera=null;
  proto.updateProjectionMatrix=function(){
    camera=this;
    if(zoom!==1)this.fov=2*Math.atan(Math.tan(this.fov*Math.PI/360)/zoom)*180/Math.PI;
    update.call(this);
  };
  const lens=k=>{zoom=k;if(camera)camera.fov=0;};
  // 固定在游戏的最高画质：平台层会按帧率自动降分辨率，取景不要它。
  const ratio=Math.min(2.6,Math.max(1.15,devicePixelRatio||1));
  const sharp=()=>{d.render.resize(innerWidth,innerHeight-1,ratio,2073600);d.render.resize(innerWidth,innerHeight,ratio,2073600);};
  const step=n=>{for(let i=0;i<n;i++)d.tick(1/60);};
  const tap=x=>{d.input('down',x,.5,1);d.input('up',x,.5,1);};
  const arm=opt.arm==='R'?1:0;
  // 左右交替划几下，再继续划到指定手臂走到目标相位为止。
  function swim(strokes,target){
    step(160);
    for(let k=0;k<strokes;k++){tap(k%2?.75:.25);step(42);}
    if(target==null)return;
    for(let guard=1;guard<=600;guard++){
      const a=s.arms[arm];
      if(a.active&&a.phase>=target&&a.phase<target+.04)return;
      if(guard%42===0)tap(((strokes+Math.floor(guard/42))%2)?.75:.25);
      step(1);
    }
    throw Error('划了 10 秒也没等到手臂相位 '+target);
  }
  // 一路游到池壁，转身进行到 at 秒时停下。
  function turn(at){
    step(160);
    let k=0,guard=0;
    while(s.mode!=='turn'){
      if(++guard>6000)throw Error('游了 100 秒也没到池壁转身');
      if(guard%42===1)tap(k++%2?.75:.25);
      step(1);
    }
    guard=0;
    while(s.turn<at&&s.mode==='turn'&&guard++<600)step(1);
  }
  const moments={
    entry:{zoom:2.6,ahead:.1,go:()=>swim(3,.9)},
    catch:{zoom:2.6,ahead:.1,go:()=>swim(3,.33)},
    recover:{zoom:2.4,ahead:.12,go:()=>swim(3,.63)},
    float:{zoom:2.6,ahead:.1,go:()=>{swim(4,null);step(260);}},
    turn:{zoom:2.4,ahead:.1,go:()=>turn(2.4)},
    // 侧头换气吸到最深处、前滚翻翻到一半：这两处镜头会扫到手心和手的侧面。
    breath:{zoom:2.4,ahead:.1,go:()=>{
      step(160);
      for(let k=0;k<1500&&Math.abs(s.breathe)<.92;k++){if(k%42===0)tap((k/42)%2?.75:.25);step(1);}
      if(Math.abs(s.breathe)<.92)throw Error('游了 25 秒也没等到换气');
    }},
    flip:{zoom:2.4,ahead:.1,go:()=>turn(1.1)},
    // 手心最朝向镜头的一帧：逐帧走过划臂、换气和一次转身，按掌面法线与手到眼睛连线的夹角挑。
    palm:{zoom:2.4,ahead:.1,go:()=>{
      step(160);
      let best=-2;
      for(let k=0;k<2400&&s.lengths<1.5;k++){
        if(k%42===0&&s.mode!=='turn')tap((k/42)%2?.75:.25);
        step(1);
        const a=s.arms[arm],p=a.pose,e=new T.Euler(-p[4],p[3]*a.side,p[5]*a.side,'YXZ');
        const normal=new T.Vector3(0,-1,0).applyEuler(e),eye=new T.Vector3(-a.side*p[0],s.y-p[1],p[2]).normalize();
        // 手得在画面里：在身前、离视线不太偏。
        const ahead=p[2]/Math.hypot(p[0],p[1]-s.y,p[2]);
        const facing=normal.dot(eye);
        if(ahead>.75&&facing>best+.03){best=facing;picked={full:shot(),near:close(2.4,.1),facing:Math.round(facing*100)/100,mode:s.mode,phase:Math.round(a.phase*100)/100};}
      }
    }}
  };
  let picked=null;
  // 蒙皮检查：漂浮时把两只手的指关节直接摆成给定角度（弧度：四指的掌指、近指间、远指间屈曲和张开量，
  // 拇指的三节屈曲、外展、旋前），手腕按 --view 翻到手背、手心或侧面对着镜头。
  const shapes={
    fist:{flex:[1.45,1.7,1.25],fan:0,thumb:[.45,.6,.85,-.12,.5]},
    wrap:{flex:[1.45,1.7,1.25],fan:0,thumb:[.6,.7,.9,.1,1.2]},
    curl:{flex:[.7,.95,.65],fan:.3,thumb:[.3,.35,.45,.1,.3]},
    splay:{flex:[-.1,0,0],fan:1.4,thumb:[0,0,0,.55,0]},
    rest:{flex:[0,0,0],fan:0,thumb:[0,0,0,0,0]}
  };
  function shape(name){
    swim(4,null);step(260);
    const g=shapes[name],fan=[.094,.016,-.067,-.167],turn={back:0,palm:Math.PI,side:Math.PI/2,edge:-Math.PI/2}[opt.view||'back']??Number(opt.view);
    for(const a of s.arms){
      // 相位放在划水中段：漂浮时手型描述会把屈曲打折（src/swimmer.js 的 style），这里要原值。
      a.phase=.5;
      for(let f=0;f<4;f++){
        for(let j=0;j<3;j++)a.bones[5*f+j]=g.flex[j]*(1+.04*f);
        a.bones[5*f+3]=a.side*fan[f]*g.fan;a.bones[5*f+4]=0;
      }
      for(let j=0;j<5;j++)a.bones[20+j]=g.thumb[j]*(j>2?a.side:1);
      a.pose[1]+=.05;a.pose[4]=-.25;a.pose[5]=turn*a.side*.92;
    }
  }
  for(const name in shapes)moments[name]={zoom:4.6,ahead:.09,go:()=>shape(name)};
  // pNN：划水相位 0.NN 处定格，用来连着看一整个划臂周期（如 --moment p05,p20,p35,p50,p65,p80）。
  const at=/^p(\d\d)$/.exec(opt.moment);
  if(at)moments[opt.moment]={zoom:2.5,ahead:.1,go:()=>swim(3,at[1]/100)};
  const m=moments[opt.moment];
  if(!m)throw Error('没有这个时刻：'+opt.moment);
  const type=opt.format==='jpg'?'image/jpeg':'image/png';
  function shot(){
    sharp();d.draw();d.draw();
    return document.querySelector('canvas').toDataURL(type,.93).split(',')[1];
  }
  // 特写：把真实相机转向这只手并收窄视角。瞄准点沿手的指向前移一点，落在手掌而不是手腕上。
  function close(k,ahead){
    const p=s.arms[arm].pose,side=s.arms[arm].side,keep=[s.pitch,s.yaw,s.roll];
    const v=new T.Vector3(0,0,-1).applyEuler(new T.Euler(-p[4],p[3]*side,p[5]*side,'YXZ'));
    const dx=side*p[0]+v.x*ahead,dy=p[1]-s.y+v.y*ahead,dz=p[2]-v.z*ahead;
    s.yaw=Math.atan2(dx,dz)*s.heading+(s.heading<0?Math.PI:0);s.pitch=Math.atan2(dy,Math.hypot(dx,dz));s.roll=0;
    lens(k);
    const image=shot();
    lens(1);[s.pitch,s.yaw,s.roll]=keep;
    return image;
  }
  m.go();
  if(picked)return {full:picked.full,close:picked.near,width:document.querySelector('canvas').width,height:document.querySelector('canvas').height,state:{facing:picked.facing,mode:picked.mode,phase:picked.phase}};
  const canvas=document.querySelector('canvas'),round=x=>Math.round(x*1000)/1000;
  const full=shot();
  const near=close(opt.zoom||m.zoom,opt.ahead==null?m.ahead:opt.ahead);
  return {full,close:near,width:canvas.width,height:canvas.height,
    state:{mode:s.mode,phase:s.arms.map(a=>round(a.phase)),turn:round(s.turn),time:round(s.time),distance:round(s.distance)}};
}

function options(argv){
  const o={venue:'sunset',hand:'female',nail:'none',band:'',watch:'',moment:MOMENTS.join(','),arm:'L',out:'out/closeup',size:'1280x640',scale:'2',format:'png'};
  for(let i=0;i<argv.length;i+=2){
    const key=argv[i].replace(/^--/,'');
    if(!argv[i].startsWith('--')||argv[i+1]===undefined)throw Error('参数要成对写：--名称 值（看文件开头的用法）');
    o[key]=argv[i+1];
  }
  if(!o.dir===!o.url)throw Error('用 --dir <开发构建目录> 或 --url <开发构建地址> 指定产物，二选一');
  const list=v=>String(v).split(',').map(x=>x.trim()).filter(Boolean);
  const [width,height]=o.size.split('x').map(Number);
  if(!(width>height&&height>0))throw Error('--size 要写成 宽x高 且为横屏，如 1280x640');
  const moments=list(o.moment),arms=list(o.arm).map(a=>a.toUpperCase());
  for(const m of moments)if(!MOMENTS.includes(m)&&!POSES.includes(m)&&!EXTRA.includes(m)&&!/^p\d\d$/.test(m))throw Error('没有这个时刻：'+m+'（可用 '+MOMENTS.concat(POSES).join(' ')+'）');
  for(const a of arms)if(a!=='L'&&a!=='R')throw Error('--arm 只能是 L 或 R');
  if(o.format!=='png'&&o.format!=='jpg')throw Error('--format 只能是 png 或 jpg');
  return {...o,width,height,scale:Number(o.scale)||2,venues:list(o.venue),hands:list(o.hand),nails:list(o.nail),moments,arms,
    bands:o.band?list(o.band):[''],watches:o.watch?list(o.watch):[''],
    zoom:o.zoom?Number(o.zoom):0,ahead:o.ahead===undefined?null:Number(o.ahead)};
}

const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.mp3':'audio/mpeg'};
function serve(dir,{isolated=false}={}){
  const root=fs.realpathSync(dir);
  if(!fs.existsSync(path.join(root,'index.html')))throw Error(dir+' 里没有 index.html');
  const server=http.createServer((req,res)=>{
    let rel=decodeURIComponent(new URL(req.url,'http://local').pathname);
    if(rel.endsWith('/'))rel+='index.html';
    const file=path.join(root,rel);
    if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
    fs.readFile(file,(err,data)=>{
      if(err){res.writeHead(404);res.end();return;}
      if(isolated){
        res.setHeader('Cross-Origin-Opener-Policy','same-origin');
        res.setHeader('Cross-Origin-Embedder-Policy','require-corp');
      }
      res.writeHead(200,{'content-type':TYPES[path.extname(file)]||'application/octet-stream','cache-control':'no-store'});
      res.end(data);
    });
  });
  return new Promise(done=>server.listen(0,'127.0.0.1',()=>done({url:'http://127.0.0.1:'+server.address().port+'/',close:()=>server.close()})));
}

function findChrome(given){
  const names=['google-chrome','google-chrome-stable','chromium','chromium-browser'];
  const list=[given,process.env.CHROME,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium',
    ...(process.env.PATH||'').split(path.delimiter).flatMap(d=>names.map(n=>path.join(d,n)))].filter(Boolean);
  const hit=list.find(p=>{try{fs.accessSync(p,fs.constants.X_OK);return fs.statSync(p).isFile();}catch(_){return false;}});
  if(!hit)throw Error('找不到 Chrome / Chromium：用 --chrome <路径> 或环境变量 CHROME 指定');
  return hit;
}
// 启动无头浏览器并接上 DevTools 协议。返回 {send(method,params,session), on(handler), close()}。
async function browser(bin,width,height){
  if(typeof WebSocket!=='function')throw Error('需要 Node 22 及以上（自带 WebSocket）');
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'pool-closeup-'));
  const child=spawn(bin,['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check',
    '--mute-audio','--hide-scrollbars','--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--window-size='+width+','+height,'about:blank'],{stdio:'ignore'});
  const quit=()=>{try{child.kill();}catch(_){/* already gone */}try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:5});}catch(_){/* Chrome may still hold files */}};
  try{
    const file=path.join(profile,'DevToolsActivePort');
    let address='';
    for(let i=0;i<300&&!address;i++){
      if(child.exitCode!=null)throw Error('Chrome 启动后立即退出（退出码 '+child.exitCode+'）');
      try{const [port,route]=fs.readFileSync(file,'utf8').trim().split('\n');if(port&&route)address='ws://127.0.0.1:'+port+route;}catch(_){/* not written yet */}
      if(!address)await sleep(100);
    }
    if(!address)throw Error('Chrome 30 秒内没有给出 DevTools 端口');
    const socket=new WebSocket(address),waits=new Map(),handlers=[];
    let serial=0;
    await new Promise((done,fail)=>{socket.onopen=done;socket.onerror=()=>fail(Error('连不上 Chrome 的 DevTools 端口'));});
    socket.onmessage=e=>{
      const m=JSON.parse(e.data),wait=waits.get(m.id);
      if(!wait){for(const h of handlers)h(m);return;}
      waits.delete(m.id);
      if(m.error)wait.fail(Error(m.error.message));else wait.done(m.result);
    };
    socket.onclose=()=>{for(const w of waits.values())w.fail(Error('Chrome 连接断开'));waits.clear();};
    const send=(method,params={},sessionId)=>new Promise((done,fail)=>{
      // Cleanup can issue Target.closeTarget after the browser has already
      // exited. A closed WebSocket ignores send() and will never reply.
      if(socket.readyState!==WebSocket.OPEN)return fail(Error('Chrome 连接断开'));
      const id=++serial;waits.set(id,{done,fail});
      socket.send(JSON.stringify({id,method,params,sessionId}));
    });
    return {send,on:h=>handlers.push(h),close:async()=>{try{await Promise.race([send('Browser.close'),sleep(2000)]);}catch(_){/* closing */}await sleep(200);quit();}};
  }catch(e){quit();throw e;}
}

async function main(){
  const o=options(process.argv.slice(2));
  const site=o.dir?await serve(o.dir):null;
  const base=site?site.url:o.url;
  const chrome=await browser(findChrome(o.chrome),o.width,o.height);
  const stop=async()=>{await chrome.close();if(site)site.close();};
  process.on('SIGINT',()=>{stop().finally(()=>process.exit(130));});
  try{
    const {targetId}=await chrome.send('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await chrome.send('Target.attachToTarget',{targetId,flatten:true});
    const page=(method,params)=>chrome.send(method,params,sessionId);
    // 页面里的报错（着色器编译失败、资源 404 等）原样打到标准错误，每条只报一次。
    const seen=new Set();
    chrome.on(m=>{
      let text='';
      if(m.method==='Runtime.exceptionThrown')text=(m.params.exceptionDetails.exception||{}).description||m.params.exceptionDetails.text;
      else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')text=m.params.args.map(a=>a.value??a.description??'').join(' ');
      else if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')text=m.params.entry.text+' '+(m.params.entry.url||'');
      if(text&&!seen.has(text)){seen.add(text);console.error('页面报错：'+text.slice(0,1500));}
    });
    await page('Page.enable');await page('Runtime.enable');await page('Log.enable');
    await page('Emulation.setDeviceMetricsOverride',{width:o.width,height:o.height,deviceScaleFactor:o.scale,mobile:false});
    const evaluate=async expression=>{
      const r=await page('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
      if(r.exceptionDetails)throw Error((r.exceptionDetails.exception||{}).description||r.exceptionDetails.text);
      return r.result.value;
    };
    console.log('WebGL 渲染器：'+await evaluate(`(()=>{const g=document.createElement('canvas').getContext('webgl2');
      const e=g&&g.getExtension('WEBGL_debug_renderer_info');return g?(e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'WebGL2'):'没有 WebGL2';})()`));
    fs.mkdirSync(o.out,{recursive:true});
    const source='('+capture.toString()+')';
    let count=0;
    for(const venue of o.venues)for(const hand of o.hands)for(const nail of o.nails)for(const band of o.bands)for(const watch of o.watches)for(const moment of o.moments)for(const arm of o.arms){
      const url=new URL(base);
      for(const [k,v] of [['venue',venue],['hand',hand],['nail',nail],['band',band],['watch',watch]])if(v)url.searchParams.set(k,v);
      await page('Page.navigate',{url:url.href+'&hold'});
      let state='';
      for(let i=0;i<600&&state!=='ready';i++){
        await sleep(100);
        state=await evaluate("globalThis.game?(game.debug?'ready':'plain'):''").catch(()=>'');
        // game 就绪后句柄在同一轮微任务里挂上；再等一会儿仍没有，就不是开发构建。
        if(state==='plain'){await sleep(500);state=await evaluate("game.debug?'ready':'plain'").catch(()=>'');if(state==='plain')break;}
      }
      if(state==='plain')throw Error('页面里没有 game.debug：这份产物不是 node build.cjs --dev 出的开发构建');
      if(state!=='ready')throw Error('60 秒内页面没有载入完成：'+url.href);
      const r=await evaluate(source+'('+JSON.stringify({moment,arm,format:o.format,zoom:o.zoom,ahead:o.ahead,view:o.view})+')');
      const name=[venue,hand,nail,...[band,watch].filter(Boolean),POSES.includes(moment)?moment+'-'+(o.view||'back'):MOMENTS.includes(moment)?(MOMENTS.indexOf(moment)+1)+moment:moment,arm].join('_');
      for(const view of ['full','close'])fs.writeFileSync(path.join(o.out,name+'_'+view+'.'+o.format),Buffer.from(r[view],'base64'));
      count+=2;
      console.log(name+'  '+r.width+'x'+r.height+'  '+JSON.stringify(r.state));
    }
    console.log('共 '+count+' 张，输出在 '+path.resolve(o.out));
  }finally{await stop();}
}
// 其他开发脚本可以 require 这个文件，借用临时静态服务和无头浏览器这两段。
if(require.main===module)main().catch(e=>{console.error(e.message||e);process.exitCode=1;});
else module.exports={serve,findChrome,browser};
