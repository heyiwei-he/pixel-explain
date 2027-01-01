#!/usr/bin/env node
/**
 * pixel-explain 网页工作台（v2：16:9 横屏 + 9:16 竖屏；场景页签完全由当前脚本 scenes 驱动）
 *
 *   node scripts/web.mjs            → http://127.0.0.1:4173
 *   PORT=5000 node scripts/web.mjs  → 自定义端口
 *
 * 只依赖 Node 内置模块 + 项目已有依赖（@remotion/bundler、@remotion/renderer）。
 * 提供：元数据（主题包/版式注册表/示例/音色/画幅）、脚本校验、AI 提示词、Remotion 静帧预览、MP4 导出任务（调用 scripts/render.mjs）。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawn, spawnSync} from 'node:child_process';
import {
  normalizeScript,
  collectRefs,
  buildAssetResolver,
  buildPseudoTimeline,
  pickPreviewFrame,
  normalizeText,
} from './lib/preview-core.mjs';
import {loadSceneRegistry, decorateScenes} from './lib/scene-registry.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const WEB_DIR = path.join(ROOT, 'web');
const VOICE_PREVIEW_DIR = path.join(ROOT, 'public', 'voice-previews');
const OUT_DIR = path.join(ROOT, 'out');
const BUILD_WEB = path.join(ROOT, 'build', 'web');
const PREVIEW_DIR = path.join(BUILD_WEB, 'previews');
const SCRIPT_DIR = path.join(BUILD_WEB, 'scripts');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

/* 音色试听：预生成样音（不实时调用 TTS）。句子/语速/说明随 /api/meta 下发，
   前端不硬编码「音色 → 样音文件」映射；样音位于 public/voice-previews/<voiceId>.mp3。 */
const VOICE_PREVIEW_TEXT = '大家好，欢迎来到今天的知识小课堂。今天我们用一分钟，讲清楚 API 到底是什么。';
const VOICE_PREVIEW_RATE = '+0%';
const VOICE_PREVIEW_NOTE = '试听为预生成样音（固定语速 +0%，不实时调用 TTS）';
const voicePreviewUrl = (id) => `/voice-previews/${encodeURIComponent(id)}.mp3`;

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf-8'));
const readJsonSafe = (p, fallback) => {
  try {
    return readJson(p);
  } catch {
    return fallback;
  }
};
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const toPosix = (p) => p.split(path.sep).join('/');
const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');

const loadConfig = () => ({
  themes: readJson(path.join(ROOT, 'config/themes.json')),
  aspects: readJson(path.join(ROOT, 'config/aspects.json')),
  limits: readJson(path.join(ROOT, 'config/limits.json')),
  themePacks: readJsonSafe(path.join(ROOT, 'config/theme-packs.json'), {version: 2, default: 'pixel', packs: []}),
  manifest: readJsonSafe(path.join(ROOT, 'assets/manifest.json'), {assets: {}}),
  pkg: readJsonSafe(path.join(ROOT, 'package.json'), {version: '0.0.0', name: 'pixel-explain'}),
  sceneTypes: loadSceneRegistry(ROOT),
});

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

/** src/ 下所有源码的最大修改时间：样式/主题改动后自动让旧预览失效 */
const codeStamp = () => {
  let max = 0;
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, {withFileTypes: true})) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else max = Math.max(max, fs.statSync(p).mtimeMs);
    }
  };
  try {
    walk(path.join(ROOT, 'src'));
    max = Math.max(max, fs.statSync(path.join(ROOT, 'config/themes.json')).mtimeMs);
  } catch {
    // ignore
  }
  return Math.round(max);
};

/* ------------------------------------------------------------------ 预览静帧渲染 */
let bundlePromise = null;
const getBundle = () => {
  if (!bundlePromise) {
    bundlePromise = (async () => {
      const {bundle} = await import('@remotion/bundler');
      const serveUrl = await bundle({
        entryPoint: path.join(ROOT, 'src', 'index.ts'),
        publicDir: path.join(ROOT, 'public'),
        onProgress: () => undefined,
      });
      return serveUrl;
    })().catch((err) => {
      bundlePromise = null;
      throw err;
    });
  }
  return bundlePromise;
};

const previewStats = {lastMs: 0, count: 0, lastScene: null, lastTheme: null};

const renderPreviewPng = async ({script, theme, sceneId, frame, aspect}) => {
  const cfg = loadConfig();
  let raw = script;
  if (raw && typeof raw === 'object' && typeof aspect === 'string' && aspect) raw = {...raw, aspect};
  const norm = normalizeScript(raw, cfg);
  const themeName = theme && cfg.themes[theme] ? theme : norm.themeName;
  const themeDef = cfg.themes[themeName];
  const aspectDef = cfg.aspects[norm.aspectKey];
  const idx = sceneId ? norm.scenes.findIndex((s) => s.id === sceneId) : 0;
  if (idx < 0) throw new Error(`找不到场景 ${sceneId}`);
  const sc = norm.scenes[idx];
  const fps = aspectDef.fps;
  const width = aspectDef.width;
  const height = aspectDef.height;
  const tl = buildPseudoTimeline(sc.narration, {fps, softChars: aspectDef.caption.softChars, minSeconds: aspectDef.minSceneSeconds});
  const settledFrame = typeof frame === 'number' && Number.isFinite(frame) ? Math.max(0, Math.min(tl.frames - 1, Math.round(frame))) : pickPreviewFrame(tl.frames);

  const {placeholder, resolve} = buildAssetResolver(cfg.manifest, ROOT);
  const assets = {};
  for (const ref of collectRefs(sc.data, themeDef)) {
    assets[ref.id] = resolve(ref.id);
  }
  const props = {
    scene: {
      ...sc.data,
      index: idx,
      total: norm.scenes.length,
      startFrame: 0,
      durationInFrames: tl.frames,
      audio: '',
      sentences: tl.sentences,
    },
    themeName,
    aspect: norm.aspectKey,
    width,
    height,
    fps,
    assets,
    placeholder,
  };
  const stamp = codeStamp();
  const key = sha(JSON.stringify({props, settledFrame, stamp})).slice(0, 20);
  fs.mkdirSync(PREVIEW_DIR, {recursive: true});
  const pngPath = path.join(PREVIEW_DIR, `${key}.png`);
  const existed = fs.existsSync(pngPath);
  if (!existed) {
    const t0 = Date.now();
    const serveUrl = await getBundle();
    const {selectComposition, renderStill} = await import('@remotion/renderer');
    const browserExecutable = findBrowser();
    const composition = await selectComposition({
      serveUrl,
      id: 'PixelScene',
      inputProps: props,
      browserExecutable,
      logLevel: 'error',
    });
    const tmpPath = path.join(PREVIEW_DIR, `${key}.${process.pid}.tmp.png`);
    await renderStill({
      composition,
      serveUrl,
      output: tmpPath,
      inputProps: props,
      frame: settledFrame,
      imageFormat: 'png',
      browserExecutable,
      logLevel: 'error',
    });
    fs.renameSync(tmpPath, pngPath);
    previewStats.lastMs = Date.now() - t0;
    previewStats.count += 1;
    previewStats.lastScene = sc.id;
    previewStats.lastTheme = themeName;
  }
  const sentences = tl.sentences.map((s) => ({text: s.text, start: Number(s.start.toFixed(2)), end: Number(s.end.toFixed(2))}));
  // 清理过旧预览（保留最近 80 张）
  try {
    const files = fs.readdirSync(PREVIEW_DIR).filter((f) => f.endsWith('.png'));
    if (files.length > 80) {
      files
        .map((f) => ({f, t: fs.statSync(path.join(PREVIEW_DIR, f)).mtimeMs}))
        .sort((a, b) => a.t - b.t)
        .slice(0, files.length - 80)
        .forEach(({f}) => fs.rmSync(path.join(PREVIEW_DIR, f), {force: true}));
    }
  } catch {
    // ignore
  }
  return {
    pngPath,
    key,
    meta: {
      sceneId: sc.id,
      sceneType: sc.data.type,
      theme: themeName,
      aspect: norm.aspectKey,
      fps,
      width,
      height,
      frame: settledFrame,
      frames: tl.frames,
      seconds: Number((tl.frames / fps).toFixed(2)),
      sentences,
      estimate: true,
      warnings: norm.warnings,
      cached: existed,
    },
  };
};

/* ------------------------------------------------------------------ 导出任务队列 */
const jobs = new Map();
const queue = [];
let activeJob = null;
// 渲染入口默认是真实管线；仅自动化测试可用环境变量替换为同协议夹具，验证取消/清理逻辑
const RENDER_ENTRY = process.env.PIXEL_WEB_RENDER_ENTRY || path.join(__dirname, 'render.mjs');
const JOB_TMP_ROOT = path.join(BUILD_WEB, 'jobs');
const TTS_CACHE_DIR = path.join(ROOT, 'build', 'cache', 'tts');
const PUBLIC_AUDIO_DIR = path.join(ROOT, 'public', 'generated', 'audio');

const pushLog = (job, line) => {
  const clean = stripAnsi(String(line ?? '')).replace(/\r/g, '').trimEnd();
  if (!clean) return;
  job.log.push(clean);
  if (job.log.length > 600) job.log = job.log.slice(-600);
  // 粗略进度：渲染阶段出现「渲染中 XX%」映射到 35%~92%
  const m = clean.match(/渲染中\s+(\d+)%/);
  if (m) {
    job.phase = 'rendering';
    job.progress = Math.min(92, Math.max(job.progress, 35 + Math.round(Number(m[1]) * 0.57)));
  } else if (/\[1\/6\]/.test(clean)) {
    job.phase = 'normalize';
    job.progress = Math.max(job.progress, 4);
  } else if (/\[2\/6\]/.test(clean)) {
    job.phase = 'assets';
    job.progress = Math.max(job.progress, 8);
  } else if (/\[3\/6\]/.test(clean)) {
    job.phase = 'tts';
    job.progress = Math.max(job.progress, 12);
  } else if (/\[tts\]/.test(clean)) {
    job.phase = 'tts';
    job.progress = Math.max(job.progress, 30);
  } else if (/\[4\/6\]/.test(clean)) {
    job.phase = 'rendering';
    job.progress = Math.max(job.progress, 36);
  } else if (/片段完成/.test(clean)) {
    job.phase = 'rendering';
    job.progress = Math.max(job.progress, 70);
  } else if (/\[5\/6\]/.test(clean)) {
    job.phase = 'muxing';
    job.progress = Math.max(job.progress, 93);
  } else if (/\[6\/6\]/.test(clean)) {
    job.phase = 'verify';
    job.progress = Math.max(job.progress, 98);
  } else if (/✓ 完成/.test(clean)) {
    job.phase = 'done';
    job.progress = 100;
  }
};

const slugify = (raw) => {
  const s = normalizeText(raw ?? '')
    .replace(/[^\u4e00-\u9fffA-Za-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
  return s || 'web-video';
};

/* ------------------------------------------------------------------ 导出取消与产物清理 */
/** 终止子进程树：Windows 用 taskkill /T /F（覆盖 render.mjs → python TTS / ffmpeg / Remotion Chrome），POSIX 杀进程组 */
const killProcessTree = (pid, child) => {
  if (pid && process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {windowsHide: true, stdio: 'ignore'});
  } else if (pid) {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      // ignore
    }
  }
  try {
    child?.kill('SIGKILL');
  } catch {
    // ignore
  }
  if (pid && process.platform !== 'win32') {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // ignore
    }
  }
};

const fileSig = (p) => {
  try {
    const st = fs.statSync(p);
    return `${st.size}:${st.mtimeMs}`;
  } catch {
    return '';
  }
};

/** 记录目录当前文件快照（相对路径 → size:mtime），用于取消时只清理本次新增/改写的产物 */
const snapshotDir = (dir) => {
  const snap = new Map();
  const walk = (d, prefix = '') => {
    if (!fs.existsSync(d)) return;
    for (const ent of fs.readdirSync(d, {withFileTypes: true})) {
      const p = path.join(d, ent.name);
      const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
      if (ent.isDirectory()) walk(p, rel);
      else snap.set(rel, fileSig(p));
    }
  };
  walk(dir);
  return snap;
};

const changedSinceSnapshot = (dir, snap) => {
  const changed = [];
  const walk = (d, prefix = '') => {
    if (!fs.existsSync(d)) return;
    for (const ent of fs.readdirSync(d, {withFileTypes: true})) {
      const p = path.join(d, ent.name);
      const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
      if (ent.isDirectory()) walk(p, rel);
      else if (!snap.has(rel) || snap.get(rel) !== fileSig(p)) changed.push(p);
    }
  };
  walk(dir);
  return changed;
};

/**
 * 清理取消任务留下的临时产物与半成品：
 * - 任务专属暂存目录 build/web/jobs/<jobId>/（渲染只写这里，绝不直接写 out/）
 * - 未被其它任务引用的临时脚本 build/web/scripts/<slug>--<theme>.json
 * - build/<scriptKey>/ 下拼接阶段的中间文件（final-tmp / video-only / audio-final / concat / tts-jobs / tts-result）
 * - 本次任务新增或改写的片段、TTS 缓存与场景音轨（快照对比，旧缓存与 out/ 既有成片一律不动）
 */
const cleanupJobArtifacts = (job) => {
  if (job.tmpDir) {
    try {
      fs.rmSync(job.tmpDir, {recursive: true, force: true});
    } catch {
      // ignore
    }
  }
  if (job.scriptPath) {
    try {
      const inUse = [...jobs.values()].some(
        (j) => j !== job && (j.status === 'queued' || j.status === 'running') && j.scriptPath === job.scriptPath,
      );
      if (!inUse) fs.rmSync(job.scriptPath, {force: true});
    } catch {
      // ignore
    }
  }
  if (!job.cleanup) return; // 排队中取消：尚未开始渲染，无本任务产物
  for (const name of ['final-tmp.mp4', 'video-only.mp4', 'audio-final.wav', 'concat.txt', 'tts-jobs.json', 'tts-result.json', 'timeline.json']) {
    try {
      fs.rmSync(path.join(job.buildDir, name), {force: true});
    } catch {
      // ignore
    }
  }
  const targets = [
    [path.join(job.buildDir, 'clips'), job.cleanup.clips],
    [TTS_CACHE_DIR, job.cleanup.ttsCache],
    [PUBLIC_AUDIO_DIR, job.cleanup.audio],
  ];
  for (const [dir, snap] of targets) {
    for (const f of changedSinceSnapshot(dir, snap)) {
      try {
        fs.rmSync(f, {force: true});
      } catch {
        // ignore
      }
    }
  }
  // 兜底清理 TTS 中断遗留的临时文件
  try {
    if (fs.existsSync(TTS_CACHE_DIR)) {
      for (const f of fs.readdirSync(TTS_CACHE_DIR)) {
        if (/\.(part|dec\.wav)$/i.test(f)) fs.rmSync(path.join(TTS_CACHE_DIR, f), {force: true});
      }
    }
  } catch {
    // ignore
  }
  // 若本任务 build 目录只剩空目录（无旧缓存片段），一并移除空壳
  try {
    const clipsDir = path.join(job.buildDir, 'clips');
    if (fs.existsSync(clipsDir) && fs.readdirSync(clipsDir).length === 0) fs.rmdirSync(clipsDir);
    if (fs.existsSync(job.buildDir) && fs.readdirSync(job.buildDir).length === 0) fs.rmdirSync(job.buildDir);
  } catch {
    // ignore
  }
};

/**
 * 取消任务（幂等）：已结束/已取消再调用只返回当前状态，不报错。
 * 运行中：先标记 cancelled 再杀进程树，随后清理临时产物并释放串行槽位；迟到的子进程 close 事件不会回写 done/error。
 */
const cancelExportJob = (job) => {
  if (!job) return null;
  if (job.status === 'done' || job.status === 'error' || job.status === 'cancelled') {
    return {job, alreadyFinished: true};
  }
  const now = Date.now();
  if (job.status === 'queued') {
    const qi = queue.indexOf(job);
    if (qi >= 0) queue.splice(qi, 1);
    job.status = 'cancelled';
    job.phase = 'cancelled';
    job.cancelled = true;
    job.cancelledAt = now;
    job.endedAt = now;
    pushLog(job, '✗ 已取消导出（排队中取消，未开始渲染）');
    cleanupJobArtifacts(job);
    return {job, alreadyFinished: false};
  }
  if (job.status === 'running') {
    job.cancelled = true;
    job.status = 'cancelled';
    job.phase = 'cancelled';
    job.cancelledAt = now;
    job.endedAt = now;
    pushLog(job, '✗ 已取消导出（用户手动取消：已终止渲染子进程树并清理临时产物）');
    const pid = job.pid || job.child?.pid || null;
    killProcessTree(pid, job.child);
    job.child = null;
    cleanupJobArtifacts(job);
    if (activeJob === job) {
      activeJob = null;
      processNext();
    }
    return {job, alreadyFinished: false};
  }
  return {job, alreadyFinished: true};
};

const runJob = (job) => {
  activeJob = job;
  job.status = 'running';
  job.startedAt = Date.now();
  job.phase = 'starting';
  job.progress = 2;
  const scriptKey = path.basename(job.scriptPath).replace(/\.json$/i, '');
  job.buildDir = path.join(ROOT, 'build', scriptKey);
  fs.mkdirSync(job.tmpDir, {recursive: true});
  // 渲染开始前记录缓存快照：取消时只清理本次新增/改写的片段、TTS 缓存与音轨
  job.cleanup = {
    clips: snapshotDir(path.join(job.buildDir, 'clips')),
    ttsCache: snapshotDir(TTS_CACHE_DIR),
    audio: snapshotDir(PUBLIC_AUDIO_DIR),
  };
  const args = [
    RENDER_ENTRY,
    '--script',
    job.scriptPath,
    // 只渲染到任务专属暂存路径，成功后再原子落盘到 out/；取消不会在 out/ 留半成品或破坏旧成片
    '--out',
    job.stagingPath,
    '--theme',
    job.theme,
    '--voice',
    job.voice,
    '--rate',
    job.rate,
  ];
  if (job.scenes) args.push('--scene', job.scenes);
  pushLog(job, `$ node scripts/render.mjs --script ${path.relative(ROOT, job.scriptPath)} --out ${path.relative(ROOT, job.outPath)} --theme ${job.theme}`);
  const child = spawn(process.execPath, args, {
    cwd: ROOT,
    env: process.env,
    windowsHide: true,
    detached: process.platform !== 'win32',
  });
  job.child = child;
  job.pid = child.pid;
  const onData = (buf) => {
    for (const line of String(buf).split(/\r?\n/)) pushLog(job, line);
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  child.on('error', (err) => {
    if (job.cancelled || job.status === 'cancelled') return;
    job.status = 'error';
    job.phase = 'error';
    job.error = `无法启动渲染进程：${err.message}`;
    job.endedAt = Date.now();
    try {
      fs.rmSync(job.tmpDir, {recursive: true, force: true});
    } catch {
      // ignore
    }
    if (activeJob === job) activeJob = null;
    processNext();
  });
  child.on('close', (code) => {
    // 取消后迟到的 close 事件：绝不回写成 done/error，也不重复释放/影响已经接手的下一个任务
    // （临时产物已在 cancelExportJob 中清理；这里只补删该任务专属暂存目录，避免误删下一个任务的缓存）
    if (job.cancelled || job.status === 'cancelled') {
      try {
        fs.rmSync(job.tmpDir, {recursive: true, force: true});
      } catch {
        // ignore
      }
      return;
    }
    job.endedAt = Date.now();
    if (code === 0 && fs.existsSync(job.stagingPath)) {
      try {
        fs.mkdirSync(path.dirname(job.outPath), {recursive: true});
        try {
          fs.renameSync(job.stagingPath, job.outPath);
        } catch {
          fs.copyFileSync(job.stagingPath, job.outPath);
        }
        fs.rmSync(job.tmpDir, {recursive: true, force: true});
        const st = fs.statSync(job.outPath);
        job.status = 'done';
        job.phase = 'done';
        job.progress = 100;
        job.result = {
          file: toPosix(path.relative(OUT_DIR, job.outPath)),
          url: `/media/out/${encodeURIComponent(toPosix(path.relative(OUT_DIR, job.outPath))).replace(/%2F/g, '/')}`,
          bytes: st.size,
          mtime: st.mtimeMs,
        };
      } catch (err) {
        job.status = 'error';
        job.phase = 'error';
        job.error = `成片落盘失败：${err?.message || String(err)}`;
        try {
          fs.rmSync(job.tmpDir, {recursive: true, force: true});
        } catch {
          // ignore
        }
      }
    } else {
      job.status = 'error';
      job.phase = 'error';
      job.error = job.error || `渲染进程退出码 ${code}，请查看日志`;
      try {
        fs.rmSync(job.tmpDir, {recursive: true, force: true});
      } catch {
        // ignore
      }
    }
    if (activeJob === job) activeJob = null;
    processNext();
  });
};

const processNext = () => {
  if (activeJob) return;
  const next = queue.shift();
  if (!next) return;
  runJob(next);
};

const createExportJob = ({body}) => {
  const cfg = loadConfig();
  let script = body.script;
  if (typeof script === 'string') {
    try {
      script = JSON.parse(script.replace(/^\uFEFF/, ''));
    } catch (e) {
      throw new Error(`脚本 JSON 解析失败：${e.message}`);
    }
  }
  if (!script || typeof script !== 'object') throw new Error('缺少脚本内容');
  const theme = String(body.theme || script.theme || 'pixel_grid_orange');
  if (!cfg.themes[theme]) throw new Error(`主题 "${theme}" 不存在或尚未实现`);
  const voice = String(body.voice || script.voice || 'zh-CN-YunxiNeural');
  const rate = String(body.rate || script.rate || '+0%');
  if (!/^[+-]\d+%$/.test(rate)) throw new Error('语速格式应为 [+-]数字%，例如 +0%、+10%');
  const aspect = String(body.aspect || script.aspect || '16:9');
  if (!cfg.aspects[aspect]) throw new Error(`未知画幅 "${aspect}"（可选：${Object.keys(cfg.aspects).join(' / ')}）`);
  if (!cfg.aspects[aspect].enabled) throw new Error(`画幅 "${aspect}" 尚未开放（config/aspects.json 中 enabled=false）`);
  // 先用与渲染端同源的规范化逻辑做一遍预检，尽早给出可读错误
  const norm = normalizeScript({...script, theme, aspect}, cfg);
  if (norm.scenes.length === 0) throw new Error('脚本没有场景');
  const slug = slugify(body.name || script._name || 'my-video');
  // 16:9 保持原有命名（兼容既有缓存）；非 16:9 追加画幅后缀，避免与横屏成片/缓存互相覆盖
  const suffix = aspect === '16:9' ? '' : `--${aspect.replace(':', 'x')}`;
  fs.mkdirSync(SCRIPT_DIR, {recursive: true});
  fs.mkdirSync(OUT_DIR, {recursive: true});
  // 同一脚本 + 同一主题 + 同一画幅固定使用同一个临时脚本名 → 复用 build/<slug>--<theme>[-9x16]/ 的片段缓存
  const scriptPath = path.join(SCRIPT_DIR, `${slug}--${theme}${suffix}.json`);
  fs.writeFileSync(scriptPath, JSON.stringify({...script, aspect, theme, voice, rate}, null, 2) + '\n', 'utf-8');
  const outPath = path.join(OUT_DIR, `${slug}--${theme}${suffix}.mp4`);
  const id = sha(`${Date.now()}-${Math.random()}`).slice(0, 12);
  const tmpDir = path.join(JOB_TMP_ROOT, id);
  const job = {
    id,
    status: 'queued',
    phase: 'queued',
    progress: 0,
    log: [],
    cancelled: false,
    aspect,
    theme,
    voice,
    rate,
    slug,
    name: slug,
    outPath,
    // 渲染先写任务专属暂存 out.mp4；只有成功且未被取消才落到 out/<name>--<theme>.mp4
    stagingPath: path.join(tmpDir, 'out.mp4'),
    tmpDir,
    buildDir: null,
    cleanup: null,
    scriptPath,
    scenes: body.scenes ? String(body.scenes) : null,
    warnings: norm.warnings,
    createdAt: Date.now(),
    queuePosition: queue.length + (activeJob ? 1 : 0),
  };
  jobs.set(job.id, job);
  queue.push(job);
  processNext();
  return job;
};

const jobPublic = (job) => ({
  id: job.id,
  status: job.status,
  phase: job.phase,
  progress: job.progress,
  aspect: job.aspect,
  theme: job.theme,
  voice: job.voice,
  rate: job.rate,
  name: job.name,
  log: job.log,
  error: job.error ?? null,
  result: job.result ?? null,
  warnings: job.warnings ?? [],
  createdAt: job.createdAt,
  startedAt: job.startedAt ?? null,
  endedAt: job.endedAt ?? null,
  cancelledAt: job.cancelledAt ?? null,
  queuePosition: job.status === 'queued' ? Math.max(0, queue.indexOf(job)) : 0,
});

/* ------------------------------------------------------------------ HTTP 工具 */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const sendJson = (res, status, data) => {
  const body = JSON.stringify(data);
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
  res.end(body);
};

const readBody = (req, limit = 3 * 1024 * 1024) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('请求体过大（上限 3MB）'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf-8').replace(/^\uFEFF/, '');
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new Error('请求体不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });

const safeJoin = (base, rel) => {
  const target = path.resolve(base, rel);
  const baseResolved = path.resolve(base);
  if (target !== baseResolved && !target.startsWith(baseResolved + path.sep)) {
    return null;
  }
  return target;
};

const serveFile = (res, filePath, {head = false, download = null} = {}) => {
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    sendJson(res, 404, {error: '文件不存在'});
    return;
  }
  const stat = fs.statSync(filePath);
  const type = MIME[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
  const headers = {
    'Content-Type': type,
    'Content-Length': stat.size,
    'Cache-Control': filePath.startsWith(PREVIEW_DIR) ? 'private, max-age=600' : 'no-cache',
  };
  if (download) headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(download)}`;
  res.writeHead(200, headers);
  if (head) {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
};

/**
 * 音色试听 MP3：audio/mpeg + Accept-Ranges: bytes，支持 Range 请求（206 Partial Content），
 * 让浏览器可以分段加载/拖动播放。仅允许 public/voice-previews/ 下的单层 .mp3 文件。
 */
const serveVoicePreview = (req, res, filePath) => {
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    sendJson(res, 404, {error: '试听样音不存在'});
    return;
  }
  const stat = fs.statSync(filePath);
  const total = stat.size;
  const baseHeaders = {
    'Content-Type': 'audio/mpeg',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600',
  };
  if (req.method === 'HEAD') {
    res.writeHead(200, {...baseHeaders, 'Content-Length': total});
    res.end();
    return;
  }
  const rangeHeader = String(req.headers.range || '').trim();
  let start = 0;
  let end = total - 1;
  let status = 200;
  let contentRange = null;
  if (rangeHeader) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
    if (m) {
      if (m[1] === '' && m[2] !== '') {
        // 后缀范围：bytes=-N
        const suffix = Number(m[2]);
        if (Number.isFinite(suffix) && suffix > 0) {
          start = Math.max(0, total - suffix);
          end = total - 1;
        }
      } else if (m[1] !== '') {
        start = Number(m[1]);
        end = m[2] !== '' ? Number(m[2]) : total - 1;
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
        res.writeHead(416, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Range': `bytes */${total}`,
        });
        res.end(JSON.stringify({error: 'Range 不可满足'}));
        return;
      }
      end = Math.min(end, total - 1);
      status = 206;
      contentRange = `bytes ${start}-${end}/${total}`;
    }
  }
  const headers = {
    ...baseHeaders,
    'Content-Length': end - start + 1,
  };
  if (contentRange) headers['Content-Range'] = contentRange;
  res.writeHead(status, headers);
  const stream = fs.createReadStream(filePath, {start, end});
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500, {'Content-Type': 'application/json; charset=utf-8'});
    res.end();
  });
  stream.pipe(res);
};

/* ------------------------------------------------------------------ API */
const listExamples = () => {
  const dir = path.join(ROOT, 'examples');
  const meta = {
    'quickstart.json': {title: '默认示例 · 为什么熬夜越熬越精神？', desc: '5 个场景：标题页 ×2、比喻界面 ×2、对比卡 ×1；版式按内容取用，不强求四类齐全'},
    'showcase.json': {title: '四主题验收示例（风格验收用）', desc: '4 个场景恰好四种版式各一，只用于对比四套主题风格；写脚本不必凑齐四类'},
    'portrait.json': {title: '竖屏示例 · 9:16', desc: '与 showcase 同款四场景的 1080×1920 竖屏脚本（aspect=9:16）'},
    'example.json': {title: '完整示例 · AI 怎么替你点面?', desc: '7 个场景约 68 秒，像素风完整演示'},
    'minimal.json': {title: '最小示例 · 3 个场景', desc: '16 秒最短成片，适合快速试跑'},
    'theme-test.json': {title: '风格测试脚本', desc: '风格线测试用脚本'},
    'theme-stress.json': {title: '压力测试脚本', desc: '满字数上限文案，检查版式不溢出'},
  };
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json') && f !== 'schema.json')
    .map((f) => {
      const full = path.join(dir, f);
      let parsed = null;
      try {
        parsed = readJson(full);
      } catch {
        // ignore
      }
      const m = meta[f] ?? {};
      return {
        file: f,
        title: m.title ?? f.replace(/\.json$/i, ''),
        desc: m.desc ?? `${Array.isArray(parsed?.scenes) ? parsed.scenes.length : 0} 个场景`,
        scenes: Array.isArray(parsed?.scenes) ? parsed.scenes.length : 0,
        theme: parsed?.theme ?? 'pixel_grid_orange',
      };
    });
};

const getMeta = () => {
  const cfg = loadConfig();
  const packs = (cfg.themePacks.packs ?? []).map((p) => ({
    id: p.id,
    label: p.label,
    english: p.english ?? '',
    status: p.status,
    themes: p.themes ?? [],
    defaultTheme: p.defaultTheme ?? '',
    tagline: p.tagline ?? '',
    useCase: p.useCase ?? '',
    swatch: p.swatch ?? [],
    source: p.source ?? '',
  }));
  const themes = Object.entries(cfg.themes).map(([name, t]) => ({
    name,
    label: t.label,
    brand: t.brand,
    pack: t.pack ?? 'pixel',
    colors: t.colors,
    defaultMascot: t.mascot?.default ?? '',
  }));
  const aspects = Object.entries(cfg.aspects).map(([key, a]) => ({
    key,
    label: key === '9:16' ? '竖屏' : key === '16:9' ? '横屏' : '画幅',
    enabled: Boolean(a.enabled),
    width: a.width,
    height: a.height,
    fps: a.fps,
    aspect: Number((a.width / a.height).toFixed(4)),
  }));
  const firstEnabled = aspects.find((a) => a.enabled)?.key ?? '16:9';
  return {
    name: cfg.pkg.name,
    version: cfg.pkg.version,
    aspects,
    defaultAspect: firstEnabled,
    packs,
    themes,
    defaultTheme: 'pixel_grid_orange',
    examples: listExamples(),
    voices: [
      {id: 'zh-CN-YunxiNeural', label: '云希 · 男声（默认）'},
      {id: 'zh-CN-XiaoxiaoNeural', label: '晓晓 · 女声'},
      {id: 'zh-CN-YunjianNeural', label: '云健 · 男声 · 解说'},
      {id: 'zh-CN-XiaoyiNeural', label: '晓伊 · 女声 · 活泼'},
      {id: 'zh-CN-YunyangNeural', label: '云扬 · 男声 · 新闻'},
    ].map((v) => ({
      ...v,
      // 预生成试听样音地址（文件随仓库与发行包分发；不存在时前端会显示加载失败并重试）
      preview: voicePreviewUrl(v.id),
      previewText: VOICE_PREVIEW_TEXT,
      previewRate: VOICE_PREVIEW_RATE,
      previewNote: VOICE_PREVIEW_NOTE,
    })),
    rates: ['-10%', '-5%', '+0%', '+5%', '+10%'],
    defaults: {theme: 'pixel_grid_orange', voice: 'zh-CN-YunxiNeural', rate: '+0%', aspect: firstEnabled},
    // 版式元数据（中文名 / 说明 / 图标 / 页签标题规则）统一来自 config/scene-types.json 注册表
    sceneTypes: cfg.sceneTypes.map((t) => ({...t, known: true})),
    limits: cfg.limits,
    preview: {lastMs: previewStats.lastMs, count: previewStats.count},
    server: {port: PORT, host: HOST},
  };
};

const runCli = (args, input) => {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'script-cli.mjs'), ...args], {
    cwd: ROOT,
    input,
    encoding: 'utf-8',
    env: {...process.env, NO_COLOR: '1'},
    maxBuffer: 8 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  return {status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? ''};
};

const listOutputs = () => {
  const out = [];
  const walk = (dir, depth) => {
    if (!fs.existsSync(dir) || depth > 2) return;
    for (const ent of fs.readdirSync(dir, {withFileTypes: true})) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p, depth + 1);
      else if (/\.(mp4|webm|mov)$/i.test(ent.name)) {
        const st = fs.statSync(p);
        const relp = toPosix(path.relative(OUT_DIR, p));
        out.push({
          file: relp,
          url: `/media/out/${relp.split('/').map(encodeURIComponent).join('/')}`,
          bytes: st.size,
          mtime: st.mtimeMs,
        });
      }
    }
  };
  walk(OUT_DIR, 0);
  return out.sort((a, b) => b.mtime - a.mtime);
};

const handleApi = async (req, res, urlObj) => {
  const pathname = urlObj.pathname;
  const method = req.method || 'GET';

  if (pathname === '/api/meta' && method === 'GET') {
    return sendJson(res, 200, getMeta());
  }

  if (pathname === '/api/example' && method === 'GET') {
    const file = urlObj.searchParams.get('file') || 'showcase.json';
    const target = safeJoin(path.join(ROOT, 'examples'), path.basename(file));
    if (!target || !fs.existsSync(target)) return sendJson(res, 404, {error: '示例不存在'});
    return sendJson(res, 200, {file: path.basename(file), text: fs.readFileSync(target, 'utf-8')});
  }

  if (pathname === '/api/validate' && method === 'POST') {
    const body = await readBody(req);
    let text;
    let rawObj = null;
    if (typeof body.script === 'string') {
      text = body.script;
      try {
        rawObj = JSON.parse(text.replace(/^\uFEFF/, ''));
      } catch {
        rawObj = null;
      }
    } else {
      rawObj = body.script ?? null;
      // 画幅切换属于工作台的运行时覆盖：校验时把有效画幅写进临时脚本，不修改用户编辑器里的 JSON
      if (rawObj && typeof rawObj === 'object' && typeof body.aspect === 'string' && body.aspect) {
        rawObj = {...rawObj, aspect: body.aspect};
      }
      text = JSON.stringify(rawObj, null, 2);
    }
    const r = runCli(['validate', '-', '--json'], text);
    let parsed = null;
    try {
      parsed = JSON.parse(r.stdout);
    } catch {
      return sendJson(res, 500, {ok: false, errors: [{path: '$', message: r.stderr || r.stdout || '校验器无输出'}], warnings: [], scenes: [], stats: {}});
    }
    const cfg = loadConfig();
    // 场景页签数据：完全按当前脚本 scenes 顺序映射，补上内容标题 navTitle 与注册表元数据 typeMeta
    parsed.scenes = decorateScenes(parsed, rawObj, cfg.sceneTypes);
    parsed.scriptSceneCount = Array.isArray(rawObj?.scenes) ? rawObj.scenes.length : 0;
    return sendJson(res, 200, parsed);
  }

  if (pathname === '/api/spec' && method === 'POST') {
    const body = await readBody(req);
    const topic = normalizeText(body.topic ?? '');
    const r = runCli(['spec', '--prompt']);
    if (r.status !== 0) return sendJson(res, 500, {error: r.stderr || r.stdout || '生成规范失败'});
    const cfg = loadConfig();
    const themeName = body.theme && cfg.themes[body.theme] ? body.theme : 'pixel_grid_orange';
    const aspectKey = body.aspect && cfg.aspects[body.aspect] ? body.aspect : '';
    const leadLines = [];
    if (topic) leadLines.push(`【本次主题】${topic}`);
    leadLines.push(`【指定主题包 theme】${themeName}`);
    if (aspectKey) {
      const a = cfg.aspects[aspectKey];
      leadLines.push(`【指定画幅 aspect】${aspectKey}（${a.width}×${a.height}，${aspectKey === '9:16' ? '竖屏' : '横屏'}；脚本顶层写 "aspect": "${aspectKey}"）`);
    }
    const lead = leadLines.length ? `${leadLines.join('\n')}\n\n` : '';
    return sendJson(res, 200, {prompt: lead + r.stdout, theme: themeName, aspect: aspectKey || null});
  }

  if (pathname === '/api/spec-json' && method === 'GET') {
    const r = runCli(['spec', '--json']);
    try {
      return sendJson(res, 200, JSON.parse(r.stdout));
    } catch {
      return sendJson(res, 500, {error: '解析规范数据失败'});
    }
  }

  if (pathname === '/api/preview' && method === 'POST') {
    const body = await readBody(req);
    try {
      const out = await renderPreviewPng({
        script: body.script,
        theme: body.theme,
        sceneId: body.sceneId,
        frame: body.frame,
        aspect: body.aspect,
      });
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Cache-Control': 'no-store',
        'X-Preview-Key': out.key,
        'X-Preview-Meta': encodeURIComponent(JSON.stringify(out.meta)),
      });
      fs.createReadStream(out.pngPath).pipe(res);
    } catch (err) {
      sendJson(res, 400, {error: err?.message || String(err)});
    }
    return;
  }

  if (pathname === '/api/export' && method === 'POST') {
    const body = await readBody(req);
    try {
      const job = createExportJob({body});
      return sendJson(res, 200, jobPublic(job));
    } catch (err) {
      return sendJson(res, 400, {error: err?.message || String(err)});
    }
  }

  if (pathname.startsWith('/api/jobs/') && pathname.endsWith('/cancel') && method === 'POST') {
    const id = pathname.slice('/api/jobs/'.length, -'/cancel'.length);
    const job = jobs.get(id);
    if (!job) return sendJson(res, 404, {error: '任务不存在'});
    const result = cancelExportJob(job);
    return sendJson(res, 200, {...jobPublic(result.job), alreadyFinished: result.alreadyFinished});
  }

  if (pathname.startsWith('/api/jobs/') && method === 'GET') {
    const id = pathname.slice('/api/jobs/'.length);
    const job = jobs.get(id);
    if (!job) return sendJson(res, 404, {error: '任务不存在'});
    return sendJson(res, 200, jobPublic(job));
  }

  if (pathname === '/api/outputs' && method === 'GET') {
    return sendJson(res, 200, {outputs: listOutputs()});
  }

  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, {ok: true, preview: previewStats, jobs: {active: activeJob?.id ?? null, queued: queue.length}, time: Date.now()});
  }

  return sendJson(res, 404, {error: `未知接口 ${method} ${pathname}`});
};

/* ------------------------------------------------------------------ 静态资源 */
const handleStatic = (req, res, urlObj) => {
  const pathname = decodeURIComponent(urlObj.pathname);
  const head = req.method === 'HEAD';
  if (pathname === '/' || pathname === '/index.html') {
    return serveFile(res, path.join(WEB_DIR, 'index.html'), {head});
  }
  if (pathname.startsWith('/web/')) {
    const target = safeJoin(WEB_DIR, pathname.slice('/web/'.length));
    if (!target) return sendJson(res, 403, {error: '禁止访问'});
    return serveFile(res, target, {head});
  }
  if (pathname.startsWith('/fonts/')) {
    const target = safeJoin(path.join(ROOT, 'public', 'fonts'), pathname.slice('/fonts/'.length));
    if (!target) return sendJson(res, 403, {error: '禁止访问'});
    return serveFile(res, target, {head});
  }
  if (pathname.startsWith('/voice-previews/')) {
    const rel = pathname.slice('/voice-previews/'.length);
    // 只允许 voiceId.mp3 单层文件名（voiceId 形如 zh-CN-YunxiNeural），拒绝路径穿越与其它扩展名
    if (!/^[A-Za-z0-9._-]+\.mp3$/.test(rel) || rel.includes('..')) {
      return sendJson(res, 403, {error: '禁止访问'});
    }
    const target = safeJoin(VOICE_PREVIEW_DIR, rel);
    if (!target) return sendJson(res, 403, {error: '禁止访问'});
    return serveVoicePreview(req, res, target);
  }
  if (pathname.startsWith('/media/out/')) {
    const rel = pathname.slice('/media/out/'.length);
    const target = safeJoin(OUT_DIR, rel);
    if (!target) return sendJson(res, 403, {error: '禁止访问'});
    const download = urlObj.searchParams.get('download') ? path.basename(target) : null;
    return serveFile(res, target, {head, download});
  }
  if (pathname.startsWith('/media/preview/')) {
    const key = path.basename(pathname.slice('/media/preview/'.length));
    if (!/^[a-f0-9]{8,64}\.png$/.test(key)) return sendJson(res, 404, {error: '预览不存在'});
    return serveFile(res, path.join(PREVIEW_DIR, key), {head});
  }
  return sendJson(res, 404, {error: '页面不存在'});
};

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  try {
    if (urlObj.pathname.startsWith('/api/')) {
      await handleApi(req, res, urlObj);
    } else {
      handleStatic(req, res, urlObj);
    }
  } catch (err) {
    if (!res.headersSent) {
      sendJson(res, 500, {error: err?.message || String(err)});
    } else {
      res.end();
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\x1b[36m[pixel-explain studio]\x1b[0m 本地工作台已启动：http://${HOST}:${PORT}`);
  console.log(`  根目录：${ROOT}`);
  console.log('  按 Ctrl+C 停止服务');
});
