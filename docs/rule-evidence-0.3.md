# 0.3 原版规则与特殊鱼函数证据

## 目标与静态工具

目标为本机 `InsaniquariumDeluxe.exe`，SHA-256 `d864bc2cabca6707ffd3e386902c2347f76eea1178b4e8dd7a77e4859524fd73`。REA/Ghidra 12.1.4 完成静态导入，7810 个过程、3806 个字符串。缓存 `original-native-analysis.json`；未运行 Windows EXE。

- 原版资源/说明：`readme.html` 的 SC / GT。
- 原版字符串：`original-strings.txt` 5973–5976（Cyrax/MiniSylvester、Bilaterus 双头、Ulysses 导弹）。
- REA 特殊词检索：`original-special-search.json`，Evidence `ev_8bed99bd490acb23e60c583a988a5f354d60a509c4a8eb596e68ca54be22744d`。
- REA 函数反编译：`original-special-function.json`，Evidence `ev_082f3b488fa059023cc322af7735dfdf84ff815c33c5c2f2d98ec707f9870b8e`，入口 `0x451210`。
- 独立 PE/Capstone 引用与 MSVC RTTI 交叉核验：`native-string-xrefs.json`、`special-constructors.json`、`special-factory-evidence.json`。

## 新确认的特殊鱼工厂

`FUN_00451210(this, int variant)`：分配 `0x1e8` 字节，按下表构造，名称写入 `+0x80`，原 variant 写入 `+0xec`。

| variant | 名称 | 构造函数 | vtable / RTTI |
|---|---|---|---|
| 0 | Rocky | 0x418d60 | 0x54761c / Fish |
| 1 | Ludwig | 0x419ec0 | 0x547b4c / Oscar |
| 2 | Cookie | 0x419aa0 | 0x547a2c / Gekko |
| 3 | Johnny V. | 0x419ec0 | 0x547b4c / Oscar |
| 4 | Kilgore | 0x41aba0 | 0x547dac / Ultra |

颜色构造原始参数：Rocky `0x2288ff`, `0xffffff`；Ludwig `0`, `0x8df5be`, `0x009ffa`。颜色在对象 `+0x190/+0x1a0/+0x1b0` 的四分量结构存储。其图层语义与颜色构造函数详细转换仍需独立核实。

其他原始字段：Rocky `+0xcc=1,+0xb8=1006`；Cookie `+0xb8=6`；Johnny `+0xb8=3` 并调用虚函数 `vtable+0x10c`（随机数 `%1000`）；Ludwig `+0xd8=1`；Kilgore `+0xcc=1,+0xd8=1`。本轮未把未知偏移直接命名为速度、饮食或价格。该工厂未见购买价格赋值。

Cookie 喂特殊食性鱼由原版字符串 `0x550d6c` 明确支持。重制引擎接 `variant:'cookie'` 与目标鱼 `customDiet`，12 秒间隔仍属重制参数，不称为原版时序。

## 已按明确证据修正

- SC 银币 15、金币 35、钻石 200；默认 `coinValue=15`，成年产金 35；显式 `king` 产钻 200。用户调整 `coinValue` 时等比例调整银/金/钻价值。原始晋王阈值未确认，不擅自把成长第 3 行当星鱼或自动晋王。
- GT 激光邻近点击可沿 X/Y 推开怪物，而不是只横向推；附近射击不投饲料、不扣饲料金币。
- GT 星星药剂为投下后被鱼吃，成年变星鱼，幼/中鱼死亡；不再瞬间点击鱼转换。
- GT 虚拟缸右键惊吓鱼；`scareFish(x,y)` 改变游动状态但不杀死鱼。
- 原版 Ulysses 文本明确涉及已反弹导弹，改为发射可点击反弹的弹丸，不再把它仅作为前方减伤装甲怪物。
- 原版 Cyrax 文本明确 MiniSylvester 来源，新增 Boss 召唤独立小怪。
- 原版 Bilaterus 文本明确双头，接入双头攻击目标和角色。各头目标偏移、HP、攻击频率尚属重制布局/数值。

## 动画接口

新增 `game.visuals`，项为 `{type,x,y,asset,life,duration,row?,dir?}`；支持 `death/growth/hatch/warp/explosion`。死亡与复活库存分离，视觉项自动过期；结算状态仍更新视觉生命周期。鱼进食/转身既有状态保留。

## 虚拟鱼接口

- `variant` / `appearance` / `songId` 等鱼字段经序列化保留。
- `customDiet` 优先于鱼种默认食物，新增 pizza/chicken/icecream 饲料类型；不匹配食物不会被吃。
- `trait:'fast'` 移动 2 倍、`trait:'voracious'` 饥饿 2 倍；倍数是重制设定，每日三餐已饱规则仍保持。
- `variant:'cookie'` 定时喂养饥饿的自定义食性鱼；不修改玩家已有鱼的 trait。

## 音乐调用定位（未完成场景映射）

`0x4e02c8` 动态解析 `BASS_MusicPlayEx`，指针写入 `[instance+0x54]`。包装器调用点 `0x4e23ef/0x4e2409`（order 从 `[ebp+0xc]` 输入）与 `0x4e25f8/0x4e2612`（order 在 edi）。上下文见 `native-bass-play-xrefs.json`。本轮尚未沿上层虚调用证明每个游戏场景的 order。

## 校验与边界

本轮 68 项引擎测试通过，包含真实消费药剂、反弹伤害、Boss 召唤、双头目标、动画生命周期、Cookie/食性、速度/饥饿 trait 等。

这是静态证据驱动的修正，不是整个原版游戏已达逐函数等价的证明。准确关卡波次、全部伤害/速度/冷却、Bilaterus 完整运动链、Boss 宠物死亡结算、全部特殊鱼字段与价格、晋王条件等仍需继续分析。所有未证实时序明确标为重制参数。

## 进一步确认：特殊鱼饮食与能力字段

原分类函数 `0x42aa40` 将 `+0xc4/+0xcc/+0xbe/+0xd8/+0xbd` 依次映射到 0/1/2/3/4，描述函数 `0x42ab00` 通过同序 jump table 返回以下原文字符串：

| 对象字段 | 原版描述 | 实现语义 |
|---|---|---|
| +0xc4 | stealth | 隐身（本轮未完整接） |
| +0xcc | eating | 贪吃，不是速度/倒游 |
| +0xbe | quickness | 快速游动 |
| +0xd8 | singing | 唱歌 |
| +0xbd | swimming backwards | 倒着游 |

同一描述函数直接以 `+0xb8` 分支：3=pizza，4=ice cream，5=chicken，1000=eating guppies，1005=eating carnivores，1006=eating ultravores。

因此工厂与该 getter 组合能确认：Rocky 贪吃并吃 Ultravore；Ludwig 会唱歌；Johnny V. 吃 Pizza；Kilgore 同时贪吃和唱歌。Cookie 的值 6 不在该描述映射分支，仍未据此编造食性。

证据：`fish-trait-getter-evidence.json` 保存字符串和分支映射；`fish-trait-getter-disassembly.txt` 保存原字节解码的分支与返回地址；`fish-flag-consumers.json` 保存 0x403430/0x4034f0/0x41caa0 的字段消费者，提供独立交叉核验。`fish-flag-rawrefs.json` 是候选静态引用，包含误对齐/非鱼类使用的可能性，不单独作为属性语义结论。

## 可达鱼王成长（明确的重制回退规则）

原版精确晋王随机条件尚未从函数恢复。现在模式配置包含 `kingAgeSeconds=600` 与 `kingMeals=20`：非虚拟模式普通孔雀鱼成年存活达到阈值且累计真实吃食次数达标后晋王；幼鱼和星鱼不晋王。`adultAge` / `lifetimeMeals` 随鱼存档恢复。晋王产生成长动画、声音，并实际产出钻石。该默认 600 秒/20 餐是重制设定，不声称原版阈值。

支持 `traits` 数组与旧 `trait` 字符串并存，因此 Kilgore 的贪吃与唱歌不再互斥。新增 `ultravore` 虚拟饲料，Rocky 消费投放饲料，不吞掉玩家真实库存鱼。

当前引擎测试更新至 72 项通过。

## 最终 Boss 宠物生存战

新增直接原版文本依据：`original-strings.txt` 5992 说明 Gumbo 在 Tank 5 不受外星人保护；6087/6366 显示 Surviving Pets；6425–6449 分别评价宠物死亡数并明确 **Angie purposefully sat out of the fight**。对应二进制引用见 `boss-string-xrefs.json`，幸存 UI `0x4414de/0x4415df`，Angie 结尾引用 `0x44acdb/0x44ad01`。

仅原默认关 `id:'final_boss'` 的冒险模式进入 `bossSurvival`：19 基础宠物（20 基础名册排除已明确缺席的 Angie）参战，无初始孔雀鱼；怪物吞咬与敌方弹丸以活宠物为目标，死亡宠物从 `pets` 移至 `deadPets`，全灭失败，击败 Cyrax 获胜。`totalBossPets` 和 `alive/health/maxHealth` 可用于结算幸存列表，支持存档恢复。普通自定义 `boss:true` 关保留原先鱼群生存逻辑。

**证据边界**：宠物会在最终战死亡、Angie 缺席有原文本直接支持；19 名 roster 是基础名册与该文本结合的推导，尚未从原初始化循环闭合。100 HP 与一次吞咬/敌弹 100 伤害为重制伤害表示，未宣称原版逐数值一致。原版完整 Boss 阶段、宠物死亡后剧情复活等仍未精确重建。

当前引擎测试为 76 项通过，包含吞咬宠物、弹丸命中、全部宠物死亡、胜负和存档恢复。
