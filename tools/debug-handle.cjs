// 开发构建专用的逐帧步进句柄：取景工具 tools/closeup.cjs 靠它把游戏定格在某个姿态。
// 只有 node build.cjs --dev 会把它打进脚本（tools/bundle.cjs 的 entry）；发行包不含，
// bundle.cjs 的 forbidden() 和 check.cjs 的 testBundle 都有断言。
//
// 页面上多出 game.debug：
//   hold(true)   停住世界：模拟不再前进，平台层自己的帧循环也停下（不重画、不自动调分辨率）。
//                地址带 ?hold 时模拟从第 0 步起就停着，之后每一步都由调用方给，同一串操作得到同一帧。
//   ready        Promise：带 ?hold 打开时，等平台层开场的收尾（首帧之后两帧）做完、帧循环停稳后兑现。
//   tick(dt)     推进模拟一步（游戏里是 1/60 秒一步）。
//   input(type,x,y,id)  同平台层转给 game-core 的指针事件，type 为 down / up / move / cancel，x y 为 0..1。
//   frame()      把模拟结果交给真实的界面与结算系统。
//   draw()       按当前状态重画一帧。
//   state / render / club  game-core 的状态对象、渲染器（setHand、setNail、resize…）、运营层门面。
'use strict';
module.exports=function debugHandle(boot){
  const raf=window.requestAnimationFrame.bind(window),caf=window.cancelAnimationFrame.bind(window);
  const parked=new Map();
  let held=new URLSearchParams(window.location.search).has('hold'),parking=false,serial=0;
  // 加载期间也要跑首屏回调，但不能让初始两帧的真实间隔进入模拟。
  window.requestAnimationFrame=f=>{
    if(!parking)return held?raf(()=>f(0)):raf(f);
    parked.set(--serial,f);return serial;
  };
  window.cancelAnimationFrame=id=>{if(id<0)parked.delete(id);else caf(id);};
  return boot().then(app=>{
    if(!app)return;
    const {game,render,club}=app,step=game.tick;
    game.tick=dt=>{if(!held)step(dt);};
    function hold(on){
      held=parking=!!on;
      if(held)return;
      for(const f of parked.values())raf(f);
      parked.clear();
    }
    const debug={kind:'poolside-frame-stepper',state:game.s,render,club,tick:step,input:game.input,
      draw:()=>render.draw(game.s),frame:app.app.frame,hold,ready:Promise.resolve()};
    if(held)debug.ready=new Promise(done=>raf(()=>raf(()=>{parking=held;done();})));
    globalThis.game.debug=debug;
  });
};
