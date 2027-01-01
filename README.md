# pixel-explain · 知识讲解视频模板工具（v2.0.0 · 多主题 + 网页工作台）

> 当前版本：**v2.0.0**（2027-01-01 · 第一版整体网页布局 + 新增三套风格主题包与 `summary` 总结页）· [更新日志 CHANGELOG.md](CHANGELOG.md) · [MIT License](LICENSE)（字体为 OFL，随附许可文件）· [第三方说明 THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

输入一份紧凑的结构化脚本 JSON，套用主题包底板（默认「像素方格纸」，另可一键切换「暗色科技发布 / 白板讲解 / ASCII·CRT 终端」），生成四种槽位化场景（标题页 / 对比卡 / 比喻界面 / 总结页），逐句 TTS 配音并按真实音频时长驱动画面帧数与句级字幕，最终由 Remotion + FFmpeg 合成可直接投 B 站的 `1920×1080 @ 30fps · H.264/AAC` MP4。v2 内置**本地网页工作台**（`npm run web`）：在浏览器里改脚本、切主题、看 16:9 静帧预览、一键导出。

> 第一次用？先看面向新手的 [使用指南.md](使用指南.md)（大白话、照着抄命令就能出片）；本 README 是完整技术说明与验收记录。

- **一套脚本 · 四套主题包**：同一份脚本只改 `theme`（或命令行 `--theme`）即可在 `pixel_grid_orange` / `pixel_grid_mint`（像素方格纸，默认）、`dark_keynote`（暗色科技发布）、`whiteboard`（白板讲解）、`ascii_crt`（ASCII / CRT 终端）之间切换，配色、字体、背景、吉祥物、字幕条样式随主题变。
- **四种场景页**：`section_title` 标题页、`compare_cards` 对比卡、`metaphor_ui` 比喻界面、`summary` 总结页（v2 新增）。
- **网页工作台（v2 第一版）**：三栏布局（脚本 / 16:9 预览舞台 / 主题包与导出），页面配色随当前主题包切换；第一版先定下整体布局，**9:16 竖屏在后续版本加入**（界面中已占位并禁用）。
- **纯画面模板**：没有真人主播画中框，主内容区居中铺满横向安全区。
- **低 Token 脚本**：AI 只需产出 JSON 文案，不写动画代码、不逐帧描述、不估算时间轴。
- **先横后竖**：当前仅导出 16:9；所有尺寸从 `config/aspects.json` 读取，`9:16` 已写好预留预设（默认关闭，含 summary 预留段）。
- **局部重渲染**：`--scene s2` 只重跑目标场景的配音与渲染，其余场景直接复用缓存片段后快速拼接。
- **主题接口**：`config/theme-packs.json` 登记 4 套已实现主题包 + 5 套二期预留候选（swiss-motion / caption-news / blueprint / paper-popup / ink-wash，仅占位，写入脚本会被校验器拦下）。

## 效果预览

| `section_title` · 章节标题页 | `metaphor_ui` · 左比喻 + 右界面 |
| --- | --- |
| ![章节标题页](docs/screenshots/01_section_title.png) | ![比喻界面](docs/screenshots/02_metaphor_ui.png) |

| `compare_cards` · 双栏对比卡 | 换肤 `pixel_grid_mint` · 薄荷方格纸 |
| --- | --- |
| ![双栏对比卡](docs/screenshots/03_compare_cards.png) | ![薄荷主题](docs/screenshots/04_theme_mint.png) |

| 暗色科技发布 `dark_keynote` · 对比卡 | 白板讲解 `whiteboard` · 比喻界面 |
| --- | --- |
| ![暗色科技发布](docs/screenshots/05_theme_dark_keynote.png) | ![白板讲解](docs/screenshots/06_theme_whiteboard.png) |

| ASCII / CRT 终端 `ascii_crt` · 对比卡 | v2 新增 `summary` 总结页（像素默认主题） |
| --- | --- |
| ![ASCII CRT 终端](docs/screenshots/07_theme_ascii_crt.png) | ![总结页](docs/screenshots/08_summary_pixel.png) |

> 说明：05~08 四张取自风格线静帧测试（为验证字幕换行，静帧中的字幕条使用了一句较长的测试台词），对应主题的成片与更多静帧见 `out/themes/showcase-*.mp4`、`out/themes/stills/`。

**网页工作台（v2 第一版）**：

| 像素方格纸主题 · 工作台 | 暗色科技发布主题 · 工作台（界面整体换肤） |
| --- | --- |
| ![网页工作台·像素](docs/screenshots/web-studio-pixel.png) | ![网页工作台·暗色科技发布](docs/screenshots/web-studio-dark-keynote.png) |

| 白板讲解主题 · 工作台 | ASCII / CRT 终端主题 · 工作台 |
| --- | --- |
| ![网页工作台·白板](docs/screenshots/web-studio-whiteboard.png) | ![网页工作台·ASCII CRT](docs/screenshots/web-studio-ascii-crt.png) |

成片文件：`out/example.mp4`（7 个场景 · 67.83 秒 · 4,276,558 字节 ≈ 4.1 MB）、`out/minimal.mp4`（任务书 3 场景原样 · 16.53 秒）、`out/minimal-mint.mp4`（薄荷主题换肤验证 · 16.53 秒）；v2 四主题同脚本验收成片 `out/themes/showcase-{pixel_grid_orange,dark_keynote,whiteboard,ascii_crt}.mp4`（同一份 `examples/showcase.json`，四者均为 **37.33 秒** · 约 2.2~3.3 MB）。以上均为 `h264 / yuv420p / 1920×1080@30fps + aac 48kHz 双声道`。

---

## 1. 环境依赖

| 依赖 | 说明 |
| --- | --- |
| **Node.js ≥ 18**（实测 v22.23.2） | 运行渲染管线、Remotion 打包与帧渲染 |
| **Python ≥ 3.9**（实测 3.13） + `edge-tts` | 逐句 TTS 与音轨拼接。安装：`python -m pip install edge-tts`（或 `pip install edge-tts`）；`PYTHON` 环境变量可覆盖解释器路径 |
| **Chrome 或 Edge** | 自动探测系统 Chrome/Edge 作为 Remotion 渲染浏览器（可用 `CHROME_PATH` 指定）；都没有时 Remotion 会自动下载 Headless Shell |
| **FFmpeg / ffprobe** | **无需单独安装**。直接使用 `@remotion/compositor-<平台>` 包内自带的 ffmpeg/ffprobe（含 libx264、aac、concat demuxer、wav muxer） |
| **Pillow** | 仅重新生成像素素材（`python scripts/gen_assets.py`）时需要：`python -m pip install pillow` |
| **字体** | 已随项目放在 `public/fonts/`（均为 OFL 许可并附许可文件，运行时从本地加载）：v1 的 Press Start 2P（英数点阵）、Fusion Pixel 12px zh_hans（中文点阵）；v2 新增 Inter / Inter Tight / JetBrains Mono（暗色科技发布）、VT323（ASCII/CRT 终端）、Architects Daughter（白板手写英文，中文回退系统楷体/雅黑），详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) |

> 首次运行 `npm install` 需联网下载 `@remotion/compositor-*` 等包；TTS 需要联网访问微软 Edge 在线语音服务。项目在 **Windows 11 + Node 22.23.2 + Python 3.13 + Chrome** 实测通过，代码对 macOS/Linux 的 FFmpeg 与 Chrome 路径也做了映射，但未在这两个平台实测。

## 2. 快速开始（网页工作台 / 一条命令出片）

```powershell
cd pixel-explain
npm install                                # 首次安装依赖
python -m pip install edge-tts             # 首次安装 TTS

# ① 网页工作台（v2 第一版）：浏览器里改脚本、切主题、看 16:9 静帧预览、导出 MP4
npm run web                                # 打开 http://127.0.0.1:4173 （仅监听本机回环地址）

# ② 命令行一条命令出片（默认像素主题）
node scripts/render.mjs --script examples/example.json

# ③ 同一脚本一键切换主题（四套主题包验收脚本，约 37 秒）
node scripts/render.mjs --script examples/showcase.json --theme dark_keynote --out out/themes/showcase-dark_keynote.mp4
node scripts/render.mjs --script examples/showcase.json --theme whiteboard   --out out/themes/showcase-whiteboard.mp4
node scripts/render.mjs --script examples/showcase.json --theme ascii_crt    --out out/themes/showcase-ascii_crt.mp4
```

输出 `out/example.mp4`。首次全量渲染约 4 分钟（PNG 无损帧实测约 245.6s；逐句音频缓存于 `build/cache/tts/`，场景片段缓存于 `build/example/clips/`，再次运行或局部重渲染会大幅加快。

其它常用命令：

```powershell
# 任务书原始 3 场景示例 → out/minimal.mp4
node scripts/render.mjs --script examples/minimal.json

# 局部重渲染：只重跑 s2 的配音与画面，再与其余缓存片段拼接
node scripts/render.mjs --script examples/example.json --scene s2

# 一次重跑多个场景
node scripts/render.mjs --script examples/example.json --scene s1,s5

# 换肤 + 自定义输出路径
node scripts/render.mjs --script examples/minimal.json --theme pixel_grid_mint --out out/minimal-mint.mp4

# 其它 npm 脚本
npm run web               # 启动本地网页工作台（node scripts/web.mjs → http://127.0.0.1:4173）
npm run render            # 等价于渲染 examples/example.json
npm run render:scene      # 等价于渲染 examples/example.json --scene s2
npm run spec              # 打印脚本规范（= node scripts/script-cli.mjs spec）
npm run validate -- examples/example.json   # 校验脚本是否符合规范
npm run typecheck         # npx tsc --noEmit
npm test                  # CLI 自动化测试（17 项，纯本地、约 3 秒）
npm run test:themes       # 主题风格线静帧自检（四主题 × 四场景，不跑 TTS）
npm run release:check     # 发行前自检（元数据/文件/配置/文档/成片规格）
npm run pack:release      # 生成 release/pixel-explain-v2.0.0.zip 发行压缩包
npm run verify            # 发布门禁：typecheck + test + release:check + pack:release 一键跑全
python scripts/gen_assets.py   # 重新生成全部像素素材与预览图 build/assets_preview.png
npm run studio            # Remotion Studio 预览（仅画面，无音轨）
```

### 命令行参数

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `--script <path>` | 必填 | 脚本 JSON 路径 |
| `--scene s2[,s3]` | 全量 | 只重渲染指定场景（强制重渲染目标；非目标复用缓存片段） |
| `--out <path>` | `out/<脚本名>.mp4` | 成片输出路径 |
| `--theme <name>` | 脚本内 `theme` 或 `pixel_grid_orange` | 覆盖主题：`pixel_grid_orange` / `pixel_grid_mint` / `dark_keynote` / `whiteboard` / `ascii_crt`（见 `config/themes.json` 与 `config/theme-packs.json`） |
| `--voice <name>` | 脚本内 `voice` 或 `zh-CN-YunxiNeural` | edge-tts 音色，如 `zh-CN-XiaoxiaoNeural`、`zh-CN-YunjianNeural` |
| `--rate <±N%>` | 脚本内 `rate` 或 `+0%` | 语速，如 `+10%`、`-5%` |
| `--force` | 关 | 忽略片段缓存，强制重渲染所有场景（TTS 仍按句复用缓存） |
| `--crf <n>` | `16` | H.264 质量（越小越清晰、体积越大） |
| `--concurrency <n>` | 自动 | Remotion 渲染并发数 |
| `--help` | — | 打印用法 |

环境变量：`PYTHON`（Python 解释器）、`CHROME_PATH`（渲染浏览器）、`DEBUG=1`（报错时打印完整堆栈）。

渲染结束会打印每个场景的类型/帧数/时长/句数、是否本次重渲染、警告（截断/缺素材等），并用 ffprobe 校验分辨率、编码、帧数、音视频时长。

### 脚本规范 CLI（`pixel-script` · `scripts/script-cli.mjs`）

把「脚本格式规范」收进一个只依赖 Node 内置模块的命令行工具（无需 `npm install` 即可运行；`package.json` 已登记 `bin`，可选执行 `npm link` 后全局使用 `pixel-script` 命令）。规范数据实时读自 `config/themes.json`、`config/aspects.json`、`config/limits.json`、`assets/manifest.json`，与渲染端同源，新增素材/主题后自动生效。

| 命令 | 作用 |
| --- | --- |
| `node scripts/script-cli.mjs spec` | 打印完整脚本规范（字段表、字数上限、素材清单、主题、完整示例） |
| `node scripts/script-cli.mjs spec --prompt` | 输出一段「脚本生成提示词」（角色 + 硬规则 + 工作流 + 规范全文 + 自检清单），整段导入给 AI 即可按规范写脚本 |
| `node scripts/script-cli.mjs spec --json` | 机器可读规范摘要：默认值、可用画幅、字幕参数、主题、素材、字数上限、命令 |
| `node scripts/script-cli.mjs new <file> [--force]` | 生成一份规范脚本骨架（自带校验通过），已有文件需 `--force` 才覆盖 |
| `node scripts/script-cli.mjs validate <file\|-> [--json] [--lenient]` | 严格校验脚本：通过退出码 0、失败 1（用法错误 2）；`-` 从标准输入读。`--json` 输出 `ok/errors/warnings/scenes/stats/meta`；`--lenient` 把渲染端会自动兜底的项（超长文本、多余卡片/选项/标签、非法 tint、缺失素材）降级为提示 |
| `node scripts/script-cli.mjs list [assets\|themes]` | 列出可用素材（id/尺寸/标签/说明）或主题（色块/默认吉祥物） |

**校验内容**：JSON 语法、顶层/场景/卡片/左右对象的未知字段（防拼写错误）、必填字段与类型、`id` 合法性与唯一性、`type` 四选一（含 `summary`）、`aspect` 必须是可用画幅（写 `9:16` 直接报错）、`theme`/`voice`/`rate` 格式（二期预留主题 `swiss-motion` 等会明确提示「二期预留候选，尚未实现」）、每个文字槽位的字数上限（按字符数计，与 `limits.json` 一致）、`compare_cards` 恰好 2 张卡、`summary` 的 `points` 2~4 条且每条 ≤22 字、`options` ≤4 且每项 ≤6 字、`footer_tags` ≤2 且每项 ≤12 字、`tint` 合法、所有素材名存在于 `manifest.json`、`narration` 非空并按 `softChars` 模拟切句检查字幕宽度。错误信息给出 JSON 路径、当前值与修改建议；告警项包括台词超过 400 字、台词含换行、字幕偏宽等。

**让 AI「先导入 CLI，再描述需求」的标准流程**：

1. 让 AI 运行 `node scripts/script-cli.mjs spec --prompt` 导入规范（无法运行命令时，把该命令输出粘贴给 AI 即可）。
2. 用户描述需求；AI 写脚本文件（默认 `examples/generated.json` 或用户指定路径），运行 `validate <file>`，按错误逐条修正直到输出 `✓ 规范校验通过`，再执行 `node scripts/render.mjs --script <file> --out out/<name>.mp4`。
3. 也可由人先 `new` 一份骨架手填，再用 `validate` 把关；`validate --json` 便于外部程序/AI 以 `ok` 与 `errors[].path/message/hint` 驱动自动修复循环。

## 3. 脚本协议（JSON）

> 规范的权威可执行版本是 `node scripts/script-cli.mjs spec`（或 `spec --json`）；本章与 `examples/schema.json` 为其文字/静态描述，二者保持一致，均由同一批配置生成。

最小示例（完整示例见 `examples/example.json`、`examples/minimal.json`，机器可读 Schema 见 `examples/schema.json`）：

```json
{
  "aspect": "16:9",
  "theme": "pixel_grid_orange",
  "voice": "zh-CN-YunxiNeural",
  "rate": "+0%",
  "scenes": [
    {
      "id": "s1",
      "type": "section_title",
      "section": "01 / SECTION",
      "title": "AI 怎么替你点面?",
      "subtitle": "MCP / 工具清单",
      "mascot": "cat_laptop",
      "narration": "AI 到底怎么替你完成点面这样的任务呢？它靠的不是魔法，而是一张写好的工具清单。"
    }
  ]
}
```

顶层字段：`aspect`（默认 `16:9`）、`theme`（默认 `pixel_grid_orange`，可选 `pixel_grid_mint` / `dark_keynote` / `whiteboard` / `ascii_crt`）、`voice`、`rate`、`scenes[]`（非空）。每个场景必须有唯一 `id` 与 `narration`（每个场景都需要配音台词；`narration` 超过 400 字会提示拆场景）。`section` 省略时自动填 `01 / SCENE` 这类占位。v2 多主题验收脚本见 `examples/showcase.json`（4 场景覆盖四种类型），满字数压测脚本见 `examples/theme-stress.json`。

### 四种场景类型与槽位

| 类型 | 字段（括号内为 `config/limits.json` 中上限） |
| --- | --- |
| `section_title` 章节标题页 | `section`(34)、`title`(24)、`subtitle`(26)、`mascot`(40，默认取主题 `mascot.default`) |
| `compare_cards` 双栏对比卡 | `section`(34)、`cards`（必须恰好 2 张）：`title`(16)、`sub`(24)、`icon`(40，卡片头条小图标)、`illustration`(40，可选，卡片中部大插画，省略则用 `icon`)、`tint`（`mint/amber/orange/sky/pink`）、`caption_title`(12)、`caption_desc`(38) |
| `metaphor_ui` 左比喻 + 右界面 | `section`(34)、`left.label`(12)、`left.scene_asset`(40)、`right.header_left`(14)、`right.header_right`(14)、`right.item_asset`(40，列表项图标)、`right.item_title`(12)、`right.options[]`（每项 6 字、最多 4 个）、`right.cta`(10)、`right.footer_tags[]`（每项 12 字、最多 2 个） |
| `summary` 总结页（v2 新增） | `section`(34)、`title`(20)、`points[]`（**2~4 条**，每条 22 字）、`closing`(24，底部强调色收尾金句，可省)、`mascot`(40，默认取主题 `mascot.default`) |

**槽位约束（代码层硬约束，确定性截断）**：超出上限的文本按码点截断到 `上限-1` 字并追加 `…`，同时输出黄色 `[warn]` 提示，不会撑爆版面；`compare_cards` 多于 2 张卡只取前 2 张并告警；`options`/`footer_tags` 超量丢弃多余项并告警；非法 `tint` 回退到默认色并告警。参数化排版还会按可用宽度自动降字号/换行（`src/utils/text.ts`）。

**旁白与字幕切分规则**：`narration` 先按 `。！？；…` 等句末标点切句；超过 `softChars`（16:9 为 28 字）的长句再按逗号/顿号/冒号切小句并贪心打包，每个单元单独调一次 TTS、对应一条字幕。字幕显示时去掉末尾逗号、句号、分号等停顿标点（问号/叹号保留）。短旁白（不足 3.6 秒）场景会自动保持到最短 3.6 秒。

## 4. 自定义指南

### 4.1 换配色 / 新增主题

全部颜色、字体族、默认吉祥物都集中在 `config/themes.json`，按主题名分组：

- `colors`：`bg` 方格纸底色、`gridMinor/gridMajor` 细/粗网格线、`ink/inkSoft/inkMute` 描边与文字墨色、`paper/paperWarm` 卡片纸色、`sceneStage` 比喻舞台底色、`accent/accentDark/accentSoft` 橙色强调、`mint/amber/sky/pink` 及 `*Soft/*Dark` 色块、`captionBg/captionText/captionBorder/captionShadow` 底部字幕条、`shadow` 硬投影色。
- `tints`：`mint/amber/orange/sky/pink` 五组卡片色块，每组 `base/soft/deep`；脚本里 `cards[].tint` 引用这些键。
- `fonts`：`latin`（英数标题栈）、`cjk`（中文栈）、`fallback`。
- `mascot`：`default`（`section_title` 默认吉祥物）、`avatar`（顶栏小头像，所有场景通用）。
- `brand`：顶栏左侧品牌文字。

复制 `pixel_grid_orange` 改颜色即可新增一套换肤；脚本里写 `"theme": "新名字"` 或命令行 `--theme 新名字`。修改已有主题的配色后请加 `--force`（或改主题名）规避片段缓存，见 6.2。

**v2 主题包体系**：主题分两层——`config/theme-packs.json` 是「主题包注册表（主题接口）」，`config/themes.json` 是每套主题的色板与字体参数。每个主题条目用 `pack` 字段指向所属主题包（缺省 `pixel`），`src/` 按 `pack` 分发皮肤（背景、顶栏、字幕条、吉祥物、场景外观）：

| 主题包 id | 状态 | 主题名 | 风格一句话 |
| --- | --- | --- | --- |
| `pixel` | ready（默认） | `pixel_grid_orange`、`pixel_grid_mint` | 米色/薄荷方格纸 + 硬描边硬投影 + 像素猫 + 橙色强调（v1 原创） |
| `dark-keynote` | ready | `dark_keynote` | 近黑冷色舞台 + 48px 发丝网格 + 玻璃拟态表面 + 单一 lime 强调色 + 胶囊 toast 字幕 |
| `whiteboard` | ready | `whiteboard` | 暖白光泽白板 + 马克笔手写（黑/蓝/橙三色）+ 逐字写出 + 米白字幕标签 |
| `ascii-crt` | ready | `ascii_crt` | 琥珀单色磷光屏 + 字符网格/字符框 + 扫描线辉光闪烁 + `[LOG] >` 逐字字幕 |
| `swiss-motion` / `caption-news` / `blueprint` / `paper-popup` / `ink-wash` | planned | — | 二期候选：仅登记接口与元数据，未实现；脚本里写这些名字会被校验器拦下并提示「二期预留候选」 |

三套新主题按 `lemo-opuscar` 的 STYLE.md 约束原创实现（只取设计约束，不拷贝代码/素材/字体/样片），逐条约束→实现→证据→偏差见 [docs/style-tests/REPORT.md](docs/style-tests/REPORT.md)。新增一个主题包时：在 `theme-packs.json` 登记 `status:"ready"`、在 `themes.json` 加同名条目并写 `pack`，再在 `src/` 里补对应皮肤即可。

### 4.2 换吉祥物 / 像素素材

素材池在 `assets/`：

```
assets/
├─ manifest.json        # icon_id → 文件 / 原始像素尺寸 / 眨眼帧 / 备注
└─ sprites/*.png        # 透明底 PNG，1x 原始像素，渲染端按整数倍最近邻放大
```

`manifest.json` 中每个条目：

```json
"cat_laptop": {
  "file": "sprites/cat_laptop.png",
  "w": 48, "h": 48,
  "blink": "sprites/cat_laptop_blink.png",
  "tags": ["mascot"], "note": "抱着笔记本的像素猫"
}
```

现有素材：`cat_laptop`/`cat_wave`（48×48 吉祥物，含眨眼帧）、`cat_avatar`（24×24 顶栏头像，含眨眼帧）、`pine_tree`/`ledger_book`/`ramen_bowl`/`toolbox`/`terminal_window`/`cloud_plug`（40×40 图标）、`ramen_shop_cat`（88×64 拉面店场景）、`_placeholder`（40×40 缺素材占位图）。

- **替换**：保持 `icon_id` 与 `manifest.json` 的 `w/h` 一致，直接覆盖同名 PNG；或新增 `icon_id` 并在脚本中引用。建议 1x 低分辨率像素画、透明底、统一炭黑硬描边，渲染端只做整数倍最近邻缩放（`image-rendering: pixelated`），不会产生模糊。
- **自动同步**：每次渲染会把 `assets/` 同步到 `public/assets/` 供 Remotion 静态服务使用，无需手动复制。
- **用代码重画**：`scripts/gen_assets.py` 用 Pillow 纯代码生成全部素材，同时输出 `build/assets_preview.png` 预览图；改脚本里的像素函数后运行 `python scripts/gen_assets.py`。
- **眨眼动画**：`manifest.json` 里带 `blink` 的素材会按阶梯节拍低频切换眨眼帧（`src/utils/anim.ts` 的 `isBlink`）。
- **缺素材兜底**：脚本引用了 `manifest.json` 里不存在的 `icon_id` 时不会中断，改用 `_placeholder.png` 并在终端与最终「提示」清单里列出缺失的素材 id 与引用位置。
- **换吉祥物**：替换 `theme.mascot.default` / `theme.mascot.avatar`，或在 `section_title` 的 `mascot` 槽位直接指定 `icon_id`。

### 4.3 换字体

1. 将 `.ttf/.otf` 放到 `public/fonts/`。
2. 在 `src/fonts.ts` 的 `FONTS` 数组与 `FONT_FAMILY` 映射中登记文件名与 CSS 字体名（加载时用 `@font-face` + `delayRender`/`continueRender`，确保字体就绪后才出帧）。
3. 在 `config/themes.json` 的 `fonts.latin` / `fonts.cjk` / `fonts.fallback` 中引用该字体名。
4. 运行 `node scripts/render.mjs --script examples/example.json --force` 全量重渲染（字体文件未纳入片段缓存哈希）。

中文标题/正文字体走 `cjk` 栈，英数标题走 `latin` 栈；中文点阵字体 Fusion Pixel 建议整倍字号使用（16:9 中正文 48px、副标题 36px、按钮 30px），保持硬边。项目字体许可：Press Start 2P（`public/fonts/PressStart2P-OFL.txt`）、Fusion Pixel（`public/fonts/FusionPixel-OFL.txt`）。

## 5. 网页工作台（v2 第一版 · 整体网页布局）

```powershell
npm run web          # = node scripts/web.mjs → http://127.0.0.1:4173 （只监听 127.0.0.1，可 PORT=5000 覆盖端口）
```

零新增依赖：`scripts/web.mjs` 只用 Node 内置 `http` 模块 + 项目已有的 `@remotion/bundler`、`@remotion/renderer` 做静帧预览；前端是 `web/` 下的原生 HTML/CSS/JS（无构建步骤）。**第一版先定下整体网页布局：16:9 横屏优先；9:16 竖屏在顶栏占位为禁用态（「竖屏 · 后续版本」），脚本写 9:16 仍会被渲染端/校验端明确拒绝。**

### 5.1 页面布局（三栏 + 顶栏）

| 区域 | 内容 |
| --- | --- |
| 顶栏 | 品牌（像素猫标识 + `PIXEL NOTES STUDIO` + 版本）、画幅切换段控件（`16:9 横屏 · 当前版本` 激活 / `9:16 竖屏 · 后续版本` 禁用）、本地服务状态灯与地址 |
| 左栏 · 脚本 | 三个页签：**JSON**（带行号编辑器 + 格式化 + 校验 + 实时校验结果：通过/错误/告警逐条带 JSON 路径）、**示例**（`showcase.json` 四主题验收示例 / `example.json` 完整示例 / `minimal.json` 最小示例 / 风格测试与压测脚本）、**AI 提示词**（输入主题 → 生成 `spec --prompt` 整段提示词 → 一键复制） |
| 中栏 · 预览舞台 | 顶部场景页签（标题页 / 对比卡 / 比喻界面 / 总结页，按脚本自动生成）+ 规格 pill（1920×1080 · 30fps · 16:9）；中间 16:9 舞台实时显示**当前主题 + 当前场景的 Remotion 静帧**（按估算时间轴取稳定帧，不调 TTS、秒级返回；同一构图首次需打包约 10 秒）；下方场景信息条：场景类型/标题、旁白全文、字幕切句 chips |
| 右栏 · 主题包与导出 | 四张可切换主题卡片（三色色板 + 中英文名 + 一句话风格 + 适用场景，当前主题高亮），下方折叠「二期预留主题接口（5）」只读列表；导出表单（配音 5 个音色、语速 5 档、输出文件名）→ **导出 MP4** → 进度条 + 六阶段状态 + 实时渲染日志 + 成片 `<video>` 预览与下载按钮；底部可展开「已有成片」列表 |

**界面本身会跟随所选主题包整体换肤**：`body[data-pack]` 切换设计变量——像素包是米色方格纸 + 硬投影 + 橙强调；暗色科技发布包是近黑底 + 发丝网格 + lime 强调 + 圆角玻璃卡片；白板包是暖白 + 马克笔橙；ASCII/CRT 包是琥珀单色 + 等宽字 + 扫描线叠层。四张工作台截图见上方效果预览。

### 5.2 本地接口（`scripts/web.mjs`）

| 接口 | 说明 |
| --- | --- |
| `GET /api/meta` | 主题包注册表、已实现主题色板、画幅开关、示例列表、音色/语速、场景类型、限制、服务信息（全部实时读自 `config/`，改配置无需重启） |
| `GET /api/example?file=showcase.json` | 读取 `examples/` 下示例原文 |
| `POST /api/validate` | 调用 `script-cli.mjs validate - --json`，返回 `ok/errors/warnings/scenes/stats/meta` |
| `POST /api/spec` | 调用 `script-cli.mjs spec --prompt`，可带 `topic` 与 `theme` 前缀 |
| `POST /api/preview` | 入参 `{script, theme, sceneId}` → 返回 `image/png` 静帧（`X-Preview-Meta` 头含取帧、估算时长、切句时间）；按 `src/` 源码与主题配置修改时间做缓存键，样式一改旧预览自动失效 |
| `POST /api/export` | 入参 `{script, theme, voice, rate, name}` → 写入 `build/web/scripts/<name>--<theme>.json` 并入队，内部 `spawn node scripts/render.mjs …`，返回任务信息；任务串行执行，同一 `<name>--<theme>` 复用片段缓存 |
| `GET /api/jobs/:id` | 任务状态（`queued/running/done/error`）、阶段、进度、日志尾部、成片地址 |
| `GET /api/outputs` | 列出 `out/` 下已有成片（含 `out/themes/`） |
| `GET /media/out/<file>`、`/fonts/*`、`/web/*` | 成片（`?download=1` 触发下载）、本地字体、前端静态文件（路径穿越已做白名单校验） |

**静帧预览原理**（`scripts/lib/preview-core.mjs`）：不调 TTS，用与渲染端同规则的切句函数把旁白切成句，再按字数估算每句时长（最后一句延到场景尾部），取 78% 处帧渲染 `PixelScene` 合成；因此预览含真实排版、真实字幕条皮肤与大部分入场动画，但不含音轨、时长为估算值——成片仍由真实音频采样驱动（见 6.1）。

**深链参数**：`http://127.0.0.1:4173/?theme=dark_keynote&example=showcase.json&scene=s2&name=api-intro` 可直达指定主题/示例/场景/输出名（README 四张工作台截图即由无头 Chrome 按深链截取）。

### 5.3 第一版边界（按任务书「网页制作先行、竖屏后续加入」）

- 画幅：只开放 16:9；顶栏 9:16 为禁用占位，`aspects.json` 已有 9:16 预留段（含 `summary` 布局），开启后需要针对竖屏版式做联调（下一版）。
- 导出走本机已安装的 Node/Python/edge-tts/Chrome，不提供云端渲染；导出期间页面轮询任务状态并防止误关页面。
- 网页端只展示 4 套已实现主题包；二期 5 套只在注册表与界面中占位，不可选、不可导出。
- 前端未引入打包器与框架；`scripts/web.mjs` 与 `web/` 由 `release-check` 纳入交付文件检查。

## 6. 实现说明

### 6.1 渲染管线（`scripts/render.mjs` 六步）

1. **解析/校验脚本**：读取 JSON、解析 `theme/aspect/voice/rate`，检查 `aspect.enabled`（关闭的预留预设直接报错退出）。
2. **规范化槽位 + 解析素材**：按 `limits.json` 截断并收集警告；同步 `assets → public/assets`，解析每个 `icon_id`，缺失用占位图并输出清单。
3. **旁白切句与真实时长 TTS**（`scripts/tts.py`）：逐句调用 edge-tts 生成 MP3（按文本+音色+语速哈希缓存到 `build/cache/tts/`），用 ffmpeg 解码为 WAV 后读真实 PCM 采样数；场景自然时长 = `lead 0.25s + 各句真实时长 + 句间 gap 0.16s + tail 0.55s`；帧数 = `max(ceil(自然时长 × fps), round(minSeconds × fps))`；WAV 精确补齐/裁剪到 `帧数/fps` 秒；句级时间戳由真实采样位置换算。**全程不按字数估算时长。**
4. **Remotion 逐场景渲染**：esbuild 打包一次，按场景用 `selectComposition → renderMedia` 输出无声 H.264 片段（`crf 16`、`yuv420p`、`imageFormat: 'png'` 无损帧、1920×1080@30fps）。场景 `durationInFrames` 通过 `calculateMetadata` 从 props 读取。
5. **FFmpeg 合成**：`concat -c copy` 拼接各片段视频流（不二次编码）；`scripts/mux_audio.py` 按相同顺序拼接场景 WAV；最后封装为 `-c:v copy -c:a aac -b:a 192k -movflags +faststart`。
6. **校验与汇报**：ffprobe 检查编码、像素格式、分辨率、帧数、音视频时长并打印场景明细。

### 6.2 缓存与局部重渲染

- 每个场景的缓存键是**内容哈希**，包含：场景规范化后的数据、引用的素材条目（含 `w/h/文件`）、主题名、画幅、音色、语速、停顿参数、字幕 `softChars` 与 `PIPELINE_VERSION`。
- 片段存放在 `build/<脚本名>/clips/<id>-<hash前10位>.mp4`，时间轴在 `build/<脚本名>/timeline.json`。
- 全量运行：只有缓存里不存在对应哈希的片段才会重新渲染。
- `--scene s2`：强制重渲染 `s2`（即使哈希未变），其余场景若存在同哈希片段则直接复用并在汇总中标注 `[缓存复用]`；如果某非目标场景内容已变化、但本次没有重渲染它，会给出 `[warn]` 提醒内容不一致，此时请把它加入 `--scene` 或跑全量。
- **注意**：缓存键不含 TS 组件代码与字体文件内容。修改场景样式代码或替换字体文件后，请加 `--force` 全量重渲染，或递增 `scripts/render.mjs` 里的 `PIPELINE_VERSION`。
- 修改某句台词后：只需 `--scene <该场景id>`，该场景会被判为新内容 → 仅重跑这一场的配音与渲染（同场景未改动的句子仍命中句级 TTS 缓存），其余场景复用缓存，最后重新拼接成片。也可以直接跑全量命令，未变场景同样自动复用。

### 6.3 视觉与动效规范落地

- **固定底板**：`GridBackground` 画米色纸底 + 30px 细网格 + 150px 粗网格，再叠一层细噪点纸纹；所有卡片/条幅为 8px 墨色硬描边 + 向 45° 偏移的纯色硬投影（无模糊阴影），圆角取 4 的倍数保持像素感。
- **固定顶栏**：左侧橙色小方块 + 像素猫头像 + `PIXEL NOTES`；右侧橙底黑描边章节标签（`section` 文本）。
- **固定底栏**：居中深色圆角字幕条（墨色描边 + 硬投影），橙色小方块引导，米白点阵字；单行优先、超宽自动换行且最多 2 行；按句级时间戳切换，两句之间保持上一句到下一句开始前一刻。
- **主内容区**：全部坐标/尺寸取自 `config/aspects.json`，横向居中对称，无人像画中框。
- **动效**：`src/utils/anim.ts` 全部用离散阶梯函数（`Math.floor(frame / step)`）与整数像素偏移——标题逐字按拍显现（未显现字符用占位符保持居中）、橙色高亮字上跳；吉祥物低频上下浮动 + 随机感阶梯眨眼；卡片/列表/按钮按拍依次弹入（整数帧缩放，无平滑缓动）。
- **标题投影策略**：含中文的标题不加逐字投影（避免橙色投影与细笔画中文混成杂色），改为纯墨色 + 橙色高亮字；纯拉丁标题保留对齐 8px 网格的橙色硬投影。
- **字幕同步实现**：字幕切换直接由 `timeline.json` 中 TTS 真实采样换算的 `start/end` 秒决定当前帧显示哪一句（`CaptionBar`），与 WAV 混音使用同一组时间戳；画面帧数由音频时长向上取整，WAV 精确补齐到 `帧数/fps`，保证音视频等长。

### 6.4 换肤与 9:16 预留

- 主题：`ThemeContext` 向所有组件注入 `colors/tints/fonts/mascot`，组件内不写死颜色；`--theme` 或脚本 `theme` 一键切换。`pixel_grid_mint` 已验证可正常出片。
- 画幅：`config/aspects.json` 中 `16:9` 与 `9:16` 两套配置均包含 `width/height/fps/minSceneSeconds`、顶栏、字幕条、三种场景每个槽位的坐标/尺寸/字号与方向；组件通过 `useAspect()` 读取。`9:16` 当前 `enabled: false`，脚本指定它时管线会在开工前报错说明；v1 不导出竖屏成片，开启后仍需对竖屏版式做联调（任务书列为 v2 范围）。

## 7. 目录结构

```
pixel-explain/
├─ README.md
├─ 使用指南.md             # 大白话新手使用指南（含「让 AI 先导入 CLI 再写脚本」流程）
├─ CHANGELOG.md            # 更新日志（当前 [2.0.0] - 2027-01-01；含 [1.0.0]）
├─ LICENSE                 # MIT（字体 OFL 许可见 public/fonts/*-OFL.txt）
├─ THIRD_PARTY_NOTICES.md  # 第三方依赖、OFL 字体清单与风格参考来源说明
├─ package.json / package-lock.json / tsconfig.json / .gitignore
├─ config/
│  ├─ themes.json          # 主题：颜色 / 色块 / 字体栈 / 吉祥物 / pack（5 套已实现）
│  ├─ theme-packs.json     # 主题包注册表（主题接口）：4 ready + 5 planned
│  ├─ aspects.json         # 16:9 全套布局尺寸（含 summary）+ 9:16 预留配置
│  └─ limits.json          # 各文本槽位上限（含 summary）
├─ examples/
│  ├─ example.json         # 7 场景约 1 分钟完整示例（v1 主交付脚本）
│  ├─ showcase.json        # v2 四主题验收脚本：4 场景覆盖 标题/对比/比喻/总结（约 37 秒）
│  ├─ theme-stress.json    # 满字数压测脚本（各字段取上限）
│  ├─ minimal.json         # 任务书 3 场景原始示例
│  └─ schema.json          # JSON Schema（v2：4 种场景 + 5 套主题）
├─ assets/
│  ├─ manifest.json        # 素材池清单：icon_id → PNG/尺寸/眨眼帧
│  └─ sprites/*.png        # 15 张透明底像素素材（含占位图）
├─ public/
│  ├─ fonts/               # v1：Press Start 2P、Fusion Pixel；v2：Inter / Inter Tight / JetBrains Mono / VT323 / Architects Daughter + 各自 OFL 许可
│  ├─ assets/              # 渲染时从 assets/ 自动同步
│  └─ generated/audio/     # 逐场景混音 WAV（构建产物）
├─ web/                    # 网页工作台前端（v2 第一版）：index.html / styles.css / app.js / favicon.svg
├─ scripts/
│  ├─ script-cli.mjs       # 脚本规范 CLI（pixel-script）：spec / new / validate / list
│  ├─ render.mjs           # 一键渲染管线 CLI
│  ├─ web.mjs              # 本地网页工作台服务（静态页 + /api/*：meta/validate/spec/preview/export/jobs/outputs）
│  ├─ lib/preview-core.mjs # 网页静帧预览用：脚本规范化 / 估算时间轴 / 素材解析（与渲染端同规则）
│  ├─ theme-check.mjs      # 主题风格线静帧自检（不跑 TTS，四主题 × 四场景，可生成压测脚本）
│  ├─ tts.py               # 逐句 edge-tts + 真实时长/帧数/字幕时间戳
│  ├─ mux_audio.py         # 按场景顺序拼接 WAV
│  ├─ gen_assets.py        # 纯代码像素素材生成器
│  ├─ test-cli.mjs         # CLI 自动化测试（npm test，17 项）
│  ├─ release-check.mjs    # 发行前自检（npm run release:check）
│  └─ pack-release.py      # 发行压缩包构建（npm run pack:release）
├─ src/
│  ├─ index.ts / Root.tsx  # Remotion 入口，Composition id = PixelScene
│  ├─ PixelSceneComposition.tsx  # 场景壳：按 theme.pack 分发像素原场景 / ThemedScene，含字幕条与 CRT 叠层
│  ├─ pixelContext.ts / fonts.ts / types.ts / previewProps.ts
│  ├─ components/          # GridBackground TopBar CaptionBar（均按 pack 分发皮肤）Sprite PixelPlus
│  ├─ scenes/              # 像素：SectionTitleScene CompareCardsScene MetaphorUiScene SummaryScene
│  │                       # 新三套主题：ThemedScenes.tsx（DOM 皮肤 + CRT 字符皮肤，四种场景统一实现）
│  ├─ skin/                # motion.ts 确定性缓动 / gridText.ts 等宽字符网格 / NativeArt.tsx 主题原生吉祥物与线性图标
│  └─ utils/               # text.ts 排版纯函数 / anim.ts 阶梯动效
├─ docs/
│  ├─ screenshots/         # README 预览截图：01~04（v1）、05~08（三套新主题 + summary）、web-studio-*（工作台四主题）
│  └─ style-tests/         # 风格线测试报告 REPORT.md + ffprobe.txt
├─ out/                    # 成片：example.mp4 / minimal.mp4 / minimal-mint.mp4
│  └─ themes/              # 四主题验收成片 showcase-*.mp4、静帧 stills/、压测 stress/、同步抽帧 sync/、render-all.log
├─ release/                # 发行压缩包（pixel-explain-v2.0.0.zip，可重新生成）
└─ build/                  # 缓存与中间产物（可删）：tts/ clips/ timeline.json web/ 等
```

## 8. 验收对照（任务书 v1.0 + v2 追加）

| 验收项 | 结果与实测证据 |
| --- | --- |
| ① 一条命令用示例 JSON 渲染约 1 分钟 1080p MP4 | `node scripts/render.mjs --script examples/example.json` → `out/example.mp4`：**67.83s**，1920×1080，30fps，H.264 (yuv420p) + AAC 48kHz 双声道。7 场景：s1 9.50s / s2 8.33s / s3 9.40s / s4 9.90s / s5 9.13s / s6 11.30s / s7 10.27s |
| ② 三场景风格一致、无人像画中框、居中对称、无溢出重叠 | 7 个场景（3 种类型 × 不同文案/素材）逐帧抽检：顶栏/底板/字幕条统一，左右卡片对称，所有槽位均落在安全区内；长文本走自动降字号/换行与硬截断。见 `docs/screenshots/` |
| ③ 中英混排清晰无缺字回退、像素边缘锐利 | 本地打包 Press Start 2P + Fusion Pixel 12px zh_hans；用 fontTools 对示例与主题内全部 265 个不重复字符做覆盖检查：Fusion Pixel 缺失 0、Press Start 2P ASCII 缺失 0。Remotion 以 `imageFormat: 'png'` 无损出帧，H.264 CRF16 编码，抽帧边缘锐利无锯齿模糊 |
| ④ 配音与字幕逐句同步、无明显错位漂移 | 时长全部来自 edge-tts 解码 PCM 真实采样数；成片视频 2035 帧 = 67.8333s，音频 AAC 48kHz 67.833s，逐场景 WAV 采样精确对齐。实测 s1 字幕在 4.346s 由第 1 句切到第 2 句（4.28s 帧仍为句 1、4.40s 帧已是句 2），此时语音能量为静音段后起音，无可见错位。混音峰值 17929（约 -5.2 dBFS），削波采样 0 |
| ⑤ 修改单句台词后只重跑对应场景即可更新成片 | `--scene` 仅渲染目标并复用其余片段：minimal `--scene s1` 27.5s（复用 2 段）；example `--scene s7` 45.4s、`--scene s1,s5` 74.0s。汇总中标明各场景 `[本次重渲染]` / `[缓存复用]` |
| ⑥ 换肤 | `--theme pixel_grid_mint` 渲染 `examples/minimal.json` → `out/minimal-mint.mp4`：16.53s、1.10MB、yuv420p；底板变淡绿方格纸、卡片与字幕条同步换色，橙色强调保留 |
| ⑦ 缺素材兜底 | 引用不存在的 `icon_id` 时用 `_placeholder.png` 占位并在终端与汇总输出缺失清单，渲染不中断。实测：`ghost_icon` 渲染为米色 `?` 虚线占位框，同时输出缺素材、标题超长截断、非法 `tint` 回退 3 条告警并正常出片 |
| ⑧ 9:16 预留 | `config/aspects.json` 已含完整 `9:16` 预设（`enabled:false`）；指定 9:16 的脚本会在渲染前收到明确错误提示，v1 不导出竖屏 |

**任务书 v2 追加（2027-01-01）验收对照**：

| 验收项 | 结果与实测证据 |
| --- | --- |
| ⑨ 三套新主题模板 + 像素默认主题，同一套场景页（标题 / 对比 / 比喻 / 总结）主题包切换 | `config/theme-packs.json` 4 ready + 5 planned；`config/themes.json` 新增 `dark_keynote` / `whiteboard` / `ascii_crt`；`summary` 场景在四套皮肤下全部实现。逐条 STYLE.md 约束 → 实现 → 证据 → 偏差见 [docs/style-tests/REPORT.md](docs/style-tests/REPORT.md) |
| ⑩ 同一脚本一键切换四套主题均可导出 MP4，版式不溢出、字幕同步 | `examples/showcase.json` 分别以 `pixel_grid_orange / dark_keynote / whiteboard / ascii_crt` 导出 `out/themes/showcase-*.mp4`，四者均为 **37.333s**、1920×1080 h264/yuv420p 30fps + aac 48kHz 双声道（`docs/style-tests/ffprobe.txt`）；20 张常规静帧 + 20 张满字数压测静帧逐张目检无溢出/裁切/盖字幕；字幕由真实 TTS 句时间戳驱动，抽帧核对 ASCII 逐字节奏与暗色 toast 入场与句时间对齐（`out/themes/sync/`） |
| ⑪ 网页第一版：先定整体网页布局，竖屏后续加入（网页制作与风格测试两条线并行） | `npm run web` 启动 `scripts/web.mjs` + `web/` 三栏工作台（脚本 / 16:9 预览舞台 / 主题包与导出），页面随主题包整体换肤；顶栏 `16:9 横屏 · 当前版本` 激活、`9:16 竖屏 · 后续版本` 禁用占位；四张工作台截图 `docs/screenshots/web-studio-*.png`；第 5 节为布局与接口说明 |
| ⑫ 先在本地测试，跑通后上传 GitHub 公开 | 本地依次通过：`npm run typecheck`、`npm test`（17 项）、`npm run release:check`、`npm run verify`（含 pack:release）、四主题导出、网页 API 预览与导出冒烟；随后初始化 git 并推送到公开 GitHub 仓库（地址见仓库 About / 最终交付说明） |
| ⑬ 二期候选风格只留接口 | `config/theme-packs.json` 中 `swiss-motion / caption-news / blueprint / paper-popup / ink-wash` 为 `status:"planned"`；`script-cli validate` 对写入这些主题名的脚本报「二期预留候选，尚未实现」，`npm test` 有专项用例；网页端只读展示在「二期预留主题接口」折叠区 |

### 渲染耗时参考（Windows 11 / Node 22.23.2 / Chrome / 1920×1080）

| 任务 | 耗时 |
| --- | --- |
| `examples/example.json` 全量首次（7 场景 67.8s，PNG 无损帧） | **245.6s**（约 4.1 分钟；单场景 29.3~38.2s） |
| `examples/minimal.json` 全量（3 场景 16.5s，PNG 无损帧） | **72.2s**（单场景 20.4~21.6s） |
| `examples/example.json --scene s7` | 45.4s |
| `examples/minimal.json --theme pixel_grid_mint` 全量换肤 | 73.6s |

最终成片采用 Remotion PNG 无损帧渲染（单场景比 JPEG 帧慢约 1.6 倍，换取标准 `yuv420p` 像素格式、更干净的像素边缘与更小体积）；片段缓存命中后重跑仅剩拼接与封装，数秒完成。

## 9. 已知限制与说明

- **TTS 依赖在线服务**：`edge-tts` 调用微软 Edge 在线朗读接口，需要联网，可能受网络波动或限流影响；每句独立缓存，个别句失败重跑即可。默认音色 `zh-CN-YunxiNeural`，可通过脚本 `voice/rate` 或命令行切换。
- **首次运行需联网装依赖**：`npm install` 下载 Remotion 及其平台 compositor（内含 ffmpeg/ffprobe）；本机有 Chrome/Edge 时无需再下载浏览器。
- **缓存不含代码/字体哈希**：改 TS 样式代码、替换字体文件或直接改 `themes.json` 里同名主题的配色后，请加 `--force` 或递增 `PIPELINE_VERSION`；只改脚本文案、主题名、音色、语速会自动使对应场景缓存失效。
- **仅支持 16:9 导出**：v1 按任务书不实现 9:16 成片；9:16 配置为接口预留，开启后需要针对竖屏版式做视觉联调。
- **每场景一条连续画面**：一个场景对应一段连续画面 + 连续音轨，字幕按句切换；台词较多时请拆成多个场景。建议每场 1~3 句、总长约 8~12 秒。
- **字幕条容量**：单行最多约 30 个全角字符、最多 2 行；超长旁白会在切句阶段按标点拆成多个配音/字幕单元，不需要手动加换行。
- **Remotion Studio 仅用于看画面**：合成中不含 `<Audio>`，音轨由 FFmpeg 单独合成并封装；`npm run studio` 预览没有声音，最终效果以成片为准。Studio 未纳入自动化验证。
- **平台实测范围**：仅在 Windows 11 实测；macOS/Linux 的 FFmpeg 定位与 Chrome 探测路径已在代码中映射，未实机验证。
- **局部重渲染粒度**：`--scene a,b` 多场景仍逐个顺序渲染，耗时接近分别渲染之和；非目标场景若检测到脚本内容已变化会告警但不会自动代渲染，需要显式列入 `--scene` 或跑全量。
- **Windows 文件复制**：Node 22.23.2 在 Windows 下递归 `fs.cpSync` 会崩溃，管线改用逐文件手写复制，属已规避的环境坑。
- **v2 主题线已知偏差（如实记录，详见风格测试报告第六节）**：
  - 白板主题的中文手写体依赖系统楷体/雅黑回退（未随包分发 LXGW 等中文手写 OFL 字体，避免体积与授权负担）；拉丁手写体为随包 OFL 字体 Architects Daughter。所谓「逐笔写出」是逐字显现 + 微抖动，不是真实汉字笔画路径。
  - ASCII/CRT 主题实现了扫描线、暗角、闪烁、辉光、反显与字符框，但没有几何桶形畸变与圆角玻壳遮罩，也没有跨帧余辉；中文按 2 列宽估算，极端中英混排右侧可能裁 1~2px（满字数压测未触发）。
  - 像素主题在满字数压测的极端文案（26 字副标题）下会确定性缩字，药丸右缘与右下猫耳有轻微装饰性叠压（猫在上层，与 v1 同性质），常规字数观感与 v1 一致。
  - 像素批量渲染曾遇到一次本地浏览器瞬时无响应（同帧静帧正常，单场景重跑成功），属本机环境抖动，管线已做分场景重试空间（`--scene`）。
- **网页工作台定位**：v2 第一版只做本机工作台与 16:9 静帧预览 + 导出，不含云端渲染、账号与项目保存；预览不调 TTS，字幕切句与时长是按字数的估算（成片仍为真实语音时间戳）；静帧预览首次请求需打包 Remotion 约 8~12 秒，之后同一服务进程内单帧约 2.5 秒。9:16 竖屏版式在下一版本加入。
- **Remotion 许可提示**：`remotion` 对公司团队商用需按其许可购买授权（个人与 ≤3 人团队免费）；本项目仅按原许可引用其 npm 包，详见 `THIRD_PARTY_NOTICES.md`。

## 10. 测试与发行校验

### 10.1 自动化测试（`npm test`）

`scripts/test-cli.mjs` 使用 Node 内置测试运行器（无需额外依赖），不联网、不渲染视频，约 3 秒跑完，共 17 项：

- 版本输出与 `package.json` 一致；`--help` 列出全部命令与 AI 导入流程；
- `examples/example.json`（7 场 15 句）、`examples/minimal.json`（3 场 3 句）与 v2 `examples/showcase.json`（4 场覆盖四种场景类型）严格校验通过；
- `summary` 场景专项：合法写法通过；缺 `points`、超过 4 条、单条超 22 字、`closing` 超 24 字均被准确拦截；
- 二期预留主题专项：`swiss-motion`（含下划线别名）、`caption-news`、`blueprint`、`paper-popup`、`ink-wash` 写入脚本时均报「二期预留候选，尚未实现」；
- `spec --json` 数据结构（5 套主题、4 个场景类型、4 ready + 5 planned 主题包、summary 限制）、`spec` 全章节（含 summary 与二期预留说明）、`spec --prompt` 提示词要点；
- `list assets` / `list themes` 含关键条目、三套新主题与二期预留列表、眨眼标记；
- `new` 生成骨架自检通过、默认不覆盖已有文件、`--force` 覆盖；
- 含 15+ 处问题的坏脚本被逐条拦下（顶层/画幅/主题/语速/超长/类型/重复 id/卡片数/缺素材/非法 tint/未知字段/选项与标签超量/空台词）；
- `--lenient` 只把渲染端可兜底的项（超长文本、缺失素材、多余卡片/选项/标签、非法 tint）降级为提示，硬错误仍失败；
- JSON 语法错误、stdin 输入、缺失文件与用法错误的退出码约定（0 通过 / 1 校验失败 / 2 用法错误）。

### 10.2 主题风格线自检（`npm run test:themes`）

`scripts/theme-check.mjs` 不跑 TTS、直接按合成句时间戳渲染四套主题 × 四个场景的静帧（默认 `examples/showcase.json` → `out/themes/stills/<theme>_<sceneId>.png`；`--script examples/theme-stress.json --out out/themes/stress` 出满字数压测静帧；`--gen-stress` 重新生成压测脚本）。风格线的完整结论、逐条约束对照与成片 ffprobe 证据见 [docs/style-tests/REPORT.md](docs/style-tests/REPORT.md)。

### 10.3 发行前自检（`npm run release:check`）

`scripts/release-check.mjs` 只读检查，对应发行清单：

| 分组 | 检查内容 |
| --- | --- |
| 元数据 | 版本号 x.y.z、`license=MIT`、`engines.node`、`bin.pixel-script`、12 个 npm scripts（含 `web` / `test:themes`）、CLI `--version` 与 `spec --json` 版本一致、`LICENSE` 与 `CHANGELOG.md` 含当前版本（`[2.0.0]`） |
| 交付文件 | v2 关键交付文件（文档、配置、素材清单、字体与 OFL、示例与 Schema、脚本与网页工作台 `web/*`、12 张预览与界面截图、`docs/style-tests/` 报告、7 个成片 `out/*.mp4` 与 `out/themes/showcase-*.mp4`）齐全且非空；截图 >50KB |
| 配置一致 | 16:9 启用（1920×1080@30fps）、9:16 预留关闭、16:9/9:16 均含 `summary` 布局段、`limits.summary` 已定义、`theme-packs.json` 4 ready + 5 planned 与 `themes.json` 五个主题一一对应（每个主题 `pack` 指向 ready 包、基础色键齐全、色块/吉祥物/头像存在）、manifest 所有 PNG/眨眼帧存在、lockfile 与 `package.json` 同步 |
| 示例脚本 | `example.json` / `minimal.json` / `showcase.json` / `theme-stress.json` 经规范 CLI 严格校验通过；二期预留主题 `swiss-motion` 被校验器明确拦下；`schema.json` 可解析 |
| 文档健康 | `README.md` / `使用指南.md` / `CHANGELOG.md` / `THIRD_PARTY_NOTICES.md` 内所有相对链接与图片可解析；README 标注版本并提供指南/日志/工作台/主题包/测试报告入口；指南包含 `spec --prompt`、`validate`、`npm run web`、`summary` |
| 成片规格 | 用 Remotion 自带 ffprobe 校验 7 个成片：H.264 / yuv420p / 1920×1080@30fps / AAC 48kHz 双声道 / 音画时长差 ≤0.05s / 时长区间（example 60~75s，minimal 与 minimal-mint 15~18s，四主题 `out/themes/showcase-*.mp4` 30~45s） |

### 10.4 一键发布门禁（`npm run verify`）

```powershell
npm run verify
# = npm run typecheck && npm test && npm run release:check && npm run pack:release
```

全部通过（`tsc --noEmit` 0 错误 + 17 项测试通过 + 发行自检全部通过 + 重新生成发行压缩包）即达到可发行状态。`scripts/release-check.mjs` 需要先 `npm install`（用于定位 Remotion 自带的 ffprobe）；在未安装依赖的环境里会明确标注「成片规格探测已跳过」而不是伪装通过。

### 10.5 发行压缩包

运行 `python scripts/pack-release.py`（或 `npm run pack:release`）会生成 `release/pixel-explain-v2.0.0.zip`：包含源码、配置、素材、字体与 OFL 许可、示例、文档、截图、成片（`out/*.mp4` 与 `out/themes/showcase-*.mp4`）与脚本；**不包含** `node_modules/`、`build/`、`release/`、`public/generated/`、`public/assets/` 等可由 `npm install` / 首次渲染再生的内容（`assets/` 与 `docs/` 等原件均在包内）。拿到压缩包的人解压后按 README 第 2 节三步即可重新出片；脚本规范 CLI 不依赖 `node_modules`，解压即可直接 `validate` / `spec`。
