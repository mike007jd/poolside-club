'use strict';
// A comparison screen first. Never replace either copy from a background task.
function archivePanel({cloud,club,top,open,close,pop,refresh,say,record=()=>{}}){
  function links(other=[]){
    if(!cloud||club.active)return other;
    return [{id:'archive',name:'云存档'},...other];
  }
  async function run(p,kind){
    if(!cloud||club.active||p.pending||top()!==p)return;
    p.pending=kind;p.error='';refresh();
    const result=await (kind==='read'?cloud.read():kind==='upload'?cloud.upload(p.remote,club.archive()):cloud.download(p.remote));
    if(top()!==p||club.active)return;
    p.pending='';
    if(!result.ok){
      if(kind==='upload'||kind==='download')record('archive',{action:kind,ok:false});
      if(result.refresh||kind==='read')p.error=result.message;
      else say(result.message,'warn');
    }else if(kind==='download'){
      // Keep this device's drawing budget and analytics opt-out, and do not transfer the local photo library.
      result.data.settings.quality=club.ledger.quality;
      result.data.settings.scale=club.ledger.scale;
      result.data.settings.fps=club.ledger.fps;
      result.data.settings.analytics=club.settings.analytics;
      const restarted=!!(await cloud.restart(result.data));
      record('archive',{action:'download',ok:restarted});
      if(!restarted)say('无法写入本机，原进度已保留','warn');
    }else{
      p.remote=result.entry;
      if(kind==='upload'){record('archive',{action:'upload',ok:true});say('已备份到 TapTap 云端','good','check');}
    }
    refresh();
  }
  function enter(){
    if(!cloud||club.active)return;
    open('archive',{remote:null,pending:'',error:''});
    run(top(),'read');
  }
  function confirm(kind){
    const p=top(),save=kind==='upload';
    if(p.pending||p.error||(save?!club.hand:!p.remote))return;
    const text=save?(p.remote?'云端存档会被这台设备的进度替换。':'将本机进度保存到当前 TapTap 账号。')+'不含相册照片。':
      '云端进度会替换本机进度，完成后游戏将重新打开。相册照片保留在本机。';
    pop('renderConfirm',{title:save?'备份到云端？':'恢复到本机？',text,tone:save&&!p.remote?'normal':'danger',
      ok:save?'备份':'恢复',cancel:'取消',act:'apply-archive'},{cancel(){},'apply-archive'(){run(p,kind);}});
  }
  return {links,enter,
    screen:p=>['renderArchive',{local:club.archive()?.info,remote:p.remote,pending:p.pending,error:p.error}],
    actions:{close,refresh:()=>run(top(),'read'),backup:()=>confirm('upload'),restore:()=>confirm('download')}};
}
module.exports={archivePanel};
