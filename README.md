# 晴湾泳社 · Poolside Club

横屏第一人称 3D 游泳。划动选馆，点池边的照片也能换馆。第一次打开先选选手，可去选馆或参加免券的 50 米体验赛。入水后按实际动作推进教学，可跳过，也可从设置重看。游泳中用左上角暂停，可以切换泳姿、取景、查手记或离馆。「水声与音效」控制环境、动作与领奖声音，配乐可单独开关。开启「沉浸游」收起读数，开启「舒缓镜头」减少晃动，转身时平视池壁，不翻转视野。

![晴湾泳社横屏选馆](design/preview.jpg)

## 水里

- 自由泳可以交替轻点、向下长划或单指左右来回划。左右手可同时点、各自滑，同时用力下划会消耗体力合划加速。先交替连划三次以上再接双划，能提高这次爆发的速度上限。双手同拍只计一次节奏和追光判定。每三划侧头换气。均匀的节拍能提高速度，冲刺会消耗体力，松手滑行可以恢复。折返会自动完成，双圈合拢时轻点能加力蹬壁。点完可直接下划或接双手下划，腿伸开就会接上划臂。
- 蛙泳可以轻点，也可以按住划臂，在双圈合拢时松手蹬腿。休闲游中切换泳姿沿用同一次入场。泳赛统一用自由泳。
- 到鲸歌岛后，长按下潜，保持按住左右划，抬手浮出。潜水时看海龟、蝠鲼和座头鲸，浮到水面找海豚。手记收录六种生物后可开启星潮夜游。暂停取景拍到的动物可以用自己的照片做纪念卡。

| 水域 | 每趟或每圈 | 休闲游开放条件 | 水景 |
| --- | ---: | --- | --- |
| 落日湾 | 25 m | 初始 | 迎着夕阳换气，拾起海面碎金 |
| 听雨庭 | 15 m | 2 级 | 在庭院中央松手听雨 |
| 蓝穹浴场 | 35 m | 4 级 | 在中拱交替划水，点亮穹顶星纹 |
| 鲸歌岛 | 150 m 环道 | 累计签到 2 天或 5 级 | 下潜听鲸歌 |
| 悬海站 | 50 m | 6 级 | 蹬壁滑行，让灯带追上手指 |
| 极光环湖 | 100 m 环道 | 9 级 | 绕岛游，三次换气点亮极光 |
| 赤岩温泉 | 40 m | 12 级 | 连划八次，点亮砂岩峡谷 |

[泳赛](src/race.js)免券。追光 60 秒每天换水域，同一天所有人遇到相同的光圈。看准时间划同侧手，连击加分。落日湾 50 米和环湖 100 米从第一划计时。个人最佳每 5 米记录一次分段，配速灯按这些分段回放，奖牌和泳友目标用平均配速。每周完赛满 2、4、6 天可得奖励。今日挑战、本周里程、落日湾 50 米、环湖 100 米、最长连划和两项经营榜共七榜。默认查看本游戏在 TapTap 的全服前 100 名，同时单独查询个人成绩和名次。支持时可切换相近名次或打开官方榜单。在三项泳赛榜或两项经营榜里可以点选更好的成绩，追赶下一名。邀请和榜单中的成绩仅用作追赶目标。

## 上岸

- 普通入馆扣 1 张泳券，在馆不限时。还没划水就离馆会退券，暂停与恢复不重复扣券。每天补足 5 张，超出部分保留。零券时完成一场有效泳赛补 1 张。泳友来信的赴约可免费重试。
- 每 10 米 1 金币，每米 1 经验。[等级](src/meta/level.js)上限 30 级。任务、成就、签到和运营奖励另算。手环、手表和美甲只改变外观，可以先在水中旋转、放大预览。商店可标记一件装备作为心愿，离馆和完赛时查看还差多少金币。攒够后仍需确认购买。
- [我的泳社](src/meta/clubhouse.js)每天来三位客人。首次接待后次日会收到一封[邀约](src/meta/letters.js)，错过后仍能赴约。接待台增加席位，咖啡吧提高次日营收和调饮小费，水族廊解锁休闲游泳伴。当日游满 25 米，次日可领营收。水景册每馆三张，收录三张后开放落日湾夜泳。
- [营业台](src/meta/business.js)每游 25 米带来一位客人。散客、亲子课、包场消耗的人数不同。订单、泳友接待和调饮的基础收入计入今日营业额，对应好评计入本周好评。开业四日礼累计领取，漏一天保留进度。每日提醒可关闭。
- [泳伴巡游](src/meta/voyages.js)每天轮换免费路线，当日订单满三人可免券参加。每站单趟游满 25 米留印，三站集齐解锁流金锦鲤。其他两站可自选激励视频提前体验。中途退出保留资格，泳赛不消耗巡游资格。
- [奖励中心](src/app/rewards.js)可从选馆、离馆和完赛页打开。可一键领当前免费奖励，接待、选路线等需选择的事项单独办理。签到和[今日泳程](src/meta/milestones.js)的额外奖励可在当天补领。泳程按 25、75、150、300、500、800 米六档累计。
- [签到](src/meta/signin.js)每七次循环，漏签保留进度。[泳历](src/meta/logbook.js)记录最近七天，可选 100、300、600、1,000 米目标，七天内可补领达标奖励。日历按北京时间零点切换，每周从周一开始。
- [本机存档](src/meta/profile.js)使用 `poolside.club.v1`，版本不符从头开始。清除站点数据会丢失本机进度和照片。宿主可用时可在设置手动备份或恢复 TapTap 云存档，覆盖前会确认。相册照片仅留在本机。

## 运行和校验

需要 Node.js 22+、`cwebp`、`zip` 和支持 WebGL 2 的浏览器。先运行 `npm ci`。本机 `out` 链接到 T5，构建前确认已挂载。

| 命令 | 用途 |
| --- | --- |
| `npm run build` | 在 `out/dist/` 生成 `poolside-club/` 和同名 zip。通过 HTTP 打开游戏目录，`?venue=reef` 可直接预览单馆，预览不读写个人进度 |
| `node build.cjs --playtest` | 模拟激励视频的完播和提前关闭，使用独立存档。`?player=小满` 可模拟平台头像和昵称 |
| `node build.cjs --dev` | 开发版逐帧步进，供 `tools/closeup.cjs` 等工具取景。构建可用 `--out <目录>` 改输出位置 |
| `npm test` | 检查动作、场景、赛制、存档、经济、界面、平台适配、发行脚本和资源 |
| `node tools/launch-check.cjs out/dist/poolside-club 5 0,10,4 4` | Chrome 本地、10 Mbps 和 4 Mbps 各测五次，禁用缓存与 HTTP 压缩，CPU 降速四倍。末尾可传回访存档 JSON |
| `node tools/economy.cjs` | 对照不同划水习惯下的等级、金币、装备与成就 |
| `node tools/tap-events.cjs` | 在 `out/运营/` 生成 TapDB 自定义事件和属性登记表，供后台预登记和核对 |
| `node tools/retention.cjs 15 4 8 1,.25,.15,.10` | 按实际泳程、消费和广告时长模拟 D0 至 D3。选择率、填充率、完播率和回访均为情景输入 |
| `node tools/d3.cjs 24 out/运营 --matrix` | 输出离线交互测算页和路径均值。用 `--render` 复用同目录的数据，省略 `--matrix` 可只测六组参数。实收核对以同一批 D0 新增人数为分母 |
| `node art/companions.cjs` | 用本机 Chrome 从游戏模型生成四张泳伴透明缩略图 |

[网页入口](src/platform-web.js)先安装可操作的选馆与设置，随后加载含 Three.js 的世界脚本、泳姿与场景，附加面板可单独重试。`pool:interactive` 标记首个可操作界面，`pool:world` 标记首个 3D 场景，`pool:swimmer` 标记手部就绪，`pool:swim` 标记入水，`pool:detail` 标记高清场景资源就绪。

[泳姿和移动](src/game-core.js)通过 `club.track` 发送事件。[运营层](src/meta/index.js)负责进度和结算。[控制器](src/app/controller.js)处理界面操作和平台调用，[界面](src/ui/)接收视图数据，用 `data-act` 回传玩家操作。

## TapTap 和激励视频

[发行构建](tools/taptap.cjs)用 `taptap-cli` 只读核对厂商 537249 的应用 1157284 的榜单与分享模板。离线时使用已核实的[公开配置](tools/tap-public.json)。横屏 H5 包的根目录下只有一层游戏目录，入口为 `poolside-club/index.html`。

[TapTap H5 激励视频](https://developer.taptap.cn/minigameapidoc/dev/api/ad/tap.createRewardedVideoAd/)始终随正式包接入。开关与广告位由 TapTap 后台管理，调整后无需重新构建。宿主提供接口且玩家满足领取条件时显示入口。[首次启动](https://developer.taptap.cn/minigameapidoc/tap-operation/operation-standards/minigame-ad-policy/)的前 60 秒只提示奖励和等待时间。普通浏览器无广告桥时隐藏视频入口，试玩包使用模拟视频。玩家主动点击后调用 `tap.createRewardedVideoAd({orientation:'landscape'})`，只在 `onClose` 明确返回 `isEnded === true` 时发奖。播放期间暂停游戏与音频，取消、报错、无填充或超时都能回到游戏。TapTap H5 不接插屏。[宿主适配](src/platform/ads.js)也支持通用 `PoolsideAds` 桥与 Google `adBreak`。

[激励点位表](src/meta/ads.js)定义单项上限、冷却和奖励。[运营层](src/meta/index.js)再检查进度和领取条件。选馆可领 3 张泳券、开启里程金币双倍、开金币宝箱或试游。休闲游从 8 米起每隔 50 米有一次水中惊喜，沿途还会提示已达成的泳程奖励。提示不暂停游泳。沉浸游、免打扰、泳赛和单馆预览不显示这些提示。接单、营业礼与巡游在当天实际游过 25 米后即可参与。心愿和设施补贴只补现有差额，购买或扩建仍需单独确认。看完 15 次激励视频后永久免券。广告不直接奖励经验，额外金币不计入营业额和好评，不改变比赛成绩。

[榜单与分享](src/platform/competition.js)通过 TapTap 官方接口联网，成绩按每批最多五条提交，周期变化时丢弃过期成绩。个人最佳独立保留，普通浏览器仅显示本机纪录。[TapDB](src/platform/analytics.js)通过宿主记录启动、有效时长、游泳、泳社、活动和激励视频事件。自定义事件和同名属性需按[元数据规则](https://developer.taptap.cn/docs/sdk/tapdb/features/custom-event/meta-data/)预登记。自定义事件不携带姓名、头像或照片，统计故障不阻塞入水。

## 美术与音频

[前三馆的场景制作](art/realtime.py)使用 Blender 与 Cycles，悬海站、极光环湖、赤岩温泉用[参数化网格](src/expeditions.js)生成。[鲸歌岛](src/reef-route.js)的环道和动物出场位置共用一套距离坐标。七馆共享手部骨骼、实时倒影、折射、焦散和水花系统。男女手都是 Tripo 生成的模型，由 [`art/scan.cjs`](art/scan.cjs) 绑到同一副骨架上。岩壁和饰面使用 Poly Haven 的 CC0 素材 [Cliff Side](https://polyhaven.com/a/cliff_side)、[Rock Face 04](https://polyhaven.com/a/rock_face_04)、[Marble Cliff 04](https://polyhaven.com/a/marble_cliff_04)、[Marble 01](https://polyhaven.com/a/marble_01) 和 [Teak Veneer](https://polyhaven.com/a/teak_veneer)。[地形烘焙](art/alpine.cjs)与[材质打包](art/surfaces.cjs)仅在重新制作素材时运行，发行构建直接使用已压缩的资源。音轨使用 Stable Audio 3 制作。Powered by Stability AI。
