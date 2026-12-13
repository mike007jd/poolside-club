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
  window.PoolsideAds={
    showRewarded({placement,onRewarded,onClose}){
      ask('模拟激励广告  ·  '+placement,['提前关闭','模拟看完'],i=>i?onRewarded():onClose());
    },
    showInterstitial({placement,onClose}){
      ask('模拟插屏广告  ·  '+placement,['关闭'],()=>onClose());
    }
  };
};
