# 晴湾泳社 · Poolside Club

第一人称 3D 游泳，横屏 H5。左右滑动预览六馆，点底部徽章可直接选馆。入水后左右交替轻点，向下长划加力，松手滑行；单指左右来回滑也能划水，滑得越快划得越重。每三划侧头吸气，靠近端墙自动前滚翻、蹬壁。左上角暂停，可换腕饰、看成就或离馆。经济、成就与存档在 [`src/meta/`](src/meta/index.js)，玩法只通过 `club.track(type, data)` 上报事件。

![晴湾泳社横屏选馆](design/preview.jpg)

| 场馆 | 游程 | 开放等级 | 水景 |
| --- | --- | --- | --- |
| 落日湾 | 25 m | 1 | 在去程 8–18 米换气，让夕阳随波峰闪动 |
| 听雨庭 | 15 m | 2 | 游到 5–10 米放松双手，浮在檐雨下 |
| 蓝穹浴场 | 35 m | 4 | 中拱下交替划水，唤醒金色星纹 |
| 悬海站 | 50 m | 6 | 蹬壁滑行，听见声呐，看灯带掠过舷窗 |
| 极光环湖 | 100 m 环道 | 9 | 绕岛连续游，三次换气点亮极光 |
| 赤岩温泉 | 40 m | 12 | 左右交替连划八次，点亮砂岩峡谷 |

- **划频与冲刺**：两手交替得越快，手臂划得越快、游得越快，分巡航、加速、冲刺三挡。间隔均匀才算数：均匀的拍子攒节奏，节奏越满快划越有效、速度上限越高（巡航 2.24 m/s，最高 3.3 m/s），攒满时提示「节奏完美」；忽快忽慢掉节奏，快过手臂能跟上的乱点不提速，也不计划频。冲刺憋气不换气、每划耗体力，满体力约撑 7 秒；耗尽会岔气，节奏暂时失效，回到巡航或滑行换气才恢复，转身在水下不回体力。参数集中在 [`src/game-core.js`](src/game-core.js) 的 `PACE`，每帧状态在 `game.s.pace`。
- **泳券**：每次入馆扣 1 张，在馆不限时，暂停和恢复不扣券。每个自然日首次打开补到 5 张（多于 5 张不清零），看激励广告 +3。累计看完 15 次激励广告成为 VIP，永久免券、免插屏，其余激励广告照常可看。
- **等级**：1 米 1 点经验，任务与成就另给经验，30 级封顶，每级有奖励可领（5 × 等级枚金币）。升到下一级要 350 × 等级 − 150 点：2 级 200 点，头几分钟就到；4 级 1650 点，约半小时；6 级 4500 点，新号头半小时到不了。场馆按上表等级开放，未开放的馆看一次广告可试游一次。
- **金币**：每游 10 米 1 枚，另有任务、签到、成就、宝箱与升级奖励；不看广告也能攒，看广告是快车道（见下文「广告」）。腕饰分手环、手表两槽，各佩戴一件，只改变外观。
- **成就**：47 项共 274 档，覆盖里程、分馆、折返与圈数、速度、划频、最快单趟、连划、连续游时、探索、收藏、签到与隐藏成就，达成后手动领取。连续游时停游超过 3 秒中断。成就是长线目标：单档奖励与几趟里程金币同量级（前三档各 5 枚），新号第一趟最多弹三条（水景或一档划频、首趟用时、一档保持速度），头半小时约 22–53 档。
- **各馆最快单趟（追日等）同一个规矩**：头两档是游出一次某个用时，之后每个用时先游出一次、再在这个用时内累计游够趟数（1000 米的趟数，落日湾是 40 趟；最高档 250 米的趟数）。用时表在 `src/meta/stats.js` 的 `LENGTH_TIMES`。会冲刺的新号第一趟、第一次入馆都只到第 2 档。
- **速度与划频成就只认保持住的**，瞬时峰值不算，而且每个门槛先要「一口气」做到一次、再要累计做够量：「破水而出」是 1.8 m/s 以上一口气游 15 米 → 累计 500 米 → 2.15 m/s 一口气 12 米 → 累计 1000 米 → 2.4 m/s 一口气 18 米 → 累计 1500 米 → 一口气 33 米 → 36 米；「双桨如飞」是每分钟 100 划以上均匀交替连划 12 划 → 累计 400 划 → 112 划/分连划 16 划 → 累计 1000 划 → 124 划/分连划 14 划 → 累计 1500 划 → 连划 26 划 → 30 划。速度看最近 2 秒的均速，转身、岔气、乱拍都会打断。2.4 m/s 和 124 划/分是冲刺，要耗体力：把节拍收在刚进冲刺的位置，一箱体力最多撑 38 米、32 划，最高档定在它的 94%；一口气 33 米要 40 米以上的池，36 米只有环湖游得出来。会冲刺的新号第一趟也只拿各一档，五次入馆到中段。门槛由 `npm test` 里的模拟泳者钉住，`node tools/economy.cjs` 打印新号头半小时各种水平的金币、经验、等级与档数。
- **每日与每周**：每天按日期抽 4 条任务，完成得金币、经验和活跃度，活跃度 20/40/60/80/100 各开一个宝箱；一天的任务加宝箱合计约 95 金币。每周 3 条大任务，合计约 240 金币。七日签到循环，断签回到第 1 天，第 7 天送稀有腕饰「日冕腕甲」（已拥有折算金币）。
- 日期按设备本地自然日切换。进度保存在当前浏览器本地（单个 JSON，`poolside.club.v1`），清除站点数据会重置存档。存档里的版本号（`src/meta/profile.js` 的 `VERSION`，现在是 3）对不上的旧存档从头开始。

## 运行

构建需 Node.js 22+、`cwebp`（macOS 可用 `brew install webp`）和 `npm ci`。原图和模型保留在 `assets/`，构建时压缩，贴图缓存写入 `out/texture-cache/`。

- `npm run build` 生成目录 `out/dist/poolside-club/`（`index.html`、`three.*.js`、`game.*.js`、`ui/ui.*.css`、界面图片 `ui/img/`、资源 `assets/`）和 TapTap 上传包 `out/dist/poolside-club.zip`（zip 根下只有这一个文件夹），并打印各类资源体积与 zip 大小，zip 超过 25 MB 时预警。资源按需 `fetch`，需经 HTTP 打开（`file://` 不行），用 WebGL 2 浏览器横屏打开。
- `?venue=<id>`（`sunset` `rain` `baths` `station` `aurora` `canyon`）直接进该馆独立预览，不读写存档。
- `node build.cjs --playtest` 另建 `out/dist/poolside-club-playtest/`，带模拟广告宿主与独立存档，测试看完和取消两种回调；发行脚本不含这段代码。地址带 `?player=<昵称>` 时还会装一个模拟的 TapTap 账号，看大厅左上角有昵称和头像时的排版（`&avatar=none` 没头像、`&avatar=bad` 头像取不到、`&auth=ask` 未授权、`&auth=deny` 拒绝授权）。
- 打包用 esbuild，入口是 `src/platform-web.js` 的 `boot()`；CommonJS 源码与 `src/ui/` 的 ES module 可以互相引用，`libs/three.js` 作为独立脚本加载。
- 分层：`src/game-core.js` 只管玩法模拟（展厅镜头 / 泳中 / 暂停三态，对外是 `show` `dive` `pause` `audio` `input` `tick`）；`src/meta/` 是运营层；`src/ui/` 是 DOM 界面（数据进、节点出，点击上报 `data-act`）；[`src/app/`](src/app/) 把它们接起来：`model.js` 把运营层和玩法状态映射成各界面的入参，`controller.js` 决定显示哪个界面并把界面动作翻译成对运营层和玩法的调用，`hud.js` 逐帧驱动泳中 HUD。
- `npm test` 校验动作、场馆几何、折返、运营层（统计、成就、任务、签到、商店、等级、广告点位、跨天、存档往返）、新号经济（模拟新手第一趟的成就数与金币上限、头半小时的等级与金币上限）、视图模型与控制器（首次选手、入馆扣券、暂停与离馆结算、领奖、购买佩戴、广告隔离、加载中的输入与后台、单馆预览）、真实界面函数在真实数据下的渲染（不漏字段，每个可点元素都有着落）、打包（模块解析、发行包不含试玩广告与界面假数据、界面图片路径）、三条广告宿主、TapTap 胶囊与振动、资源加载、模型还原与手部蒙皮。
- 首场景可交互后写入 `pool:interactive` 性能标记。`pool:swimmer` 和 `pool:detail` 分别记录手部准备完成与高清场景贴图解码完成。首场景只取当前馆所需的低清贴图与模型，高清贴图、手部和划水音效随后取，其他馆在切换时才取。

## 广告

点位表在 [`src/meta/ads.js`](src/meta/ads.js)，每个点位有类型、每日上限、冷却和奖励：`tickets` 补券、`settle_double` 离馆后再领一份本次里程金币（游满 50 米，含加倍，最多 300 枚，每日 12 次）、`swim_boost` 下一次入馆里程金币 ×2（每日 6 次）、`free_chest` 免费宝箱（100–140 枚，每日 8 次，间隔 10 分钟）、`signin_double` 签到金币与泳券双倍、`task_double` 任务与活跃宝箱金币双倍、`achievement_double` 成就金币双倍（可一键全领；这两项每日 6 次，一次领取不足 20 枚不出广告）、`shop_discount` 当天在工坊买的下一件八折（每日 1 次）、`task_swap` 换一条今日任务、`venue_trial` 试游、`try_on` 试戴一次入馆。广告是金币的快车道：看满广告的金币约为不看的 2.5–3 倍，单次回报相当于游 4–14 分钟；没有广告给经验，等级只靠游泳。新号头两次入馆只出结算再领，免得一上来满屏广告。设备时间倒退不会重置当日次数。倍率、单次下限与每日上限由 `npm test` 钉着，`node tools/economy.cjs` 打印头半小时与七天的对照表。唯一的插屏 `leave_break` 只在本次游满 3 分钟离馆时出现，每日 3 次、间隔 5 分钟，VIP 不出现。同一时间只允许一个广告请求，只有明确的完成回调才发奖，广告期间暂停游戏与音频，竖屏或页面隐藏时不开播。

宿主适配在 [`src/platform/ads.js`](src/platform/ads.js)，按类型依次选用：

1. 通用桥 `window.PoolsideAds.showRewarded({placement, onRewarded, onClose, onError})`：广告结束并确认获得奖励后调用 `onRewarded()`，未完成关闭调用 `onClose()`，加载失败调用 `onError()`；插屏用 `showInterstitial({placement, onClose, onError})`。一次请求只接受首个终态。
2. TapTap 全局 `tap`：激励视频 `tap.createRewardedVideoAd({adUnitId, orientation:'landscape'})`，只有 `onClose` 的 `isEnded === true` 才发奖，素材未就绪时 `load()` 后再 `show()` 一次；插屏 `tap.createInterstitialAd({adUnitId})`（官方文档标注 H5 暂不支持，宿主没有该函数时不可用）。广告位 ID 只在构建时注入：环境变量或被忽略的 `.env.taptap` 中的 `TAPTAP_AD_REWARDED`、`TAPTAP_AD_INTERSTITIAL`，取值为 `taptap-cli game-service ad-config get` 返回的 `selected_space_id`。没有 ID 时该类型不走 `tap`。
3. [Google H5 Ad Placement API](https://developers.google.com/ad-placement/apis/adbreak) 的 `window.adBreak`，核对 `adViewed` 与最终的 `viewed` 状态。

正式包不内置渠道密钥或模拟广告，三条都不可用时运营层把所有广告入口当作不可用。[`src/platform/tap.js`](src/platform/tap.js) 另有 TapTap 振动与右上角菜单胶囊位置，供界面层取用。

大厅左上角优先显示 TapTap 账号的头像和昵称（`createPlayer`，同在 `src/platform/tap.js`）：启动时已授权就静默取，没授权不弹东西，玩家点头像时才在头像位置盖一枚宿主的授权按钮；接口缺失、拒绝、失败或头像图取不到都回落到手型头像、不显示昵称。头像地址不存盘，每次启动重取。

[前三馆的场景制作](art/realtime.py)使用 Blender 与 Cycles，后三馆用[参数化网格](src/expeditions.js)生成。六馆共享手部骨骼、实时倒影、折射、焦散和水花系统。女手是 Tripo 生成的模型，由 [`art/scan.cjs`](art/scan.cjs) 绑到同一副骨架上。岩壁和饰面使用 Poly Haven 的 CC0 素材 [Cliff Side](https://polyhaven.com/a/cliff_side)、[Rock Face 04](https://polyhaven.com/a/rock_face_04)、[Marble Cliff 04](https://polyhaven.com/a/marble_cliff_04)、[Marble 01](https://polyhaven.com/a/marble_01) 和 [Teak Veneer](https://polyhaven.com/a/teak_veneer)。[地形烘焙](art/alpine.cjs)与[材质打包](art/surfaces.cjs)仅在重新制作素材时运行，发行构建直接使用已压缩的资源。音轨使用 Stable Audio 3 制作。Powered by Stability AI。
