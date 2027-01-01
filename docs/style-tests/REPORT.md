# 风格线测试报告：三套新主题包 + Summary 场景

- 项目：pixel-explain（本次整合后发行版本 v2.0.0；风格线实施时基线为 v1.0.0）
- 测试时间：2027-01-01
- 测试机：Windows + Node v22.23.2，16:9（1920×1080@30fps）
- 脚本：`examples/showcase.json`（s1 section_title / s2 compare_cards / s3 metaphor_ui / s4 summary，旁白主题「API 是什么」）
- 压测脚本：`examples/theme-stress.json`（各字段取 `config/limits.json` 上限）
- 风格依据：`lemo-opuscar` 的 `styles/dark-keynote/STYLE.md`、`styles/whiteboard/STYLE.md`、`styles/ascii-crt/STYLE.md`。**只取配色 / 材质 / 构图 / 动作约束，未拷贝该仓库任何代码、素材、样片或字体**；该仓库 license 为 NOASSERTION。

---

## 一、总结论

**四套主题（pixel_grid_orange、dark_keynote、whiteboard、ascii_crt）× 四个场景（含新 summary）全部实现，`npx tsc --noEmit` 通过，四主题均成功导出 1920×1080 H.264 + AAC MP4，时长严格一致（37.333s），静态帧与满字数压测帧逐张目检无文字溢出 / 裁切 / 盖字幕。**

- 像素默认主题观感保持 v1（正常字数下字号、位置、硬阴影、阶梯动效不变）；仅在**超长按上限**文案下新增确定性缩字，属于兜底，不影响常规成片。
- 新主题为原创皮肤：暗色科技发布、白板手写、ASCII/CRT 终端；`summary` 场景在像素与三套新皮肤下均有独立实现。
- 二期候选 swiss-motion / caption-news / blueprint / paper-popup / ink-wash 仅保留 `config/theme-packs.json` 中的 planned 注册，未实现。
- 已知降级 / 偏差见「第六节 已知限制」，均不影响本次验收的 16:9 导出与字幕同步。

### 验收对照表

| 主题 | pack | 静帧（showcase 4 场景） | 压测静帧（满字数） | 成片 MP4 | 时长 | 编码 / 音频 | 结论 |
|---|---|---|---|---|---|---|---|
| pixel_grid_orange | `pixel` | `out/themes/stills/pixel_grid_orange_s1..4.png` | `out/themes/stress/pixel_grid_orange_s1..4.png` | `out/themes/showcase-pixel_grid_orange.mp4` | 37.333s | h264/yuv420p + aac 48k stereo | 通过（极限字数加缩字兜底） |
| dark_keynote | `dark-keynote` | `out/themes/stills/dark_keynote_s1..4.png` | `out/themes/stress/dark_keynote_s1..4.png` | `out/themes/showcase-dark_keynote.mp4` | 37.333s | 同上 | 通过 |
| whiteboard | `whiteboard` | `out/themes/stills/whiteboard_s1..4.png` | `out/themes/stress/whiteboard_s1..4.png` | `out/themes/showcase-whiteboard.mp4` | 37.333s | 同上 | 通过（中文手写依赖系统楷体，见限制 1） |
| ascii_crt | `ascii-crt` | `out/themes/stills/ascii_crt_s1..4.png` | `out/themes/stress/ascii_crt_s1..4.png` | `out/themes/showcase-ascii_crt.mp4` | 37.333s | 同上 | 通过（无几何桶形畸变，见限制 2） |

> 另渲染了 `pixel_grid_mint` 的 showcase 与 stress 静帧（`pixel_grid_mint_s1..4.png`），确认第二套像素主题同样正常；任务要求导出的像素成片为 orange。

ffprobe 原始输出见 [`ffprobe.txt`](./ffprobe.txt)；完整渲染日志见 `out/themes/render-all.log`。

---

## 二、统一架构与契约落实

- 合成 id 仍为 `PixelScene`，`PixelSceneComposition` 的 props 形状仍为 `PixelSceneProps`（`scene/themeName/aspect/width/height/fps/assets/placeholder`）。网页端可直接用 `themeName` 预览 / 导出。
- 分发：`PixelSceneComposition` 按 `theme.pack`（缺省 `pixel`）选择像素原场景或 `ThemedScene`；未知 pack 回退 pixel。
- 主题注册表 `config/theme-packs.json`：4 个 ready（pixel / dark-keynote / whiteboard / ascii-crt）+ 5 个 planned，字段未改动（主代理已备好；本任务未调整描述字段）。
- `config/themes.json`：两条像素主题补 `"pack":"pixel"`，新增 `dark_keynote` / `whiteboard` / `ascii_crt`，`colors` 全部键齐全（bg/grid*/ink*/paper*/sceneStage/accent*/mint*/amber*/sky*/pink*/cream/caption*/shadow），`tints` 五组 base/soft/deep，`fonts{latin,cjk,fallback}`，`mascot{default,avatar}`。
- Summary：`src/scenes/SummaryScene.tsx`（像素）与 `src/scenes/ThemedScenes.tsx` 内 `DomSummary` / `CrtSummary` 均从 `cfg.summary` 读 `panelWidth/panelHeight/border/shadow/panelPad/titleSteps/titleUnitThresholds/titleLineHeight/titleMaxLines/titleBar/points/closing/mascot/enter`。
- 字幕：`CaptionBar` 四皮肤共用同一句时间戳逻辑（`Math.round(s.start*fps)` / `s.end*fps`），仅改外观；ASCII 的逐字打出用 `captionCharFrames` 把整句字数摊到句时长内，保证在句结束前打完。
- 动效全部纯 `frame` 计算（`src/skin/motion.ts`：`clamp01/progress/easeOutCubic/easeOutBack(s=1.3)/writeSpeed/typedCount/captionCharFrames`），无 `Math.random`、无 CSS transition。
- 字体：新增 OFL 字体并随包附许可（`public/fonts/`）：Inter Variable、Inter Tight Variable、JetBrains Mono Variable、VT323 Regular、Architects Daughter Regular，各配 `*-OFL.txt`。中文手写未随包分发 LXGW（见限制 1）。

---

## 三、dark_keynote 暗色科技发布

### STYLE.md 约束 → 实现

| 约束 | 实现位置 / 方式 | 结果 |
|---|---|---|
| 近黑冷色舞台；顶部中央径向提亮 + 偏心大冷光（个位数不透明度）+ 四角暗角 | `GridBackground.tsx` dark 分支：顶部 `rgba(96,116,178,.20)` 径向、右上/左下低透明度冷光、`rgba(0,0,0,.55)` 暗角 | 通过 |
| 48px 模数发丝网格，白线约 3%，每 4 条约 6% | `config/themes.json`：`gridMinor rgba(255,255,255,.03)`、`gridMajor .06`；背景 48/192px 双层 | 通过 |
| 三层抬升深色表面、1px 约 8% 白描边、1px 内顶部高光、柔和阴影 | `ThemedScenes.tsx` DOM 卡片 / 窗口：`#10141D` 表面、`rgba(255,255,255,.08~.10)` 描边、内高光 `inset 0 1px 0 rgba(255,255,255,.08)`、大半径柔和投影 | 通过 |
| 文字三级冷灰 | `ink #E9EDF6 / inkSoft #9AA4B8 / inkMute #667085` | 通过 |
| 单一强调色，只留给最重要元素 | 选定 lime `#B7F34A`；仅 CTA、summary 金句、说话圆点、极少序号使用；卡片分类图标 / 小横条降为各自低饱和 tint，避免满屏 lime | 通过（刻意收敛） |
| 红色仅表达「问题」 | 本脚本无错误 / 问题型数据，未出现红色；色板保留克制的粉 / 橙分类色，不与 lime 争夺强调 | 通过（无反例可验） |
| 圆角窗口只有小图标 + 标题，不要交通灯 / 菜单栏 | `DomMetaphor` 标题栏仅左侧线性小图标 + `header_left`、右侧 `header_right`；**无**红黄绿圆点、无菜单栏 | 通过 |
| Inter / Inter Tight / JetBrains Mono 风格 | `fonts.ts` 注册 OFL 可变字体；`themes.json` latin=`Inter Tight/Inter`，mono 用于章节 / 标签；中文走系统雅黑 / PingFang 回退 | 通过（中文无 Inter 字形，见限制 1 同类说明） |
| 底部居中深色半透明胶囊 toast：1px 浅描边、柔阴影、约 40px medium、强调色说话圆点、约 0.16s 上浮淡入 | `CaptionBar.tsx` dark 分支：`rgba(13,17,25,.82)` + `rgba(255,255,255,.10)` 边、`backdrop-filter`、lime 圆点，5 帧 `easeOutCubic` 上浮淡入（≈0.17s） | 通过 |
| 快出小回弹，back s≈1.3 立即停稳 | `motion.easeOutBack(1.3)` 用于卡片 / 窗口 / CTA 入场 | 通过 |
| 不要扫描线、不要颗粒 | dark 无 scanline / noise 层（`CrtOverlay` 仅 ascii 挂载） | 通过 |

### 证据

- 静帧：`out/themes/stills/dark_keynote_s1.png` … `s4.png`
- 压测：`out/themes/stress/dark_keynote_s1.png` … `s4.png`
- 成片：`out/themes/showcase-dark_keynote.mp4`（37.333s，3.03 MB）
- 字幕入场抽帧：`out/themes/sync/d_in.png`（s4 首句开始约 0.10s，toast 已淡入，圆点在位）

### 偏差

- 吉祥物为代码绘制的几何光点方块（`NativeArt.tsx` 的 `DarkMark`），未使用 PNG 猫；render.mjs 仍按 `mascot.default/avatar` 收集 `cat_*` 素材以避免缺素材告警，但新皮肤不引用该图。这是为满足「新皮肤不照搬像素 PNG」的主动选择，非缺陷。

---

## 四、whiteboard 白板讲解

### STYLE.md 约束 → 实现

| 约束 | 实现位置 / 方式 | 结果 |
|---|---|---|
| 暖白渐变光面白板（5–10% 淡灰 / 淡蓝旧字 ghost marks） | `GridBackground.tsx` whiteboard 分支：`#FDFBF5→#EFE7D6` 径向渐变 + 5 个 5–8% 透明度旧字（定义 / → / x=y+b / ？ / 流程） | 通过 |
| 柔和斜向窗光缓慢移动 | 112° 白色高光带，`sin(frame/260)` 平移，纯帧确定性 | 通过 |
| 马克笔墨水 alpha≈0.94，multiply 叠加 | 手绘描边 / 文字统一 `opacity≈.94`，画布层 `mixBlendMode:'multiply'`（`WbDrawFrame` 描边生长 + 板面层） | 通过 |
| 最多 3 种马克笔色且各司其职：黑结构 / 蓝信号过程 / 橙重点 | `ink #23262C`（结构、正文）、`sky #2A5CB3`（编号、选中 / 过程）、`accent #D97757`（重点下划线、CTA、金句）；其余分类色仅以极低饱和底色出现，不构成新的「笔色」 | 通过 |
| 手写体；逐笔写出（慢-快-慢 `u−sin(2πu)/2π×0.8`），圈 / 框收笔略出线、不闭合；轻微旋转 / 基线 / 缩放抖动 | `motion.writeSpeed` 提供慢-快-慢曲线；`WriteText` 逐字显现并带确定性微旋转 / 基线抖动；`WbDrawFrame` 用 SVG path `strokeDashoffset` 生长，末端略微出头；手绘框为非闭合圆角矩形 | 部分通过（见限制 1：按字显现而非真实笔画路径） |
| 字幕为烧录的米白圆角标签（约 90% 不透明、深色手写字、一小段强调色马克横线，底部约 12% 留空） | `CaptionBar.tsx` whiteboard：`rgba(255,253,247,.92)` 圆角卡 + 深色手写 + 橙色短横线；字幕条位于底部安全区，下方保留约 12% 空白 | 通过 |
| 不出现手 / 手臂 / 光标；可画悬浮马克笔 / 磁铁 / 板擦 | `NativeArt.WbMarker` 为悬浮马克笔（SVG，带轻投影与 back 入场），无手、无系统光标 | 通过 |
| 不要蓝图 / 蜡笔 / 动效大字报 | 无蓝图网格、无蜡笔纹理、无满屏弹跳大字；标题为克制手写排版 | 通过 |

### 证据

- 静帧：`out/themes/stills/whiteboard_s1.png` … `s4.png`
- 压测：`out/themes/stress/whiteboard_s1.png` … `s4.png`（34 字标题两行、26 字副标题、38 字卡片描述两行、4 个选项换行、24 字金句均未溢出）
- 成片：`out/themes/showcase-whiteboard.mp4`（37.333s，3.15 MB）
- 字幕抽帧：`out/themes/sync/w_mid.png`（s2 第二句，米白标签 + 橙横线，背景 ghost `x=y+b`）

### 偏差

- 中文手写依赖系统字体：已随包分发拉丁手写体 Architects Daughter（OFL），但 **LXGW WenKai 未随包**（字体体积大；避免未经确认的再分发），`fonts.cjk` 为 `'LXGW WenKai','KaiTi','STKaiti','Microsoft YaHei',cursive`。在装有楷体 / 霞鹜文楷的机器上效果最佳；仅有雅黑的机器上手写感减弱（字形仍为中文、不影响可读性与布局）。
- 「逐笔」为**逐字遮罩显现 + 抖动**，并非按每个汉字的真实笔画路径逐笔描画（没有字形 outline 笔画数据）。这是在不引入巨大中文字形路径资源下的近似实现。

---

## 五、ascii_crt ASCII / CRT 终端

### STYLE.md 约束 → 实现

| 约束 | 实现位置 / 方式 | 结果 |
|---|---|---|
| 单一单色磷光屏（P3 琥珀）+ 暖黑玻壳 | `bg #0C0905`、`accent #FFB000`、三级琥珀 `#FFC85C/#C98A2B/#7C5414`；背景仅极弱琥珀径向辉光 | 通过 |
| 扫描线、辉光 bloom、约 1% 闪烁 | `CrtOverlay`：3px 周期 scanline（multiply）+ 暗角 + `sin(frame*.9)` 驱动的约 1.2–2.0% 琥珀闪烁；文字 `text-shadow` 做 bloom | 通过（无几何桶形，见限制 2） |
| 一切内容为等宽字符网格上的真字符；标题 / 图标 / 吉祥物用 ASCII 字符画 / 密度梯度；不用 PNG 精灵、不用矢量 HUD | `CrtFrame` 用 `┌┐└┘│─` 与等宽字体拼框；`AsciiGlyph` / `AsciiCat` 为字符画（含眨眼）；标题、编号、`>` 提示符、反显标签全部是文本。**无 PNG 吉祥物、无 SVG 矢量面板** | 通过 |
| 亮度分级 + 反显（inverse video） | `bright/ dim/ accent` 三级；标题条、CTA、summary 金句、`[LOG]` 标签用琥珀底黑字反显；`CrtFrame` 内容区整行反显并与边框列对齐 | 通过 |
| 字体 VT323 / 等宽点阵；中文配 Fusion Pixel | VT323 Regular（OFL）+ 已随包 Fusion Pixel（OFL）；`fonts.latin='VT323',...`，`cjk='Fusion Pixel','VT323',...` | 通过 |
| 底部 LOG 条：暗分隔线 + 反显 `[LOG]` + 提示符 `>` + 约 45px 台词，按句时间逐词 / 逐字打出 | `CaptionBar.tsx` ascii：全宽暗分隔线、反显 `[LOG]`、`>`、44px 台词；`captionCharFrames` 按当前句 `start/end` 帧数 / 字数计算打字速度，末尾块光标；句结束前打完 | 通过（抽帧验证） |
| 标题像命令 / 文件名 / 头行被敲出，带块状光标，打字节奏 10–40ms/字 | `CrtSection` 用 `TypeText` 逐字 + 块光标；节奏换算到帧（30fps 下约 1–2 帧/字，落在 10–40ms 量级的离散步进） | 通过（离散帧粒度，实际为整帧步进） |
| 全片至多一种柔和第二色且只给一个对象 | `sky #9FD8FF` 作为唯一第二色保留，且仅在极少数信息点使用（默认脚本中基本不出现，主色始终为琥珀） | 通过 |

### 证据

- 静帧：`out/themes/stills/ascii_crt_s1.png` … `s4.png`
- 压测：`out/themes/stress/ascii_crt_s1.png` … `s4.png`（34 字标题两行、16 字卡标题反显、38 字描述两行、14+12 字窗口头换行、4×22 字要点、24 字金句；边框 / 反显条右缘对齐）
- 成片：`out/themes/showcase-ascii_crt.mp4`（37.333s，3.12 MB）
- 字幕逐字抽帧：`out/themes/sync/a_start.png`（句初仅 `—` 与块光标）、`a_mid.png`（打到「一句话，它是」）、`a_end.png`（句尾完整、光标消失），时间点分别为全局 2.85s / 4.20s / 6.70s，对应 s1 第二句 2.69s 开始。

### 偏差

- **未做几何桶形弯曲与屏幕圆角遮罩**：当前为全屏平直画面 + 扫描线 / 暗角 / 闪烁 / 辉光。STYLE 提到的轻微 CRT 桶形畸变、圆角玻壳需要额外的 SVG filter / 画布变形，会显著增加确定性排版与安全区对齐成本，本次以「暗角 + 扫描线 + 闪烁」近似。
- 无跨帧残留的磷光余辉（afterglow），仅有文字 bloom。
- 字符框对齐采用「固定边框列 + 内容 flex 区 `overflow:hidden` + CJK 按 2 列估算」，而非逐字符 padding 补齐；在极长中英混排且实际字宽与估算有偏差时，右侧内容可能被裁掉 1–2px，但边框竖线始终对齐（压测全部通过）。

---

## 六、压测、字幕同步与已知限制

### 6.1 满字数压力测试

脚本：`examples/theme-stress.json`（由 `scripts/theme-check.mjs --gen-stress` 生成，长度已校验合规）。覆盖：section 34 字、title 24、subtitle 26、卡片 title 16 / sub 24 / caption_desc 38、metaphor 各上限（header 14+12、item 12、option 6、cta 10、footer tag 12）、summary title 20、3–4 个要点各 22 字、closing 24 字。

- 四主题各 4 张，共 16 张：`out/themes/stress/<theme>_<scene>.png`，已逐张目检。
- 结论：
  - 暗色 / 白板 / 终端：标题自动换行，卡片描述两行，窗口头部换行或缩字，均在安全区内，不盖字幕。
  - 像素：常规字数与 v1 完全一致；极限字数下新增三处**确定性缩字**兜底——章节副标题（避开右下吉祥物）、顶栏章节名、比喻窗口标题栏左右两段与列表项标题。修改文件：`src/scenes/SectionTitleScene.tsx`、`src/components/TopBar.tsx`、`src/scenes/MetaphorUiScene.tsx`。
  - summary 20 字标题在 16:9 面板（内宽约 1152px、48px 字号）下单行即可容纳（约 960px），**未触发两行**；换行逻辑（`titleMaxLines` + 字号阶梯）保留，若未来标题更长会按配置缩小 / 折行。

### 6.2 字幕与配音同步

- 四主题使用**同一脚本、同一 TTS 文本与声音**（`zh-CN-YunxiNeural`，+0%），TTS 按文本缓存；日志中每场景句时间完全一致：
  - s1 7.33s（220 帧）：0.25s / 2.69s
  - s2 8.77s（263 帧）：0.25s / 4.18s
  - s3 10.50s（315 帧）：0.25s / 4.27s
  - s4 10.73s（322 帧）：0.25s / 6.89s
  - 合计 37.333s。
- 字幕由 `CaptionBar` 依据 `sentences[].start/end` 帧时间驱动，与像素 v1 同一机制；ASCII 打字速度按句时长摊分，抽帧确认在句尾前打完；暗色 toast 入场约 0.16–0.17s。
- 音画等长：ffprobe 视频流 37.333333s、音频流 37.333000s（差 0.33ms，容器封装正常）。

### 6.3 已知限制 / 需主代理知晓

1. **白板中文手写字体**：未随包 LXGW WenKai（体积 / 授权分发考量），依赖系统 KaiTi/STKaiti/雅黑；建议网页线 / 打包环节如需一致手写效果，由主代理决定是否下载 OFL 版 LXGW 并放入 `public/fonts`（本任务未改 `package.json` / 构建配置）。
2. **ASCII CRT 无桶形畸变 / 圆角遮罩 / 帧余辉**：见第五节偏差；如需更强 CRT 质感，建议后续用 SVG `feTurbulence`+位移或 Canvas 后处理单独做一层（注意不要影响字幕可读性与安全区）。
3. **白板「逐笔」为逐字显现**而非真实笔画路径；若要严格笔画书写，需要汉字笔画 SVG / 字形轮廓数据源。
4. **9:16 未导出验证**：`config/aspects.json` 已由主代理加入 9:16 的 `summary` 布局段，`SummaryScene` / `ThemedScenes` 也按 `cfg.summary` 读取，代码层面支持；但任务验收只要求 16:9，本次未渲染 9:16 成片。建议网页线或后续补 9:16 静帧 / 导出。
5. **像素极限副标题与吉祥物**：26 字副标题缩到约 44px 后文本不裁切，但药丸右缘与右下像素猫的耳朵在极限布局下有轻微层叠（猫为上层装饰，v1 也是吉祥物压在装饰层之上）；常规 1–2 行副标题无此问题。
6. **渲染环境偶发浏览器无响应**：首次像素批量渲染在 s3 报 `Visited localhost:3000 ... no response`（s1/s2 已完成）；单独重跑后 s3/s4 成功、成片校验通过，且同帧静帧始终正常，判断为本地浏览器 / 渲染进程瞬时问题，非本次代码确定性错误。若 CI 复现，可对单场景增加重试。
7. **`examples/theme-test.json` 未单独创建**：`examples/showcase.json`（四场景）+ 自建 `examples/theme-stress.json`（满字数）+ `scripts/theme-check.mjs` 已覆盖主题切换、静帧、压测与时间轴；如主代理需要一个固定的「主题冒烟脚本」样例，可再补。
8. `config/theme-packs.json` 由主代理预先建好，本任务**未修改**任何描述性字段；5 个 planned 主题无实现、不可导出（`theme-check` / 渲染遇到未知 pack 会回退 pixel）。

---

## 七、复现命令

在项目根 `C:\Users\he\Desktop\视频生成模板\pixel-explain` 执行：

```powershell
# 1) 类型检查
npx tsc --noEmit

# 2) 四主题 × 四场景静帧（默认 showcase，帧取场景稳定后）
node scripts/theme-check.mjs --out out/themes/stills

# 3) 满字数压测静帧
node scripts/theme-check.mjs --script examples/theme-stress.json --out out/themes/stress

# 4) 四主题完整导出（同脚本、同配音；pixel 用 pixel_grid_orange）
node scripts/render.mjs --script examples/showcase.json --theme pixel_grid_orange --out out/themes/showcase-pixel_grid_orange.mp4
node scripts/render.mjs --script examples/showcase.json --theme dark_keynote      --out out/themes/showcase-dark_keynote.mp4
node scripts/render.mjs --script examples/showcase.json --theme whiteboard       --out out/themes/showcase-whiteboard.mp4
node scripts/render.mjs --script examples/showcase.json --theme ascii_crt         --out out/themes/showcase-ascii_crt.mp4

# 5) ffprobe（ffprobe 路径）
node_modules\@remotion\compositor-win32-x64-msvc\ffprobe.exe -v error `
  -select_streams v:0 -show_entries stream=codec_name,width,height,pix_fmt,r_frame_rate,duration `
  -of default=noprint_wrappers=1 out/themes/showcase-<theme>.mp4
```

`theme-check.mjs` 支持 `--themes a,b`、`--frame N`、`--duration N`、`--gen-stress`、`--script`、`--out`。

---

## 八、产物与文件清单

### 成片 / 静帧 / 证据

- 成片：`out/themes/showcase-pixel_grid_orange.mp4`、`showcase-dark_keynote.mp4`、`showcase-whiteboard.mp4`、`showcase-ascii_crt.mp4`
- 常规静帧：`out/themes/stills/{pixel_grid_orange,pixel_grid_mint,dark_keynote,whiteboard,ascii_crt}_s{1,2,3,4}.png`
- 压测静帧：`out/themes/stress/` 同名集合
- 字幕抽帧：`out/themes/sync/{a_start,a_mid,a_end,d_in,w_mid}.png`
- 渲染日志：`out/themes/render-all.log`
- ffprobe：`docs/style-tests/ffprobe.txt`
- 截图复制（供 README）：
  - `docs/screenshots/05_theme_dark_keynote.png`
  - `docs/screenshots/06_theme_whiteboard.png`
  - `docs/screenshots/07_theme_ascii_crt.png`
  - `docs/screenshots/08_summary_pixel.png`

### 新增 / 修改的源码与配置（绝对路径）

修改：

- `C:\Users\he\Desktop\视频生成模板\pixel-explain\config\themes.json`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\src\fonts.ts`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\src\components\GridBackground.tsx`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\src\components\TopBar.tsx`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\src\components\CaptionBar.tsx`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\src\PixelSceneComposition.tsx`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\src\scenes\SectionTitleScene.tsx`（极限副标题缩字）
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\src\scenes\MetaphorUiScene.tsx`（极限头部 / 标题缩字）

新增：

- `C:\Users\he\Desktop\视频生成模板\pixel-explain\src\skin\motion.ts`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\src\skin\gridText.ts`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\src\skin\NativeArt.tsx`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\src\scenes\SummaryScene.tsx`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\src\scenes\ThemedScenes.tsx`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\scripts\theme-check.mjs`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\examples\theme-stress.json`
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\public\fonts\` 下 5 个 OFL 字体与 5 个许可文件
- `C:\Users\he\Desktop\视频生成模板\pixel-explain\docs\style-tests\REPORT.md`（本文件）

未触碰（按要求）：`scripts/render.mjs`、`scripts/script-cli.mjs`、`scripts/web.mjs`、`scripts/release-check.mjs`、`scripts/test-cli.mjs`、`config/limits.json`、`config/aspects.json`、`examples/showcase.json`、`examples/example.json`、`examples/minimal.json`、`examples/schema.json`、`package.json`、`README.md`、`使用指南.md`、`CHANGELOG.md`、`config/theme-packs.json`；未执行任何 git 操作。
