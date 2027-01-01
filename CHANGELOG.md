# 更新日志（CHANGELOG）

本项目遵循语义化版本；当前为 v2.1.0（内容驱动网页页签 + 9:16 竖屏开放 + 开源 TTS 调研 + 网页音色试听与取消导出）。

## [2.1.0] - 2027-01-01

在 v2.0.0（多主题 + 网页工作台第一版 + 16:9）基础上：网页预览页签改为「内容驱动」；正式开放 9:16 竖屏（四主题 × 四版式）；追加开源 TTS 语音合成调研（只出报告与试听样音，不改现有配音管线）。

### 新增（Added）

- **9:16 竖屏正式开放（1080×1920@30fps）**
  - `config/aspects.json` 的 `9:16.enabled` 改为 `true`，并按实测重调安全区（bottom 300）/网格/顶栏/字幕条（`softChars=16`、`maxLines=2`）/四版式数值：`compare_cards` 上下堆叠、`metaphor_ui` 左右面板上下排布、`summary` 面板与吉祥物上下排布。
  - 像素皮肤（`SectionTitleScene` / `SummaryScene` 标题宽度扣标题条、`GridBackground` 竖屏 ghost 坐标、`TopBar` 分隔线按宽度、`CaptionBar` 容量按真实可用宽计算并补 `min-width:0`）与三套新主题皮肤（`ThemedScenes.tsx` 六个 flex 容器按 `aspects.direction` 分支，不再写死 `row`）全部适配竖屏；16:9 行为保持等价。
  - `scripts/render.mjs` 未开放画幅守卫改为通用文案；`PIPELINE_VERSION` 5→6。`scripts/theme-check.mjs` 新增 `--aspect`（默认仍 16:9）。
  - 新增 `examples/portrait.json`（同 showcase 四场景，`aspect:"9:16"`）；`examples/theme-stress.json` 切到 9:16 作竖屏压测。
  - 验收产物：`out/portrait/showcase-{pixel_grid_orange,dark_keynote,whiteboard,ascii_crt}.mp4`（四者均 41.80s / 1254 帧 / 1080×1920 h264 yuv420p 30fps + aac 48k 2ch）、`out/portrait/stills|stills-mint|stress|sync|video-frames`、`docs/screenshots/09~12_portrait_*.png`、`docs/style-tests/PORTRAIT-REPORT.md`、`docs/style-tests/ffprobe-portrait.txt`。
- **网页预览导航「内容驱动」改造**
  - 新增 `config/scene-types.json` 版式注册表（type / 中文名 / 小图标 / 说明 / 页签标题规则），作为 CLI、`spec --prompt` 与网页 `/api/meta` 的版式元数据唯一来源；网页端删除硬编码 `TYPE_LABEL`，未知版式走通用兜底（`known:false`、label=type、`◇`）。
  - 新增 `scripts/lib/scene-registry.mjs`：`resolveNavTitle` / `decorateScenes`；`/api/validate` 返回 `navTitle`（来源：`nav_title` → 各版式内容标题如 `title`、`A vs B`、`left.label` → 旁白首句截断 → type 名）、`navTitleSource`、`typeMeta`、`index/total`。
  - 场景页签严格随当前脚本 `scenes` 动态生成：数量 = `scenes.length`、顺序 = 脚本顺序，可重复/可缺省，不凑四页；场景多时横向滚动；计数显示「共 N 个场景（来自当前脚本）」；JSON 语法错或校验失败时页签区显示「脚本暂不可解析」并停用，不显示默认页签。
  - 脚本协议新增可选 `nav_title`（≤16 字，超长报错，`limits.nav_title=16`、`examples/schema.json` 同步）；AI 规范与 `spec --prompt` 改为「按内容选版式、宁缺毋滥、可重复可缺省、不必四类齐全」；默认示例改为内容驱动的 `examples/quickstart.json`（5 场景、无 summary），`showcase.json` 标注为风格验收用。
  - 新增 `scripts/test-scene-nav.mjs`（11 项）；`npm test` 改为同时运行 `test-cli.mjs` 与 `test-scene-nav.mjs`。
- **网页工作台 9:16 画幅切换**
  - 顶栏 `16:9 横屏` / `9:16 竖屏` 均启用（按 `/api/meta` 动态启用）；切换后舞台竖框、静帧预览、规格 pill（`1080×1920 · 30fps · 9:16`）、字幕切句、导出说明与深链 `?aspect=9:16` 全部联动。
  - `/api/validate`、`/api/preview`、`/api/spec`、`/api/export` 支持 `aspect`（校验/预览为运行时覆盖不改用户脚本）；9:16 导出文件名与脚本名加 `--9x16` 后缀，与 16:9 隔离。
  - 重截横屏工作台截图 `docs/screenshots/web-studio-*.png`，新增竖屏工作台截图 `docs/screenshots/web-studio-portrait-{pixel,dark-keynote}.png`。
- **开源 TTS 语音合成调研（只调研，不改语音库/配音管线）**
  - 新增 `docs/voice-research/REPORT.md` 与 `docs/voice-research/samples/` 同一段中文短句的试听样音（含 edge-tts 云希基线对照）；许可证、中文效果、本地部署难度、接入现有 edge-tts 链路的成本与推荐排序见报告。等试听确认后再决定是否接入。
- **网页音色试听（预生成样音，不实时调用 TTS）**
  - 右栏导出表单配音下拉旁新增 `#btnVoicePreview` 试听按钮与小字说明「试听为预生成样音（固定语速 +0%，不实时调用 TTS）」；状态机为 **▶ 试听 → 加载中… → ⏹ 停止 → ↻ 重播**，加载/播放失败进入「↻ 重试」并在 `aria-live` 状态区给出可读提示。
  - 切换音色立即停止上一条并把音源切到新音色，但不自动播放（页面加载也不播放）；按钮支持键盘操作，`aria-label` 随音色与状态更新，并带 `aria-pressed`、`aria-busy`、`aria-live="polite"` 状态区；四套皮肤（pixel / dark_keynote / whiteboard / ascii_crt）均用主题变量适配，窄屏不溢出。
  - 5 个音色（`zh-CN-YunxiNeural` / `zh-CN-XiaoxiaoNeural` / `zh-CN-YunjianNeural` / `zh-CN-XiaoyiNeural` / `zh-CN-YunyangNeural`）各有一条同文案、固定 `+0%` 的 edge-tts MP3，位于 `public/voice-previews/<voiceId>.mp3`（约 7.9~8.6 秒、47~52 KB），目录不在 `.gitignore` 中，随仓库与发行包分发。
  - `scripts/web.mjs` 新增 `/voice-previews/<file>` 静态路由（路径穿越防护、`audio/mpeg`、`Accept-Ranges`/Range 206）；`GET /api/meta` 的每个 voice 增加 `preview`、`previewText`、`previewRate`、`previewNote` 字段，前端不硬编码音色到样音的映射。
  - 新增 `scripts/test-voice-preview.mjs`（8 项：HTML 控件/无障碍、JS 状态机与不自动播放、样音存在与 MP3 头、临时端口实测 meta/GET/Range/穿越、发行清单同步）并加入 `npm test`；`release-check.mjs` 与 `pack-release.py` 的必需文件同步加入 5 条样音、新测试与两张试听截图，并新增「已移除的 `docs/voice-research/samples/03_piper-zh_CN-huayan-medium.wav` 不得再出现」检查。
  - 新增试听界面截图 `docs/screenshots/web-studio-voice-preview-pixel.png`、`web-studio-voice-preview-dark-keynote.png`；README 第 5 章、使用指南一点五同步说明。
- **网页取消导出（真正终止渲染并清理半成品）**
  - 右栏导出按钮下方新增 `#btnCancelExport`（初始隐藏/`disabled`，仅任务进行中显示）：点击后先显示「正在取消…」，调用新接口 `POST /api/jobs/:id/cancel`，成功后按钮区恢复为「重新导出」，任务阶段显示 **已取消**、进度条变灰停在中断处、日志末尾记录取消、结果区提示「已取消导出，进度停在中断处，本次临时产物已清理；可继续编辑或重新导出」；原生 `<button>` 支持键盘与 `:focus-visible`，四套皮肤（pixel / dark_keynote / whiteboard / ascii_crt）均有高对比 danger 配色；取消请求期间旧轮询结果由 `jobId` 竞态守卫丢弃。
  - 后端 `scripts/web.mjs`：任务 `status/phase` 新增 `cancelled` 与 `cancelledAt`；运行中取消先置 `cancelled` 再终止渲染子进程树（Windows `taskkill /PID <pid> /T /F` 覆盖 `render.mjs` → TTS Python / FFmpeg / Remotion 浏览器，POSIX 杀独立进程组），排队中取消直接出队；取消后释放串行槽位并自动接手下一任务；迟到 close 守卫保证不会回写「导出完成 / 导出失败」；取消幂等，已结束/已取消任务返回 200 + `alreadyFinished:true`，未知任务 404。
  - 渲染输出改为只写任务专属暂存路径 `build/web/jobs/<jobId>/out.mp4`，成功且未被取消才落盘到 `out/<name>--<theme>.mp4`；取消时清理暂存目录、临时脚本、`build/<scriptKey>/` 拼接中间文件，以及按开始前快照对比出的本次新增/改写片段、TTS 缓存与场景音轨，旧缓存和 `out/` 既有成片一律不动。
  - 新增 `scripts/test-export-cancel.mjs`（8 项，含挂起渲染夹具 `scripts/test-fixtures/cancel-render-fixture.mjs`，通过 `PIXEL_WEB_RENDER_ENTRY` 仅测试替换渲染入口）并加入 `npm test`；`release-check.mjs` 新增取消功能交付检查（按钮/接口/进程树/暂存清理）与文档检查，`release-check` 与 `pack-release.py` 必需文件加入新测试与夹具；README 第 5 章、使用指南一点五与第七章、目录树同步说明。
- **文档与发行校验**
  - `README.md`、`使用指南.md` 更新至 v2.1；`scripts/release-check.mjs` 增加版式注册表、内容驱动页签、双画幅、竖屏静帧/成片/报告与文档关键词检查（成片规格检查扩为 7 个 16:9 + 4 个 9:16）；`scripts/pack-release.py` 发行清单同步至 `release/pixel-explain-v2.1.0.zip`。

### 已知偏差 / 边界（Known limitations）

- 竖屏 `softChars=16` 使同一份 `portrait.json` 分句更细、成片 41.80s（横屏 37.33s）；s3「点单窗口」被既有分句逻辑拆出单字「口」（四主题一致、非本轮引入）。
- 竖屏压测文案到最小字号、ASCII 极端混排 ±1~2 字符估算误差（外层 `overflow:hidden` 兜底，实测无可见裁切）；短文案下竖向留白偏多（可读优先取舍）；`pixel_grid_mint` 竖屏只补 4 张静帧，未单独出 MP4。
- 网页工作台仍只内置 4 种版式与 4 套主题包；新增版式需同时在 `config/scene-types.json` 与 `src/` 登记实现。
- 开源 TTS 调研仅为建议与样音，现有配音仍为 edge-tts 在线服务，本轮未接入任何本地 TTS 引擎。
- 网页音色试听播放的是统一短句的预生成样音（固定 `+0%`），不随当前脚本旁白变化、不实时合成；若 `public/voice-previews/` 文件缺失或本地静态服务异常，试听会进入失败/重试态，但不影响脚本校验与 MP4 导出。
- 网页取消导出只结束通过本工作台发起的导出任务；直接关闭本地服务进程（终端 Ctrl+C / 杀 `web.mjs`）不保证回收正在渲染的子进程，需通过页面或 `POST /api/jobs/:id/cancel`。取消只清理本次任务的暂存产物与按快照识别的新增缓存，旧缓存与 `out/` 既有成片保留；任务已完成时取消为无操作（返回已完成状态），不会删除已落盘成片。

## [2.0.0] - 2027-01-01

在 v1.0.0 像素风工具基础上，按当日追加任务书加入「多风格主题包」与「网页工作台第一版整体布局」；画幅仍只开放 16:9，9:16 竖屏按要求留到后续版本。

### 新增（Added）

- **三套新风格主题包**（与原有像素风并列，共 5 个主题键 / 4 套风格包）
  - `dark_keynote` 暗色科技发布：近黑舞台 + 淡网格 + 玻璃质感面板 + 单一荧光绿（lime）强调；字体 Inter / Inter Tight / JetBrains Mono（OFL）。
  - `whiteboard` 白板讲解：暖白光泽白板底 + 马克笔手写标题（Architects Daughter，OFL；中文回退系统楷体/雅黑）+ 黑/蓝/橙三色；卡片、对比、比喻、总结四场景均为白板语言。
  - `ascii_crt` ASCII / CRT 终端：琥珀单色磷光屏、字符框（`┌─┐│└┘`）、扫描线/暗角/闪烁/轻微 bloom、反显条，字幕像终端日志逐字敲出（VT323 / JetBrains Mono，OFL）。
  - 主题包注册表 `config/theme-packs.json`：4 套 `ready`（pixel / dark-keynote / whiteboard / ascii-crt）+ 5 套 `planned` 二期预留接口（swiss-motion / caption-news / blueprint / paper-popup / ink-wash，仅占位、不可选、写入脚本会被校验器拦截）。
  - 主题切换只改 `theme` 一个字：`config/themes.json` 给每个主题补 `pack` 字段，`src/fonts.ts`、`GridBackground`、`TopBar`、`CaptionBar`、`PixelSceneComposition` 按 `pack` 分发；新增 `src/skin/{motion.ts,gridText.ts,NativeArt.tsx}`、`src/scenes/{ThemedScenes.tsx,SummaryScene.tsx}`。合成 id 仍为 `PixelScene`，对外 props 不变。
- **第 4 种版式 `summary` 总结页**
  - 标题（≤20）+ 2~4 条要点（每条 ≤22，逐条弹入）+ 可选收尾金句（≤24）+ 可选吉祥物；像素分支为 `SummaryScene.tsx`，新主题走 `ThemedScenes.tsx`。
  - `config/limits.json` 增 `summary`，`config/aspects.json` 16:9 与 9:16 均预留 `summary` 布局段（9:16 仍 `enabled:false`）；`examples/schema.json` 升到 v2。
- **网页工作台第一版（只定整体布局）**
  - `npm run web` 启动本地服务器（`scripts/web.mjs`，Node 内置 http，仅监听 `127.0.0.1:4173`），打开 `http://127.0.0.1:4173`。
  - 三栏布局：左栏脚本区（JSON 编辑器带行号/格式化/校验/示例/AI 提示词）、中栏 16:9 预览舞台（场景页签 + 当前主题静帧 + 场景信息 + 字幕切句）、右栏主题包选择（四张主题卡 + 二期预留折叠）+ 导出表单/进度/日志/成片视频/已有成片；整页换肤（`body[data-pack]`）。
  - 顶栏画幅切换：16:9 当前版本已开放，9:16 竖屏后续版本置灰占位。
  - API：`/api/meta`、`/api/example`、`/api/validate`、`/api/spec`、`/api/spec-json`、`/api/preview`（@remotion/bundler + renderer `renderStill`，按估算时间轴取 78% 帧，带 `X-Preview-Meta`）、`/api/export`（串行队列，写 `build/web/scripts/<name>--<theme>.json` 后复用 `render.mjs` 管线，真正出片含 TTS/字幕/拼接）、`/api/jobs/:id`、`/api/outputs`、`/api/health`。
  - `scripts/lib/preview-core.mjs`：脚本规范化 / 素材解析 / 估算时间轴 / 字幕切句，与渲染端同规则但不改动 `render.mjs` 原有管线逻辑。
- **渲染管线健壮性**：`scripts/render.mjs` 每个场景渲染失败自动重试最多 3 次（等待 2.5s / 5s），针对本机 Chrome 偶发 `localhost:3000 no response` 的瞬时失败；`PIPELINE_VERSION` 升至 5。
- **验收与测试**
  - `examples/showcase.json`：四场景（标题/对比/比喻/总结）约 37 秒验收脚本，四主题同一脚本同一配音导出。
  - `examples/theme-stress.json` + `scripts/theme-check.mjs`（`npm run test:themes`）：四主题 × 四场景常规定帧 + 满字数压测静帧批量自检。
  - `docs/style-tests/REPORT.md` + `docs/style-tests/ffprobe.txt`：三套新主题逐条风格约束 → 实现文件 → 证据 → 通过/偏差对照表；`out/themes/showcase-*.mp4` 四个成片、`out/themes/stills|stress|sync` 静帧/压测/字幕同步抽帧证据。
  - `scripts/test-cli.mjs` 扩为 17 项：5 个主题、showcase 校验、`summary` 字段校验、二期预留主题拦截。
- **文档与合规**：新增 `THIRD_PARTY_NOTICES.md`（Remotion 许可说明、新增 5 个 OFL 字体及许可文件、风格约束参考来源声明、CC0 说明）；`README.md` 改版至 v2（新增第 5 章网页工作台）；`使用指南.md` 增「v2 新玩法」章节；新增截图 `docs/screenshots/05~08` 与 `web-studio-*.png` 四张工作台界面图。

### 已知偏差 / 边界（Known limitations）

- 白板主题中文未随包分发 LXGW 等手写中文字体（体积/授权），依赖系统楷体/雅黑回退；「逐笔」为逐字显现 + 微抖动，非真实汉字笔画路径。
- `ascii_crt` 有扫描线/暗角/闪烁/bloom/反显/字符框，但无几何桶形畸变、圆角玻壳遮罩与跨帧余辉；中文按 2 列估算，极端中英混排右侧可能裁 1~2px（压测未触发）。
- 像素主题在 26 字极限副标题时自动缩字，药丸右缘与右下猫耳有轻微装饰叠压（v1 同属装饰叠压）。
- 9:16 竖屏：配置/代码已预留，本轮未开放、未导出。
- 网页工作台第一版只做 16:9 静帧预览 + 导出（预览不含声音），9:16 后续版本再加。

## [1.0.0] - 2027-01-01

首个正式发行版本：像素风知识讲解视频模板工具 + 脚本规范 CLI + 完整文档 + 成片示例，整合为可直接发行状态。

### 新增（Added）

- **像素风讲解视频模板工具**
  - 固定底板：米色方格纸底纹 + 深色硬描边 + 像素硬偏移投影 + 橙色强调 + 顶栏猫头像/章节标签 + 底栏深色字幕条。
  - 三种槽位化场景：`section_title`（章节标题页）、`compare_cards`（双栏对比卡）、`metaphor_ui`（左比喻 + 右界面示意）。
  - 阶梯帧率动效：标题逐字显现、吉祥物上下浮动与眨眼、卡片/列表/按钮离散弹入（整数像素对齐，无平滑缓动）。
  - 脚本配置化：`config/themes.json`（主题与色块）、`config/aspects.json`（16:9 布局 + 9:16 预留）、`config/limits.json`（槽位字数上限）。
  - 像素素材池：`assets/manifest.json` + `scripts/gen_assets.py` 纯代码生成 15 张透明底 PNG（含眨眼帧与占位图）；缺素材用占位图继续渲染并输出缺失清单。
  - 配音与字幕同步：`scripts/tts.py` 逐句调用 edge-tts，读取真实 PCM 采样时长驱动场景帧数与句级字幕时间戳；`scripts/mux_audio.py` 按场景拼接音轨。
  - 渲染管线 `scripts/render.mjs`：Remotion 逐场景渲染（PNG 无损帧、H.264 CRF16、yuv420p）→ FFmpeg 无损拼接 → AAC 封装；支持 `--scene` 局部重渲染、`--theme` 换肤、`--voice`/`--rate` 音色语速、`--force`、`--out`、`--crf`、`--concurrency`；内容哈希片段缓存与句子级 TTS 缓存。
- **脚本规范 CLI（`scripts/script-cli.mjs`，命令名 `pixel-script`）**
  - `spec` / `spec --prompt` / `spec --json`：输出完整脚本规范、可直接导入给 AI 的脚本生成提示词、机器可读规范数据；规范数据实时读取项目配置与素材清单。
  - `new <文件>`：生成自带校验通过的脚本骨架，默认不覆盖已有文件（`--force` 可覆盖）。
  - `validate <文件|->`：严格校验 JSON 语法、未知字段、必填项、类型、字数上限、素材名、主题/色块、画幅开关、卡片数量、选项/标签数量、`id` 唯一性、台词切句与字幕宽度；支持 `--json` 机器可读结果与 `--lenient` 宽松模式。
  - `list assets|themes`：列出可用素材与主题。
  - 让 AI 按「先运行 `spec --prompt` 导入规范 → 描述需求 → 写脚本 → `validate` 自检到通过 → 渲染」的流程稳定产出规范脚本。
- **文档体系**
  - `README.md`：环境依赖、一条命令出片、CLI 说明、脚本协议、自定义指南（配色/吉祥物/字体）、实现说明、目录结构、验收对照与已知限制。
  - `使用指南.md`：面向新手的大白话指南（v1.0.0 更新），含版本内容速览、三种版式截图、最常用操作、命令速查表、CLI 导入与校验流程、测试与发行打包说明、获取压缩包后的完整步骤、常见问题与自检清单。
  - `CHANGELOG.md`、`LICENSE`（MIT；字体为 OFL 并随附许可文件）与预览截图 `docs/screenshots/`。
- **示例脚本与成片**
  - `examples/example.json`：7 场景约 68 秒完整示例；`examples/minimal.json`：任务书 3 场景原样示例；`examples/schema.json`：JSON Schema。
  - 成片：`out/example.mp4`（67.83s）、`out/minimal.mp4`（16.53s）、`out/minimal-mint.mp4`（薄荷主题，16.53s），均为 1920×1080@30fps · H.264/yuv420p + AAC 48kHz 双声道。
- **工程质量与发行工具**
  - `npm test`：基于 Node 内置测试运行器的 CLI 自动化测试（14 项，覆盖校验通过/拦截、宽松模式、`--json`、stdin、`new`、退出码）。
  - `npm run release:check`：发行前自检（元数据、交付文件、配置与 lockfile 一致、示例校验、文档链接与截图、成片 ffprobe 规格）。
  - `npm run pack:release`：生成 `release/pixel-explain-v1.0.0.zip` 发行压缩包（排除可再生产物）。
  - `npm run verify`：类型检查 + CLI 测试 + 发行自检 + 发行打包，一键发布门禁。
  - `package.json` 补充 `license`、`engines`、`bin`，并同步 `package-lock.json`（移除已不用的 `ffmpeg-static` / `ffprobe-static` 残留）。

### 设计要点（Changed）

- Remotion 改用 `imageFormat: 'png'` 无损帧出片，成片为更通用的 `yuv420p`，像素边缘更干净、体积更小。
- 标题样式：含 CJK 的标题使用纯墨色 + 橙色高亮字（避免逐字投影在中文细笔画上产生杂色）；纯拉丁标题保留对齐 8px 网格的橙色硬投影。
- 字幕逐句由真实音频时间戳驱动，句间保持上一句字幕直到下一句开始；末句结束后保留尾停顿。
- 9:16 仅保留配置预设（`enabled: false`），指定该画幅时在渲染前给出明确报错，不会误出片。

### 已修复（Fixed）

- Windows 下 Node 22 递归 `fs.cpSync` 崩溃：改为逐文件安全复制。
- Remotion 自带 FFmpeg 不支持 `s16le` 裸流 muxer：TTS 解码改为先写临时 WAV 再读取 PCM。
- CLI 校验器适配 Windows 路径与标准输入，JSON 语法错误给出单行可读提示。

### 验证记录（Verified）

- `examples/example.json`：7 场景（285/250/282/297/274/339/308 帧），总时长 67.833s，2035 帧；视频 H.264 yuv420p 1920×1080@30fps（67.833s），音频 AAC 48kHz 双声道（67.833s），音画等长；全量 PNG 帧首次渲染约 245.6s。
- 字体覆盖：示例与主题全部 265 个不重复字符在 Fusion Pixel 中缺失 0，Press Start 2P 覆盖全部所用 ASCII。
- 局部重渲染：`--scene` 仅重渲染目标场景并复用其余缓存片段；`--theme pixel_grid_mint` 换肤验证通过。
- 缺素材占位、超长文本截断告警、非法 `tint` 回退、9:16 报错守卫均实测通过。
- `npm test` 14 项通过；`npm run verify`（typecheck + test + release:check 60 项 + pack:release）通过，生成 65 个文件、9.14 MB 的 `release/pixel-explain-v1.0.0.zip`。
- 发行包解压到全新临时目录实测：不装依赖直接 `validate examples/example.json` 通过；`npm ci` 干净安装后冷启动渲染 `examples/minimal.json` 80.2 秒出片（16.53 秒 / 1.12 MB），再跑 `release-check` 60 项通过、`npm test` 14 项通过。

### 已知限制

- TTS 依赖 edge-tts 在线服务（需联网）；首次 `npm install` 需联网下载 Remotion 及其平台 compositor。
- v1 仅导出 16:9，9:16 为 v2 预留配置；仅在 Windows 11 + Node 22 + Python 3.13 + Chrome 实测。
- 片段缓存键不含 TS 组件代码与字体文件内容：改样式/字体后请加 `--force` 或递增 `PIPELINE_VERSION`。
- Remotion Studio 仅用于预览画面（无音轨），最终效果以 FFmpeg 封装后的成片为准。
