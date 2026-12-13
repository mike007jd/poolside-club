'use strict';
// 预设头像。存档里的头像（src/meta/index.js 的 avatar）存这里的 id，图片是 src/ui/img/avatar/<id>.webp。
// level：泳社几级解锁，0 是一开始就有。没挑过头像的玩家用账号头像，没有账号头像时用 BY_HAND 里跟选手同性别的那张。
const AVATARS=[
  {id:'goggles',level:0},   // 泳镜推在额头上的年轻男生
  {id:'whitecap',level:0},  // 白泳帽的姑娘
  {id:'bob',level:0},       // 齐下巴短发、泳镜挂脖子
  {id:'beam',level:0},      // 搭毛巾大笑的男生
  {id:'ponytail',level:0},  // 搭毛巾的高马尾
  {id:'curls',level:0},     // 卷发、手拿泳帽
  {id:'freckles',level:0},  // 雀斑、墨镜架在头顶
  {id:'veteran',level:0},   // 花白头发的老泳友
  {id:'dawn',level:0},      // 晨泳的阿姨
  {id:'racer',level:10},    // 黑泳帽镜面泳镜，赛前
  {id:'lifeguard',level:20},// 救生员
  {id:'medal',level:30}     // 挂金牌
];
const BY_HAND={male:'goggles',female:'whitecap'};
const find=id=>AVATARS.find(a=>a.id===id)||null;
module.exports={AVATARS,BY_HAND,find};
