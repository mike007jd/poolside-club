# 晴湾泳社 · Poolside Club

第一人称 3D 游泳，横屏 H5。左右滑动预览六馆，点底部徽章可直接选馆。入水后左右交替轻点，向下长划加力，松手滑行。每三划侧头吸气，靠近端墙自动前滚翻、蹬壁。左上角暂停，可换腕饰、看成就或离馆。

![晴湾泳社横屏选馆](design/preview.jpg)

| 场馆 | 游程 | 水景 |
| --- | --- | --- |
| 落日湾 | 25 m | 在去程 8–18 米换气，让夕阳随波峰闪动 |
| 听雨庭 | 15 m | 游到 5–10 米放松双手，浮在檐雨下 |
| 蓝穹浴场 | 35 m | 中拱下交替划水，唤醒金色星纹 |
| 悬海站 | 50 m | 蹬壁滑行，听见声呐，看灯带掠过舷窗 |
| 极光环湖 | 100 m 环道 | 绕岛连续游，三次换气点亮极光 |
| 赤岩温泉 | 40 m | 左右交替连划八次，点亮砂岩峡谷 |

初始 3 张游泳券。任意一馆每次入场扣 1 张，在馆不限时，暂停和恢复不扣券。券用完可自愿看一次激励广告补 3 张。含初始赠券，累计获得满 50 张成为 VIP，永久畅游首批六馆。进度保存在当前浏览器本地，清除站点数据会重置存档。

每游 5 米得 1 金币，达成勋章另有奖励。连续游时仅统计运动，停游超过 3 秒或离馆会中断。勋章还包括总里程、总游时、左右连划、折返、场馆探索、水景、环湖和腕饰收藏。腕饰只改变外观。

## 运行

构建需 Node.js 22+、`cwebp`（macOS 可用 `brew install webp`）和 `npm ci`。原图和模型保留在 `assets/`，构建时压缩，贴图缓存写入 `out/texture-cache/`。

- `npm run build` 生成 `out/晴湾泳社.html` 及六个独立场馆预览。用 WebGL 2 浏览器横屏打开。发行只需主文件，场馆预览不读写存档。
- `node build.cjs --playtest` 另建 `out/晴湾泳社试玩.html`，用独立存档测试看完和取消两种回调。
- `npm test` 校验动作、场馆几何、折返、经济、成就、存档、广告回调、模型还原与手部蒙皮。
- 首场景可交互后写入 `pool:interactive` 性能标记。`pool:swimmer` 和 `pool:detail` 分别记录手部准备完成与高清场景贴图解码完成。HTML 可以边接收边运行，首帧不需要等 `load` 事件。

## 激励广告

- `swim_pass` 在泳券用完时提供，完整观看后补 3 张。
- `swim_mileage` 在单次游满 25 米后回到选馆页时提供一次。每满 5 米可额外领 1 金币，最多 30 枚，勋章奖励不参与。试玩版默认开启。发行版须由宿主在启动前设置 `window.PoolsideAds.mileageBonus = true` 才展示。VIP 不展示两类广告。

宿主页可配置 [Google H5 Ad Placement API](https://developers.google.com/ad-placement/apis/adbreak) 并暴露 `window.adBreak`。游戏会核对 `adViewed` 与最终的 `viewed` 状态。也可提供优先使用的通用接口 `window.PoolsideAds.showRewarded({placement, onRewarded, onClose, onError})`，在广告结束并确认获得奖励后调用 `onRewarded()`，未完成关闭调用 `onClose()`，加载失败调用 `onError()`。一次请求只接受首个终态。正式包不内置渠道密钥或模拟广告，未配置渠道不发奖励。

[前三馆的场景制作](art/realtime.py)使用 Blender 与 Cycles，后三馆用[参数化网格](src/expeditions.js)生成。六馆共享手部骨骼、实时倒影、折射、焦散和水花系统。岩壁和饰面使用 Poly Haven 的 CC0 素材 [Cliff Side](https://polyhaven.com/a/cliff_side)、[Rock Face 04](https://polyhaven.com/a/rock_face_04)、[Marble Cliff 04](https://polyhaven.com/a/marble_cliff_04)、[Marble 01](https://polyhaven.com/a/marble_01) 和 [Teak Veneer](https://polyhaven.com/a/teak_veneer)。[地形烘焙](art/alpine.cjs)与[材质打包](art/surfaces.cjs)仅在重新制作素材时运行，发行构建直接使用已压缩的资源。音轨使用 Stable Audio 3 制作。Powered by Stability AI。
