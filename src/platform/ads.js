'use strict';
// 广告宿主。按类型选路：window.PoolsideAds 桥 > TapTap 全局 tap > Google adBreak。
// show() 不能开播时同步返回 false；能开播时返回 Promise，只有明确的完成回调才 resolve(true)
// （插屏是展示过并关闭）。同一时间只有一个请求；busy 变化时调用 changed()，由宿主页暂停或恢复游戏与音频。
//
// env: {
//   win        window 或测试替身（PoolsideAds / tap / adBreak / setTimeout / clearTimeout / add/removeEventListener）
//   tapEnabled 该应用已在 TapTap 开通广告变现。H5 激励视频只传横屏方向。
//   blocked()  竖屏、页面隐藏或已销毁时为 true：不开播
//   closed()   已销毁：即使完成也不发奖
//   changed()  busy 变化
//   own(el)    el 属于游戏自己的画面（用于 tap 广告无回调时的兜底）
// }
const BRIDGE_MS=180000;   // 桥：整条广告最多等这么久
const BREAK_START_MS=10000;// adBreak：等到 beforeAd/beforeReward 的上限（不出广告也会回 adBreakDone）
const PLAY_MS=180000;     // 广告开始播放后，宿主一直不回调时的兜底
const TAP_LOAD_MS=20000;  // tap：show（含失败后 load 再 show）到真正弹出的上限

function errorCode(err){
  const code=Number(err?.errCode??err?.errno);
  return Number.isSafeInteger(code)?code:0;
}
// 审核、停用及无填充不是素材尚未就绪，无需立刻重复请求。
const terminalTapError=code=>code>=1004&&code<=1008;
function createAds({win,tapEnabled=false,event=()=>{},blocked=()=>false,closed=()=>false,changed=()=>{},own=()=>false}){
  let busy=false,cancel=null,lastFailure='';
  const bridgeFn=type=>type==='interstitial'?'showInterstitial':'showRewarded';
  function route(type){
    const host=win.PoolsideAds,tap=win.tap;
    if(host&&typeof host[bridgeFn(type)]==='function')return 'bridge';
    if(tapEnabled&&type==='rewarded'&&typeof tap?.createRewardedVideoAd==='function')return 'tap';
    if(typeof win.adBreak==='function')return 'adbreak';
    return null;
  }

  // TapTap 广告组件是单例（多次 create 返回同一实例），onClose/onError 只注册一次，
  // 回调交给当前请求 slot.req。超时只放开游戏，slot 保持占用直到这次播放真正收尾，
  // 迟到的 isEnded:true 不会算到下一次请求上。
  let tapSlot;
  function slot(){
    if(tapSlot)return tapSlot;
    const s={ad:win.tap.createRewardedVideoAd({orientation:'landscape'}),req:null};
    s.ad.onClose(res=>{if(s.req)s.req.close(res);});
    if(typeof s.ad.onError==='function')s.ad.onError(err=>{if(s.req)s.req.error(err);});
    tapSlot=s;
    return s;
  }
  function tapShow({finish,arm,settled,shown}){
    const s=slot(),ad=s.ad;
    if(s.req)return finish(false);
    const req={shown:false,code:0};
    s.req=req;
    // 广告弹出后玩家又点到了游戏画面：广告已不在最上层，按没看完放开游戏（slot 仍等真正的关闭）。
    const touch=e=>{if(req.shown&&own(e&&e.target))finish(false,'interrupted');};
    function release(ok,reason='error',err){
      if(s.req===req){s.req=null;win.removeEventListener('pointerdown',touch,true);}
      const code=errorCode(err)||req.code;
      finish(ok,reason==='error'&&code===1004?'no_fill':reason,code);
    }
    req.close=res=>release(req.shown&&res?.isEnded===true,'incomplete');
    // 弹出前的拉取失败由 show() 的 rejection 处理；弹出后或已超时的报错结束这次播放。
    req.error=err=>{
      req.code=errorCode(err);
      if(req.shown||settled()||terminalTapError(req.code))release(false);
    };
    arm(TAP_LOAD_MS);
    (async()=>{
      try{await ad.show();}
      catch(err){
        if(typeof ad.load!=='function'||settled()||terminalTapError(errorCode(err)||req.code))return release(false,'error',err);
        await ad.load();
        if(settled()||blocked())return release(false,'interrupted');
        await ad.show();
      }
      // 超时后才弹出：游戏已恢复，不再接管；slot 等这次播放的关闭回调。
      if(settled())return;
      req.shown=true;req.code=0;shown();arm(PLAY_MS);
      win.addEventListener('pointerdown',touch,true);
    })().catch(err=>release(false,'error',err));
  }
  function ready(type='rewarded'){
    const via=route(type);
    return !!via&&!(via==='tap'&&tapSlot?.req);
  }
  function show(placement,type='rewarded'){
    const via=route(type),interstitial=type==='interstitial';
    if(busy||!via||closed()||blocked())return false;
    if(via==='tap'&&tapSlot?.req)return false;
    lastFailure='';busy=true;changed();
    const mark=(step,code=0)=>{if(via==='tap')try{event('ad',{placement,step,code});}catch(_){} };
    mark('request');
    return new Promise(resolve=>{
      let done=false,timer=0;
      function finish(ok,reason='error',code=0){
        if(done)return;
        done=true;win.clearTimeout(timer);busy=false;cancel=null;
        const paid=!!ok&&!closed();
        lastFailure=paid?'':closed()?'interrupted':reason;
        mark(paid?'complete':lastFailure,code);
        changed();resolve(paid);
      }
      const arm=ms=>{win.clearTimeout(timer);timer=win.setTimeout(()=>finish(false,'timeout'),ms);};
      cancel=()=>finish(false,'interrupted');
      try{
        if(via==='bridge'){
          const host=win.PoolsideAds;
          arm(BRIDGE_MS);
          const run=interstitial?
            host.showInterstitial({placement,onClose:()=>finish(true),onError:cancel}):
            host.showRewarded({placement,onRewarded:()=>finish(true),onClose:()=>finish(false,'incomplete'),onError:cancel});
          if(run&&typeof run.catch==='function')run.catch(cancel);
        }else if(via==='tap'){
          tapShow({finish,arm,settled:()=>done,shown:()=>mark('shown')});
        }else if(interstitial){
          arm(BREAK_START_MS);
          win.adBreak({type:'next',name:placement,
            beforeAd(){arm(PLAY_MS);},
            adBreakDone(info){finish(!!info&&info.breakStatus==='viewed');}});
        }else{
          // The offer was accepted on the ticket screen. No fill also calls adBreakDone.
          let viewed=false,started=false,dismissed=false;
          arm(BREAK_START_MS);
          win.adBreak({
            type:'reward',name:placement,
            beforeReward(showAd){
              if(done||started)return;
              if(blocked()){finish(false);return;}
              started=true;arm(PLAY_MS);
              try{showAd();}catch(_){finish(false);}
            },
            adDismissed(){dismissed=true;},
            adViewed(){viewed=true;},
            adBreakDone(info){
              finish(started&&viewed&&!dismissed&&!!info&&info.breakStatus==='viewed',dismissed?'incomplete':'error');
            }
          });
        }
      }catch(_){finish(false);}
    });
  }
  return {
    show,ready,failure:()=>lastFailure,
    get busy(){return busy;},
    // 销毁或强制结束当前请求（不发奖）。
    cancel(){if(cancel)cancel();}
  };
}
module.exports={createAds,BRIDGE_MS,BREAK_START_MS,PLAY_MS,TAP_LOAD_MS};
