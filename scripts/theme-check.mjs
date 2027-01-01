#!/usr/bin/env node
/**
 * 主题风格线自检：不跑 TTS，直接用合成句时间戳渲染指定帧的静帧。
 *
 *   node scripts/theme-check.mjs --script examples/showcase.json
 *   node scripts/theme-check.mjs --script examples/theme-stress.json --out out/themes/stress
 *   node scripts/theme-check.mjs --gen-stress            # 生成 examples/theme-stress.json
 *   node scripts/theme-check.mjs --themes dark_keynote,whiteboard --frame 200
 *
 * 输出：<out>/<theme>_<sceneId>.png
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const parseArgs = (argv) => {
  const out = {script: 'examples/showcase.json', out: 'out/themes/stills', themes: null, aspect: null, frame: 230, duration: 300, genStress: false};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    let val = null;
    if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
      val = argv[i + 1];
      i += 1;
    }
    if (key === 'gen-stress') out.genStress = true;
    else if (key === 'script') out.script = val;
    else if (key === 'out') out.out = val;
    else if (key === 'themes') out.themes = val;
    else if (key === 'aspect') out.aspect = val;
    else if (key === 'frame') out.frame = Number(val);
    else if (key === 'duration') out.duration = Number(val);
  }
  return out;
};

const findBrowser = () => {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) ?? null;
};

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf-8'));

/* ------------------------------------------------------------------ 压测脚本生成 */
const pad = (n, ch) => ch.repeat(n);

const buildStressScript = (aspectKey = '16:9') => ({
  aspect: aspectKey,
  theme: 'pixel_grid_orange',
  voice: 'zh-CN-YunxiNeural',
  rate: '+0%',
  scenes: [
    {
      id: 's1',
      type: 'section_title',
      section: pad(34, '章'),
      title: pad(24, '标'),
      subtitle: pad(26, '副'),
      mascot: 'cat_wave',
      narration: '这是压测开场旁白，用于检查最长标题与副标题的排版。',
    },
    {
      id: 's2',
      type: 'compare_cards',
      section: '02 / 对比',
      cards: [
        {
          title: pad(16, '卡'),
          sub: pad(24, '副'),
          icon: 'toolbox',
          tint: 'amber',
          caption_title: pad(12, '名'),
          caption_desc: pad(38, '描'),
        },
        {
          title: pad(16, '卡'),
          sub: pad(24, '副'),
          icon: 'cloud_plug',
          tint: 'mint',
          caption_title: pad(12, '名'),
          caption_desc: pad(38, '描'),
        },
      ],
      narration: '两张卡片都使用字数上限，检查标题、说明与舞台区域是否溢出。',
    },
    {
      id: 's3',
      type: 'metaphor_ui',
      section: '03 / 比喻',
      left: {label: pad(12, '喻'), scene_asset: 'ramen_shop_cat'},
      right: {
        header_left: pad(14, '头'),
        header_right: pad(14, '右'),
        item_asset: 'ramen_bowl',
        item_title: pad(12, '项'),
        options: [pad(6, '选'), pad(6, '选'), pad(6, '选'), pad(6, '选')],
        cta: pad(10, '按'),
        footer_tags: [pad(12, '签'), pad(12, '签')],
      },
      narration: '界面示意的每一个文本槽都顶到上限，检查按钮、标签和列表是否拥挤。',
    },
    {
      id: 's4',
      type: 'summary',
      section: '04 / 总结',
      title: pad(20, '题'),
      points: [pad(22, '点'), pad(22, '点'), pad(22, '点'), pad(22, '点')],
      closing: pad(24, '结'),
      mascot: 'cat_wave',
      narration: '总结页包含两行标题、四个最长要点和一句最长金句。',
    },
  ],
});

/* ------------------------------------------------------------------ 主流程 */
const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  if (args.genStress) {
    const target = path.join(ROOT, 'examples', 'theme-stress.json');
    fs.writeFileSync(target, JSON.stringify(buildStressScript(args.aspect || '16:9'), null, 2) + '\n', 'utf-8');
    console.log(`[gen] ${target}`);
    return;
  }

  const scriptPath = path.resolve(ROOT, args.script);
  const raw = readJson(scriptPath);
  const themes = readJson(path.join(ROOT, 'config/themes.json'));
  const aspects = readJson(path.join(ROOT, 'config/aspects.json'));
  const manifest = readJson(path.join(ROOT, 'assets/manifest.json'));

  const themeNames = args.themes
    ? args.themes.split(',').map((s) => s.trim()).filter(Boolean)
    : Object.keys(themes);

  const aspectKey = args.aspect || raw.aspect || '16:9';
  const aspect = aspects[aspectKey];
  if (!aspect) throw new Error(`未知 aspect "${aspectKey}"（可选：${Object.keys(aspects).join(' / ')}）`);
  if (!aspect.enabled) {
    const openKeys = Object.keys(aspects).filter((k) => aspects[k].enabled);
    throw new Error(`画幅 "${aspectKey}" 尚未开放（config/aspects.json 中 enabled=false）。当前可用：${openKeys.join(' / ')}。`);
  }
  const width = aspect.width;
  const height = aspect.height;
  const fps = aspect.fps;
  const durationInFrames = args.duration;
  console.log(`[theme-check] aspect=${aspectKey} ${width}x${height}@${fps} · frame=${args.frame} · ${args.themes ? `themes=${args.themes}` : 'all themes'}`);

  // 全量素材映射（缺失回退占位）
  const assets = {};
  for (const [id, e] of Object.entries(manifest.assets)) {
    assets[id] = {src: `assets/${e.file}`, w: e.w, h: e.h, ...(e.blink ? {blink: `assets/${e.blink}`} : {})};
  }
  const placeholder = assets._placeholder;

  const captionText =
    '这是一句用于静帧检查的字幕示例，故意取较长文本以验证换行、字号与底部安全区不溢出。';
  const sentences = [{text: captionText, start: 0.3, end: 9.8}];

  const {bundle} = await import('@remotion/bundler');
  const {renderStill, selectComposition} = await import('@remotion/renderer');
  const browserExecutable = findBrowser();
  const serveUrl = await bundle({
    entryPoint: path.join(ROOT, 'src', 'index.ts'),
    publicDir: path.join(ROOT, 'public'),
    onProgress: () => undefined,
  });

  const outDir = path.resolve(ROOT, args.out);
  fs.mkdirSync(outDir, {recursive: true});

  for (const themeName of themeNames) {
    if (!themes[themeName]) {
      console.warn(`跳过未知主题 ${themeName}`);
      continue;
    }
    for (const sc of raw.scenes) {
      const scene = {
        ...sc,
        index: 0,
        total: raw.scenes.length,
        startFrame: 0,
        durationInFrames,
        audio: '',
        sentences,
      };
      const props = {
        scene,
        themeName,
        aspect: aspectKey,
        width,
        height,
        fps,
        assets,
        placeholder,
      };
      const file = path.join(outDir, `${themeName}_${sc.id}.png`);
      const composition = await selectComposition({
        serveUrl,
        id: 'PixelScene',
        inputProps: props,
        browserExecutable,
        logLevel: 'error',
      });
      await renderStill({
        composition,
        serveUrl,
        output: file,
        frame: args.frame,
        inputProps: props,
        imageFormat: 'png',
        browserExecutable,
        logLevel: 'error',
      });
      console.log(`[still] ${path.relative(ROOT, file)}`);
    }
  }
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
