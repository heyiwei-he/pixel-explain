# 第三方说明（THIRD-PARTY NOTICES）

本项目代码以 MIT License 发布（见 [LICENSE](LICENSE)）。以下列出第三方组件、字体与风格参考，便于溯源与合规使用。

## 1. 运行时依赖（npm，各自遵循其原许可）

| 依赖 | 许可 | 用途 |
| --- | --- | --- |
| `remotion` / `@remotion/cli` / `@remotion/bundler` / `@remotion/renderer` 4.0.553 | Remotion License（个人与 ≤3 人团队免费，商业团队需购买授权） | 场景渲染、打包与自带 FFmpeg/ffprobe |
| `react` / `react-dom` 18.3.1 | MIT | 场景组件 |
| `typescript`、`@types/react`、`@types/react-dom`（dev） | Apache-2.0 / MIT | 类型检查 |

系统侧工具：`edge-tts`（在线 TTS，调用微软 Edge 语音服务，遵循其自身许可）、Chrome/Edge（渲染浏览器）。

## 2. 随项目分发的字体（均为 SIL Open Font License 1.1，许可文件位于 `public/fonts/`）

| 字体 | 用途 | 许可文件 |
| --- | --- | --- |
| Press Start 2P | 像素风英文/数字点阵 | `public/fonts/PressStart2P-OFL.txt` |
| Fusion Pixel 12px zh_hans（缝合像素字体） | 像素风中文点阵；ASCII/CRT 主题的中文回退 | `public/fonts/FusionPixel-OFL.txt` |
| Inter（可变字重） | 暗色科技发布（dark-keynote）正文/字幕 | `public/fonts/Inter-OFL.txt` |
| Inter Tight（可变字重） | 暗色科技发布大标题 | `public/fonts/InterTight-OFL.txt` |
| JetBrains Mono（可变字重） | 暗色科技发布等宽标签 | `public/fonts/JetBrainsMono-OFL.txt` |
| VT323 | ASCII/CRT 终端拉丁字符 | `public/fonts/VT323-OFL.txt` |
| Architects Daughter | 白板讲解手写英文字体（中文回退到系统楷体/黑体） | `public/fonts/ArchitectsDaughter-OFL.txt` |

新增字体来自 `github.com/google/fonts` 仓库（`ofl/` 目录），只分发 OFL 许可的字体文件与许可文本，未分发任何未确认授权的商用字体或样片。

## 3. 风格参考与素材来源

- **v1 默认主题「像素方格纸」**：本项目原创。
- **三套新主题包（dark-keynote / whiteboard / ascii-crt）**：风格约束参考开源仓库 [`lemomo-ai/lemo-opuscar`](https://github.com/lemomo-ai/lemo-opuscar) 的 `styles/<name>/STYLE.md`（暗色科技发布 / 白板讲解 / ASCII·CRT 终端）。该仓库未声明标准开源许可（GitHub 标记为 NOASSERTION），因此本项目**只借鉴其风格约束（配色、材质、构图、动作语言等设计原则）**，所有 React 组件、皮肤、ASCII 字符画、动效与测试脚本均为本项目原创代码，未拷贝其任何代码、视频、图片或字体文件。详见 [docs/style-tests/REPORT.md](docs/style-tests/REPORT.md)。
- **风格索引**：风格分类思路参考 [`awesome-code-video`](https://github.com/imjszhang/awesome-code-video)（清单 CC0）。任务书提到的「8-bit Orbit」等模板（Apache-2.0）及其预览视频、点名字体**未被采用或分发**，本项目与其无代码/素材复用关系。
- **二期预留主题**（swiss-motion / caption-news / blueprint / paper-popup / ink-wash）：仅在 `config/theme-packs.json` 登记接口占位，尚无实现、无第三方素材。

## 4. 合成语音

成片配音由 `edge-tts` 调用微软 Edge 在线语音合成服务生成，仅用于用户导出视频的旁白；语音输出不随源码分发（`public/generated/audio` 已忽略）。
