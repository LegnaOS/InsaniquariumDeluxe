# 原版音乐恢复与乐谱播放证据（0.3）

## 原文件与解码路径

三个原始 `Music/*.mo3` 均成功读取，未使用生成旋律替代。官方 libopenmpt 原生支持 MO3：[官方说明](https://openmpt.org/openmpt-1-26-01-00-released)、[依赖文档](https://lib.openmpt.org/doc/dependencies.html)。采用 [Homebrew 官方 libopenmpt 配方](https://formulae.brew.sh/formula/libopenmpt) 的 arm64_sequoia 0.8.10 bottle，并按官方元数据 SHA-256 校验。

库仅解压在 `.tools/music/`，局部修正 dylib 依赖路径与 ad-hoc 签名，不安装到系统。ogg/vorbis 同样使用已校验的官方 bottle；MP3 样本解码复用本机已有 `/opt/homebrew/opt/mpg123`。解码工具仅在构建素材时需要，交付应用只包含音频。

重现：`python3 scripts/prepare_music.py`。此脚本目前支持本机 Apple Silicon 构建环境，不宣称任意主机可无依赖重建。

## 实际音频产物

`web/music/manifest.json` 记录每个源 MO3 的 SHA-256、原标题、音轨/采样数、order→pattern 映射，每个子曲的开始 order、restart order/秒数、模块时长、实际渲染帧数、峰值/RMS 和交付文件 SHA-256。

| 源模块 | 子曲 | 起始 order | 模块时长（秒） |
|---|---|---|---|
| Alien.mo3 | 0 / 1 | 0 / 1 | 10.24 / 75.36 |
| Insaniq2.mo3 | 0–7 | 0,12,25,37,45,49,50,58 | 113.664,99.84,117.905,81.92,40.96,5.08,81.92,81.696 |
| Lullaby.mo3 | 0 | 0 | 115.7 |

合计 **11 段、824.285 秒**原模块音频。输出为 AAC/M4A、44.1kHz、双声道。逐一 ffprobe 验证；原始 PCM RMS 全部非零，峰值有效。渲染按模块计算的时长截断，去除解码器停止时额外淡出尾巴。特别是第 5 子曲原本会继续跳到 order45，现单独保留 5.08 秒段并用 restart 元数据描述跳转。

音频播放模块保留每段播放位置；入侵切曲后可恢复之前水箱音乐；循环从模块 restart 秒数返回而非重放 intro。暂停、音量为零、浏览器音频手势限制均有真实控制，不通过重复 `play()` 重启旋律。

## 场景路由：后续原 EXE 静态闭合结果

已新增 `scripts/prepare_music_routes.py`，使用 pefile/Capstone 只读提取原 EXE 指令与 MSVC RTTI，输出 `web/music/routing-evidence.json`。此项没有运行 EXE、没有修改源码或原文件。源 SHA-256 与其它证据一致。

- `0x4732ab–0x47333d` 将 Alien 注册为模块 ID1、Lullaby 为 ID3、Insaniq2 为 ID4。
- `0x587ff0` 原文件初值为 1；启用 `0x46da30` 的旧音乐编号→新 MO3 曲序重映射。
- `0x46db40` 通过该重映射进入音乐虚表槽 +8，槽指向 `0x4e2350`；后者经已识别的 BASS_MusicPlayEx 指针 `+0x54` 传入曲序。
- 原枚举模式 5 在普通播放函数 `0x46dc70` 中 StopAll 后返回；相关鱼逻辑也对应虚拟缸每日三次喂食，不应擅自播放 Lullaby。

| 上下文 | 原调用或依据 | 新文件 |
|---|---|---|
| 主菜单 | GameSelectorOverlay RTTI + `0x4542c3` 调用 (module2,order0) → 新 order45 | insaniq2-4 |
| 水箱1–4 | `0x46dc70` 按 `0x46d6c0` 水箱号依次选择旧 (0,22),(0,0),(2,32),(2,45) → 新 orders0,12,25,37 | insaniq2-0..3 |
| 奖励关 | `0x46dc40` 判定第6小关/奖励标志，选择 (0,13) → 新order58 | insaniq2-7 |
| 宠物孵化 | HatchScreenOverlay RTTI + `0x4441bd` 的 (2,54) → 新order49 | insaniq2-5 |
| 剧情页 | StoryScreen RTTI + `0x4548ed` 的 (2,5) → 新order50 | insaniq2-6 |
| Interlude 页 | `0x43f5c0` 对应虚表 `0x5500ec` 的 InterludeScreen，`0x43f647` fade-in 模块3 | lullaby-0 |
| 入侵预警 | `0x46ec90` 播模块1 order0 | alien-0 |
| 入侵开始 | `0x46b261` 在 Board+0x290 计数到1时播模块1 order1 | alien-1 |
| 虚拟缸普通状态 | `0x46dc70` / `0x45df42` 的 mode5 StopAll 返回 | 不播放背景音乐；音乐鱼另行发声 |

已据此纠正此前仅按曲序猜测的 menu=6、bonus=4、virtual=Lullaby：现在分别为 menu=4、bonus=7、virtual=null。另提供 `context.phase='hatch'|'story'|'interlude'` 或 `screen='story'|'interlude'`。

尚未闭合：淡入淡出时间、预警倒计时 0x113 逻辑帧到秒的精确换算、Boss 所有阶段、已有入侵恢复场景 `0x45df6a` 跳至 Alien order3 的细节。当前保存并恢复浏览器音乐位置，而不是硬跳 order3。这是部分静态闭合，不是逐帧运行等价证明。manifest.routeEvidence 列出已核实上下文；全局 routingVerifiedFromOriginalBinary 仍为 false，避免把部分结论扩张到全部音乐状态机。

## 音乐鱼原谱

`python3 scripts/prepare_music_scores.py` 处理全部 72 个本机 `fishsongs/*.txt`，保留文件 ID、原文件 SHA-256、`*attrib`（title/beethovenrare/santa 等）、多声部事件和解析问题。共 **45,897 个可播放音符事件**。

播放采用原 `Sounds/ding.ogg` 转 WAV 样本，经 WebAudio playbackRate 按乐谱移调，不另生成旋律。样本主频用 Goertzel 扫描测得约 248 Hz（MIDI59.074），作为重制音高基准。播放时压低背景音乐，结束恢复；提供显式停止。

重建而非已证明的部分：时长以全音符32单位、四分8单位、`*speed / 100` 秒/单位解释，附点/三连音/连加实现；`*rest n` 解释为当前声部补齐到声部 n。`*on` 不改变排程。原二进制的 speed 尺度、BASS 采样基频表和这些指令边界仍待函数验证。三个原文本异常均保留在 warnings，没有擅自改谱：

- hammerklavier1_long:73 `bbe 0`
- silentnight:33 `f4 0k`
- waldstein1_long:110 `d#$ e`

这三个异常音符跳过，未将存在错误的乐谱报告为逐音符完全复现。

## 接入 API

先加载 `music/manifest.js`、`music/fishsongs.js`，再加载 `audio.js`。

```js
// 首次用户点击时
AudioSystem.unlock();
// 状态变化时；可以每帧/每HUD调用，不会重复重启播放
AudioSystem.setContext({ screen:'game', mode:'adventure', tank:1,
  invasion:false, warning:false, paused:false, volume:0.25, outcome:'playing' });
AudioSystem.playFishSong('OSusanna');
AudioSystem.stopFishSong();
AudioSystem.getState();
AudioSystem.getFishSongState();
```

`ORIGINAL_FISH_SONGS.songs[id].attributes` 可供特殊鱼选曲；`getFishSongState` 含正在播放的原标题和该谱 warnings 数量。所有原谱 ID 保持原大小写，包含 `OSusanna`。

## 验证范围

7 项自动测试：11 子曲哈希/时长/非静音、手势解锁/暂停/音量、入侵切曲/恢复、重复状态调用不重启、restart 循环、虚拟静音/Interlude原曲、72 谱元数据与音符。浏览器实际音响播放和全部场景的切换时序仍须由主应用运行验证；不以媒体文件存在冒称已经听音验收。
