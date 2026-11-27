# macOS 原生屏幕保护程序

## 交付和安装

`dist/珊瑚水族箱.saver` 是真正的 macOS ScreenSaver.framework 插件，不是改名的应用或网页。入口为 `CoralScreenSaverView : ScreenSaverView`，包含 arm64/x86_64 两种机器码。原生 AppKit 绘图与 JavaScriptCore 复用本项目 `web/engine.js`；不使用 Windows、Wine 或虚拟机。

构建不会安装插件，也不会修改当前系统屏保。用户可双击 `.saver`，按 macOS 面板选择安装范围，然后在系统设置选择“珊瑚水族箱”。本地 ad-hoc 签名，未进行 Developer ID 公证。

```sh
./scripts/build_screensaver.sh
# 把导出的水箱快照内嵌进插件，避免依赖外部文件可读性：
./scripts/build_screensaver.sh --snapshot /absolute/path/screensaver.json
# 构建、加载真实插件、渲染、验证独占收入记账：
./tests/screensaver.test.sh
```

## 主应用快照协议

默认读取：

`~/Library/Application Support/local.legna.coralworkshop/screensaver.json`

该文件读取失败时，使用插件内部 `Contents/Resources/snapshot.json`。默认内嵌文件是明确标记的示例鱼缸，不产生玩家收入。单份 JSON 限制 15 MB；自定义图片只接受配置校验允许的内嵌图像。文件路径素材只能来自 bundle 的 `web/assets`，不执行文件内提供的脚本。

```json
{
  "version": 1,
  "profileId": "existing-player-id",
  "config": "此处替换为完整的游戏配置对象",
  "fish": [{"uid":"fish-id","type":"guppy","name":"Coral","grown":1}],
  "pets": ["stinky","zorf"],
  "background": "aquarium1",
  "backgrounds": ["aquarium1","aquarium2"],
  "options": {
    "showNames": true,
    "dropShells": true,
    "showAttractor": false,
    "rotateBackdrops": false,
    "darken": false,
    "showCollected": true,
    "enableSound": false
  }
}
```

`config` 可省略而使用内置默认值。鱼为空数组时显示用户真实空缸，不暗中补鱼。引擎负责饥饿、进食、宠物和贝壳产生/收集。背景可轮换，周期暗屏和显示收入由 options 控制。音效默认关闭，系统小预览始终不播放音效、不产生账户收入。程序不持有阻止显示器节能的 power assertion，节能继续由系统控制。

## 收入流水协议

非预览、真实快照且 `profileId` 有值时，尝试获取 `screensaver-earnings.lock` 的 `flock(LOCK_EX|LOCK_NB)`。多显示器同时实例化时只有一个实例拥有写入资格。无法取得锁的实例继续显示动画，但不记账。

每约 5 秒及 `stopAnimation()` 时，原子写入：

`~/Library/Application Support/local.legna.coralworkshop/screensaver-earnings/<sessionId>.json`

```json
{"version":1,"profileId":"existing-player-id","sessionId":"UUID","totalShells":7,"updatedAt":1795740000000}
```

- `totalShells` 是本次会话累计收集值，只增不减；不是每次都应累加的差额。
- 主应用按 `(profileId,sessionId)` 记录已领取累计值，仅增加正差额，避免重复领取。
- 结束释放锁；同一 view 重启时建立新 session 并以当前收集值为基线，避免历史收入重复计入。
- 写入失败会记 NSLog，不冒称已经到账；应用最终领取状态由主应用显示。
- 流水只记录已被宠物收集的贝壳，不直接赠送掉落尚未收集的贝壳。

## 已验证 / 尚待系统宿主验收

已验证：Universal 插件编译和签名；测试宿主动态加载 `.saver` 并实例化其实际 principal class；JavaScriptCore 加载真实引擎和 233 个图集；推进 300 帧约 10 秒，鱼位置变化、无 JS 异常，输出 `tests/screensaver-preview.png`；预览不记账。独立账务测试验证独占锁、多实例只写一份、累计值不倒退、释放后重新取得锁。

这不是实际 ScreenSaverEngine 全屏运行验收。未自动安装或触发系统屏保，系统设置预览与锁屏宿主、各 macOS 版本的沙箱文件可读性/可写性仍需用户安装后确认。内嵌快照能避免读主应用目录失败导致空白，但若系统阻止收入目录写入，收入不会回流。Intel 为交叉编译，未在 Intel 实机运行。

## 平台依据

Apple 说明系统会创建 `ScreenSaverView` 子类、调用 `startAnimation` / `animateOneFrame` / `stopAnimation`，且完整机器兼容需要同时提供 arm64 与 x86_64：[Screen Saver](https://developer.apple.com/documentation/screensaver)、[ScreenSaverView](https://developer.apple.com/documentation/screensaver/screensaverview)。本插件使用此生命周期，未用应用内观赏冒充系统模块。

若后续增加系统配置面板，偏好应通过模块专属 `ScreenSaverDefaults` 而非普通 UserDefaults：[ScreenSaverDefaults](https://developer.apple.com/documentation/screensaver/screensaverdefaults)。当前设置由主应用导出的显式快照承载，不依赖宿主进程的全局偏好。

### 彩色鱼与动画同步

屏保现在使用原始 `guppy_swim/eat/turn` 三层图集，按主应用一致公式缓存合成 RGBA：`base.rgb + fin.rgb*finColor/255 + body.rgb*bodyColor/255`，截断至 255，使用 ties-to-even 取整并保留 base alpha。`appearance.body` / `appearance.fin` 各为三项 0–255 整数；支持 reverse 倒游朝向。图集缓存最多 64 个，按泳动/进食/转身状态分开。

`tests/screensaver-palette.swift` 对 192000 个像素逐通道校验公式及透明通道；示例快照含青、紫、绿三种鱼，并在真实插件离屏渲染后检查至少三个缓存图集。测试宿主通过 `CORAL_SAVER_TEST_SNAPSHOT` 指定包内测试快照，避免用户真实空缸或旧快照影响回归。此环境变量仅在显式测试宿主命令中设置，正常系统运行仍使用上述默认路径。新引擎的 `visuals` 动画事件与弹丸也会绘制。

食肉鱼同步：`simcarnivore` 的 12 行按 swim/eat/turn 分成三组，每组第 3 层是 base/eyes，0/1/2 分别是 body/fin/accent 光照层；透明度采用对应 smallswim/smalleat/smallturn 第 4 行。Swift 与主应用采用一致的 RGB 加法合成，Ludwig 示例保留 `[0x000000,0x8df5be,0x009ffa]` 三色。该图层公式属于基于素材结构的实现推导，不冒称原版渲染函数逐指令还原。新增三状态共 192000 像素公式与 alpha 测试通过；插件离屏截图包含 Ludwig，渲染后 4 个缓存图集、237 图像（233 原图 + 4 合成图），JS 异常为空。

主应用桥接已静态对齐并通过 Swift 类型检查：快照输出与收入读取使用同一 Application Support 目录；主应用按 sessionId 已收累计值计算差额。插件构建和测试不会触发主应用真实余额修改。主应用收入目录长期累计时需保证分页或完整读取，避免固定条数截断遗漏新会话。
