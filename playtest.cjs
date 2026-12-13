// Local web preview only. Exercise the same host callbacks as a channel.
module.exports=function previewHost(){
  function ask(title,labels,done){
    const dialog=document.createElement('dialog');
    dialog.style.cssText='text-align:center;padding:3vh 4vw;background:#062434;color:#fff9e6;border:2px solid #ffda8f;font:600 3.3vh sans-serif';
    dialog.innerHTML='<small style="color:#ffda8f">本地试玩 · 广告测试</small><p>'+title+'</p>'+labels.map(l=>'<button>'+l+'</button>').join(' ');
    function finish(i){dialog.close();dialog.remove();done(i);}
    dialog.oncancel=e=>{e.preventDefault();finish(0);};
    dialog.querySelectorAll('button').forEach((btn,i)=>{
      btn.style.cssText='padding:2vh 2vw;font:inherit;border:0;color:#092734;background:'+(i?'#ffda8f':'#b2d3d8');
      btn.onclick=()=>finish(i);
    });
    document.body.appendChild(dialog);dialog.showModal();
  }
  // 模拟 TapTap 账号：只有地址带 ?player=<昵称> 时才装一个假的 window.tap（用户信息那三个接口），用来看大厅里
  // 有昵称和头像时的排版。&avatar=none 没有头像，&avatar=bad 头像地址取不到；&auth=ask 还没授权（点大厅头像出授权按钮，
  // 再点按钮授权），&auth=deny 点了以后拒绝。
  const q=new URLSearchParams(window.location.search);
  if(q.has('player')&&!window.tap){
    const kind=q.get('avatar')||'ok',auth=q.get('auth')||'yes';
    const userInfo={nickName:q.get('player'),avatarUrl:kind==='none'?'':new URL(kind==='bad'?'ui/img/missing.webp':'ui/img/watch-dive.webp',window.location.href).href};
    let granted=auth==='yes';
    window.tap={
      getSetting(o){setTimeout(()=>o.success({authSetting:granted?{'scope.userInfo':true}:{}}),0);},
      getUserInfo(o){setTimeout(()=>granted?o.success({userInfo}):o.fail({errCode:6,errMsg:'模拟 TapTap 账号：未获授权'}),0);},
      createUserInfoButton(o){
        const b=document.createElement('button'),st=o.style;let tap=()=>{};
        b.textContent=o.text;b.dataset.mock='userinfo';
        b.style.cssText='position:fixed;z-index:99;border:0;padding:0;left:'+st.left+'px;top:'+st.top+'px;width:'+st.width+'px;height:'+st.height+'px;line-height:'+st.lineHeight+
          'px;background:'+st.backgroundColor+';color:'+st.color+';font-size:'+st.fontSize+'px;border-radius:'+st.borderRadius+'px';
        b.onclick=()=>{if(auth==='deny')tap({errCode:103,errMsg:'模拟 TapTap 账号：用户拒绝授权'});else{granted=true;tap({userInfo});}};
        document.body.appendChild(b);
        return {onTap(f){tap=f;},show(){b.hidden=false;},hide(){b.hidden=true;},destroy(){b.remove();}};
      }
    };
  }
  window.PoolsideAds={
    showRewarded({placement,onRewarded,onClose}){
      ask('模拟激励广告  ·  '+placement,['提前关闭','模拟看完'],i=>i?onRewarded():onClose());
    },
    showInterstitial({placement,onClose}){
      ask('模拟插屏广告  ·  '+placement,['关闭'],()=>onClose());
    }
  };
};
