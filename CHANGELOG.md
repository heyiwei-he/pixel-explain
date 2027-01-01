# 更新日志（CHANGELOG）

本项目遵循语义化版本；当前为 v2.0.0（多风格主题包 + 网页工作台第一版）。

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
