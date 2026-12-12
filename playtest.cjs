// Local web preview only. Exercise the same host callbacks as a channel.
module.exports=function previewHost(){
  window.PoolsideAds={
    showRewarded({placement,onRewarded,onClose}){
      const dialog=document.createElement('dialog');
      dialog.style.cssText='text-align:center;padding:3vh 4vw;background:#062434;color:#fff9e6;border:2px solid #ffda8f;font:600 3.3vh sans-serif';
      dialog.innerHTML='<small style="color:#ffda8f">本地试玩 · 广告测试</small><p>模拟激励广告结果</p><button>提前关闭</button> <button>模拟看完  '+(placement==='swim_mileage'?'领取里程金币':'+3 张券')+'</button>';
      const buttons=dialog.querySelectorAll('button');
      function finish(reward){
        dialog.close();dialog.remove();
        if(reward)onRewarded();else onClose();
      }
      dialog.oncancel=e=>{e.preventDefault();finish(false);};
      buttons.forEach((btn,i)=>{
        btn.style.cssText='padding:2vh 2vw;font:inherit;border:0;color:#092734;background:'+(i?'#ffda8f':'#b2d3d8');
        btn.onclick=()=>finish(i===1);
      });
      document.body.appendChild(dialog);dialog.showModal();
    }
  };
};
