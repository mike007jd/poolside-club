#!/usr/bin/env node
'use strict';
// 同一名称在所有事件上使用同一种属性类型。导出给 TapDB 元数据管理核对，未调用后台。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const COMMON=['cohort_day','return_day','session_index','seconds_in_session'];
const fields={
  number:{
    cohort_day:'北京时间建档日期（YYYYMMDD 整数）',
    return_day:'距建档日的北京时间自然天数，首日为 0',
    session_index:'本机累计会话序号（从 1 起）',
    seconds_in_session:'本次会话已持续秒数',
    ms:'从本次导航起算的毫秒数',
    cover_ms:'首访封面可交互耗时（毫秒）',
    menu_ms:'主菜单或续游界面可交互耗时（毫秒）',
    enter_ms:'首次点击开始或进入耗时（毫秒）',
    launch_ms:'从导航至三维首帧耗时（毫秒）',
    scene_ms:'场景加载至首帧耗时（毫秒）',
    wait_ms:'异步加载等待总毫秒数，包含切后台',
    downtime_ms:'WebGL 上下文丢失到恢复耗时（毫秒）',
    latency_ms:'激励视频从请求到当前环节耗时（毫秒）',
    active_ms:'本段前台有效时长（毫秒）',
    swim_ms:'本段已开始的游泳时长（毫秒）',
    threshold_s:'活跃心跳阈值（秒）',
    engaged_seconds:'本次会话累计活跃互动秒数',
    elapsed_s:'本次会话已过秒数',
    level:'泳社等级',
    from_level:'升级前等级',
    metres:'米数',
    total_metres:'生涯累计游泳米数',
    session_metres:'本趟已游米数',
    seconds:'游泳秒数',
    strokes:'划水次数',
    medal:'奖牌档位',
    visits:'生涯累计完成入水次数',
    code:'结果码',
    err_code:'错误码',
    epoch:'WebGL 上下文丢失计数',
    step_index:'教学步骤序号',
    stamp:'本轮签到日',
    count:'数量或已收录水景数',
    rarity:'装备稀有度',
    waiting:'待接待人数',
    served:'今日订单人数',
    sales:'今日营业额',
    likes:'本周好评',
    coins:'金币数',
    tickets:'泳券数',
    xp:'经验值',
    vip_ads:'累计观看激励视频次数',
    score:'提交榜单成绩',
    goal_tier:'营业目标档位'
  },
  boolean:{
    video:'激励入口可用',
    returning:'回访玩家',
    fatal:'是否阻塞或致命错误',
    in_ad:'是否处于激励视频播放中',
    ok:'操作是否成功',
    astc:'是否启用 ASTC 压缩贴图',
    is_replay:'是否为重看教学',
    skipped_ahead:'是否跳步完成教学',
    is_first_day:'是否为建档首日',
    swimming:'当前是否在游泳中',
    retried:'是否经历重试加载',
    shown:'失败前广告是否已展示',
    seek:'寻景入水',
    resumed:'是否从挂起泳局恢复',
    first_swim:'是否为新手体验赛入水',
    first_ever:'是否为生涯首次划水',
    finished:'有效完赛',
    abandoned_race:'是否中途退出比赛',
    personal_best:'刷新个人成绩',
    has_target:'邀请含有效成绩',
    board_online:'榜单接口可用',
    near:'选择相近名次',
    double:'双倍领取',
    sponsored:'已领取广告加赠',
    perfect:'完美出杯',
    opened:'宿主确认打开分享板',
    owned:'已经拥有',
    selected:'选为心愿',
    wish:'购买心愿装备',
    enabled:'已开启',
    discounted:'是否使用八折优惠购买',
    extra:'是否为追加领取',
    island_unlocked:'本次签到是否解锁鲸歌岛'
  },
  string:{
    screen:'当前界面',
    stage:'所处阶段',
    source:'游戏内来源',
    entry:'进入方式',
    reason:'原因',
    err_msg:'脱敏错误摘要',
    phase:'上下文恢复阶段',
    mode:'游泳模式',
    venue:'场馆',
    style:'泳姿',
    goal:'目标类型',
    placement:'广告点位',
    via:'广告通路',
    step:'教学或流程步骤',
    from_step:'跳过前所处教学步骤',
    hand:'选手手型',
    lesson:'当前教学进度',
    milestone:'里程碑标识',
    id:'条目或快捷入口标识',
    batch:'兑换码批次',
    guest:'游戏内泳客代号',
    board:'榜单',
    from:'入口界面',
    action:'操作',
    recipe:'配方',
    facility:'设施',
    item:'装备',
    slot:'装备类别',
    task:'任务',
    subject:'图鉴物种'
  }
};
// 规范事件（直接原名上报 TapDB，不加 pool_ 前缀）
const canonical={
  game_cover:['首访封面可交互','cover_ms returning screen video'],
  game_menu:['主菜单或续游可交互','menu_ms returning screen video'],
  game_start:['首次点击进入游戏','enter_ms entry venue mode returning'],
  game_live:['三维首帧可交互','stage launch_ms scene_ms venue'],
  game_error:['加载或运行错误','source reason venue stage fatal err_code err_msg'],
  webgl_context_lost:['WebGL 上下文丢失','phase stage venue in_ad epoch'],
  webgl_context_restored:['WebGL 上下文恢复','ok downtime_ms astc epoch'],
  tutorial_step:['新手引导步骤','step step_index elapsed_s venue mode hand action from_step is_replay skipped_ahead'],
  game_engaged:['活跃时长心跳','threshold_s engaged_seconds swimming'],
  game_hide:['退后台或离场定位','screen stage venue lesson level visits total_metres session_metres engaged_seconds reason in_ad'],
  game_day:['北京时间跨日留存','source is_first_day'],
  game_day_one:['次日留存标记','source'],
  ad_offer:['激励广告入口曝光','placement screen'],
  ad_request:['激励广告发起请求','placement via'],
  ad_loaded:['激励广告素材就绪','placement latency_ms retried'],
  ad_shown:['激励广告开始播放','placement latency_ms'],
  ad_finished:['激励广告完整看完','placement latency_ms'],
  ad_skipped:['激励广告中途关闭','placement err_code latency_ms'],
  ad_failed:['激励广告加载或播放失败','placement reason err_code shown latency_ms'],
  ad_reward:['激励广告奖励到账','placement coins tickets vip_ads'],
  milestone:['生涯关键里程碑','milestone venue level metres elapsed_s'],
  level_up:['泳社升级领取','level from_level coins tickets'],
  venue_unlock:['新场馆解锁','venue source level'],
  reward_claim:['奖励领取','source id coins xp tickets double count'],
  leaderboard_submit:['榜单成绩提交','board score ok'],
  report_action:['战报操作','action mode ok'],
  swim_pause:['泳中暂停','venue mode metres seconds'],
  redeem:['兑换码兑换','batch ok reason'],
  camera:['水下取景拍照','action venue subject ok'],
  archive:['云存档读写','action ok'],
  vip_unlock:['畅游会员解锁','vip_ads level'],
  shortcut:['宿主快捷入口','id ok']
};
// 兼容保留的既有业务事件（TapDB 事件名带 pool_ 前缀）
const legacy={
  load:['首次触摸或加载节点','stage ms'],
  wait:['加载请求的就绪、取消、中断和超时','stage action venue wait_ms'],
  enter:['入水','venue mode style seek goal level resumed first_swim'],
  start:['开始划水','venue mode first_ever'],
  leave:['离馆','venue mode metres seconds strokes finished medal personal_best abandoned_race coins'],
  business:['营业台开张、接单、领奖、返回游泳和补贴','action source mode waiting served sales likes coins item facility sponsored enabled goal_tier'],
  voyage:['泳伴巡游选择、入水、离馆与永久泳伴','action venue count metres sponsored finished enabled'],
  invited:['打开泳赛邀请','mode has_target'],
  share_panel:['请求打开分享板','mode opened'],
  board:['打开或切换榜单','board board_online near'],
  rival:['选择追赶对象','mode near'],
  goal:['设置奖牌目标','mode medal'],
  checkin:['领取签到奖励','stamp double extra island_unlocked'],
  island:['从结算查看鲸歌岛签到','from stage'],
  letter:['泳友来信与赴约','action guest'],
  club:['泳社接待、调饮、升级与收录','action recipe perfect facility venue count guest level coins'],
  logbook:['泳历与个人目标','action metres'],
  discover:['升级前往新场馆','source venue'],
  task_goal:['从任务出发','task'],
  style:['水中换泳姿','style venue'],
  nature:['手记与夜游','action subject enabled'],
  fitting:['上手预览','item slot owned'],
  wish:['变更心愿','item selected'],
  gear:['装备购买与穿戴','slot rarity wish item coins discounted action']
};
const types=new Map();
for(const [type,labels] of Object.entries(fields))for(const name of Object.keys(labels)){
  assert(!types.has(name),name);types.set(name,type);
}
const specs=new Map();
function register(table,prefixed){
  for(const [id,[title,keys]] of Object.entries(table)){
    assert(!specs.has(id),'重复事件 '+id);
    const list=[...COMMON,...keys.split(' ').filter(Boolean)];
    for(const k of list)assert(types.has(k),'未登记属性类型 '+id+'.'+k);
    specs.set(id,{eventName:prefixed?'pool_'+id:id,prefixed,title,keys:list});
  }
}
register(canonical,false);
register(legacy,true);
function resolve(name){
  if(specs.has(name))return specs.get(name);
  if(typeof name==='string'&&name.startsWith('pool_')){
    const s=specs.get(name.slice(5));
    if(s?.prefixed)return s;
  }
  return null;
}
function validate(name,properties={}){
  const spec=resolve(name);
  assert(spec,'未登记事件 '+name);
  for(const [k,v] of Object.entries(properties)){
    assert(k!=='tapdb_taptap_id',name+' 禁止传入保留字段 tapdb_taptap_id');
    assert(spec.keys.includes(k),name+' 未登记属性 '+k);
    assert.equal(typeof v,types.get(k),name+'.'+k);
    if(typeof v==='number')assert(Number.isFinite(v),name+'.'+k);
  }
}
function exportCSV(dir){
  fs.mkdirSync(dir,{recursive:true});
  const wireTypes={string:['varchar','string'],number:['double','number'],boolean:['boolean','bool']};
  const csv=(title,rows)=>{
    const lines=rows.map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(','));
    fs.writeFileSync(path.join(dir,'TapDB-'+title+'.csv'),'\ufeff'+lines.join('\r\n')+'\r\n');
  };
  csv('事件属性',[['column_name','column_desc','column_type','select_type'],...Array.from(types,([k,t])=>[k,fields[t][k],...wireTypes[t]])]);
  csv('事件关联',[['event_name','event_desc','status','remark','bind_prop_names'],...Array.from(specs.values(),s=>[s.eventName,s.title,'display','',s.keys.join('|')])]);
  console.log(specs.size+' 个事件，'+types.size+' 个共用属性，已导出到 '+dir);
}
// 直连只允许已登记事件和结构化字段，排除可能带有 URL 或第三方内容的错误原文。
const directFields=Object.fromEntries([...specs.values()].map(({eventName,keys})=>
  [eventName,keys.filter(k=>k!=='err_msg').join(' ')]));
module.exports={validate,specs,COMMON,directFields};
if(require.main===module)exportCSV(process.argv[2]||'out/运营');
