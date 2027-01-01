#!/usr/bin/env node
/**
 * 像素风讲解视频模板工具 —— 一键渲染管线
 *
 *   node scripts/render.mjs --script examples/example.json
 *   node scripts/render.mjs --script examples/example.json --scene s2
 *   node scripts/render.mjs --script examples/example.json --out out/custom.mp4 --theme pixel_grid_mint
 *
 * 流程：解析/校验脚本 → 规范化文本槽位 → 解析素材（缺失用占位图并输出清单）
 *      → 逐句 TTS（真实时长）→ 场景时间轴/字幕时间戳 → Remotion 逐场景渲染 H.264 片段
 *      → FFmpeg 拼接片段（-c copy）+ 拼接场景音轨（WAV 采样精确）→ AAC 封装 → 校验输出
 *
 * 局部重渲染：每个场景片段以内容哈希命名缓存；--scene s2 只重跑 s2 的 TTS 与视频片段，
 * 其余场景直接复用缓存片段，最后快速拼接出成片。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const PIPELINE_VERSION = 6;
const DEFAULTS = {voice: 'zh-CN-YunxiNeural', rate: '+0%', lead: 0.25, gap: 0.16, tail: 0.55, crf: 16};

/* ------------------------------------------------------------------ 工具函数 */
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const pad2 = (n) => String(n).padStart(2, '0');
const toPosix = (p) => p.split(path.sep).join('/');
const rel = (p) => toPosix(path.relative(ROOT, p));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf-8'));
const chars = (s) => Array.from(String(s ?? ''));

const log = (tag, msg) => console.log(`\x1b[36m[${tag}]\x1b[0m ${msg}`);
const warn = (msg) => {
  warnings.push(msg);
  console.warn(`\x1b[33m[warn]\x1b[0m ${msg}`);
};
const warnings = [];

const parseArgs = (argv) => {
  const out = {script: null, scene: null, out: null, voice: null, rate: null, theme: null, force: false, crf: null, concurrency: null};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    const key = eq >= 0 ? a.slice(2, eq) : a.slice(2);
    let val = eq >= 0 ? a.slice(eq + 1) : null;
    if (val === null) {
      if (key === 'force') {
        out.force = true;
        continue;
      }
      val = argv[i + 1];
      i += 1;
    }
    if (key === 'force') out.force = val !== 'false';
    else if (key === 'script') out.script = val;
    else if (key === 'scene') out.scene = val;
    else if (key === 'out') out.out = val;
    else if (key === 'voice') out.voice = val;
    else if (key === 'rate') out.rate = val;
    else if (key === 'theme') out.theme = val;
    else if (key === 'crf') out.crf = Number(val);
    else if (key === 'concurrency') out.concurrency = Number(val);
    else if (key === 'help' || key === 'h') {
      console.log('用法: node scripts/render.mjs --script <脚本.json> [--scene s2[,s3]] [--out out/xxx.mp4] [--voice zh-CN-YunxiNeural] [--rate +0%] [--theme pixel_grid_orange] [--force] [--crf 16]');
      process.exit(0);
    } else {
      throw new Error(`未知参数 --${key}（--help 查看用法）`);
    }
  }
  return out;
};

/* ------------------------------------------------------------------ 二进制定位 */
const findFfmpeg = () => {
  const map = {
    'win32-x64': '@remotion/compositor-win32-x64-msvc',
    'win32-arm64': '@remotion/compositor-win32-arm64-msvc',
    'darwin-arm64': '@remotion/compositor-darwin-arm64',
    'darwin-x64': '@remotion/compositor-darwin-x64',
    'linux-x64': '@remotion/compositor-linux-x64-gnu',
    'linux-arm64': '@remotion/compositor-linux-arm64-gnu',
  };
  const pkg = map[`${process.platform}-${process.arch}`];
  if (!pkg) throw new Error(`未适配当前平台的 FFmpeg 定位：${process.platform}-${process.arch}`);
  const pkgJson = require.resolve(`${pkg}/package.json`);
  const dir = path.dirname(pkgJson);
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const probe = process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
  const ffmpeg = path.join(dir, exe);
  const ffprobe = path.join(dir, probe);
  if (!fs.existsSync(ffmpeg)) throw new Error(`找不到 Remotion 自带的 FFmpeg：${ffmpeg}`);
  return {ffmpeg, ffprobe};
};

const findBrowser = () => {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) ?? null;
};

const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, {encoding: 'utf-8', ...opts});
  if (r.error) throw r.error;
  if (r.status !== 0) {
    throw new Error(`命令失败 (${r.status}): ${path.basename(cmd)} ${args.slice(0, 6).join(' ')}\n${(r.stderr || r.stdout || '').slice(-1500)}`);
  }
  return r.stdout;
};

/* ------------------------------------------------------------------ 文本槽位规范化 */
const clampText = (value, max, where, fallback = '') => {
  let s = String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) s = fallback;
  const arr = chars(s);
  if (arr.length > max) {
    const cut = arr.slice(0, max - 1).join('') + '…';
    warn(`${where} 超过 ${max} 字上限，已截断为「${cut}」`);
    return cut;
  }
  return s;
};

const normalizeScenes = (rawScript, themes, limits) => {
  const themeName = rawScript.theme && themes[rawScript.theme] ? rawScript.theme : 'pixel_grid_orange';
  if (rawScript.theme && !themes[rawScript.theme]) warn(`未知 theme "${rawScript.theme}"，回退到 pixel_grid_orange`);
  if (!Array.isArray(rawScript.scenes) || rawScript.scenes.length === 0) {
    throw new Error('脚本缺少非空 scenes 数组');
  }
  const seen = new Set();
  return rawScript.scenes.map((raw, idx) => {
    const id = String(raw.id ?? `s${idx + 1}`).trim();
    if (!id) throw new Error(`第 ${idx + 1} 个场景缺少 id`);
    if (seen.has(id)) throw new Error(`场景 id 重复：${id}`);
    seen.add(id);
    const where = id;
    const narration = String(raw.narration ?? '').trim();
    if (!narration) throw new Error(`场景 ${id} 缺少 narration（v1 每个场景都需要配音台词）`);
    if (narration.length > 400) warn(`场景 ${id} narration 较长（${narration.length} 字），建议拆成 2 个场景`);

    const section = clampText(raw.section, limits.section, `${where}.section`, `${pad2(idx + 1)} / SCENE`);
    const type = raw.type;

    if (type === 'section_title') {
      const L = limits.section_title;
      return {
        narration,
        data: {
          id,
          type,
          section,
          title: clampText(raw.title, L.title, `${where}.title`, '未命名标题'),
          subtitle: clampText(raw.subtitle, L.subtitle, `${where}.subtitle`, ''),
          mascot: clampText(raw.mascot || themes[themeName].mascot.default, L.mascot, `${where}.mascot`),
        },
      };
    }

    if (type === 'compare_cards') {
      const L = limits.compare_cards;
      const rawCards = Array.isArray(raw.cards) ? raw.cards : [];
      if (rawCards.length < 2) throw new Error(`场景 ${id} 的 compare_cards 需要恰好 2 张卡片（当前 ${rawCards.length} 张）`);
      if (rawCards.length > 2) warn(`场景 ${id} 的 compare_cards 只取前 2 张卡片，忽略多余 ${rawCards.length - 2} 张`);
      const cards = rawCards.slice(0, L.cards).map((rc, ci) => {
        const cw = `${where}.cards[${ci}]`;
        const fallbackTint = ci === 0 ? 'mint' : 'amber';
        let tint = String(rc.tint ?? fallbackTint);
        if (!themes[themeName].tints[tint] || !L.tints.includes(tint)) {
          warn(`${cw}.tint "${tint}" 不受支持，已回退为 ${fallbackTint}`);
          tint = fallbackTint;
        }
        const title = clampText(rc.title, L.title, `${cw}.title`, '未命名');
        return {
          title,
          sub: clampText(rc.sub, L.sub, `${cw}.sub`, ''),
          icon: clampText(rc.icon || 'placeholder', L.icon, `${cw}.icon`),
          illustration: rc.illustration ? clampText(rc.illustration, L.illustration, `${cw}.illustration`) : '',
          tint,
          caption_title: clampText(rc.caption_title, L.caption_title, `${cw}.caption_title`, title),
          caption_desc: clampText(rc.caption_desc, L.caption_desc, `${cw}.caption_desc`, ''),
        };
      });
      return {narration, data: {id, type, section, cards}};
    }

    if (type === 'metaphor_ui') {
      const L = limits.metaphor_ui;
      const rl = raw.left ?? {};
      const rr = raw.right ?? {};
      let options = Array.isArray(rr.options) ? rr.options.map((o) => String(o ?? '').trim()).filter(Boolean) : [];
      if (options.length > L.options_max) {
        warn(`${where}.right.options 最多 ${L.options_max} 个，已丢弃多余 ${options.length - L.options_max} 个`);
        options = options.slice(0, L.options_max);
      }
      options = options.map((o, oi) => clampText(o, L.option, `${where}.right.options[${oi}]`));
      let tags = Array.isArray(rr.footer_tags) ? rr.footer_tags.map((t) => String(t ?? '').trim()).filter(Boolean) : [];
      if (tags.length > L.footer_tags_max) {
        warn(`${where}.right.footer_tags 最多 ${L.footer_tags_max} 个，已丢弃多余 ${tags.length - L.footer_tags_max} 个`);
        tags = tags.slice(0, L.footer_tags_max);
      }
      tags = tags.map((t, ti) => clampText(t, L.footer_tag, `${where}.right.footer_tags[${ti}]`));
      return {
        narration,
        data: {
          id,
          type,
          section,
          left: {
            label: clampText(rl.label, L.left_label, `${where}.left.label`, '比喻示意'),
            scene_asset: clampText(rl.scene_asset || 'ramen_shop_cat', L.scene_asset, `${where}.left.scene_asset`),
          },
          right: {
            header_left: clampText(rr.header_left, L.header_left, `${where}.right.header_left`, 'GUI'),
            header_right: clampText(rr.header_right, L.header_right, `${where}.right.header_right`, '界面'),
            item_asset: clampText(rr.item_asset || 'ramen_bowl', L.item_asset, `${where}.right.item_asset`),
            item_title: clampText(rr.item_title, L.item_title, `${where}.right.item_title`, '示例项目'),
            options,
            cta: clampText(rr.cta, L.cta, `${where}.right.cta`, '确认'),
            footer_tags: tags,
          },
        },
      };
    }

    if (type === 'summary') {
      const L = limits.summary;
      let rawPoints = Array.isArray(raw.points) ? raw.points.map((p) => String(p ?? '').trim()).filter(Boolean) : [];
      if (rawPoints.length < L.points_min) {
        throw new Error(`场景 ${id} 的 summary 至少需要 ${L.points_min} 个要点（当前 ${rawPoints.length} 个）`);
      }
      if (rawPoints.length > L.points_max) {
        warn(`场景 ${id} 的 summary 最多 ${L.points_max} 个要点，已丢弃多余 ${rawPoints.length - L.points_max} 个`);
        rawPoints = rawPoints.slice(0, L.points_max);
      }
      const points = rawPoints.map((p, pi) => clampText(p, L.point, `${where}.points[${pi}]`));
      return {
        narration,
        data: {
          id,
          type,
          section,
          title: clampText(raw.title, L.title, `${where}.title`, '本集要点'),
          points,
          closing: clampText(raw.closing, L.closing, `${where}.closing`, ''),
          mascot: clampText(raw.mascot || themes[themeName].mascot.default, L.mascot, `${where}.mascot`),
        },
      };
    }

    throw new Error(`场景 ${id} 的 type "${type}" 不受支持（可选：section_title / compare_cards / metaphor_ui / summary）`);
  });
};

/* ------------------------------------------------------------------ 旁白切分（句级 TTS 单元） */
const stripDisplay = (s) => {
  const stripped = s.replace(/[\s，,、；;。.：:]+$/u, '').trim();
  return stripped || s.trim();
};

const splitCaptionUnits = (narration, softChars) => {
  const clean = narration.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  const sentences = clean.match(/[^。！？!?；;…]+[。！？!?；;…]*/gu) ?? [clean];
  const units = [];
  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (chars(sentence).length <= softChars) {
      units.push({tts: sentence, display: stripDisplay(sentence)});
      continue;
    }
    // 过长句：按逗号/顿号/冒号切分为小句，贪心打包成不超过 softChars 的字幕—配音单元
    const clauses = sentence.match(/[^，,、：:]+[，,、：:]*/gu) ?? [sentence];
    let pending = '';
    const flush = () => {
      const t = pending.trim();
      if (t) units.push({tts: t, display: stripDisplay(t)});
      pending = '';
    };
    for (let clause of clauses) {
      clause = clause.trim();
      if (!clause) continue;
      if (chars(clause).length > softChars) {
        flush();
        const arr = chars(clause);
        while (arr.length > softChars) {
          const chunk = arr.splice(0, softChars).join('');
          units.push({tts: chunk, display: stripDisplay(chunk)});
        }
        pending = arr.join('');
        continue;
      }
      if (chars(pending).length + chars(clause).length <= softChars) {
        pending += clause;
      } else {
        flush();
        pending = clause;
      }
    }
    flush();
  }
  return units;
};

/* ------------------------------------------------------------------ 素材解析 */
const collectRefs = (scene, theme) => {
  const refs = [{id: theme.mascot.avatar, where: 'topBar.avatar'}];
  if (scene.type === 'section_title') {
    refs.push({id: scene.mascot, where: `${scene.id}.mascot`});
  } else if (scene.type === 'compare_cards') {
    scene.cards.forEach((c, i) => {
      refs.push({id: c.icon, where: `${scene.id}.cards[${i}].icon`});
      if (c.illustration) refs.push({id: c.illustration, where: `${scene.id}.cards[${i}].illustration`});
    });
  } else if (scene.type === 'metaphor_ui') {
    refs.push({id: scene.left.scene_asset, where: `${scene.id}.left.scene_asset`});
    refs.push({id: scene.right.item_asset, where: `${scene.id}.right.item_asset`});
  } else if (scene.type === 'summary') {
    refs.push({id: scene.mascot, where: `${scene.id}.mascot`});
  }
  return refs;
};

const buildAssetResolver = (manifest) => {
  const placeholderEntry = manifest.assets._placeholder;
  const placeholder = {src: `assets/${placeholderEntry.file}`, w: placeholderEntry.w, h: placeholderEntry.h, blink: undefined};
  const missing = new Map();
  const resolve = (id, where) => {
    const e = manifest.assets[id];
    if (id && e && fs.existsSync(path.join(ROOT, 'assets', e.file))) {
      return {
        src: `assets/${e.file}`,
        w: e.w,
        h: e.h,
        ...(e.blink ? {blink: `assets/${e.blink}`} : {}),
      };
    }
    missing.set(id, [...(missing.get(id) ?? []), where]);
    return {...placeholder};
  };
  return {placeholder, resolve, missing};
};

const copyDirFiles = (srcDir, dstDir) => {
  fs.mkdirSync(dstDir, {recursive: true});
  for (const ent of fs.readdirSync(srcDir, {withFileTypes: true})) {
    const s = path.join(srcDir, ent.name);
    const d = path.join(dstDir, ent.name);
    if (ent.isDirectory()) {
      copyDirFiles(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
};

const syncAssetsToPublic = () => {
  const src = path.join(ROOT, 'assets');
  const dst = path.join(ROOT, 'public', 'assets');
  copyDirFiles(path.join(src, 'sprites'), path.join(dst, 'sprites'));
  fs.copyFileSync(path.join(src, 'manifest.json'), path.join(dst, 'manifest.json'));
};

/* ------------------------------------------------------------------ TTS 调用 */
const runTts = (jobsPath, resultPath, ffmpeg) => {
  const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  const r = spawnSync(py, [path.join(__dirname, 'tts.py'), jobsPath, resultPath], {encoding: 'utf-8', cwd: ROOT});
  if (r.error) {
    throw new Error(`无法启动 Python（${py}）：${r.error.message}。请安装 Python 并执行 pip install edge-tts`);
  }
  if (r.status !== 0) {
    throw new Error(`TTS 失败：\n${(r.stderr || r.stdout || '').slice(-2000)}`);
  }
  if (r.stderr && r.stderr.trim()) console.warn(r.stderr.trim());
  return readJson(resultPath);
};

/* ------------------------------------------------------------------ 主流程 */
const main = async () => {
  const t0 = Date.now();
  const args = parseArgs(process.argv.slice(2));
  if (!args.script) {
    console.error('缺少 --script <脚本.json>（--help 查看用法）');
    process.exit(2);
  }
  const scriptPath = path.resolve(process.cwd(), args.script);
  if (!fs.existsSync(scriptPath)) throw new Error(`脚本不存在：${scriptPath}`);
  const rawScript = readJson(scriptPath);
  const themes = readJson(path.join(ROOT, 'config/themes.json'));
  const aspects = readJson(path.join(ROOT, 'config/aspects.json'));
  const limits = readJson(path.join(ROOT, 'config/limits.json'));
  const {ffmpeg, ffprobe} = findFfmpeg();

  // ---- 1. 规范化脚本
  let themeName = rawScript.theme && themes[rawScript.theme] ? rawScript.theme : 'pixel_grid_orange';
  if (args.theme) {
    if (!themes[args.theme]) throw new Error(`--theme "${args.theme}" 不存在（可选：${Object.keys(themes).join(' / ')}）`);
    themeName = args.theme;
  }
  const theme = themes[themeName];
  const aspectKey = rawScript.aspect || '16:9';
  const aspect = aspects[aspectKey];
  if (!aspect) throw new Error(`未知 aspect "${aspectKey}"（可选：${Object.keys(aspects).join(' / ')}）`);
  if (!aspect.enabled) {
    const openKeys = Object.keys(aspects).filter((k) => aspects[k].enabled);
    throw new Error(`画幅 "${aspectKey}" 尚未开放（config/aspects.json 中 enabled=false）。当前可用画幅：${openKeys.join(' / ')}。`);
  }
  const voice = args.voice || rawScript.voice || DEFAULTS.voice;
  const rate = args.rate || rawScript.rate || DEFAULTS.rate;
  const fps = aspect.fps;
  const width = aspect.width;
  const height = aspect.height;

  log('1/6', `脚本 ${path.basename(scriptPath)} · theme=${themeName} · aspect=${aspectKey} (${width}x${height}@${fps}) · voice=${voice} ${rate}`);
  const scenes = normalizeScenes(rawScript, themes, limits);

  // ---- 2. 素材解析 + 同步
  syncAssetsToPublic();
  const manifest = readJson(path.join(ROOT, 'assets/manifest.json'));
  const {placeholder, resolve, missing} = buildAssetResolver(manifest);
  const sceneAssets = new Map();
  for (const {data} of scenes) {
    const map = {};
    for (const ref of collectRefs(data, theme)) {
      map[ref.id] = resolve(ref.id, ref.where);
    }
    sceneAssets.set(data.id, map);
  }
  if (missing.size > 0) {
    for (const [id, wheres] of missing.entries()) {
      warn(`缺失素材 "${id}"（引用位置：${wheres.join(', ')}）→ 已使用占位像素图 _placeholder.png，渲染继续`);
    }
  }
  log('2/6', `场景 ${scenes.length} 个 · 素材引用 ${new Set(scenes.flatMap((s) => collectRefs(s.data, theme).map((r) => r.id))).size} 种${missing.size ? ` · 缺失 ${missing.size} 种（已占位）` : ''}`);

  // ---- 3. 缓存/时间轴准备
  const scriptKey = path.basename(scriptPath).replace(/\.json$/i, '');
  const buildDir = path.join(ROOT, 'build', scriptKey);
  const clipsDir = path.join(buildDir, 'clips');
  fs.mkdirSync(clipsDir, {recursive: true});
  const timelinePath = path.join(buildDir, 'timeline.json');
  const prev = fs.existsSync(timelinePath) ? readJson(timelinePath) : null;
  const prevById = new Map((prev?.scenes ?? []).map((e) => [e.id, e]));

  const targets = args.scene ? args.scene.split(',').map((s) => s.trim()).filter(Boolean) : null;
  if (targets) {
    const ids = scenes.map((s) => s.data.id);
    const bad = targets.filter((t) => !ids.includes(t));
    if (bad.length) throw new Error(`--scene 指定了不存在的场景 id：${bad.join(', ')}（脚本包含：${ids.join(', ')}）`);
  }

  const contentKeyOf = (sceneEntry) => {
    const data = sceneEntry.data;
    const refs = collectRefs(data, theme).map((r) => ({id: r.id, entry: sceneAssets.get(data.id)[r.id] ?? placeholder}));
    return sha256(JSON.stringify({v: PIPELINE_VERSION, data, refs, themeName, aspectKey, voice, rate, lead: DEFAULTS.lead, gap: DEFAULTS.gap, tail: DEFAULTS.tail, softChars: aspect.caption.softChars}));
  };

  const needTts = [];
  const finalEntries = new Map();
  for (const sc of scenes) {
    const id = sc.data.id;
    const isTarget = !targets || targets.includes(id);
    const contentKey = contentKeyOf(sc);
    const p = prevById.get(id);
    const prevClipOk = p && p.clip && fs.existsSync(path.join(ROOT, p.clip));
    const prevAudioOk = p && p.audio && fs.existsSync(path.join(ROOT, 'public', p.audio));
    if (!isTarget && p && prevClipOk && prevAudioOk) {
      if (p.contentKey !== contentKey) {
        warn(`场景 ${id} 的脚本内容与上次时间轴不一致，但未在 --scene 中：按局部重渲染约定沿用旧片段（要更新请把 ${id} 加入 --scene 或不带 --scene 全量渲染）`);
      }
      finalEntries.set(id, {...p, _cached: true});
      continue;
    }
    needTts.push({sc, contentKey, isTarget, forceRender: Boolean(targets) || args.force});
  }

  // ---- 4. TTS + 时间轴
  if (needTts.length > 0) {
    const jobs = {
      ffmpeg,
      voice,
      rate,
      cacheDir: path.join(ROOT, 'build', 'cache', 'tts'),
      publicDir: path.join(ROOT, 'public'),
      lead: DEFAULTS.lead,
      gap: DEFAULTS.gap,
      tail: DEFAULTS.tail,
      scenes: needTts.map(({sc}) => ({
        id: sc.data.id,
        fps,
        minSeconds: aspect.minSceneSeconds,
        units: splitCaptionUnits(sc.narration, aspect.caption.softChars),
      })),
    };
    const jobsPath = path.join(buildDir, 'tts-jobs.json');
    const resultPath = path.join(buildDir, 'tts-result.json');
    fs.writeFileSync(jobsPath, JSON.stringify(jobs, null, 2));
    log('3/6', `TTS 合成 ${needTts.length} 个场景（${needTts.map((n) => n.sc.data.id).join(', ')}）…`);
    const ttsRes = runTts(jobsPath, resultPath, ffmpeg);
    for (const item of needTts) {
      const {sc, contentKey, forceRender} = item;
      const id = sc.data.id;
      const tr = ttsRes.scenes[id];
      if (!tr) throw new Error(`TTS 结果缺少场景 ${id}`);
      const hash = sha256(JSON.stringify({contentKey, audioHash: tr.audioHash, frames: tr.frames, sentences: tr.sentences})).slice(0, 10);
      const clipAbs = path.join(clipsDir, `${id}-${hash}.mp4`);
      const entry = {
        id,
        data: sc.data,
        narration: sc.narration,
        units: jobs.scenes.find((j) => j.id === id).units,
        sentences: tr.sentences,
        frames: tr.frames,
        durationSeconds: tr.durationSeconds,
        audio: tr.audio,
        audioHash: tr.audioHash,
        contentKey,
        hash,
        clip: rel(clipAbs),
        assets: sceneAssets.get(id),
      };
      const clipExists = fs.existsSync(clipAbs);
      entry._cached = clipExists && !forceRender;
      if (clipExists && !forceRender) entry._cachedRender = true;
      finalEntries.set(id, entry);
      const sents = tr.sentences.map((s) => `${s.start.toFixed(2)}s「${s.text}」`).join(' ');
      log('tts', `${id}: ${tr.durationSeconds.toFixed(2)}s / ${tr.frames} 帧 · ${tr.sentences.length} 句 → ${sents}`);
    }
  } else {
    log('3/6', '全部场景命中既有音频/片段缓存，跳过 TTS');
  }

  // 按脚本顺序整理 & 写回时间轴
  const ordered = scenes.map((s) => finalEntries.get(s.data.id));
  let cursorFrame = 0;
  for (const e of ordered) {
    e.startFrame = cursorFrame;
    cursorFrame += e.frames;
  }
  const timeline = {
    script: rel(scriptPath),
    theme: themeName,
    aspect: aspectKey,
    voice,
    rate,
    fps,
    width,
    height,
    totalFrames: cursorFrame,
    totalSeconds: Number((cursorFrame / fps).toFixed(3)),
    updatedAt: new Date().toISOString(),
    scenes: ordered.map(({_cached, _cachedRender, ...rest}) => rest),
  };
  fs.writeFileSync(timelinePath, JSON.stringify(timeline, null, 2));

  // ---- 5. 渲染变动的场景片段
  const dirty = ordered.filter((e) => !e._cached && !e._cachedRender);
  const cachedCount = ordered.length - dirty.length;
  if (dirty.length > 0) {
    log('4/6', `Remotion 渲染片段：${dirty.map((e) => e.id).join(', ')}${cachedCount ? `（复用缓存 ${cachedCount} 个）` : ''}…`);
    const {bundle} = await import('@remotion/bundler');
    const {selectComposition, renderMedia} = await import('@remotion/renderer');
    const browserExecutable = findBrowser();
    if (!browserExecutable) log('render', '未找到本机 Chrome/Edge，将使用 Remotion 自动下载的 Headless Shell');
    const tBundle = Date.now();
    const serveUrl = await bundle({
      entryPoint: path.join(ROOT, 'src', 'index.ts'),
      publicDir: path.join(ROOT, 'public'),
      onProgress: () => undefined,
    });
    log('render', `bundle 完成（${((Date.now() - tBundle) / 1000).toFixed(1)}s）${browserExecutable ? ` · browser=${path.basename(browserExecutable)}` : ''}`);
    for (const e of dirty) {
      const props = {
        scene: {
          ...e.data,
          index: ordered.indexOf(e),
          total: ordered.length,
          startFrame: e.startFrame,
          durationInFrames: e.frames,
          audio: e.audio,
          sentences: e.sentences,
        },
        themeName,
        aspect: aspectKey,
        width,
        height,
        fps,
        assets: e.assets,
        placeholder,
      };
      const clipAbs = path.join(ROOT, e.clip);
      const tScene = Date.now();
      // 单场景渲染最多尝试 3 次：本机 Chrome 偶发 "Visited ... but got no response" 之类的瞬时失败时自动重试
      const maxAttempts = 3;
      for (let attempt = 1; ; attempt++) {
        try {
          const composition = await selectComposition({
            serveUrl,
            id: 'PixelScene',
            inputProps: props,
            browserExecutable,
            logLevel: 'error',
          });
          let lastPrint = 0;
          await renderMedia({
            composition,
            serveUrl,
            codec: 'h264',
            outputLocation: clipAbs,
            inputProps: props,
            crf: args.crf ?? DEFAULTS.crf,
            pixelFormat: 'yuv420p',
            imageFormat: 'png',
            concurrency: args.concurrency ?? null,
            browserExecutable,
            logLevel: 'error',
            onProgress: ({progress}) => {
              const now = Date.now();
              if (now - lastPrint > 4000) {
                lastPrint = now;
                process.stdout.write(`    · ${e.id} 渲染中 ${(progress * 100).toFixed(0)}%\n`);
              }
            },
          });
          break;
        } catch (err) {
          const reason = String(err?.message || err).split('\n')[0].slice(0, 160);
          if (attempt >= maxAttempts) throw err;
          const waitMs = attempt === 1 ? 2500 : 5000;
          log('render', `${e.id} 第 ${attempt} 次渲染失败（${reason}），${waitMs / 1000}s 后重试（${attempt}/${maxAttempts - 1}）…`);
          await new Promise((r) => setTimeout(r, waitMs));
        }
      }
      e._cached = false;
      log('render', `${e.id} 片段完成 ${e.frames} 帧 / ${(e.frames / fps).toFixed(2)}s（${((Date.now() - tScene) / 1000).toFixed(1)}s）→ ${e.clip}`);
    }
  } else {
    log('4/6', `全部 ${ordered.length} 个场景片段命中缓存，无需重新渲染`);
  }

  // ---- 6. 拼接 + 封装 + 校验
  log('5/6', 'FFmpeg 拼接场景片段与场景音轨…');
  for (const e of ordered) {
    const clipAbs = path.join(ROOT, e.clip);
    if (!fs.existsSync(clipAbs)) throw new Error(`片段缺失：${e.clip}（请去掉 --scene 重新渲染）`);
    if (!fs.existsSync(path.join(ROOT, 'public', e.audio))) throw new Error(`场景音轨缺失：${e.audio}`);
  }
  const listFile = path.join(buildDir, 'concat.txt');
  fs.writeFileSync(listFile, ordered.map((e) => `file '${path.join(ROOT, e.clip).replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n') + '\n');
  const videoOnly = path.join(buildDir, 'video-only.mp4');
  run(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', videoOnly]);

  const finalWav = path.join(buildDir, 'audio-final.wav');
  const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  const audioLog = run(py, [path.join(__dirname, 'mux_audio.py'), finalWav, ...ordered.map((e) => path.join(ROOT, 'public', e.audio))], {cwd: ROOT});
  if (audioLog.trim()) console.log('    ' + audioLog.trim());

  const outPath = args.out ? path.resolve(process.cwd(), args.out) : path.join(ROOT, 'out', `${scriptKey}.mp4`);
  fs.mkdirSync(path.dirname(outPath), {recursive: true});
  const outTmp = path.join(buildDir, 'final-tmp.mp4');
  run(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-i', videoOnly, '-i', finalWav, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-shortest', '-movflags', '+faststart', outTmp]);
  fs.rmSync(outPath, {force: true});
  fs.renameSync(outTmp, outPath);

  // 校验：ffprobe
  const probeRaw = run(ffprobe, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', outPath]);
  const probe = JSON.parse(probeRaw);
  const v = probe.streams.find((s) => s.codec_type === 'video');
  const a = probe.streams.find((s) => s.codec_type === 'audio');
  if (!v || !a) throw new Error('成片缺少视频或音频流');
  if (Number(v.width) !== width || Number(v.height) !== height) throw new Error(`成片分辨率异常：${v.width}x${v.height}`);
  const dur = Number(probe.format.duration);
  const sizeMB = Number(probe.format.size) / 1024 / 1024;
  log('6/6', '成片校验通过');
  console.log('');
  console.log(`\x1b[32m✓ 完成\x1b[0m  ${rel(outPath) || outPath}`);
  console.log(`  ${v.codec_name} ${v.width}x${v.height} @ ${v.r_frame_rate} fps · ${a.codec_name} ${a.sample_rate}Hz ${a.channels}ch · 时长 ${dur.toFixed(2)}s（时间轴 ${(cursorFrame / fps).toFixed(2)}s）· ${sizeMB.toFixed(2)} MB`);
  console.log('  场景明细：');
  ordered.forEach((e, i) => {
    const status = e._cachedRender || e._cached ? '命中缓存' : dirty.includes(e) ? '本次重渲染' : '沿用';
    console.log(`    ${pad2(i + 1)} ${e.id.padEnd(4)} ${String(e.data.type).padEnd(14)} ${String(e.frames).padStart(4)} 帧 ${e.durationSeconds.toFixed(2).padStart(6)}s  ${e.sentences.length} 句  [${status}]`);
  });
  if (warnings.length) {
    console.log(`  提示（${warnings.length} 条）：`);
    warnings.forEach((w) => console.log(`    - ${w}`));
  }
  console.log(`  总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
};

main().catch((err) => {
  console.error(`\x1b[31m✗ ${err?.message || err}\x1b[0m`);
  if (process.env.DEBUG) console.error(err?.stack || '');
  process.exit(1);
});
