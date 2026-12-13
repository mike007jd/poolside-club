# 晴湾泳社

第一人称 3D 游泳，横屏 H5，three.js 手写着色器。主发 TapTap，靠激励视频变现；未上线，存档与接口可直接替换，不留兼容层。

- **TapTap**：厂商 537249，应用 1157284（H5 包、休闲类、非关卡）。H5 包是 zip，根下一层游戏目录内放 `index.html`，上传时横屏传 `--screen-orientation 0`。广告位 ID 只取 `taptap-cli game-service ad-config get` 返回的 `selected_space_id`，不手填。
- **右上角胶囊**：TapTap 横屏时宿主在右上角盖一个菜单胶囊（约 88×34 CSS 像素，距边至少 16；有 `tap.getMenuButtonBoundingClientRect()` 时以它为准）。任何界面的右上角都不放可点元素：关闭/返回在左上，标题居中。
- **界面定调**：手游式布局；写实但要现代、克制、不压游戏画面。定稿是「现代手游」方向：半透明深色薄片加裸字，线形入口图标不加底板，照片瓦片选馆，一个荧光黄绿强调色只给主操作和可领取状态，泳中只有顶部一条读数；物品图是唯一有质感的东西。被否过：卡通矢量、厚重拟物（「像 2017 年的写实钓鱼游戏」）、小字副标题成堆。
- **命令**：`npm test`（`check.cjs`，纯 Node）、`npm run build`（需 `cwebp`，产物 `out/dist/poolside-club/` 与同名 zip，本地看 http://localhost:4173/dist/poolside-club/ ，`?venue=<id>` 单馆预览）、`node build.cjs --playtest`（模拟广告）、`node build.cjs --dev`（带逐帧步进句柄，配 `node tools/closeup.cjs` 用无头 Chrome 定格拍手部特写，用法见该文件开头）；`--out <目录>` 改输出位置。`out` 软链到 `/Volumes/T5/out/poolside-club`，T5 未挂载时构建失败。广告位 ID 放 `.env.taptap`（`TAPTAP_AD_REWARDED=`），不入库。
- **手**：动画是程序化的，`src/stroke.js`、`src/digits.js` 直接驱动自定义的 53 矩阵骨架（`src/swimmer.js`），每顶点两根骨，外部模型的自动绑骨接不进来。男女手都是 Tripo 生成的手加前臂 `art/hands/<手型>.glb`，由 `art/scan.cjs` 在构建时（纯 Node）自动量关节、摆回骨架静止姿态、算权重，底色贴图塞在网格文件头部。同名 `.json` 放手长、是否先补模型自带的折边小洞 `repair`（只有男手开：补洞会挪动量到的关节，女手是按没补的网格校准的）、线性肤色 `flesh`（整张贴图按它配平，和腿、和另一只手对得上）、手背平滑、甲面校准、动画修饰和拇指静止方向 `rest`（收得比模型原姿态多太多会在掌侧拇指根挤出黑缝；男手模型原姿态已接近默认，不设）；拇指自身朝向随网格下发，`src/swimmer.js` 只对拇指掌指、指间两关节按它屈曲。握拳时拇指扣不到指背上是骨架限制，不是权重问题。调权重先看 `node tools/scan-view.cjs <手型> <目录> rest,splay,curl,fist` 的无光照检查图，再用 `tools/closeup.cjs --hand <手型> --moment fist,curl,splay,rest --view back|palm|<弧度>` 进游戏复核（`-1.2` 正对拇指侧），甲面校准用 `--nail red` 看。选手头像 `src/ui/img/hand-*.webp` 是静止手型的 Blender 渲染，男女同一套设置，不加水珠（像黑痣）；在 Blender 里用这些模型要先把贴图接缝处拆开的同位顶点焊上，否则平滑法线在接缝两侧各算各的，前臂上出台阶状明暗。
- **`design/*.md` 是立项期概念稿**，与现行规则冲突处以代码和 README 为准。
