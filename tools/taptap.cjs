'use strict';
// 发行构建只读后台公有配置，不把 CLI 凭证或整份后台响应塞进包里。
const {execFileSync}=require('node:child_process');
const {BOARDS}=require('../src/race.js');
// 已核实公开的榜单和已审核模板，供没有 CLI 的离线构建使用。后台有响应时以最新状态为准。
const published=require('./tap-public.json');
const APP=1157284;
function query(...args){
  try{
    const data=execFileSync('taptap-cli',['game-service',...args,'--dev-id','537249','--app-id',String(APP)],{
      encoding:'utf8',timeout:12000,stdio:['ignore','pipe','pipe']});
    const response=JSON.parse(data);
    if(response.ok)return response.data?.result;
  }catch(_){/* 可离线构建，未核验的服务保持关闭。 */}
  console.warn('TapTap 无法核验 '+args.join(' ')+'，广告默认关闭，社交能力沿用已核实的公开配置');
  return null;
}
function tapConfig(read=query){
  const ad=read('ad-config','get');
  const list=service=>read(service,'list','--data','{"page_size":100}')?.list;
  const leaderboardRows=list('leaderboard'),templates=list('share-template');
  const leaderboards={},rows=leaderboardRows||[];
  for(const b of BOARDS){
    const period=b.id==='daily'?'daily':b.id==='week'?'weekly':'always';
    const matches=rows.filter(r=>r.title===b.title&&r.whitelist_only===false&&r.leaderboard_open_id&&
      r.period_type===period&&(period==='always'||r.period_time==='00:00:00')&&r.calc_type==='best'&&
      r.score_type===(b.time?'time':'numeric')&&r.score_order===(b.time?'asc':'desc')&&(b.time||r.score_unit===b.unit));
    if(matches.length===1)leaderboards[b.id]=matches[0].leaderboard_open_id;
  }
  const template=templates?.find(s=>s.status==='approved'&&s.contents==='来晴湾游一场');
  return {tapEnabled:ad?.app_id===APP&&ad.status==='active',leaderboards:leaderboardRows?leaderboards:published.leaderboards,
    shareTemplate:templates?template?.template_code||'':published.shareTemplate};
}
module.exports={tapConfig};
