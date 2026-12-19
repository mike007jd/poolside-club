'use strict';
// TapTap H5 使用宿主的横屏激励视频。其他渠道走 PoolsideAds 桥或 Google adBreak。
// show() 不能开播时同步返回 false；能开播时返回 Promise，只有明确的完成回调才 resolve(true)
// （插屏是展示过并关闭）。同一时间只有一个请求；busy 变化时调用 changed()，由宿主页暂停或恢复游戏与音频。
//
// env: {
//   win        window 或测试替身（PoolsideAds / tap / adBreak / setTimeout / clearTimeout / add/removeEventListener）
//   blocked()  竖屏、页面隐藏或已销毁时为 true：不开播
//   closed()   已销毁：即使完成也不发奖
//   changed()  busy 变化
//   own(el)    el 属于游戏自己的画面（用于 tap 广告无回调时的兜底）
// }
const BRIDGE_MS=180000;   // 桥：整条广告最多等这么久
const BREAK_START_MS=10000;// adBreak：等到 beforeAd/beforeReward 的上限（不出广告也会回 adBreakDone）
const PLAY_MS=180000;     // 广告开始播放后，宿主一直不回调时的兜底
const TAP_LOAD_MS=20000;  // tap：show（含失败后 load 再 show）到真正弹出的上限
const PLAYED_REJECT_MS=3000; // 首次 show() 挂起超过此时间后 reject，视为已播过不再重拉重播
const TOUCH_GRACE_MS=3000;   // 广告弹出后忽略短暂边缘误触的宽限期

function errorCode(err){
  const raw=err?.errCode!==undefined&&err?.errCode!==null&&err?.errCode!==''?err.errCode:err?.errno;
  const code=Number(raw);
  return Number.isSafeInteger(code)?code:0;
}
function clock(){
  return typeof performance!=='undefined'&&typeof performance.now==='function'?performance.now():Date.now();
}
// 审核、停用及无填充不是素材尚未就绪，无需立刻重复请求。
const terminalTapError=code=>code>=1004&&code<=1008;
function createAds({win,event=()=>{},blocked=()=>false,closed=()=>false,changed=()=>{},own=()=>false}){
  let busy=false,cancel=null,lastFailure='';
  const bridgeFn=type=>type==='interstitial'?'showInterstitial':'showRewarded';
  function route(type){
    const host=win.PoolsideAds,tap=win.tap;
    if(typeof tap?.createRewardedVideoAd==='function')return type==='rewarded'?'tap':null;
    if(host&&typeof host[bridgeFn(type)]==='function')return 'bridge';
    if(typeof win.adBreak==='function')return 'adbreak';
    return null;
  }

  // TapTap 广告组件是单例（多次 create 返回同一实例），onClose/onError/onLoad 只注册一次，
  // 回调交给当前请求 slot.req。已弹出的视频超时或点回兜底会释放槽位并令旧请求失效，
  // 避免宿主漏发 onClose 导致整局广告锁死；迟到的旧 onClose 不会错误发奖或污染下一次播放。
  let tapSlot;
  function slot(){
    const host=win.tap;
    if(tapSlot?.host===host)return tapSlot;
    const ad=host.createRewardedVideoAd({orientation:'landscape'});
    if(typeof ad?.show!=='function'||typeof ad.onClose!=='function')throw Error('激励视频暂不可用');
    const s={host,ad,req:null,gen:0,unclosed:false};
    s.ad.onClose(res=>{
      const r=s.req;
      if(!r){s.unclosed=false;return;}
      if(!r.shown&&s.unclosed){s.unclosed=false;return;}
      r.close(res);
    });
    if(typeof s.ad.onError==='function')s.ad.onError(err=>{
      const r=s.req;
      if(r)r.error(err);
    });
    if(typeof s.ad.onLoad==='function')s.ad.onLoad(()=>{
      const r=s.req;
      if(r)r.loaded?.();
    });
    tapSlot=s;
    return s;
  }
  function tapShow({finish,arm,settled,loaded,shown,cleanup}){
    const s=slot(),ad=s.ad;
    if(s.req)return finish(false);
    const token=++s.gen;
    const req={token,shown:false,expired:false,clearStale:null};
    s.req=req;
    const active=()=>s.req===req&&req.token===s.gen;
    function detach(fromHost){
      if(s.req===req){
        if(!fromHost&&req.shown)s.unclosed=true;
        else if(fromHost)s.unclosed=false;
        s.req=null;
        win.removeEventListener('pointerdown',touch,true);
      }
      if(req.clearStale){const clear=req.clearStale;req.clearStale=null;clear();}
    }
    // 广告弹出超过宽限期且在前台连续点回游戏画面两次（防边缘单次穿透吃奖励）：按没看完放开并释放槽位。
    let shownAt=0,lastEscapeTap=0;
    const touch=e=>{
      if(!req.shown||!e?.isTrusted||win.document?.hidden||!own(e.target))return;
      const t=clock();
      if(t-shownAt<=TOUCH_GRACE_MS)return;
      if(lastEscapeTap&&t-lastEscapeTap>=250&&t-lastEscapeTap<=4000){
        lastEscapeTap=0;
        release(false,'interrupted');
      }else if(!lastEscapeTap||t-lastEscapeTap>4000){
        lastEscapeTap=t;
      }
    };
    cleanup(()=>{
      win.removeEventListener('pointerdown',touch,true);
      detach(false);
    });
    function release(ok,reason='error',err,fromHost=false){
      detach(fromHost);
      const code=errorCode(err);
      finish(ok,reason==='error'&&code===1004?'no_fill':reason,code);
    }
    let inShow=false,retrying=false,showErr=null,deferredErr=null;
    req.loaded=()=>{if(active()&&!settled())loaded(retrying);};
    req.close=res=>{
      if(!active()||settled()){detach(true);return;}
      release(req.shown&&res?.isEnded===true,'incomplete',null,true);
    };
    // 宿主可能只触发 onError，不结束 show() 的 Promise；但也可能在首次 show() 拒约前同步触发非致命 onError。
    req.error=err=>{
      if(!active()||settled()){detach(false);return;}
      if(retrying&&err&&err===showErr)return;
      if(inShow&&typeof ad.load==='function'&&!terminalTapError(errorCode(err))){deferredErr=err;return;}
      release(false,'error',err,true);
    };
    arm(TAP_LOAD_MS,()=>{req.expired=true;release(false,'timeout');});
    (async()=>{
      const showStart=clock();
      try{
        inShow=true;
        const first=ad.show();
        inShow=false;
        if(deferredErr){
          const err=deferredErr;deferredErr=null;
          Promise.resolve().then(()=>Promise.resolve()).then(()=>{if(!retrying&&!req.shown&&!settled())release(false,'error',err);});
        }
        await first;
      }
      catch(err){
        inShow=false;
        if(clock()-showStart>=PLAYED_REJECT_MS||typeof ad.load!=='function'||settled()||blocked()||terminalTapError(errorCode(err)))return release(false,'error',err);
        retrying=true;showErr=err;
        await ad.load();
        if(settled()||blocked())return release(false,'interrupted');
        loaded(true);
        await ad.show();
      }
      // 首次 show() 超时后允许重试。若旧视频此时才弹出，单例的关闭事件没有请求编号，
      // 不能把它发给正在重试的玩家。终止冲突的请求，等实际关闭（或超时兜底）后再开放。
      if(req.expired&&!closed()){
        s.req?.error();
        s.req=req;
        s.unclosed=false;
        const staleTimer=win.setTimeout(()=>{if(s.req===req){s.req=null;s.unclosed=true;req.clearStale=null;}},PLAY_MS);
        req.clearStale=()=>win.clearTimeout(staleTimer);
      }
      if(settled())return;
      req.shown=true;shownAt=clock();lastEscapeTap=0;s.unclosed=false;shown();
      arm(PLAY_MS,()=>release(false,'timeout'));
      win.addEventListener('pointerdown',touch,true);
    })().catch(err=>release(false,'error',err));
  }
  function ready(type='rewarded'){
    const via=route(type);
    return !!via&&!(via==='tap'&&tapSlot?.host===win.tap&&tapSlot.req);
  }
  function show(placement,type='rewarded'){
    const via=route(type),interstitial=type==='interstitial';
    if(busy||!via||closed()||blocked())return false;
    if(via==='tap'&&tapSlot?.host===win.tap&&tapSlot.req)return false;
    lastFailure='';busy=true;changed();
    const startAt=clock();
    const latency=()=>Math.max(0,Math.round(clock()-startAt));
    const emit=(name,props)=>{if(!interstitial)try{event(name,props);}catch(_){}};
    let loadMarked=false,wasShown=false;
    const markLoaded=(retried=false)=>{
      if(loadMarked)return;
      loadMarked=true;
      emit('ad_loaded',{placement,latency_ms:latency(),retried:!!retried});
    };
    const markShown=()=>{
      if(wasShown)return;
      if(!loadMarked)markLoaded(false);
      wasShown=true;
      emit('ad_shown',{placement,latency_ms:latency()});
    };
    emit('ad_request',{placement,via});
    return new Promise(resolve=>{
      let done=false,timer=0,onDone=null;
      function finish(ok,reason='error',code=0){
        if(done)return;
        done=true;win.clearTimeout(timer);busy=false;cancel=null;
        if(onDone){const fn=onDone;onDone=null;fn();}
        const paid=!!ok&&!closed();
        lastFailure=paid?'':closed()?'interrupted':reason;
        if(paid)emit('ad_finished',{placement,latency_ms:latency()});
        else if(lastFailure==='incomplete')emit('ad_skipped',{placement,err_code:code||0,latency_ms:latency()});
        else emit('ad_failed',{placement,reason:lastFailure||'error',err_code:code||0,shown:wasShown,latency_ms:latency()});
        changed();resolve(paid);
      }
      const arm=(ms,expire=()=>finish(false,'timeout'))=>{win.clearTimeout(timer);timer=win.setTimeout(expire,ms);};
      cancel=()=>finish(false,'interrupted');
      try{
        if(via==='bridge'){
          const host=win.PoolsideAds;
          arm(BRIDGE_MS);
          const run=interstitial?
            host.showInterstitial({placement,onClose:()=>finish(true),onError:cancel}):
            host.showRewarded({placement,
              onRewarded:()=>{markShown();finish(true);},
              onClose:()=>{markShown();finish(false,'incomplete');},
              onError:()=>finish(false,'error')});
          if(run&&typeof run.catch==='function')run.catch(()=>finish(false,'error'));
        }else if(via==='tap'){
          tapShow({finish,arm,settled:()=>done,loaded:markLoaded,shown:markShown,cleanup:fn=>{onDone=fn;}});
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
              markLoaded(false);
              try{showAd();markShown();}catch(_){finish(false);}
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
module.exports={createAds,BRIDGE_MS,BREAK_START_MS,PLAY_MS,TAP_LOAD_MS,PLAYED_REJECT_MS,TOUCH_GRACE_MS};
