#!/usr/bin/env node
'use strict';
// 同一名称在所有事件上使用同一种属性类型。导出给 TapDB 元数据管理核对，未调用后台。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const fields={
  number:{cohort_day:'本机建档后第几天，首日为 0',ms:'从本次导航起算的毫秒数',wait_ms:'异步加载等待总毫秒数，包含切后台',active_ms:'本段前台有效时长（毫秒）',swim_ms:'本段已开始的游泳时长（毫秒）',
    level:'泳社等级',metres:'米数',seconds:'游泳秒数',strokes:'划水次数',medal:'奖牌档位',code:'视频结果码',stamp:'本轮签到日',count:'已收录水景数',rarity:'装备稀有度',
    waiting:'待接待人数',served:'今日订单人数',sales:'今日营业额',likes:'本周好评',coins:'到账金币'},
  boolean:{video:'激励入口可用',seek:'寻景入水',finished:'有效完赛',personal_best:'刷新个人成绩',has_target:'邀请含有效成绩',
    online:'榜单接口可用',near:'选择相近名次',double:'双倍领取',sponsored:'已领取广告加赠',perfect:'完美出杯',opened:'宿主确认打开分享板',owned:'已经拥有',selected:'选为心愿',wish:'购买心愿装备',enabled:'已开启'},
  string:{screen:'启动界面',stage:'所处阶段',source:'来源',mode:'游泳模式',venue:'场馆',style:'泳姿',goal:'目标类型',placement:'广告点位',
    step:'激励视频环节',guest:'游戏内泳客代号',board:'榜单',from:'入口界面',action:'操作',recipe:'配方',facility:'设施',item:'装备',slot:'装备类别',task:'任务',subject:'图鉴物种'}
};
const events={
  open:['首屏可操作','screen ms video'],load:['首次触摸或首个三维画面','stage ms'],
  wait:['加载请求的就绪、取消、中断和超时','stage action venue wait_ms'],calendar:['跨日，区分回到前台与连续游玩','source'],play:['前台时长分段','active_ms swim_ms'],
  enter:['入水','venue mode style seek goal level'],start:['开始划水','venue mode'],
  leave:['离馆','venue mode metres seconds strokes finished medal personal_best'],
  ad:['激励入口、首次点选、请求、播放、关闭与发奖','placement step code'],
  business:['营业台开张、接单、领奖、返回游泳和补贴','action source mode waiting served sales likes coins item facility sponsored enabled'],
  voyage:['泳伴巡游选择、入水、离馆与永久泳伴','action venue count metres sponsored finished enabled'],
  invited:['打开泳赛邀请','mode has_target'],share_panel:['请求打开分享板','mode opened'],
  board:['打开或切换榜单','board online near'],rival:['选择追赶对象','mode near'],goal:['设置奖牌目标','mode medal'],
  checkin:['领取签到奖励','stamp double'],island:['从结算查看鲸歌岛签到','from stage'],
  letter:['泳友来信与赴约','action guest'],club:['泳社接待、调饮、升级与收录','action recipe perfect facility venue count'],
  logbook:['泳历与个人目标','action metres'],discover:['升级前往新场馆','source venue'],task_goal:['从任务出发','task'],
  style:['水中换泳姿','style venue'],nature:['手记与夜游','action subject enabled'],
  fitting:['上手预览','item slot owned'],wish:['变更心愿','item selected'],gear:['金币购买装备','slot rarity wish']
};
const types=new Map();
for(const [type,labels] of Object.entries(fields))for(const name of Object.keys(labels)){
  assert(!types.has(name),name);types.set(name,type);
}
const specs=new Map(Object.entries(events).map(([id,[title,keys]])=>[id,{title,keys:['cohort_day',...keys.split(' ')]}]));
for(const {keys} of specs.values())for(const k of keys)assert(types.has(k),k);
function validate(name,properties){
  const spec=specs.get(name);
  assert(spec,'未登记事件 '+name);
  for(const [k,v] of Object.entries(properties)){
    assert(spec.keys.includes(k),name+' 未登记属性 '+k);
    assert.equal(typeof v,types.get(k),name+'.'+k);
    if(typeof v==='number')assert(Number.isFinite(v),name+'.'+k);
  }
}
function exportCSV(dir){
  fs.mkdirSync(dir,{recursive:true});
  const typeLabels={string:'文本',number:'数值',boolean:'布尔'};
  const csv=(title,rows)=>{
    const lines=rows.map(row=>row.map(x=>'"'+x.replaceAll('"','""')+'"').join(','));
    fs.writeFileSync(path.join(dir,'TapDB-'+title+'.csv'),'\ufeff'+lines.join('\r\n')+'\r\n');
  };
  csv('事件属性',[['属性名','数据类型','含义'],...Array.from(types,([k,t])=>[k,typeLabels[t],fields[t][k]])]);
  csv('事件关联',[['事件名','显示名','关联属性名'],...Array.from(specs,([id,s])=>['pool_'+id,s.title,s.keys.join(' ')])]);
  console.log(specs.size+' 个事件，'+types.size+' 个共用属性，已导出到 '+dir);
}
module.exports={validate,specs};
if(require.main===module)exportCSV(process.argv[2]||'out/运营');
