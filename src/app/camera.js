'use strict';
const {FAUNA}=require('../swim-state.js');
const {venue}=require('../venues.js');
const {dayOf,dateText}=require('../meta/calendar.js');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const frame=()=>({yaw:0,pitch:0,zoom:1,hands:true});

function cameraPanels({s,host,view,open,close,top,pop,ready,say,buzz,refresh}){
  const album=host.photos;
  const fingers=new Map();
  let shooting=false,exporting=false,removing=false;
  const redraw=()=>view.invalidate?.();
  const controls={
    camera:()=>['renderCamera',{zoom:s.photo.zoom,hands:s.photo.hands,shooting}],
    photos:p=>['renderPhotos',{items:items(),loading:p.loading,limit:album.limit}],
    print:p=>['renderPrint',{item:items().find(f=>f.id===p.key),clean:p.clean}]
  };
  function items(){
    return album.list().map(item=>({...item,name:FAUNA.find(f=>f.id===item.subject)?.name||venue(item.venue)?.name||'晴湾泳社',
      date:dateText(dayOf(item.at))}));
  }
  function start(){
    if(!album||s.race||s.stage!=='paused')return;
    ready('camera',[[s.venue,false],[s.venue,true]],()=>{
      if(s.stage!=='paused'||top()?.id!=='pause')return;
      fingers.clear();s.photo=frame();redraw();open('camera');album.open();
    },{text:'准备取景 · '+s.venue.name,hint:'拖动画面调整取景角度'});
  }
  function photos(){
    if(!album||shooting)return;
    open('photos',{loading:true});
    const p=top();
    album.open().then(()=>{p.loading=false;if(top()===p)refresh();});
  }
  async function snap(){
    if(!s.photo||shooting||!album)return;
    shooting=true;refresh();
    try{
      let subject;
      const frame=view.capture(s,id=>{subject=FAUNA.find(f=>f.id===id);});
      const result=await album.save(frame,s.venue.id,subject?.id);
      if(result?.full){say('相册已满，可在相册里删去旧照片','warn');return;}
      if(!result){say('照片保存失败','warn');return;}
      buzz('light');
      if(s.photo)say(result.temporary?'本次可查看，退出后不会保留':subject?'拍到'+subject.name+' · 已存入相册':'已存到游戏相册','good','camera');
    }catch(_){say('照片保存失败','warn');}
    finally{shooting=false;refresh();}
  }
  const actions={
    camera:{
      close(){s.photo=null;fingers.clear();redraw();close();},
      reset(){s.photo=frame();redraw();},
      hands(){s.photo.hands=!s.photo.hands;redraw();},
      zoom(value){s.photo.zoom=clamp(+value||1,1,2);redraw();},
      snap,photos
    },
    photos:{
      close,
      print(key){if(album.list().some(p=>p.id===key))open('print',{key,clean:false});}
    },
    print:{
      close,
      clean(){top().clean=!top().clean;},
      async export(){
        if(exporting||removing)return;
        const key=top().key;
        exporting=true;
        try{
          const saved=await album.exportPhoto(key);
          if(saved===true)say('已导出照片','good','camera');
          else if(saved===false)say('未能导出照片，点照片隐藏按钮后可截屏','warn');
        }catch(_){say('未能导出照片，点照片隐藏按钮后可截屏','warn');}
        finally{exporting=false;}
      },
      remove(){
        if(removing)return;
        const id=top().key;
        pop('renderConfirm',{title:'删除这张照片？',text:'从游戏相册移除，无法恢复。',ok:'删除',cancel:'保留',tone:'danger',act:'remove-now'},
          {cancel(){},'remove-now'(){
            if(removing)return;
            removing=true;
            album.remove(id).then(ok=>{
              if(ok&&top()?.key===id)close();
              if(!ok)say('照片未删除','warn');
            }).catch(()=>{say('照片未删除','warn');}).finally(()=>{removing=false;refresh();});
          }});
      }
    }
  };
  function pointer(type,x,y,id){
    if(!s.photo||top()?.id!=='camera')return false;
    if(type==='down')fingers.set(id,{x,y});
    else if(type==='move'){
      const previous=fingers.get(id);
      if(!previous)return true;
      s.photo.yaw-=(x-previous.x)*2.6/s.photo.zoom;
      s.photo.pitch=clamp(s.photo.pitch+(y-previous.y)*1.43/s.photo.zoom,-1.24,1.24);
      fingers.set(id,{x,y});redraw();
    }else fingers.delete(id);
    return true;
  }
  return {controls,actions,pointer,start,photos,cancel(){fingers.clear();}};
}
module.exports={cameraPanels};
