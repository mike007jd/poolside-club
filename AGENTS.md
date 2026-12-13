# 晴湾泳社

第一人称 3D 游泳，横屏 H5，three.js 手写着色器。主发 TapTap，靠激励视频变现；未上线，存档与接口可直接替换，不留兼容层。

- **TapTap**：厂商 537249，应用 1157284（H5 包、休闲类、非关卡）。H5 包是 zip，根下一层游戏目录内放 `index.html`，上传时横屏传 `--screen-orientation 0`。广告位 ID 只取 `taptap-cli game-service ad-config get` 返回的 `selected_space_id`，不手填。
- **命令**：`npm test`（`check.cjs`，纯 Node）、`npm run build`（需 `cwebp`）。`out` 软链到 `/Volumes/T5/out/poolside-club`，T5 未挂载时构建失败。
- **手与动画是程序化的**：`art/hand.cjs` 生成网格，`src/stroke.js`、`src/digits.js` 直接驱动自定义的 53 矩阵骨架（`src/swimmer.js`）。外部模型的自动绑骨接不进来；外部网格只适合手表、手镯这类刚性件。
- **`design/*.md` 是立项期概念稿**，与现行规则冲突处以代码和 README 为准。
