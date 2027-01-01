# 9:16 竖屏适配验收报告（PORTRAIT-REPORT）

- 基线版本：**v2.0.0**（四主题像素/暗色/白板/ASCII + 四场景 + 16:9 管线）
- 本轮增补：**9:16 竖屏（1080×1920@30fps）正式开放**，四套主题皮肤 × 四种场景全部完成竖屏排版、真实渲染与静帧/压测/抽帧/成片验收。
- 验收日期：2027-01-01
- 渲染方式：Remotion 4.0.553 本地 Chrome 渲染 + edge-tts 配音 + 内置 ffmpeg/ffprobe；全部产物为真实渲染结果，无伪造截图。

> 说明：`pixel_grid_orange` 与 `pixel_grid_mint` 是同一套像素皮肤的两个配色，几何/排版代码完全共用；本轮按交付清单渲染 orange 成片与静帧，另补 mint 4 张竖屏静帧（`out/portrait/stills-mint/`）证明配色分支同样成立。

---

## 1. 结论摘要

- `config/aspects.json` 的 `9:16.enabled` 已改为 `true`，宽高 1080×1920、fps 30，安全区/网格/字幕/四场景数值按实际静帧反复调整。
- 四套主题（pixel 橙/薄荷、dark_keynote、whiteboard、ascii_crt）在 9:16 下均无横向溢出、无字幕/顶栏遮挡、无边缘裁切；compare 上下堆叠、metaphor 上下排布、summary 面板+吉祥物上下排布。
- 四个竖屏成片规格完全一致：**H.264 / yuv420p / 1080×1920 / 30fps，AAC 48000Hz 立体声，时长均为 41.800000s（1254 帧）**。
- 常规静帧 16 张、满字数压测静帧 16 张、字幕同步/入场抽帧 4 张、成片抽帧 4 张、代表截图 4 张、ffprobe 原始日志 1 份，路径见第 6 节。
- `npx tsc --noEmit` 通过；`npm test` **30/30 通过**（`scripts/test-cli.mjs` 19 项 + `scripts/test-scene-nav.mjs` 11 项）。其中原「9:16 预留被拦截」用例已改为「9:16 可用」，并新增 portrait.json 校验、spec aspects 断言。
- 16:9 无回归：默认 `node scripts/theme-check.mjs` 仍按 1920×1080 渲染到 `out/themes/stills`，抽验 pixel compare、ascii section 与 v2 视觉一致；字幕容量公式对横屏保持等价（见 4.3）。

---

## 2. 最终 aspects 9:16 关键数值

来源：`config/aspects.json` → `"9:16"`（`_comment` 已从「仅预留」更新为正式开放说明）。

| 分组 | 数值 |
| --- | --- |
| enabled / width / height / fps | `true` / 1080 / 1920 / 30 |
| safe {top,bottom,left,right} | 168 / **300** / 56 / 56 |
| grid {cell,majorEvery,minorWidth,majorWidth} | 36 / 5 / 2 / 3 |
| topBar height / sectionMaxWidth | 128 / 640 |
| caption bottom / maxWidth / fontSize / lineHeight / padX,padY / maxLines / softChars / lineCapacity | 96 / 980 / 48 / 1.3 / 38,18 / 2 / **16** / 18 |
| sectionTitle | maxWidth 940；titleSteps [96,84,72,60]；subtitle 48；mascot scale 7、right 8、bottom 0 |
| compareCards | **direction=column**，gap 36，cardWidth 944，cardHeight **648**，border 6；header height 132/title 46/sub 34；stage **700×272**、marginTop 20 |
| metaphorUi | **direction=column**，gap 36，left/rightWidth 968，panelHeight **660**；右栏 titleBar 80、body pad 20/gap16、item 116/title54、chips 34、cta44、footer28 |
| summary | **direction=column**，gap36，panelWidth968，panelHeight **1000**，pad32；titleSteps [72,60,48]；points rowHeight74/font38；closing height104/font38；mascot columnWidth968/maxScale **5** |

安全区 bottom=300 的依据：字幕条 bottom=96，最坏两行（pixel 48px×1.3×2 + 上下 padding36 + 边框约6 ≈167px），字幕顶边约在 y≈1657；内容区底边 `1920-300=1620`，保留约 37px 净空。暗色/白板/ASCII 字幕经 0.9 字号收敛后更矮，余量更大。

---

## 3. 改动 / 新增文件清单

### 3.1 配置与示例

| 文件（绝对路径） | 改动 |
| --- | --- |
| `C:\Users\he\Desktop\视频生成模板\pixel-explain\config\aspects.json` | 9:16 `enabled:true`；更新 `_comment`；按实测调整 safe/caption/compare/metaphor/summary 数值（见第 2 节）。16:9 段未改。 |
| `C:\Users\he\Desktop\视频生成模板\pixel-explain\examples\portrait.json` | **新增**。内容与 `examples/showcase.json` 一致（4 场景、同一旁白），顶层 `"aspect":"9:16"`，用于复用 TTS 缓存与统一时长。 |
| `C:\Users\he\Desktop\视频生成模板\pixel-explain\examples\theme-stress.json` | 顶层 `aspect` 由 `16:9` 改为 `9:16`（满字数压测脚本）。 |

### 3.2 渲染端源码

| 文件（绝对路径） | 改动 |
| --- | --- |
| `...\src\components\GridBackground.tsx` | 暗色光晕/网格尺寸按 `width/1920` 等比缩放（16:9 时 k=1，像素不变）；白板 ghost 装饰在竖屏改用百分比坐标+竖屏字号，避免 x≈1560/1680 的旧坐标飞出 1080 宽画面。 |
| `...\src\components\TopBar.tsx` | ASCII 顶部分隔线列数原来写死 `1920`，改为 `prop.width` 计算（16:9 结果与旧公式一致）。 |
| `...\src\components\CaptionBar.tsx` | 暗色/白板/ASCII 字幕竖屏字号 ×0.9（pixel 仍读配置 48）；**容量按真实文本可用宽计算**（扣 padX、边框、首行圆点/短横/[LOG] 徽标/箭头/gap），竖屏再留 1 字符余量；三个文本节点补 `flex:1;minWidth:0`，避免 flex 项 min-content 把字幕条撑出屏幕。 |
| `...\src\scenes\SectionTitleScene.tsx` | 副标题可用宽的吉祥物/左侧装饰预留按横竖屏分支（竖屏 48+210，横屏维持 80+320）。 |
| `...\src\scenes\SummaryScene.tsx` | 标题换行宽度原来用整面板内宽，未扣左侧标题条；改为 `innerW - titleBar.width - titleBar.gap`，标题文本容器补 `flex:1;minWidth:0`。修复压测长标题越过右内边距。 |
| `...\src\scenes\ThemedScenes.tsx` | 暗色/白板/ASCII 的 compare、metaphor、summary 根容器原来漏写 `flexDirection`（默认 row），统一改为读 `C.direction / M.direction / S.direction`；DomSummary 标题同步扣标题条宽度、文本 `whiteSpace:pre` 防止浏览器二次换行；标题条加 `flexShrink:0`。ASCII 字符框列数本就由实际宽度推导（`CrtFrame`），无需硬编码。 |

> 合成 id 仍为 `PixelScene`，`PixelSceneComposition` props 结构（width/height/fps/aspect）未变；`src/Root.tsx`、`src/index.ts` 未改。

### 3.3 脚本与测试

| 文件（绝对路径） | 改动 |
| --- | --- |
| `...\scripts\render.mjs` | 未开放画幅守卫改为通用文案（列出当前 enabled 画幅）；`PIPELINE_VERSION` 5→6 使旧缓存失效；逐场景重试、TTS、拼接、AAC、ffprobe 校验逻辑保留。 |
| `...\scripts\script-cli.mjs` | 仅 aspect 相关：disabled 画幅报错/hint 去掉「v2 预留 / v1 只能导出 16:9」，改为通用「尚未开放（config/aspects.json enabled=false）」+ 已开放列表；`spec` 正文/JSON 的 available/reserved 本就由配置驱动，措辞「v2 预留」改为「尚未开放」。未触碰 `nav_title`、内容驱动提示词、scene-types 注册表。 |
| `...\scripts\theme-check.mjs` | 新增 `--aspect <key>`（默认仍读脚本 `aspect`，再回退 16:9）；未知/未开放画幅显式报错；`--gen-stress` 支持 `--aspect`；`--themes/--script/--out/--frame/--duration` 兼容。默认行为仍是 16:9、`out/themes/stills`。 |
| `...\scripts\test-cli.mjs` | 原「9:16 预留被拦截」用例改为未知画幅 `4:3` 拦截；新增 `examples/portrait.json` 校验通过且 `meta.aspect=9:16`、4 场景类型正确；新增 spec 正文含 `9:16`/`1080×1920`、`spec --json` 的 `aspects.available=["16:9","9:16"]`、`reserved=[]` 断言。16:9 既有用例全部保留。 |

未触碰任务禁止清单中的 `web/**`、`scripts/web.mjs`、`scripts/lib/preview-core.mjs`、`scripts/release-check.mjs`、`scripts/pack-release.py`、`package.json`、`package-lock.json`、`README.md`、`使用指南.md`、`CHANGELOG.md`、`THIRD_PARTY_NOTICES.md`、`config/scene-types.json`、`config/themes.json`、`config/limits.json`、`examples/quickstart.json`、`examples/showcase.json`、`examples/schema.json`、`docs/screenshots/01~08` 与 web-studio-*；未做任何 git 操作。

---

## 4. 分主题 × 场景适配矩阵

图例：✅ 通过（常规文案目检）；🟡 通过但有极限文案取舍（见第 7 节）。所有结论同时有 `out/portrait/stills/` 与 `out/portrait/stress/` 静帧佐证。

### 4.1 pixel_grid_orange / pixel_grid_mint（像素方格纸）

| 场景 | 竖屏适配要点 | 主要实现 | 常规 | 压测 |
| --- | --- | --- | --- | --- |
| section_title | 标题 96→60 自适应、最多 2 行；副标题预留右侧吉祥物安全区（210px）；猫笔记本吉祥物 scale7 位于内容区右下，不与字幕重叠。 | `SectionTitleScene.tsx`、`aspects.json.sectionTitle` | ✅ | 🟡 34 字 section 自动缩到最小号并省略，不溢出 |
| compare_cards | 卡片上下堆叠（column），944×648，间距36；舞台 700×272；标题/副标题/描述三级字号与省略；两卡总高 1332 < 内容高 1452。 | `CompareCardsScene.tsx`、`aspects.json.compareCards` | ✅ | ✅ 16 字标题/24 字副题/38 字描述均在卡内换行或缩号 |
| metaphor_ui | 左插画面板与右操作面板上下排布，各 968×660；右栏压缩标题栏/图标/按钮间距，4 个 chip 自动换两行，footer 标签自适应；左舞台高度随 panelHeight 计算。 | `MetaphorUiScene.tsx`、`aspects.json.metaphorUi` | ✅ | ✅ 4 选项 2+2 换行、长标签缩号，无裁切 |
| summary | 面板 968×1000 + 吉祥物 scale5 上下排布；标题宽度扣除标题条后换行（修复越过右内边距）；要点行 74 高/38 字，长要点缩到 26 并省略；金句条两侧方块+文字自适应。 | `SummaryScene.tsx`、`aspects.json.summary` | ✅ | 🟡 24 字标题两行、22 字要点最小号单行省略；纵向留白偏多（设计呼吸感），无重叠 |

mint 同代码同几何，静帧见 `out/portrait/stills-mint/`。

### 4.2 dark_keynote（暗色科技发布）

| 场景 | 竖屏适配要点 | 主要实现 | 常规 | 压测 |
| --- | --- | --- | --- | --- |
| section_title | 居中标题/副标题；右下发光吉祥物（150px）；网格与径向光晕按宽度缩放。 | `ThemedScenes.tsx`（DomSection）、`GridBackground.tsx` | ✅ | 🟡 长标题缩号换行，不裁切 |
| compare_cards | 两张玻璃卡片上下堆叠；图标/标题/舞台/描述纵向排布，卡高沿用 648。 | `ThemedScenes.tsx`（DomCompare*） | ✅ | ✅ |
| metaphor_ui | 两面板上下堆叠；右栏选项/CTA/底部标签在 660 高内分布，footer 沉底。 | `ThemedScenes.tsx`（DomMetaphor*） | ✅ | ✅ |
| summary | 面板+吉祥物上下；标题扣标题条宽度、`pre` 防二次换行；4 条要点与金句在面板内。 | `ThemedScenes.tsx`（DomSummary） | ✅ | 🟡 极端标题两行，面板内留白较大 |

### 4.3 whiteboard（白板讲解）

| 场景 | 竖屏适配要点 | 主要实现 | 常规 | 压测 |
| --- | --- | --- | --- | --- |
| section_title | 手绘标题/副标题；白板 ghost「定义/→/x=y+b/?/流程」改为百分比定位+缩小字号，不再飞出右侧；铅笔吉祥物右下。 | `GridBackground.tsx`、`ThemedScenes.tsx` | ✅ | ✅ |
| compare_cards | 卡片上下堆叠，虚线舞台与手写体在窄宽内自适应。 | `ThemedScenes.tsx` | ✅ | ✅ |
| metaphor_ui | 上下两面板；手写按钮、chip、footer 标签缩号/换行；压测 4 选项 3+1 排布正常。 | `ThemedScenes.tsx` | ✅ | ✅ |
| summary | 面板+铅笔上下；标题扣条宽后两行；要点/金句不溢出。 | `ThemedScenes.tsx` | ✅ | 🟡 极端标题两行 |

### 4.4 ascii_crt（ASCII/CRT 终端）

| 场景 | 竖屏适配要点 | 主要实现 | 常规 | 压测 |
| --- | --- | --- | --- | --- |
| section_title | 顶部分隔线列数按 `prop.width` 重算（旧值写死 1920）；`$ cat` 命令与标题由终端逐字打印，长句自然换行；右下 ASCII 猫。 | `TopBar.tsx`、`ThemedScenes.tsx`（CrtSection） | ✅ | ✅ |
| compare_cards | 两个虚线字符框上下堆叠；框内 `CrtFrame` 列数由实际宽度/字号推导（1080 宽、fs32 时约 56 列），描述按列换行，`overflow:hidden` 兜底。 | `ThemedScenes.tsx`（CrtCompare/CrtFrame）、`gridText.ts` | ✅ | ✅ 38 字描述两行内 |
| metaphor_ui | 上下两框；左 ASCII 插画、右 `[API] 点单窗口` 标题条、选项、CTA、`#` 标签纵向排列；极端长左右标题在黄色标题条内换行。 | `ThemedScenes.tsx`（CrtMetaphor） | ✅ | 🟡 极限 header 长串换两行，黄色高亮块变高，仍在框内 |
| summary | 面板+ASCII 吉祥物上下；要点 `[1]…` 逐行、金句黄色条；标题/正文均按列宽 wrap。 | `ThemedScenes.tsx`（CrtSummary/CrtFrame） | ✅ | ✅ 24 字标题缩成单行密排，无横向裁切 |

ASCII 字幕为 `[LOG] ›` 打字机条，容量估算已扣除徽标/箭头（fs40 时约 19 个 CJK 单位/行），句初/句中/句尾抽帧见 `out/portrait/sync/`。

---

## 5. 成片规格与 ffprobe 对照

ffprobe 核对结果（render.mjs 调用 Remotion 自带 ffprobe，`-show_streams -show_format` 全字段 key=value 落盘）：`C:\Users\he\Desktop\视频生成模板\pixel-explain\docs\style-tests\ffprobe-portrait.txt`

| 文件（`out/portrait/`） | 视频编码/像素格式 | 分辨率/帧率 | 音频 | 时长 | 大小 |
| --- | --- | --- | --- | --- | --- |
| `showcase-pixel_grid_orange.mp4` | h264 / **yuv420p** | 1080×1920 / 30/1 | aac 48000Hz 2ch | **41.800000s**（1254 帧） | 2.21 MB |
| `showcase-dark_keynote.mp4` | h264 / yuv420p | 1080×1920 / 30/1 | aac 48000Hz 2ch | **41.800000s** | 2.97 MB |
| `showcase-whiteboard.mp4` | h264 / yuv420p | 1080×1920 / 30/1 | aac 48000Hz 2ch | **41.800000s** | 3.29 MB |
| `showcase-ascii_crt.mp4` | h264 / yuv420p | 1080×1920 / 30/1 | aac 48000Hz 2ch | **41.800000s** | 3.26 MB |

四主题走同一 `examples/portrait.json`、同一 TTS 缓存与同一时间轴（s1 220f / s2 298f / s3 388f / s4 348f），因此视频/音频时长严格一致。渲染中 ascii_crt 的 s3/s4 各遇到一次 Chrome 页面会话关闭，脚本内置重试（2.5s 后）成功，未影响成片。

> 关于任务预估的「约 37.33s」：实际为 **41.80s**。原因是竖屏字幕 `softChars=16`（16:9 为 30），旁白被切成更多 TTS 单元，单元间 lead/gap/tail 累计更长；其中 s3「点单窗口」还被既有分句逻辑切成「点单窗 / 口」两个单元（v2 已有行为，非本轮引入）。四主题一致，不影响验收口径。如需更短成片，可后续上调竖屏 softChars 并回归字幕容量。

---

## 6. 证据路径清单

根目录：`C:\Users\he\Desktop\视频生成模板\pixel-explain\`

### 6.1 成片（4）

- `out\portrait\showcase-pixel_grid_orange.mp4`
- `out\portrait\showcase-dark_keynote.mp4`
- `out\portrait\showcase-whiteboard.mp4`
- `out\portrait\showcase-ascii_crt.mp4`
- 渲染日志：`out\portrait\render-*.log`（含 TTS、逐场景帧、重试、ffprobe 校验输出）

### 6.2 静帧

- 常规 4 主题 ×4 场景 = **16 张**：`out\portrait\stills\<theme>_s1..s4.png`
- 满字数压测 4×4 = **16 张**：`out\portrait\stress\<theme>_s1..s4.png`
- pixel_grid_mint 补充 4 张：`out\portrait\stills-mint\pixel_grid_mint_s1..s4.png`

### 6.3 字幕同步 / 入场抽帧（4）

`out\portrait\sync\`

- `ascii_s1_start.png`（句初：仅打出「这」+块状光标，标题打字进行中）
- `ascii_s1_mid.png`（句中：字幕折成两行，光标在第二行）
- `ascii_s1_end.png`（句尾：整句打完）
- `dark_s1_enter.png`（暗色标题/副标题入场淡入）

### 6.4 成片编码抽帧（4，t=15s）

`out\portrait\video-frames\<theme>-t15.png` —— 从最终 MP4 用 ffmpeg 抽取，用于确认编码后画面与字幕同步。

### 6.5 代表截图（4，1080×1920 原图）

- `docs\screenshots\09_portrait_pixel_grid_orange.png`（compare 上下堆叠）
- `docs\screenshots\10_portrait_dark_keynote.png`（compare 上下堆叠）
- `docs\screenshots\11_portrait_whiteboard.png`（metaphor 上下排布）
- `docs\screenshots\12_portrait_ascii_crt.png`（CRT compare 上下堆叠）

### 6.6 检测报告

- `docs\style-tests\ffprobe-portrait.txt`（四文件 ffprobe `-show_streams -show_format` 全字段核对输出）
- 本报告：`docs\style-tests\PORTRAIT-REPORT.md`

---

## 7. 已知偏差与取舍

1. **极限压测文案密度高，存在「缩到最小字号 + 多行」的妥协。** `examples/theme-stress.json` 含 20~34 字的 section/标题/副题、38 字描述、4 个长选项与双长标签，属于故意超出真实口播长度的压测。实测均未溢出/裁切，但部分文本到了字号下限（pixel 要点 26px、副标题 24px 级别），ASCII metaphor 标题条在极端左右双长串时会换成两行。真实 `examples/portrait.json`（标题 ≤9 字、描述 ≤20 字）视觉舒展。
2. **ASCII 字宽为估算。** VT323 等宽西文按约 0.5em、CJK 回退字体按 1em 估算列数；个别混排/标点场景可能有 ±1~2 字符的边缘误差。`CrtFrame` 对超出列数的行做换行且外层 `overflow:hidden`，最坏情况是边缘裁切而非整行出血；本轮 1080 宽实测（含压测）未出现可见裁切。
3. **竖屏纵向留白。** metaphor 右栏与 summary 面板在短文案下仍保留设计稿的呼吸空间（footer/金句沉底、要点区居中），没有为填满高度而拉大字号；这是「不溢出、不遮挡、可读优先」的取舍。
4. **TTS 单元变细导致成片 41.80s（预估 37.33s）。** 见第 5 节说明；四主题严格一致，不影响多主题对齐。
5. **pixel_grid_mint 未单独出 MP4。** 交付清单的四个成片为 orange/dark/whiteboard/ascii；mint 与 orange 共用同一皮肤组件与配置，已补 4 张竖屏静帧验证。需要时可直接 `node scripts/render.mjs --script examples/portrait.json --theme pixel_grid_mint --out out/portrait/showcase-pixel_grid_mint.mp4`。
6. 渲染期 ASCII 主题两次 Chrome 会话关闭被脚本内置重试捕获，属于本机浏览器偶发，不影响产物；其余主题一次通过。

---

## 8. 复现命令

```powershell
# 静帧（默认 16:9；9:16 由脚本 aspect 读取或显式 --aspect）
node scripts/theme-check.mjs --script examples/portrait.json --out out/portrait/stills
node scripts/theme-check.mjs --script examples/theme-stress.json --out out/portrait/stress
node scripts/theme-check.mjs --script examples/portrait.json --themes pixel_grid_mint --out out/portrait/stills-mint

# 成片（四主题）
node scripts/render.mjs --script examples/portrait.json --theme pixel_grid_orange --out out/portrait/showcase-pixel_grid_orange.mp4
node scripts/render.mjs --script examples/portrait.json --theme dark_keynote   --out out/portrait/showcase-dark_keynote.mp4
node scripts/render.mjs --script examples/portrait.json --theme whiteboard     --out out/portrait/showcase-whiteboard.mp4
node scripts/render.mjs --script examples/portrait.json --theme ascii_crt       --out out/portrait/showcase-ascii_crt.mp4

# 校验
npx tsc --noEmit
npm test
```

`theme-check.mjs` 不传 `--aspect` 时：脚本顶层有 `aspect` 用脚本值，否则回退 16:9；默认输出目录仍是 `out/themes/stills`，v2 行为兼容。
