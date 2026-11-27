# 原版功能与素材证据清单

日期：2026-11-27。范围：用户提供的 Insaniquarium Deluxe 1.0 本地成品。仅文件/静态文本/图像观察，未运行 Windows EXE；本文件不代表 mac 重制版已实现或通过验收。

## 证据来源

- `../../readme.html`：原随附说明。下文以 HTML anchor 定位。
- `../../properties/resources.xml`：原资源清单，宽松 XML（包含未加引号的数字和无值属性）。
- `original-strings.txt`：对原 EXE 执行 `strings -a` 的完整本机结果，引用行号仅适用于该保留文件。
- `../binary-evidence.json`：REA PE 资源分析，Evidence `ev_668d23ebb8402b4634e76bf9f8c8d880f84110303bdc7e6599925df93a426357`。
- `asset-manifest.json`：提取来源 SHA-256、透明遮罩、图集划分依据和处理情况。
- `original-ui-contact-sheet.jpg`、`original-fish-contact-sheet.jpg`：原始图像拼图，不是游戏运行截图。

源 SHA-256：

| 文件 | SHA-256 |
|---|---|
| EXE | `d864bc2cabca6707ffd3e386902c2347f76eea1178b4e8dd7a77e4859524fd73` |
| readme | `4db8d6093fc2cc0797a21a9c72262f509a01209817298330f67b029be8b0876c` |
| resources.xml | `decfcfd152c0328cdb99eb2d98f56567aa13a4cb009cf7ce280338f19bfde5ae` |

## 模式完整范围

| 模式 | 可确认规则 | 来源 |
|---|---|---|
| 冒险 | 4 个鱼缸，每缸 5 关；每关购买 3 蛋壳获得新宠物；通常最多带 3 宠物；鱼缸之间有不同鱼与外星人 | readme HP/A |
| 最终战 | 有 Cyrax 最终 Boss 和宠物伤亡结算；击败奖励 5000 贝壳 | strings 6165、6425–6455；Boss 图集资源 |
| 奖励关 | 首轮冒险 3 次奖励关，完成冒险后的 Bonus Adventure 每关后奖励；限时点击掉落贝壳，同类型连击递增奖励 | readme HP/BR |
| 限时 | 完成冒险相应鱼缸后解锁；缸 1 为 5 分钟，其余 10 分钟；目标为结束时持有的金币；没有蛋壳，可购买随机已发现宠物且逐渐涨价；结算奖励剩余金币的 5% 贝壳 | readme HP/TT |
| 挑战 | 冒险通关解锁，4 缸；越快越好；所有商品持续涨价，买蛋重置除蛋外商品价格；入侵随时间增强；4 缸奖励依次 2000/5000/10000/20000 贝壳 | readme HP/CH |
| 虚拟水族箱 | 初始 200 贝壳；买鱼/升级/背景；鱼永远不死，每日 3 次食物达到满足；特殊饮食经 Feed 选择；贝壳与其他模式共用 | readme HP/VT |

未通过静态材料确认的细节：每关准确初始金币、所有升级价格曲线、入侵精确排表、怪物 HP/速度/攻击冷却、每种宠物时序、商店每日随机种子和商品权重、Boss 全部阶段逻辑。这些仍需函数级分析或原版运行对照，不能将任意设计数值称为原版还原值。

## 全部可见界面/流程清单

1. 启动/加载：`titlescreen`、`loaderbar`、`loaderplay`。
2. 主菜单：`selectorback`（640×480，空白紫色按钮与黄铜框）、模式按钮、当前用户、贝壳余额、奖励宠物入口。
3. 档案选择/新建/改名/删除；档案之间转赠贝壳（readme HP/CP、GT；strings 6590–6650）。
4. 冒险续玩、关卡推进、新宠物孵化介绍、宠物选择、缺少 3 宠物的继续确认。
5. 限时/挑战选缸、锁定说明、高分/结果；Time Trial/Challenge/Bonus Results 三种结果页。
6. 顶部商品栏 `menubar`（640×75，7 槽位加右侧菜单与金额）、购买失败、升级、蛋壳、暂停/选项/保存返回。
7. 外星人入侵提示、失败/重来、Boss 战、最终结算、演职员/角色表。
8. 奖励购买：Brinkley/Nostradamus/Stanley/Walter；4 宠物上限、虚拟缸 7 宠物上限（strings 6125–6145）。
9. 虚拟缸商店：`store`（640×480）、鱼类商品、背景商品、设备、购买确认、余额不足、命名新鱼。
10. 鱼管理：浏览/上一条/下一条、命名、出售确认、同日全额退款/之后折价、隐藏/显示、全部隐藏/显示；信息含购买价格、出售价值、购买日期、出生日期、精神状态、故乡与备注（strings 6460–6490）。
11. 虚拟缸宠物添加/移除；特殊食物选择；水箱设置：背景选择/出售、名字显示、气泡机显示、外星人吸引器开关、贝壳掉落、始终显示饥饿。
12. 屏保设置：启用、声音、背景轮换、定期暗屏、显示收集贝壳、允许显示器节能（readme HP/VTS）；原版为 Windows `.scr` 系统集成，本 mac 版本必须单独实现原生 ScreenSaver 插件或准确标为应用内展示，而不能把全屏预览冒称系统屏保。
13. 选项：音乐/音效独立音量、全屏、自定义鼠标、硬件加速、帮助、检查更新；帮助含教程。
14. 原 Windows 商业版本注册界面与官方购买/更新链接（readme REG）：这是发行/授权界面证据，不是重制版本离线玩法依赖；原服务可用性未验证。

## 宠物静态能力证据

strings 6180–6240 与 readme HP/VTS 可确认：

| 宠物/资源 | 能力文本 |
|---|---|
| Stinky / stinky | 底部收币 |
| Niko / niko | 产生可点击珍珠 |
| Itchy / itchy | 攻击入侵者 |
| Prego / prego | 产小鱼 |
| Zorf / zorf | 喂食 |
| Clyde / clyde | 游动收币 |
| Vert / vert | 无需喂食，产金币 |
| Rufus / rufus | 底部近战高伤害 |
| Meryl / meryl | 唱歌加速孔雀鱼产币 |
| Wadsworth / wadsworth | 保护小/中孔雀鱼 |
| Seymour / seymour | 减慢金币/钻石下落 |
| Shrapnel / shrapnel | 掉炸弹，触鱼危险，点击换钱 |
| Gumbo / gumbo | 灯光吸引孔雀鱼远离外星人 |
| Blip / blip | 信息提示辅助 |
| Rhubarb / rhubarb | 驱赶底部鱼群 |
| Nimbus / nimbus | 将捕获的金币/饲料向上弹 |
| Amp / amp | 电击鱼群转换钻石 |
| Gash / gash | 凶猛攻击，偶尔吃孔雀鱼 |
| Angie / angie | 复活鱼 |
| Presto / presto | 变为其他宠物；右键触发选择 |

Brinkley/Nostradamus/Stanley/Walter 的资源和角色文本存在；此轮未把故事描述视为完整能力规则。Brinkley 图集资源名为 `brink`。

## 怪物与饮食链

- `sylv`、`balrog`、`gus`、`destructor`、`ulysses`、`psychosquid`、`bilaterus`、`smallsylv`、`boss` 全部存在。
- readme GT：一种怪物激光免疫、食物是弱点；PsychoSquid 蓝色时被射击会回血；激光邻近点击有推开效果。
- readme GT：大孔雀鱼吃星药后产星，小/中鱼误食死亡，星星是 Star Catcher 食物。
- strings 6415 附近确认 Guppy、Carnivore、Starcatcher、Guppycruncher、Beetlemuncher、Breeder、Ultravore 类型存在；字符串还确认 Guppycruncher 与 Carnivore 吃同样食物。

## 提取结果与渲染约束

`prepare_assets.py` 现在输出 233 PNG 和 16 WAV。所有显式 alphaimage/alphagrid 正确匹配并验证，alphagrid 按单元平铺。

- `mainbutton` 270×29，3 列；`leftbutton/rightbutton/centerbutton` 3 列。
- `smallswim/hungryswim` 800×400，10×5。
- `smalleat/smallturn/smalldie/hungryturn/hungryeat` 原清单未声明网格，依据实际图片视觉确认 10×5，明确记为 visual inspection。
- `guppy_*` 800×240，10×3，系颜色合成层；不是完整彩色鱼。`simcarnivore/hungrybreeder` 800×960，10×12。
- `shells` 640×128，20×4；`money` 720×432，10×6；`food` 400×200，10×5。
- `ultravore` 1600×640，10×4；`grubgrubber` 10×5；`starcatcher` 10×3；`gekko` 10×7；`breeder` 10×9。
- 宠物一般 10 列；行数取 manifest。`amp` 单帧 160×60，不应无差别强制所有宠物为正方形。
- `editbox.gif` 为 90×42，而 `_EditBox.gif` 为 96×33；隐式同名遮罩尺寸不匹配，已记录并不套用，未强行缩放导致伪透明。
- 原始 `Music/*.mo3` 为 MO3 tracker 模块，本机 ffmpeg 解码实测失败。未输出伪音乐，也未声称原版音乐接入。须另行支持 MO3 解码或原生播放库。

## 验收边界

图集尺寸/透明遮罩验证是素材验证，不是游戏功能验收。必须另行验证每个界面入口、返回路径、状态持久化、数值变化、解锁条件、结果奖励仅发一次、每个宠物行为以及跨模式货币隔离/共用关系。完整 UI 接线不等于与原版全部行为一致；数值、动画状态、怪物与宠物时序仍需要独立证据。
