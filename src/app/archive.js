'use strict';
const {hasProgress,infoOf}=require('../platform/save-safety.js');
function archivePanel({cloud,club,top,open,close,scenic,refresh,say,record=()=>{}}){
  function links(other=[]){
    if(!cloud)return other;
    return [{id:'archive',name:'选择云存档'},...other];
  }
  async function run(p,kind){
    if(!cloud||p.pending||top()!==p)return;
    p.confirming='';p.pending=kind;p.error='';refresh();
    const result=await (kind==='read'?cloud.read():kind==='history'?cloud.history(()=>top()!==p):
      kind==='upload'?cloud.upload(p.remote,club.archive()):cloud.download(p.selected));
    if(top()!==p)return;
    if(kind==='read'){
      p.remote=result.entry;p.entries=[...result.entries||[],...result.copies];
      p.selected=p.entries.find(e=>!e.empty&&!e.lower)||p.entries[0];
      p.history=result.history;p.canUpload=result.canUpload;
      p.warning=result.conflict?'云档有分支，已暂停备份':result.errors?.length?
        result.errors.length+' 份未能核实 · '+result.errors[0].message:'';
    }
    if(!result.ok){
      if(kind==='upload'||kind==='download')record('archive',{action:kind,ok:false});
      p.error=result.message;p.canUpload=false;
    }else if(kind==='history'){
      p.entries.push(...result.entries);p.history=false;
      p.selected??=result.entries[0];
      if(!result.entries.length)say('未找到可读取的旧文件','warn');
    }else if(kind==='download'){
      const local=club.archive()?.data;
      if(club.active||local&&!cloud.canRestore(result.data,local)||!hasProgress(result.data)){
        p.error='当前进度更高或有不同权益，已保留本机存档';
      }else{
        const settings=result.data.settings;
        settings.quality=club.ledger.quality;settings.scale=club.ledger.scale;
        settings.fps=club.ledger.fps;settings.analytics=club.settings.analytics;
        const restarted=!!(await cloud.restart(result.data,result.others));
        record('archive',{action:'download',ok:restarted});
        if(!restarted)p.error=cloud.restoreError||'恢复未完成，请重新核对存档';
      }
    }else if(kind==='upload'){
      record('archive',{action:'upload',ok:true});say('已备份到 TapTap 云端','good','check');
      p.pending='';return run(p,'read');
    }
    p.pending='';refresh();
  }
  function enter(){
    if(!cloud)return;
    open('archive',{entries:[],pending:'',error:''});
    run(top(),'read');
  }
  function confirm(kind){
    const p=top(),save=kind==='upload',e=p.selected;
    if(club.active||p.pending||(save?!p.canUpload||!hasProgress(club.archive()?.data):!e||e.lower||e.empty))return;
    const manual=p.entries.find(x=>x.kind==='manual');
    if(save&&manual)p.selected=manual;
    p.confirming=kind;
  }
  function screen(p){
    const data=club.archive()?.data||cloud.current;
    return ['renderArchive',{...p,photo:scenic('sunset'),local:data&&{...infoOf(data),at:cloud.localTime},unsafe:cloud.unsafe,active:!!club.active,
      canUpload:p.canUpload&&hasProgress(data)}];
  }
  return {links,enter,screen,actions:{close:()=>{if(top()?.pending!=='download')close();},
    refresh:()=>run(top(),'read'),history:()=>run(top(),'history'),
    select:index=>{const p=top();if(!p.pending&&!p.confirming&&p.entries[index])p.selected=p.entries[index];},
    cancel:()=>{top().confirming='';},
    'apply-archive':()=>{const p=top();if(p.confirming)run(p,p.confirming);},
    backup:()=>confirm('upload'),restore:()=>confirm('download')}};
}
module.exports={archivePanel};
