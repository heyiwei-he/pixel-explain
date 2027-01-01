# 开源 TTS 语音工具调研报告（知识讲解视频配音库选型）

- 调研日期：2027-01-01（本机时间，UTC+8）
- 调研范围：**开源 TTS 语音合成引擎 / 音色库**（按用户后续确认，本轮不做 ASR 语音转文字对比）
- 调研方式：GitHub/HF 页面与 LICENSE 原文核对 + 本机隔离环境真实安装、下载、合成试听
- 关联项目：`pixel-explain`（Remotion 知识讲解模板），现配音链路为 `scripts/tts.py` 逐句调用 edge-tts
- 状态：**仅调研与试听样音，未接入任何现有管线；等待霸霸试听确认后，再由主代理决定是否接入。**

> 数据口径：GitHub 未认证 API 在本机 IP 已触发 60 次/小时限流（经 `127.0.0.1:10808` 代理同样被限），star 数与最近推送时间改用第三方元数据接口 `ungh.cc` 读取（2027-01-01 下午），仅作数量级参考，可能与 GitHub 实时值有小幅出入；许可证结论来自实际抓取的仓库 `LICENSE`/`LICENSE.md` 原文与 HuggingFace 模型卡 front-matter，抓取原件保存在 `build/voice-research/licenses/`、`build/voice-research/weights/`。查不到一手依据的项一律标注「未核实」。

---

## ① 结论速览

1. **本轮真实跑通 3 个引擎；当前随包试听样音 3 条**（含 1 条 edge-tts 基线；原 Piper 华妍样音 `03_piper-zh_CN-huayan-medium.wav` 已按要求从 `samples/` 移除、不随仓库与发行包分发）：
   - `00_baseline_edge-tts_yunxi.mp3`：edge-tts 云希男声，7.87s，24kHz 单声道 MP3。
   - `02_kokoro-zf_xiaobei.wav`：Kokoro-82M 女声 zf_xiaobei，9.13s，24kHz 单声道 WAV。
   - `02b_kokoro-zm_yunxi.wav`：Kokoro-82M 男声 zm_yunxi，7.20s，24kHz 单声道 WAV。
   - （已移除，未随包分发）`03_piper-zh_CN-huayan-medium.wav`：Piper 华妍女声，调研阶段本机合成成功（7.87s，22.05kHz 单声道 WAV），文件已按要求删除，仅保留调研与复现记录。
   - 均为同一句中文试听文本，由本机真实合成（非复制、非伪造）；电平校验非静音。
2. **合规与轻量首选（若试听能接受中文音质）：Kokoro-82M。** 代码与权重均为 Apache-2.0，可商用/再分发；82M 参数、CPU 可跑、模型约 312MB，和现有「逐句出音频 + 真实 PCM 时长驱动字幕」的链路最贴合，接入工作量约 **0.5–1.5 人日**（单引擎、进程内常驻）。**但官方 `VOICES.md` 对中文音色自评仅 C/D 档（训练数据量在官方文档中以占位符 H/MM 表示），中文自然度很可能不及 edge 云希，必须以试听为准。**
3. **要明显更好的中文音质，建议下一轮实测 GPU 级方案：CosyVoice 2 或 Qwen3-TTS。** 两者代码/权重均为 Apache-2.0（CosyVoice2-0.5B、Qwen3-TTS 模型卡已核对），中文与中英混读强、支持情感/克隆；代价是模型数 GB、建议 5070Ti 常驻服务、接入约 **2–5 人日**。本轮因下载与安装时间预算未跑通，报告只做调研结论。
4. **轻量备选：Piper（或 sherpa-onnx 上的 MeloTTS ONNX 移植）。** 引擎 MIT、CPU 极轻；但 Piper 中文音色 `zh_CN-huayan-medium` 的训练数据/商用授权在模型文件中未声明（**不能仅凭引擎 MIT 推断音色可商用**），且中文依赖链繁琐（g2pW、分词器、缺失模块等，本轮逐一踩过）。MeloTTS 代码与中文权重模型卡均为 MIT，但官方仓库 2024 年底后基本停更，走 sherpa-onnx ONNX 移植更稳。
5. **谨慎/不建议直接作为可发布配音库的候选：** F5-TTS、ChatTTS、Spark-TTS（权重为非商用 NC）、Fish Speech 旧版本/托管限制、IndexTTS（bilibili 自定义协议，个人可用但有 MAU/营收门槛）、GPT-SoVITS（代码 MIT，但预训练权重来源与声音克隆授权需单独确认）。
6. **edge-tts 基线建议保留为在线兜底。** 它不是开源模型；`rany2/edge-tts` 库本身为 LGPL-3.0（`src/edge_tts/srt.py` 为 MIT），真正的语音来自微软在线服务，**微软未向开源库授予商用/再分发权利**，且依赖联网。

> 一句话：**先试听 `00` vs `02b`（同为男声）与 `02`（女声）。若 Kokoro 中文能过耳，它是性价比最高的本地开源接入项；若不能，再投入 CosyVoice2/Qwen3-TTS 或 sherpa-onnx+MeloTTS 的第二轮实测。Piper 样音未随包分发，其试听结论暂缺，仅作调研记录保留。**

---

## ② 需求理解与调研方法

### 2.1 需求边界

- 用户原话涉及「GitHub 搜索其他开源语音工具（语音转文字）」，但经追加澄清，**本轮聚焦 TTS 语音合成/配音音色库**；不产出 ASR 工具对比表。ASR（如 Whisper/FunASR）与本项目的关系（字幕对齐、配音质检）仅在「后续可选」里一句话带过，不在本轮展开。
- 目标是给知识讲解视频找「可本地运行、有中文音色、许可清晰、能接进现有 edge-tts 逐句配音流程」的候选，并真实生成同句样音供试听。
- 本轮**只调研、只写 `docs/voice-research/**` 与 `build/voice-research/**`**；不改 `scripts/`、`src/`、`config/`、`examples/`、`web/`、`out/`、`docs/screenshots/`、`docs/style-tests/`、`package.json`、`README.md`、`.gitignore`、`使用指南.md`、`CHANGELOG.md`，不做 git 操作，不启网页服务。

### 2.2 统一试听句

```text
大家好，欢迎来到今天的知识小课堂。今天我们用一分钟，讲清楚 API 到底是什么。
```

- 保存于 `build/voice-research/sentence.txt`（UTF-8）。句中故意保留英文 `API`，用于观察中英混读/英文发音。
- 所有候选使用默认或常用参数；语速统一为 1.0（edge 为 `+0%`）。

### 2.3 本机环境（实测）

- 系统：Windows 11（蛟龙 16 Pro，Ryzen 9 8940HS + RTX 5070Ti 12GB），另有 Ubuntu 双系统。
- Python：系统默认 3.13.16（`C:\Users\he\AppData\Local\Programs\Python\Python313`）；隔离环境用 `uv` 拉取 **Python 3.11**（`build/voice-research/pythons`），原因是 TTS 生态对 3.11 轮子/依赖最稳。
- 磁盘：调研开始时 **C: 剩余约 34.5GB**、D: 约 149.5GB；按约定隔离环境与模型都放在 C 盘项目 `build/voice-research/`（`build/` 已被 `.gitignore` 忽略）。
- 网络：HuggingFace 直连/API 不稳定，使用 `HF_ENDPOINT=https://hf-mirror.com` 与 `curl` 断点续传；GitHub 大文件/raw 偶发重置时走本机代理 `http://127.0.0.1:10808`。
- 为规避 5070Ti（Blackwell，sm_120）CUDA 轮子兼容问题，**Kokoro 本轮用 CPU 版 torch（2.16.0+cpu）实测**；GPU 加速需 torch ≥2.7 且 CUDA 12.8+ 的轮子，接入阶段再验证。

### 2.4 调研方法与可复现产物

- 元数据脚本：`build/voice-research/fetch_meta.ps1`（ungh.cc，结果 `meta/summary.json`）、`fetch_licenses.ps1`（raw LICENSE，结果 `licenses/`）、`fetch_weights.ps1`（HF 模型卡，结果 `weights/`）。
- 合成脚本：`gen_edge.py`、`gen_kokoro.py`、`gen_piper.py`；运行日志 `logs/`。
- 机器可读清单：`docs/voice-research/candidates.json`。
- 报告中每个仓库都给了 URL；许可证结论标注了「已抓原文 / 模型卡 / 未核实」。

---

## ③ TTS 候选总表

> star/最近推送为 2027-01-01 经 ungh.cc 读取的数量级；许可列为「代码 / 权重」分开描述。**“商用”是个人学习与公开视频的粗略判断，不构成法律意见；企业化/广告/付费课程/再分发前请按第 ⑨ 节复核。**

| 工具 | 仓库 | Star（量级） | 最近推送 | 代码 License | 模型权重 License | 中文/音质 | 本机部署 | 接入工作量 | 本轮样音 |
|---|---|---:|---|---|---|---|---|---|---|
| **Kokoro-82M** | [hexgrad/Kokoro](https://github.com/hexgrad/Kokoro)（权重 [hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)） | 11.3k | 2025-08 | Apache-2.0（已抓） | Apache-2.0（HF 卡已核） | 中文可用但官方自评 C/D；中英混读 | 轻，CPU 可跑，模型 312MB | **小~中 0.5–1.5 人日** | ✅ 女声+男声 |
| **Piper + huayan** | [rhasspy/piper](https://github.com/rhasspy/piper)；[音色](https://huggingface.co/rhasspy/piper-voices/tree/main/zh/zh_CN/huayan/medium) | 11.4k | 2025-08 | MIT（已抓 LICENSE.md） | **音色授权未声明/未核实** | 中文 VITS，音质一般；22.05k | 很轻，ONNX CPU；中文额外资源约 300MB | 中 1–2 人日（依赖坑多） | 🚫 已移除（未随包分发；调研阶段曾跑通） |
| **MeloTTS** | [myshell-ai/MeloTTS](https://github.com/myshell-ai/MeloTTS)；[中文权重](https://huggingface.co/myshell-ai/MeloTTS-Chinese) | 7.8k | 2024-12（近一年停滞） | MIT（已抓） | MIT（HF 卡已核） | 中英混读，传统 VITS，中等 | 官方依赖偏老；建议走 sherpa-onnx ONNX | 中 1–2 人日（ONNX 路径更低） | ❌ 未跑通（建议下轮用 sherpa-onnx 补测） |
| **CosyVoice 2** | [QwenAudio/CosyVoice](https://github.com/QwenAudio/CosyVoice)（原 FunAudioLLM）；[CosyVoice2-0.5B](https://huggingface.co/FunAudioLLM/CosyVoice2-0.5B) | 25.1k | 2026-12 | Apache-2.0（已抓） | Apache-2.0（HF 卡已核） | 强：中英混读、克隆、情感/流式 | 重，建议 GPU，数 GB，常驻服务 | 中~大 2–5 人日 | ❌ 未生成（下载/安装超时） |
| **Qwen3-TTS** | [QwenLM/Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS)；[模型](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice) | 15.6k | 2026-03 | HF 卡 Apache-2.0；仓库 LICENSE 未单独抓（待复核） | Apache-2.0（HF 卡已核） | 新模型，中文/克隆/音色设计，口碑好 | 0.6B，建议 GPU | 中~大 2–4 人日 | ❌ 未生成 |
| **GPT-SoVITS** | 官方 [bilibili/GPT-SoVITS](https://github.com/bilibili/GPT-SoVITS)；[RVC-Boss/GPT-SoVITS](https://github.com/RVC-Boss/GPT-SoVITS)（fork） | 66.0k（官方） | 2026-11 | MIT（fork LICENSE 已抓；官方仓待复核） | 预训练权重来源/授权未在代码中明确；克隆声音需授权 | 中文强、少样本克隆、生态最大 | 重，GPU/整合包，数 GB | 大 3–6 人日（服务化+克隆） | ❌ 未生成 |
| **IndexTTS 2/2.5** | [index-tts/index-tts](https://github.com/index-tts/index-tts)；[IndexTTS-2](https://huggingface.co/indexTeam/IndexTTS-2) / [2.5](https://huggingface.co/indexTeam/IndexTTS-2.5) | 25.8k | 2026-09 | **bilibili Model Use License**（已抓，README 一致） | 同协议；2.5 模型卡 `other / bilibili-model-license` | 中文强，情感+时长可控 | 重，建议 GPU，数 GB | 中~大 2–5 人日 | ❌ 未生成 |
| **F5-TTS** | [SWivid/F5-TTS](https://github.com/SWivid/F5-TTS) | 15.9k | 2026-12 | MIT（已抓） | **CC-BY-NC-4.0（非商用）**（官方 README） | 中英、克隆；中文非最强 | 重，GPU | 大 3–5 人日 | ❌ 未生成（许可不友好） |
| **Fish Speech / OpenAudio** | [fishaudio/fish-speech](https://github.com/fishaudio/fish-speech) | 34.4k | 2026-12 | **Fish Audio Community License v1.0**（已抓，2026-10 版） | 按版本：当前 Fish 协议；旧 S1 为 CC-BY-NC-SA；S2-Pro 等研究许可 | 中英/克隆/情感 | 重，GPU | 大 3–6 人日 | ❌ 未生成 |
| **ChatTTS** | [2noise/ChatTTS](https://github.com/2noise/ChatTTS) | 40.2k | 2026-04 | **AGPL-3.0**（已抓） | **CC-BY-NC-4.0**（官方 README） | 对话口语化强；知识旁白非最佳 | 中~重，GPU | 大 3–5 人日+合规风险 | ❌ 未生成 |
| **Spark-TTS** | [SparkAudio/Spark-TTS](https://github.com/SparkAudio/Spark-TTS)；[权重](https://huggingface.co/SparkAudio/Spark-TTS-0.5B) | 11.0k | 2025-04 | Apache-2.0（已抓） | **CC-BY-NC-SA-4.0**（HF 卡已核） | 中英/可控 | 中 | 中~大 | ❌ 未生成（权重 NC） |
| **MOSS-TTS / MOSS-TTSD** | [OpenMOSS/MOSS-TTS](https://github.com/OpenMOSS/MOSS-TTS)（旧 [MOSS-TTSD](https://github.com/OpenMOSS/MOSS-TTSD)） | 4.5k / 1.4k | 2026-11/12 | Apache-2.0（旧仓 LICENSE 已抓；家族 README 称 Apache） | 家族称 Apache-2.0；具体 checkpoint 未逐个核 | 多说话人对话/长音频，单人讲解匹配一般 | 重，GPU | 中~大 | ❌ 未生成 |
| **sherpa-onnx TTS** | [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | 17.1k | 2026-12（极活跃） | Apache-2.0（已抓） | 各 ONNX 模型分别约定（MeloTTS 移植沿用 MIT 等） | 多中文 VITS/MeloTTS；CPU 快、无 torch | 很轻，ONNX，几十~几百 MB | 小~中 0.5–1.5 人日 | ❌ 本轮未生成（推荐下轮补测） |
| **edge-tts（基线）** | [rany2/edge-tts](https://github.com/rany2/edge-tts) | 13.0k | 2026-12 | **LGPL-3.0**（`srt.py` 为 MIT；已抓） | 无本地权重；微软在线服务条款，未授权再分发 | 中文多音色、中英混读、效果成熟 | 极轻，需联网 | 现状已接入 | ✅ 云希 |
| **HunyuanVoice（用户举例）** | 未找到可核实独立仓库 | — | — | 未核实 | 未核实 | 未核实 | 未核实 | 未评估 | ❌ |

> 关于「HunyuanVoice」：按 `Tencent-Hunyuan/HunyuanVoice` 抓取 LICENSE 为 404，未能确认该独立仓库（可能已更名、仅发布模型或名称不同）。腾讯 2026 年另有开源语音基座 **AuK**（公开报道为 MIT），但本轮未取得一手仓库/模型卡，**不作为已核实结论**，需要时再单独查。

---

## ④ 逐个候选详评

### 4.1 Kokoro-82M（本轮实测，推荐第一梯队）

- 仓库/权重：代码 <https://github.com/hexgrad/Kokoro>；模型 <https://huggingface.co/hexgrad/Kokoro-82M>；音色说明 `VOICES.md`（已下载到 `weights/kokoro_VOICES.md`）。
- License：代码 `LICENSE` 为 **Apache-2.0**（原文已抓）；HF 模型卡 `license: apache-2.0`（已核）。代码与权重一致，允许商用、修改、再分发（保留版权/NOTICE）。
- 活跃度：ungh 显示约 11.3k star，最近推送 2025-08；模型 v1.0 于 2025-01 发布。仓库代码更新放缓，但模型与生态（kokoro 包、misaki 注音）仍可用，本轮安装到 `kokoro 0.9.4`、`misaki[zh] 0.9.4`。
- 中文与音质：支持中英混读，中文音色 4 女 4 男：`zf_xiaobei/zf_xiaoni/zf_xiaoxiao/zf_xiaoyi`、`zm_yunjian/zm_yunxi/zm_yunxia/zm_yunyang`。**但官方 `VOICES.md` 对这 8 个中文音色的质量/数据档标注为 C、D，且训练时长显示为占位符（H / MM minutes）**，意味着官方自己也认为中文成熟度不如英文；实际听感以样音为准。本轮生成了女声 `zf_xiaobei` 与男声 `zm_yunxi`。
- 部署（实测）：
  - Python 3.11 + CPU 版 torch 2.16.0（`venv-kokoro` 约 918MB，主要是 torch）；模型 `kokoro-v1_0.pth` 312MB，每个音色约 0.5MB。
  - 单次进程需加载模型（CPU 上数十秒级），两条独立进程合计约 80 秒（含加载、jieba 词典初始化）；单句合成本身为秒级~十几秒。
  - 输出 24kHz 单声道 PCM16 WAV，与现有 ffmpeg 解码链路兼容。
  - 纯离线可行：权重与注音依赖下载到本地后，设置 `HF_HUB_OFFLINE=1`、`TRANSFORMERS_OFFLINE=1`。
  - 5070Ti 若要 GPU，需匹配 CUDA 12.8+ 的 torch（本轮为避坑用 CPU）；CPU 对单句知识配音基本够，但批量整集渲染会慢，建议进程内常驻。
- 接入难度：**小~中。** 详见第 ⑧ 节；最省事的做法是在现有 `tts.py` 内加一个 `kokoro` provider，模型在一次 render 进程里只加载一次，逐句产出 WAV，后续时长/字幕逻辑完全不变。
- 风险：中文韵律/发音（尤其 `API` 等英文、数字）需试听；`speed` 是浮点倍率，与 edge 的 `+0%` 字符串语义不同；缓存键必须带模型/音色/版本。

### 4.2 Piper + zh_CN-huayan-medium（本轮实测跑通，轻量备选；样音已按要求移除，未随包分发）

> 状态说明：调研阶段本机合成成功并验证了时长（7.87s），但**样音文件 `03_piper-zh_CN-huayan-medium.wav` 已按要求从 `samples/` 删除，不随仓库与发行包分发**；下文仅保留代码许可、部署踩坑与复现记录。

- 仓库/音色：引擎 <https://github.com/rhasspy/piper>；中文音色目录 <https://huggingface.co/rhasspy/piper-voices/tree/main/zh/zh_CN/huayan/medium>，文件 `zh_CN-huayan-medium.onnx`（约 63MB）+ `.onnx.json`。
- License：引擎 `LICENSE.md` 为 **MIT**（已抓）。**但音色本身的授权没有在 `.onnx.json` 中声明（无 license 字段），也未找到该音色独立 MODEL_CARD**；piper-voices 仓库级模型卡的 `license: mit` 更像数据集/代码组织许可，不能直接等同于「华妍音色训练数据可商用」。商用前需向音色来源/数据集确认。
- 活跃度：约 11.4k star，最近推送 2025-08；`piper-tts 1.9.3`。
- 中文与音质：传统 VITS，22.05kHz 单声道，速度快、资源小；自然度/韵律通常弱于新一代模型。本轮样音峰值接近满幅（peak=1.000），存在轻微削波可能，接入时建议加音量归一化。
- 部署（实测踩坑，均已解决并记录）：
  1. 缺 `unicode_rbnf`（数字转写）→ 安装 `unicode-rbnf`。
  2. 中文 g2pW 注音资源首次运行联网下载超时 → 手动下载 `g2pw.tar.gz`（约 108MB，解压后 `g2pw.onnx` 约 159MB）到音色同级 `g2pW/`。
  3. 缺中文查表文件 → 用 `uv pip install g2pw --no-deps` 只装数据包（避免拖入 torch）。
  4. 缺 `transformers` 分词器 → 安装后经 `hf-mirror` 拉 `bert-base-chinese`。
  5. `piper-tts 1.9.3` 运行时 `from sentence_stream import stream_to_sentences`，但该模块未打进 wheel → 本轮在调研目录补了一个最小切句实现 `build/voice-research/sentence_stream.py`（**仅为跑通调研，正式接入应换成官方/上游正确依赖或自行实现并测试边界标点**）。
- 接入难度：**中。** 输出 WAV 与 ffmpeg 兼容；但中文离线资源（g2pW、分词器、切句模块）需要随部署打包并校验，`length_scale` 与 edge 语速需映射。
- 风险：音色授权不明、安装链长、音质一般、峰值削波。适合「能接受旧音质 + 要极致轻量/离线」的场景，或作为 sherpa-onnx 同系模型的对照。

### 4.3 MeloTTS（建议下一轮用 sherpa-onnx 补测）

- 仓库 <https://github.com/myshell-ai/MeloTTS>；中文权重 <https://huggingface.co/myshell-ai/MeloTTS-Chinese>。
- License：代码 **MIT**（已抓）；HF 模型卡 `license: mit`（已抓）。代码与中文权重授权一致，商用友好（保留声明）。
- 活跃度：约 7.8k star，最近推送停在 2024-12，维护基本停滞。
- 中文：支持中英混读，中文为传统 VITS；自然度中等。
- 部署：官方仓库依赖较老（特定 torch、`monotonic-align` 等），Windows 原生编译有成本。更推荐使用 k2-fsa 提供的 **sherpa-onnx MeloTTS 移植模型**（<https://github.com/k2-fsa/sherpa-onnx>，引擎 Apache-2.0，CPU/ONNX，无需 torch）。
- 接入：若走 sherpa-onnx，工作量约 0.5–1.5 人日，和 Kokoro 同档；本轮因时间未实际生成，**不把它算作已验证样音**。

### 4.4 CosyVoice 2（高质量中文，GPU 常驻候选）

- 仓库已迁移到 <https://github.com/QwenAudio/CosyVoice>（原 `FunAudioLLM/CosyVoice`，GitHub 会跳转）；权重 <https://huggingface.co/FunAudioLLM/CosyVoice2-0.5B>。
- License：代码 **Apache-2.0**（已抓 `LICENSE`）；CosyVoice2-0.5B 模型卡 `license: apache-2.0`（已抓）。
- 活跃度：约 25.1k star，最近推送 2026-12，非常活跃；CosyVoice 3 已发布（具体版本许可需以对应模型卡为准）。
- 中文/能力：原生中文、中英混读、零样本声音克隆、情感/指令控制、流式输出；社区口碑属于第一梯队。
- 部署：0.5B 但含 LLM/Flow 等组件，权重数 GB，建议 CUDA；5070Ti 12GB 可尝试但需新 torch/CUDA 轮子；CPU 不适合批量。建议常驻为本地 HTTP/gRPC 服务，而非每句起进程。
- 接入：**中~大（约 2–5 人日）**。脚本侧从「直接调 edge 库」改为「调本地服务」；需要模型/音色/情感参数映射、服务生命周期、并发与显存管理；时长仍可由输出 PCM 得到。
- 本轮状态：**未生成样音**（下载与依赖安装超出时间预算）。建议作为第二轮实测首选之一，尤其当 Kokoro 试听不达标时。

### 4.5 Qwen3-TTS（2026 年新开源，值得第二轮对比）

- 仓库 <https://github.com/QwenLM/Qwen3-TTS>；模型如 <https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice>。
- License：HF 模型卡为 **Apache-2.0**（已抓）；仓库根 `LICENSE` 本轮未单独抓取，正式接入前应补核（预期同为 Apache-2.0，但不把预期当结论）。
- 活跃度：约 15.6k star，最近推送 2026-03；模型较新。
- 中文/能力：中文与中英混读、多音色、声音克隆/音色设计（CustomVoice/VoiceDesign 等）。
- 部署：0.6B 量级，建议 GPU；本地离线需预下载权重与 tokenizer。
- 接入：约 2–4 人日（常驻服务 + 参数映射）。本轮未跑通。

### 4.6 GPT-SoVITS（声音克隆/多角色方向）

- 官方现仓库为 **bilibili/GPT-SoVITS** <https://github.com/bilibili/GPT-SoVITS>（约 66.0k star，2026-11 仍有推送，创建于 2024-01）；`RVC-Boss/GPT-SoVITS` 是其 fork（约 419 star；注意：第三方元数据里该 fork 的创建时间显示为 2026-11，与历史印象不同，**以 GitHub 页面为准，本报告不据此下结论**）。
- License：fork 代码 `LICENSE` 为 **MIT**（已抓）；官方 bilibili 仓库的 LICENSE 本轮未单独抓取，接入前复核。**预训练底模/音色的训练数据授权未在代码 LICENSE 中明确**，HF 权重卡需逐个看；声音克隆还涉及被克隆者的声音权/肖像权与授权。
- 能力：中文/中英混读、少样本克隆、多语言，生态与教程最大；适合「用一段参考音频克隆固定旁白音色」或多角色。
- 部署：GPU 友好（5070Ti 可尝试），权重多组、数 GB；常见为 WebUI/API 常驻。
- 接入：**大（约 3–6 人日）**：参考音/训练或固定音色、API 封装、并发与显存、版本与权重锁定。若只做现成固定音色，也仍需服务化与缓存改造。
- 本轮未生成样音（需多组权重与参考音频，链路长）。

### 4.7 IndexTTS 2 / 2.5（情感与时长控制，但协议非 OSI）

- 仓库 <https://github.com/index-tts/index-tts>；模型 [IndexTTS-2](https://huggingface.co/indexTeam/IndexTTS-2)、[IndexTTS-2.5](https://huggingface.co/indexTeam/IndexTTS-2.5)。
- License：仓库根 `LICENSE` 实际是 **bilibili Model Use License Agreement**（已抓全文），README 也明确「released under the bilibili Model Use License Agreement」，**不是 Apache/MIT**。IndexTTS-2.5 模型卡为 `license: other` + `bilibili-model-license`。
- 门槛原文（英文 LICENSE，已抓）：若你或关联方上一自然月 **MAU 超过 1 亿**，或上一自然年**营收超过人民币 10 亿元**，需另行取得 bilibili 书面授权。（网上有「1 亿营收」的中文转述，与本次抓到的英文原文不一致，**以官方英文 LICENSE 的 10 亿元为准**；中文 `LICENSE_ZH` 本轮未逐字抓取，建议接入前再核中文版。）
- 能力：中文强、情感/时长可控、克隆；活跃（约 25.8k star，2026-09 推送）。
- 部署：重，建议 GPU，数 GB；接入约 2–5 人日。
- 判断：学生个人学习/非盈利发布通常不触发门槛；但若未来公司化、规模化或商业变现，需要法务/商务确认。

### 4.8 F5-TTS（代码 MIT，权重非商用）

- <https://github.com/SWivid/F5-TTS>；代码 MIT（已抓）。官方 README 明确模型权重因训练数据（Emilia）许可为 **CC-BY-NC-4.0**（非商用）。
- 中文可用但非主打；部署重、GPU；接入约 3–5 人日。**不建议作为可发布/可商用配音库的默认选择**，除非自行训练或取得授权。

### 4.9 Fish Speech / OpenAudio（许可随版本变化）

- <https://github.com/fishaudio/fish-speech>；当前主分支 LICENSE 为 **Fish Audio Community License v1.0**（已抓，文本日期 2026-10）。公开条款要点：年收入低于约 50 万美元可免费商用，但**不得把模型作为托管语音服务对外提供**（具体以 LICENSE 原文为准）。
- 历史版本/模型差异大：早期 S1 系列为 CC-BY-NC-SA 4.0；S2-Pro 等为研究/受限许可。**必须按实际使用的 checkpoint 核对，不能用当前主分支许可覆盖所有旧权重。**
- 活跃（34.4k star，2026-12），能力强但部署重、接入约 3–6 人日。

### 4.10 ChatTTS（AGPL + NC，双重限制）

- <https://github.com/2noise/ChatTTS>；代码 **AGPL-3.0**（已抓），官方 README 说明权重 **CC-BY-NC-4.0**。
- AGPL 的强 copyleft 要求（即便通过网络提供服务也需开源对应代码）叠加权重非商用，不适合闭源/商业视频管线。本轮不建议接入。

### 4.11 Spark-TTS（代码 Apache，权重 NC-SA）

- <https://github.com/SparkAudio/Spark-TTS>；代码 Apache-2.0（已抓），HF 权重卡为 **CC-BY-NC-SA-4.0**（已抓；官方说明因训练数据从 Apache 改为非商用相同方式共享）。商用与再分发受限，且最近更新停在 2025-04。

### 4.12 MOSS-TTS / MOSS-TTSD（对话向）

- 新仓库 <https://github.com/OpenMOSS/MOSS-TTS>；旧多说话人仓库 <https://github.com/OpenMOSS/MOSS-TTSD>（Apache-2.0 LICENSE 已抓；家族 README 称模型 Apache-2.0，但具体 checkpoint 模型卡未逐个抓取）。
- 更适合多人对话/长音频，对单人知识口播的匹配度一般；模型重、GPU；本轮未实测。

### 4.13 sherpa-onnx TTS（工程化/离线 ONNX 路线）

- <https://github.com/k2-fsa/sherpa-onnx>；引擎 **Apache-2.0**（已抓），2026-12 仍在高频更新（约 17.1k star）。
- 提供大量 ONNX TTS 模型（含 MeloTTS 中文/中英、VITS、Matcha、Kokoro 等），**无需 torch、CPU 可跑、跨 Windows/Ubuntu、适合离线打包与常驻**。各模型授权独立，需逐个确认。
- 若 Kokoro 原生包在 Windows 上有依赖麻烦，或想把 MeloTTS 中文以最轻方式接入，sherpa-onnx 是很好的第二选择；接入约 0.5–1.5 人日。本轮未生成样音。

### 4.14 edge-tts（现状基线，非开源模型）

- 库：<https://github.com/rany2/edge-tts>（约 13.0k star，2026-12 仍更新）。仓库 LICENSE 说明：除 `src/edge_tts/srt.py` 为 MIT 外，其余为 **LGPL-3.0**（已抓原文）。
- 语音本身来自微软在线服务，**开源库不授予模型/语音的商用与再分发权利**，且需联网、可能受服务变更影响（历史上曾有接口调整）。
- 优点是中文自然度、中英混读、稳定性和零本地资源；本轮作为 A/B 对照与在线兜底保留。

---

## ⑤ 试听样音对照表与试听建议

### 5.1 对照表

样音目录：`C:\Users\he\Desktop\视频生成模板\pixel-explain\docs\voice-research\samples\`

| 文件名 | 引擎/音色 | 模型/版本 | 关键参数 | 时长 | 生成结果 | 备注 |
|---|---|---|---|---:|---|---|
| `00_baseline_edge-tts_yunxi.mp3` | edge-tts `zh-CN-YunxiNeural`（云希，男） | 微软在线服务（无本地权重）；edge-tts 库 2026-12 版 | rate=`+0%`；MP3；24000Hz 单声道；约 48kbps | **7.87s**（ffmpeg 按码率估算，精确 PCM 以解码为准） | ✅ 成功（46.1KB） | 现状管线同款；作为 A/B 基线 |
| `02_kokoro-zf_xiaobei.wav` | Kokoro-82M `zf_xiaobei`（女） | `kokoro-v1_0.pth`（Kokoro v1.0）；kokoro 0.9.4 + misaki[zh] 0.9.4 | speed=1.0；WAV PCM16；24000Hz 单声道；CPU；peak 0.485 / RMS 0.066 | **9.13s**（WAV 帧数精确） | ✅ 成功（427.8KB） | 官方中文评级 C/D；重点听字音、停顿、`API` 发音 |
| `02b_kokoro-zm_yunxi.wav` | Kokoro-82M `zm_yunxi`（男） | 同上 | speed=1.0；WAV PCM16；24000Hz 单声道；CPU；peak 0.686 / RMS 0.050 | **7.20s**（精确） | ✅ 成功（337.5KB） | 与云希同为男声，建议优先 A/B；时长更短，听语速/吞字 |

> **已移除、未随包分发**：Piper 华妍样音 `03_piper-zh_CN-huayan-medium.wav`（调研阶段本机合成成功：7.87s，22.05kHz 单声道 WAV，峰值接近满幅/轻微削波，中文音色授权未核实）已按要求从 `samples/` 删除，仓库与发行包均不再包含；生成方式保留在第 4.2 节与 10.2 节复现记录中。当前 `samples/` 实际随包文件为 3 个（`00` / `02` / `02b`）。

- 试听句完全一致：`大家好，欢迎来到今天的知识小课堂。今天我们用一分钟，讲清楚 API 到底是什么。`
- 说明：时长差异主要来自语速/停顿与句末静音，**不代表字幕时间戳会出错**——现有管线本来就是按每个音频解码后的真实 PCM 采样数计算时长。
- 本轮没有生成 CosyVoice2/Qwen3-TTS/GPT-SoVITS 等的样音，原因见各候选「本轮状态」与第 ⑩ 节失败记录；不使用任何网络下载的他人音频冒充本机合成。

### 5.2 建议的试听顺序与关注点

1. 先听 `00`（云希）建立基准，再听 `02b`（Kokoro 男声）——同为男声、同一句，最容易判断「能不能替代云希」。
2. 再听 `02`（Kokoro 女声），比较音色年龄感、亲切感、知识讲解的可信度。（Piper 华妍样音未随包分发；如需试听可按 4.2 / 10.2 节在本机隔离环境重新合成。）
3. 重点检查：
   - `API` 等英文/缩写是否读对、是否中英混读突兀；
   - 数字、单位、标点停顿（逗号/句号）是否自然；
   - 有无电音、吞字、异常重音、句末截断；
   - 语速 1.0 是否合适，是否需要接 `speed/length_scale` 调参；
   - 句间一致性（同一音色多句是否稳定）。
4. 若 Kokoro 不满意，建议下一轮直接补测 **CosyVoice 2 或 Qwen3-TTS**（GPU），并可选 **sherpa-onnx + MeloTTS**（或按 4.2 节自行重合成 Piper 样音）作为轻量对照。

---

## ⑥ 范围说明（ASR）

按用户确认，本轮**只调研 TTS**，不做 Whisper/faster-whisper/whisper.cpp/FunASR/sherpa-onnx ASR/Vosk 等语音转文字工具对比。仅备注一句：ASR 未来可用于「配音字幕自动对齐/错字质检」，但它不产生发音音频，不属于本次「语音库/配音音色」选型范围。

---

## ⑦ 推荐 / 备选 / 不推荐排序

### 第一梯队（建议试听后决定）

1. **Kokoro-82M（首选本地轻量项，前提是中文听感过关）**
   - 理由：代码+权重 Apache-2.0 最干净；CPU/小显存可跑；模型小、离线；输出格式与现有 ffmpeg 链路兼容；接入工作量最小；本轮已真实出音，可直接判断。
   - 主要顾虑：官方中文自评 C/D，实际可能不如 edge；需调语速/注音，英文缩写要验证。
2. **CosyVoice 2 / Qwen3-TTS（高质量中文的 GPU 升级项，建议第二轮实测）**
   - 理由：Apache-2.0、中文与中英混读强、可做情感/克隆，5070Ti 12GB 有机会跑；适合未来想要更自然旁白或多角色。
   - 代价：数 GB 权重、建议常驻服务、接入 2–5 人日；本轮未出音，不能只凭口碑决定。

### 第二梯队（特定需求/低成本备选）

3. **sherpa-onnx + MeloTTS（或其它中文 ONNX 音色）**：引擎 Apache-2.0、MeloTTS 权重 MIT、CPU 轻、无需 torch；适合不想维护 torch 环境、只要固定音色。需逐个确认所选 ONNX 模型授权，并补实测。
4. **Piper huayan**：已经跑通、依赖资源也已就位；但音质一般、中文音色商用授权未核实、依赖链繁琐，且**样音已按要求移除、不随包分发**；作为「能离线就先用」的保底，不作为长期主力首选。
5. **GPT-SoVITS**：仅在明确需要「声音克隆/多角色/定制音色」时优先；必须解决参考音频授权、预训练权重条款与服务化。

### 谨慎/不推荐（本轮不建议作为可发布默认配音库）

- **F5-TTS、ChatTTS、Spark-TTS**：权重 NC（非商用），ChatTTS 代码还叠加 AGPL。
- **Fish Speech 旧版本/受限 checkpoint**：CC-BY-NC-SA 或研究许可；当前 Fish 协议还有「不得托管为语音服务」等限制，需按版本核对。
- **IndexTTS**：个人学习可用，但 bilibili 自定义协议含 MAU/营收门槛与书面授权要求；商业化前需法务确认。
- **edge-tts 在线服务**：当前效果与稳定性最好，但依赖联网、库为 LGPL、微软未授予商用/再分发权利；适合作为开发兜底，不适合作为唯一长期离线/商用方案。

---

## ⑧ 接入现有 edge-tts 配音链路的建议方案与工作量

> 本节是**方案设计与工作量评估，不是已执行的代码修改**。本轮没有改动 `scripts/tts.py`、`scripts/render.mjs`、网页工作台或任何现有文件；等试听确认后由主代理决定是否实施。

### 8.1 现状链路（只读核对 `scripts/tts.py`）

- 输入：`jobs.json` 中每句 `{text, voice, rate}` 等；`voice` 默认 `zh-CN-YunxiNeural`。
- 合成：`edge_tts.Communicate(text, voice, rate=rate).save(out_mp3)`，并发用 `Semaphore(3)`。
- 缓存：`audio_cache/{sha1(voice|rate|text)}.mp3`（命中则跳过合成）。
- 后处理：用项目自带 ffmpeg 把每句解码为 **48kHz 立体声 PCM s16**，按 PCM 采样数得到真实句时长；写 `sentences.json`（text/duration/start/end）；再按 lead/gap/tail 拼接整段 WAV 与 `result.json`（含 duration、timings）。
- 字幕时间戳由真实音频时长驱动，**不依赖 TTS 返回词级时间戳**——这意味着新增 TTS 只要能产出可被 ffmpeg 解码的音频，就不需要改时间戳算法。

### 8.2 建议的最小改造（单引擎、进程内常驻）

1. **抽象合成器接口**：把「调用 edge 并落盘」包成 `synthesize(text, out_path, params) -> {duration, sample_rate, channels, codec}`；新增 `kokoro`（或 `piper`/`sherpa`）实现，edge 作为默认实现保持行为不变。
2. **jobs/参数扩展（向后兼容）**：新增 `provider`（默认 `edge`）、`model`/`voice_id`、`speed`/`length_scale` 等；老 `jobs.json` 不传 `provider` 时完全走原逻辑。
3. **缓存键升级**：现键只含 `voice|rate|text`。新键建议包含
   `sha1(provider | model_id/checkpoint | voice | speed/rate | text | output_format)`，避免换模型/调参后误用旧缓存。
4. **模型生命周期与并发**：edge 是无状态网络调用，可 3 并发；本地模型有加载成本与显存/内存占用，建议**一次 render 进程只加载一个模型实例、句子串行或小并发（如 1–2）**，不要每个句子起进程或开 3 份模型。若要跨多次 render 复用，再做常驻本地 HTTP/sidecar（见 8.4）。
5. **语速参数映射**：
   - edge：字符串 `+0%`（百分比）。
   - Kokoro：浮点 `speed`，1.0 为常速；edge 的 `+10%` 不能简单等于 Kokoro `1.1`（二者定义略有差异），建议建立映射表并在 UI 标注「近似」。
   - Piper：`length_scale`（大于 1 变慢），方向与 speed 相反。
6. **音频格式**：Kokoro 输出 24kHz mono PCM16 WAV、Piper 22.05kHz mono WAV；现有 ffmpeg 解码到 48k stereo 的步骤可直接复用。建议接入时统一做响度归一化（Piper 样音峰值接近满幅）与轻微防爆音。
7. **中英混读/数字**：保留现有分句与文本预处理；对 `API` 这类缩写、数字、单位，先按引擎能力做少量规范化（如把 `API` 保留原文，若引擎读错再考虑发音注释），不要在本轮擅自改文案。
8. **离线与路径**：模型放项目外的固定目录或 `build/voice-models/`（gitignore），记录下载 URL、checkpoint 哈希与版本；设置 `HF_ENDPOINT`/`HF_HUB_OFFLINE`；Windows 与 Ubuntu 共用同一套 Python 3.11 依赖（CPU 版 torch 可跨平台；GPU 版按 CUDA 版本单独锁定）。
9. **字幕/渲染**：`render.mjs` 与 Remotion 时间轴只读 `result.json` 的时长，预计无需改动；若后续要做词级对齐，再评估额外时间戳能力（不属于本期）。

### 8.3 工作量估算（粗略人日，含联调与自测）

| 方案 | 范围 | 估算 |
|---|---|---:|
| A. 单本地引擎（Kokoro 或 sherpa-onnx/MeloTTS）进程内接入 | provider 抽象、缓存键、参数映射、模型加载/离线、自测 20 关或样例集、文档与版本锁定 | **0.5–1.5 人日** |
| B. 多引擎 + 常驻服务 + 网页音色列表 | 本地 HTTP/worker、服务生命周期、多音色/语速 UI、错误与降级（本地失败回退 edge）、打包/下载脚本、Windows+Ubuntu 验证 | **3–6 人日**（含 UI 与联调） |
| C. 克隆/情感类重引擎（CosyVoice2/Qwen3-TTS/GPT-SoVITS） | 上述 B + GPU 环境、权重管理、参考音/情感参数、显存与并发、授权合规 | **3–6 人日起，克隆方案更高** |

> 建议路径：**先做 A 的 Kokoro（或试听后改用 sherpa-onnx/MeloTTS）**，用真实整集渲染验证时长与字幕；确认要长期多音色/多引擎后再投入 B。本轮不实施。

### 8.4 常驻服务 vs 每次启动加载

- 单集渲染只有几十~上百句，进程内加载一次模型即可，实现最简单（对应 A）。
- 若网页工作台要「随时试听/批量生成」，或多集共用，建议把模型包成一个本地 HTTP 服务（如 Kokoro-FastAPI、sherpa-onnx server、CosyVoice 自带 API），`tts.py` 改为请求本地端口；代价是多一个进程的启动/健康检查/端口管理。本轮不启动任何服务。

---

## ⑨ 风险与合规提醒

1. **代码许可 ≠ 权重许可。** 本轮已分开核对：F5/ChatTTS/Spark 代码宽松但权重 NC；IndexTTS/Fish 是自定义协议；GPT-SoVITS 权重来源与克隆授权需单独确认。商用/变现/再分发前，按「具体 checkpoint 的模型卡 + 训练数据来源 + 声音授权」逐项留痕。
2. **声音克隆的人格权/声音权。** 即使用 MIT 代码，克隆他人声音也需本人明确授权；不得用于冒充、诈骗或未授权二创。
3. **edge-tts 与微软服务条款。** 库是 LGPL-3.0，但语音由在线服务提供；开源许可不覆盖微软的服务条款与语音商用授权。公开视频、广告、付费课程等场景建议谨慎，保留本地可离线替代。
4. **模型下载与供应链。** 权重来自 HuggingFace/ModelScope/镜像，建议记录 URL、文件大小、SHA256 与版本；镜像仅用于下载，不改变许可。`build/` 不入库，团队协作时需要提供一键下载脚本。
5. **环境与硬件。** 5070Ti 是 Blackwell，GPU 推理需较新 torch/CUDA（本轮用 CPU 验证）；Ubuntu 双系统可复用同一套脚本，但 CUDA/驱动版本要单独验证。C 盘空间有限（调研时剩约 34.5GB），大模型（CosyVoice2/Qwen3-TTS/GPT-SoVITS）建议放 D 盘或外置盘，并在接入时把模型目录做成可配置。
6. **时长与字幕回归。** 替换 TTS 后句长、停顿会变化，现有「按真实 PCM 时长生成时间戳」能自动适应，但要重跑整集并人工核对字幕与画面的对齐、句间静音与片头片尾。
7. **参数语义差异。** 语速/长度/停顿在不同引擎不可直接等同；缓存键不更新会导致改参数后仍命中旧音频。
8. **本轮调研环境的副作用（可清理）。** 安装过程中 jieba 会在系统临时目录写 `jieba.cache`（`C:\Users\he\AppData\Local\Temp\jieba.cache`），属于第三方库常规缓存，未改动项目文件；如需彻底清理可删除该文件（不影响项目）。

---

## ⑩ 复现方式、失败记录与清理说明

### 10.1 目录与产物

- 报告：`docs/voice-research/REPORT.md`
- 机器清单：`docs/voice-research/candidates.json`
- 样音：`docs/voice-research/samples/`（**3 个随包文件**：`00_baseline_edge-tts_yunxi.mp3`、`02_kokoro-zf_xiaobei.wav`、`02b_kokoro-zm_yunxi.wav`；原 Piper 样音 `03_piper-zh_CN-huayan-medium.wav` 已按要求删除，未随仓库/发行包分发）
- 隔离环境与缓存（gitignored）：`build/voice-research/`
  - `venv-edge`、`venv-kokoro`、`venv-piper`：三个独立 Python 3.11 虚拟环境（仅本机调研用，不入库、不随包分发）；
  - `models/`：Kokoro-82M 权重（312MB）、Piper 音色与 g2pW 资源（仅本机调研用）；
  - `uv-cache`（约 2.1GB）、`pythons`（uv 托管的 3.11）、`meta/`、`licenses/`、`weights/`、`logs/`；
  - 生成/下载/抓取脚本与 `sentence.txt`。

### 10.2 一键复现（摘要）

```powershell
# 统一环境变量（每个脚本内部已设置）
$root = "C:\Users\he\Desktop\视频生成模板\pixel-explain\build\voice-research"
$env:UV_CACHE_DIR = "$root\uv-cache"
$env:UV_PYTHON_INSTALL_DIR = "$root\pythons"
$env:HF_ENDPOINT = "https://hf-mirror.com"

# edge 基线
uv venv "$root\venv-edge" --python 3.11
uv pip install --python "$root\venv-edge\Scripts\python.exe" edge-tts
& "$root\venv-edge\Scripts\python.exe" "$root\gen_edge.py" `
  "<项目>\docs\voice-research\samples\00_baseline_edge-tts_yunxi.mp3" zh-CN-YunxiNeural +0%

# Kokoro（CPU）
uv venv "$root\venv-kokoro" --python 3.11
uv pip install --python "$root\venv-kokoro\Scripts\python.exe" torch --index-url https://download.pytorch.org/whl/cpu
uv pip install --python "$root\venv-kokoro\Scripts\python.exe" kokoro "misaki[zh]" soundfile
# 权重需按 dl_kokoro.ps1 下载到 models/Kokoro-82M（config.json、kokoro-v1_0.pth、voices/*.pt）
$env:HF_HUB_OFFLINE="1"; $env:TRANSFORMERS_OFFLINE="1"
& "$root\venv-kokoro\Scripts\python.exe" "$root\gen_kokoro.py" `
  "<项目>\docs\voice-research\samples\02_kokoro-zf_xiaobei.wav" zf_xiaobei 1.0

# （以下为 Piper 复现记录；生成的 03_piper-zh_CN-huayan-medium.wav 已按要求移除，未随包分发）
# Piper（中文资源较多，见 run_piper*.ps1）
uv venv "$root\venv-piper" --python 3.11
uv pip install --python "$root\venv-piper\Scripts\python.exe" piper-tts unicode-rbnf g2pw --no-deps transformers
# 音色：models/piper/zh_CN-huayan-medium.onnx(.json)；g2pW 解压到 models/piper/g2pW
& "$root\venv-piper\Scripts\python.exe" "$root\gen_piper.py" `
  "$root\models\piper\zh_CN-huayan-medium.onnx" `
  "<自定义输出路径>\03_piper-zh_CN-huayan-medium.wav"
```

### 10.3 失败/超时记录（如实说明，均未卡死在单一引擎）

1. **GitHub API 限流（403）**：未认证 60 次/小时耗尽，代理 IP 同样被限。改用 ungh.cc 取 star/推送时间、raw.githubusercontent.com 与 HF 镜像取 LICENSE/模型卡；个别仓库（如 `Tencent-Hunyuan/HunyuanVoice`）返回 404，标注未核实。
2. **Kokoro 首次 `huggingface_hub` 下载大文件停滞（0 字节）**：HF 镜像 LFS 经 hub 下载不推进；改用 `curl -L -C -` 直连 resolve URL，312MB 权重与音色下载成功（约 10 分钟，速度约 0.3–1.5MB/s）。
3. **Kokoro 本地目录加载报错两次**：① 0.9.4 校验 repo_id 不接受本地绝对路径；② `KModel.MODEL_NAMES[repo_id]` 只认 canonical id。最终保留 `hexgrad/Kokoro-82M` 作为 repo_id（用于版本/文件名映射），monkeypatch `hf_hub_download` 重定向到本地权重目录，合成成功。
4. **Piper 中文依赖链缺失（依次解决）**：`unicode_rbnf` 缺失；g2pW 资源下载超时（手动 curl 下载 `g2pw.tar.gz` 并解压）；缺中文查表文件（`g2pw --no-deps`）；缺 `transformers` 分词器（经 hf-mirror 拉 `bert-base-chinese`）；`sentence_stream` 未打进 wheel（调研目录补最小切句实现）。最终合成成功；**该样音已按要求删除，不随包分发**。
5. **未尝试/未跑通的大模型**：CosyVoice2、Qwen3-TTS、GPT-SoVITS、IndexTTS、F5、Fish、ChatTTS、Spark 等因权重体积、依赖与时间预算未在本轮生成样音，报告仅基于许可证/活跃度/文档做调研，未声称实测音质。

### 10.4 清理说明

- 想回收磁盘：删除整个 `build/voice-research/` 即可（约 4GB，其中 `uv-cache` 约 2.1GB、`models` 约 698MB、三个 venv 约 1.2GB）。该目录已被 `.gitignore` 的 `build/` 规则忽略，删除不影响项目。
- 想保留样音与报告：`docs/voice-research/` 下的 `REPORT.md`、`candidates.json`、`samples/` 是本次交付，建议保留。
- 本轮未执行任何 `git add/commit/push`，未修改 `.gitignore`；未启动/修改网页服务或任何渲染进程。

---

## 附：本次改动文件清单（仅允许的两个目录）

新增（`docs/voice-research/`）：

- `REPORT.md`
- `candidates.json`
- `samples/00_baseline_edge-tts_yunxi.mp3`
- `samples/02_kokoro-zf_xiaobei.wav`
- `samples/02b_kokoro-zm_yunxi.wav`
- ~~`samples/03_piper-zh_CN-huayan-medium.wav`~~（曾生成，**已按要求删除，未随仓库与发行包分发**）

新增（`build/voice-research/`，已被 gitignore，含脚本、日志、隔离 venv、模型与缓存）：

- `sentence.txt`、`gen_edge.py`、`gen_kokoro.py`、`gen_piper.py`、`check_audio.py`、`sentence_stream.py`
- `run_edge.ps1`、`run_kokoro.ps1`、`run_kokoro2.ps1`、`run_piper.ps1`、`run_piper2.ps1`、`run_piper3.ps1`、`dl_kokoro.ps1`、`dl_g2pw.ps1`
- `fetch_gh.ps1`、`fetch_meta.ps1`、`fetch_licenses.ps1`、`fetch_weights.ps1`
- `meta/`、`licenses/`、`weights/`、`logs/`、`models/`、`venv-edge/`、`venv-kokoro/`、`venv-piper/`、`uv-cache/`、`pythons/`

**未改动 `scripts/`、`src/`、`config/`、`examples/`、`web/`、`out/`、`docs/screenshots/`、`docs/style-tests/`、`package.json`、`README.md`、`.gitignore`、`使用指南.md`、`CHANGELOG.md` 等任何现有文件；未做 git 操作。**

> 等待霸霸试听确认后，再由主代理决定是否把选中的工具接入 `scripts/tts.py` / 配音管线与网页音色列表；在此之前不进行接入改动。
