#!/usr/bin/env node
/**
 * 发行前自检（npm run release:check）
 * =====================================================================
 * 在「整合完成 / 准备发版」时跑一遍，覆盖：
 *   1. 元数据    版本号、license、engines、bin、npm scripts、CHANGELOG/LICENSE 与 CLI 输出一致
 *   2. 交付文件  源码 / 配置 / 素材 / 字体 / 示例 / 文档 / 网页工作台 / 主题与竖屏测试证据 / 成片是否齐全且非空
 *   3. 配置一致  manifest、主题包注册表（ready/planned 与 themes.json 对齐）、版式注册表 scene-types.json、画幅开关（16:9 与 9:16 均已启用）、lockfile 同步
 *   4. 示例脚本  example / minimal / quickstart / showcase / theme-stress / portrait 用规范 CLI 严格校验通过
 *   5. 文档健康  README / 使用指南 / CHANGELOG / THIRD_PARTY_NOTICES 内所有相对链接与图片可解析
 *   6. 成片规格  用 Remotion 自带 ffprobe 检查 7 个 16:9 成片（1920×1080）与 4 个 9:16 竖屏成片（1080×1920）：h264 / yuv420p / 30fps / aac 48kHz 2ch / 音画等长
 *
 * 只读检查，不修改任何文件；发现失败项以退出码 1 结束。
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CLI_REL = 'scripts/script-cli.mjs';
const require = createRequire(import.meta.url);

const useColor = !process.env.NO_COLOR && Boolean(process.stdout.isTTY);
const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const red = paint(31);
const green = paint(32);
const yellow = paint(33);
const cyan = paint(36);
const dim = paint(2);
const bold = paint(1);

/* ------------------------------------------------------------------ 检查记录 */
const results = [];
const G = {META: '元数据', FILES: '交付文件', CONSIST: '配置一致', EXAMPLES: '示例脚本', DOCS: '文档健康', MEDIA: '成片规格'};
const pass = (group, name, detail = '') => results.push({level: 'pass', group, name, detail});
const fail = (group, name, detail = '') => results.push({level: 'fail', group, name, detail});
const skip = (group, name, detail = '') => results.push({level: 'skip', group, name, detail});
const expect = (cond, group, name, okDetail = '', failDetail = '') => {
  if (cond) pass(group, name, okDetail);
  else fail(group, name, failDetail || okDetail || '条件不满足');
  return Boolean(cond);
};
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const exists = (p) => fs.existsSync(p);
const isFileNonEmpty = (p) => exists(p) && fs.statSync(p).isFile() && fs.statSync(p).size > 0;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf-8'));
const run = (cmd, args) =>
  spawnSync(cmd, args, {cwd: ROOT, encoding: 'utf-8', env: {...process.env, NO_COLOR: '1'}});
const runCli = (args) => run(process.execPath, [path.join(ROOT, CLI_REL), ...args]);

/* ------------------------------------------------------------------ 1. 元数据 */
const pkgPath = path.join(ROOT, 'package.json');
let pkg = {};
try {
  pkg = readJson(pkgPath);
} catch (e) {
  fail(G.META, 'package.json 可解析', String(e?.message ?? e));
}
expect(/^\d+\.\d+\.\d+$/.test(pkg.version ?? ''), G.META, '版本号为 x.y.z', pkg.version ?? '', `当前 ${JSON.stringify(pkg.version)}`);
expect(pkg.name === 'pixel-explain', G.META, '包名 pixel-explain', pkg.name ?? '');
expect(pkg.license === 'MIT', G.META, 'license = MIT', pkg.license ?? '');
expect(Boolean(pkg.engines?.node), G.META, 'engines.node 已声明', pkg.engines?.node ?? '');
expect(pkg.bin?.['pixel-script'] === 'scripts/script-cli.mjs', G.META, 'bin.pixel-script 指向脚本 CLI', pkg.bin?.['pixel-script'] ?? '');
for (const s of ['studio', 'web', 'render', 'render:scene', 'spec', 'validate', 'test', 'test:themes', 'release:check', 'pack:release', 'verify', 'typecheck']) {
  expect(typeof pkg.scripts?.[s] === 'string', G.META, `npm script「${s}」已定义`, pkg.scripts?.[s] ?? '');
}
if (exists(pkgPath)) {
  const ver = runCli(['--version']);
  expect(ver.status === 0 && ver.stdout.trim() === `pixel-script ${pkg.version}`, G.META, 'CLI --version 与 package.json 一致', ver.stdout.trim(), `CLI 输出：${ver.stdout.trim()}（exit ${ver.status}）`);
  const specRes = runCli(['spec', '--json']);
  let specData = null;
  try {
    specData = JSON.parse(specRes.stdout);
  } catch {
    /* 在示例脚本组里报错 */
  }
  expect(specRes.status === 0 && specData?.version === pkg.version, G.META, 'spec --json 版本与 package.json 一致', specData?.version ?? '', `CLI exit ${specRes.status}`);
}
const licensePath = path.join(ROOT, 'LICENSE');
const changelogPath = path.join(ROOT, 'CHANGELOG.md');
expect(isFileNonEmpty(licensePath) && /MIT License/.test(fs.readFileSync(licensePath, 'utf-8')), G.META, 'LICENSE（MIT）存在', '');
expect(
  isFileNonEmpty(changelogPath) && fs.readFileSync(changelogPath, 'utf-8').includes(`[${pkg.version}]`),
  G.META,
  `CHANGELOG.md 含 [${pkg.version}] 记录`,
  '',
  '缺少 CHANGELOG.md 或其中没有当前版本号记录',
);

/* ------------------------------------------------------------------ 2. 交付文件 */
const requiredFiles = [
  'README.md',
  '使用指南.md',
  'CHANGELOG.md',
  'LICENSE',
  'THIRD_PARTY_NOTICES.md',
  '.gitignore',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'config/themes.json',
  'config/theme-packs.json',
  'config/aspects.json',
  'config/limits.json',
  'config/scene-types.json',
  'assets/manifest.json',
  'examples/example.json',
  'examples/minimal.json',
  'examples/quickstart.json',
  'examples/showcase.json',
  'examples/theme-stress.json',
  'examples/schema.json',
  'scripts/script-cli.mjs',
  'scripts/render.mjs',
  'scripts/web.mjs',
  'scripts/lib/preview-core.mjs',
  'scripts/lib/scene-registry.mjs',
  'scripts/theme-check.mjs',
  'scripts/tts.py',
  'scripts/mux_audio.py',
  'scripts/gen_assets.py',
  'scripts/test-cli.mjs',
  'scripts/test-scene-nav.mjs',
  'scripts/test-voice-preview.mjs',
  'scripts/test-export-cancel.mjs',
  'scripts/test-fixtures/cancel-render-fixture.mjs',
  'scripts/release-check.mjs',
  'scripts/pack-release.py',
  'web/index.html',
  'web/styles.css',
  'web/app.js',
  'web/favicon.svg',
  'public/voice-previews/zh-CN-YunxiNeural.mp3',
  'public/voice-previews/zh-CN-XiaoxiaoNeural.mp3',
  'public/voice-previews/zh-CN-YunjianNeural.mp3',
  'public/voice-previews/zh-CN-XiaoyiNeural.mp3',
  'public/voice-previews/zh-CN-YunyangNeural.mp3',
  'public/fonts/PressStart2P-Regular.ttf',
  'public/fonts/FusionPixel-12px-Proportional-zh_hans.ttf',
  'public/fonts/PressStart2P-OFL.txt',
  'public/fonts/FusionPixel-OFL.txt',
  'public/fonts/Inter-Variable.ttf',
  'public/fonts/InterTight-Variable.ttf',
  'public/fonts/JetBrainsMono-Variable.ttf',
  'public/fonts/VT323-Regular.ttf',
  'public/fonts/ArchitectsDaughter-Regular.ttf',
  'public/fonts/Inter-OFL.txt',
  'public/fonts/InterTight-OFL.txt',
  'public/fonts/JetBrainsMono-OFL.txt',
  'public/fonts/VT323-OFL.txt',
  'public/fonts/ArchitectsDaughter-OFL.txt',
  'docs/screenshots/01_section_title.png',
  'docs/screenshots/02_metaphor_ui.png',
  'docs/screenshots/03_compare_cards.png',
  'docs/screenshots/04_theme_mint.png',
  'docs/screenshots/05_theme_dark_keynote.png',
  'docs/screenshots/06_theme_whiteboard.png',
  'docs/screenshots/07_theme_ascii_crt.png',
  'docs/screenshots/08_summary_pixel.png',
  'docs/screenshots/web-studio-pixel.png',
  'docs/screenshots/web-studio-dark-keynote.png',
  'docs/screenshots/web-studio-whiteboard.png',
  'docs/screenshots/web-studio-ascii-crt.png',
  'docs/screenshots/web-studio-portrait-pixel.png',
  'docs/screenshots/web-studio-portrait-dark-keynote.png',
  'docs/screenshots/web-studio-voice-preview-pixel.png',
  'docs/screenshots/web-studio-voice-preview-dark-keynote.png',
  'docs/style-tests/REPORT.md',
  'docs/style-tests/ffprobe.txt',
  'docs/style-tests/PORTRAIT-REPORT.md',
  'docs/style-tests/ffprobe-portrait.txt',
  'docs/screenshots/09_portrait_pixel_grid_orange.png',
  'docs/screenshots/10_portrait_dark_keynote.png',
  'docs/screenshots/11_portrait_whiteboard.png',
  'docs/screenshots/12_portrait_ascii_crt.png',
  'out/example.mp4',
  'out/minimal.mp4',
  'out/minimal-mint.mp4',
  'out/themes/showcase-pixel_grid_orange.mp4',
  'out/themes/showcase-dark_keynote.mp4',
  'out/themes/showcase-whiteboard.mp4',
  'out/themes/showcase-ascii_crt.mp4',
  'out/portrait/showcase-pixel_grid_orange.mp4',
  'out/portrait/showcase-dark_keynote.mp4',
  'out/portrait/showcase-whiteboard.mp4',
  'out/portrait/showcase-ascii_crt.mp4',
];
const missingFiles = requiredFiles.filter((f) => !isFileNonEmpty(path.join(ROOT, f)));
expect(missingFiles.length === 0, G.FILES, `${requiredFiles.length} 个关键交付文件齐全且非空`, '', `缺失或为空：${missingFiles.join('、')}`);

// 已从 docs/voice-research/samples/ 移除的旧调研样音不得再出现在仓库/发行包
const removedPiperWav = path.join(ROOT, 'docs/voice-research/samples/03_piper-zh_CN-huayan-medium.wav');
expect(
  !exists(removedPiperWav),
  G.FILES,
  '已移除的 piper 样音 03_piper-zh_CN-huayan-medium.wav 不存在',
  '',
  '该文件已被用户删除，不应保留在 docs/voice-research/samples/ 或发行包中',
);

// 网页工作台「取消导出」：界面按钮 + 取消接口 + 进程树终止 + 暂存输出保护
const readTextSafe = (p) => (exists(p) ? fs.readFileSync(p, 'utf-8') : '');
{
  const html = readTextSafe(path.join(ROOT, 'web/index.html'));
  const appJs = readTextSafe(path.join(ROOT, 'web/app.js'));
  const webMjs = readTextSafe(path.join(ROOT, 'scripts/web.mjs'));
  const hasCancelUi = html.includes('id="btnCancelExport"') && appJs.includes('/cancel') && appJs.includes("cancelled: '已取消'");
  const hasCancelApi = webMjs.includes("pathname.endsWith('/cancel')") && webMjs.includes('cancelExportJob') && webMjs.includes('taskkill');
  const hasStaging = webMjs.includes('stagingPath') && webMjs.includes('cleanupJobArtifacts');
  expect(
    hasCancelUi && hasCancelApi && hasStaging,
    G.FILES,
    '网页取消导出：按钮/已取消状态 + POST /api/jobs/:id/cancel + 结束进程树(taskkill /T /F) + 暂存落盘与临时产物清理',
    '',
    `UI=${hasCancelUi} API=${hasCancelApi} staging/cleanup=${hasStaging}`,
  );
}

const screenshotFiles = fs.existsSync(path.join(ROOT, 'docs/screenshots'))
  ? fs.readdirSync(path.join(ROOT, 'docs/screenshots')).filter((f) => f.endsWith('.png'))
  : [];
expect(screenshotFiles.length >= 18, G.FILES, '预览截图 ≥ 18 张（v1 4 张 + 主题与 summary 4 张 + 竖屏 4 张 + 工作台横竖屏 6 张）', `${screenshotFiles.length} 张`, `仅 ${screenshotFiles.length} 张`);
for (const f of screenshotFiles) {
  const size = fs.statSync(path.join(ROOT, 'docs/screenshots', f)).size;
  expect(size > 50 * 1024, G.FILES, `截图 ${f} 清晰可用`, `${(size / 1024).toFixed(0)} KB`, `文件过小（${size} 字节）`);
}

/* ------------------------------------------------------------------ 3. 配置一致 */
let themes = {};
let aspects = {};
let limits = {};
let manifest = {};
let themePacks = {};
let sceneRegistry = {types: []};
let schema = null;
try {
  themes = readJson(path.join(ROOT, 'config/themes.json'));
  aspects = readJson(path.join(ROOT, 'config/aspects.json'));
  limits = readJson(path.join(ROOT, 'config/limits.json'));
  manifest = readJson(path.join(ROOT, 'assets/manifest.json'));
  themePacks = readJson(path.join(ROOT, 'config/theme-packs.json'));
  sceneRegistry = readJson(path.join(ROOT, 'config/scene-types.json'));
  schema = readJson(path.join(ROOT, 'examples/schema.json'));
  pass(G.CONSIST, '配置与 Schema 均可解析', 'themes / theme-packs / aspects / limits / scene-types / manifest / schema');
} catch (e) {
  fail(G.CONSIST, '配置与 Schema 均可解析', String(e?.message ?? e));
}

expect(aspects['16:9']?.enabled === true, G.CONSIST, '16:9 画幅已启用', `${aspects['16:9']?.width}×${aspects['16:9']?.height}@${aspects['16:9']?.fps}fps`);
expect(aspects['16:9']?.width === 1920 && aspects['16:9']?.height === 1080 && aspects['16:9']?.fps === 30, G.CONSIST, '16:9 规格为 1920×1080@30fps', '');
expect(aspects['9:16']?.enabled === true, G.CONSIST, '9:16 竖屏画幅已启用', `${aspects['9:16']?.width}×${aspects['9:16']?.height}@${aspects['9:16']?.fps}fps`);
expect(aspects['9:16']?.width === 1080 && aspects['9:16']?.height === 1920 && aspects['9:16']?.fps === 30, G.CONSIST, '9:16 规格为 1080×1920@30fps', '');
expect(Boolean(aspects['16:9']?.summary && aspects['9:16']?.summary), G.CONSIST, '16:9 与 9:16 均含 summary 布局段', '');
expect(Boolean(limits.nav_title === 16), G.CONSIST, 'limits.nav_title=16（可选页签短标题上限）', '');
// 版式注册表（网页页签元数据唯一来源）
const registryTypes = (sceneRegistry.types ?? []).map((t) => t.type);
expect(
  JSON.stringify(registryTypes) === JSON.stringify(['section_title', 'compare_cards', 'metaphor_ui', 'summary']),
  G.CONSIST,
  'config/scene-types.json 注册 4 种版式（顺序与规范一致）',
  registryTypes.join(' / '),
  `实际：${registryTypes.join(' / ')}`,
);
expect(
  (sceneRegistry.types ?? []).every((t) => t.label && t.label !== t.type && t.glyph && t.desc && t.navHint),
  G.CONSIST,
  '版式注册表每项含中文名 / 图标 / 说明 / 页签标题规则',
  '',
  '存在缺字段的版式条目',
);
expect(Boolean(limits.summary && limits.summary.points_min === 2 && limits.summary.points_max === 4 && limits.summary.title === 20), G.CONSIST, 'limits.summary 已定义（title 20 / point 22 / points 2~4 / closing 24）', '');
const expectedThemes = ['pixel_grid_orange', 'pixel_grid_mint', 'dark_keynote', 'whiteboard', 'ascii_crt'];
expect(
  expectedThemes.every((t) => Boolean(themes[t])),
  G.CONSIST,
  '内置主题齐全（像素 ×2 + dark_keynote / whiteboard / ascii_crt）',
  Object.keys(themes).join('、'),
  `当前主题：${Object.keys(themes).join('、')}`,
);
const packs = Array.isArray(themePacks.packs) ? themePacks.packs : [];
const readyPacks = packs.filter((p) => p.status === 'ready');
const plannedPacks = packs.filter((p) => p.status === 'planned');
expect(readyPacks.length === 4, G.CONSIST, '主题包注册表：4 套 ready', readyPacks.map((p) => p.id).join(' / '));
expect(plannedPacks.length === 5, G.CONSIST, '主题包注册表：5 套 planned 预留接口（仅占位）', plannedPacks.map((p) => p.id).join(' / '));
const registeredReadyThemes = readyPacks.flatMap((p) => p.themes ?? []);
expect(
  expectedThemes.every((t) => registeredReadyThemes.includes(t)) && registeredReadyThemes.every((t) => Boolean(themes[t])),
  G.CONSIST,
  'ready 主题包登记的主题与 themes.json 一一对应',
  registeredReadyThemes.join('、'),
  `注册表：${registeredReadyThemes.join('、')}`,
);
expect(plannedPacks.every((p) => (p.themes ?? []).length === 0 && !themes[p.id]), G.CONSIST, 'planned 主题包未混入 themes.json（仅留接口）', '');
for (const [name, t] of Object.entries(themes)) {
  const pack = readyPacks.find((p) => p.id === t.pack);
  expect(Boolean(pack) && pack.themes.includes(name), G.CONSIST, `主题 ${name} 的 pack 指向已实现主题包`, t.pack ?? '');
  for (const tint of limits.compare_cards?.tints ?? []) {
    expect(Boolean(t.tints?.[tint]), G.CONSIST, `主题 ${name} 含色块 ${tint}`, '', `缺少 tints.${tint}`);
  }
  expect(Boolean(manifest.assets?.[t.mascot?.default]), G.CONSIST, `主题 ${name} 默认吉祥物存在于 manifest`, t.mascot?.default ?? '');
  expect(Boolean(manifest.assets?.[t.mascot?.avatar]), G.CONSIST, `主题 ${name} 顶栏头像存在于 manifest`, t.mascot?.avatar ?? '');
  const colorKeys = ['bg', 'ink', 'inkSoft', 'inkMute', 'paper', 'paperWarm', 'sceneStage', 'accent', 'accentDark', 'accentSoft', 'captionBg', 'captionText', 'captionBorder', 'captionShadow', 'shadow'];
  const missingColors = colorKeys.filter((k) => !t.colors?.[k]);
  expect(missingColors.length === 0, G.CONSIST, `主题 ${name} 基础色键齐全（${colorKeys.length} 项）`, '', `缺少 colors.${missingColors.join('/')}`);
}

const assetEntries = Object.entries(manifest.assets ?? {});
const badAssets = [];
for (const [id, a] of assetEntries) {
  for (const key of ['file', 'blink']) {
    const f = a[key];
    if (!f) continue;
    const p = path.join(ROOT, 'assets', f);
    if (!isFileNonEmpty(p)) badAssets.push(`${id}.${key} → ${f}`);
  }
  if (!(Number.isInteger(a.w) && a.w > 0 && Number.isInteger(a.h) && a.h > 0)) badAssets.push(`${id} 宽高非法`);
}
expect(assetEntries.length >= 11, G.CONSIST, '素材池条目 ≥ 11（含占位图与眨眼帧）', `${assetEntries.length} 项`);
expect(badAssets.length === 0, G.CONSIST, 'manifest 引用的所有素材文件存在且尺寸字段合法', '', `问题：${badAssets.join('；')}`);

try {
  const lock = readJson(path.join(ROOT, 'package-lock.json'));
  const root = lock.packages?.[''] ?? {};
  const sameDeps = JSON.stringify(root.dependencies ?? {}) === JSON.stringify(pkg.dependencies ?? {});
  const sameDev = JSON.stringify(root.devDependencies ?? {}) === JSON.stringify(pkg.devDependencies ?? {});
  expect(lock.version === pkg.version && lock.packages?.['']?.version === pkg.version, G.CONSIST, 'package-lock 版本与 package.json 同步', lock.version ?? '');
  expect(sameDeps && sameDev, G.CONSIST, 'package-lock 依赖项与 package.json 同步', '', '请运行 npm install 重新同步 lockfile');
} catch (e) {
  fail(G.CONSIST, 'package-lock.json 可解析', String(e?.message ?? e));
}

/* ------------------------------------------------------------------ 4. 示例脚本 */
for (const file of ['examples/example.json', 'examples/minimal.json', 'examples/quickstart.json', 'examples/showcase.json', 'examples/theme-stress.json', 'examples/portrait.json']) {
  const r = runCli(['validate', file, '--json']);
  let d = null;
  try {
    d = JSON.parse(r.stdout);
  } catch {
    /* 下面统一报错 */
  }
  expect(
    r.status === 0 && d?.ok === true,
    G.EXAMPLES,
    `${file} 严格校验通过`,
    d ? `${d.stats.scenes} 个场景 · ${d.stats.captionUnits} 句字幕 · ${d.stats.slots} 个文案槽位` : '',
    `退出码 ${r.status}${d?.errors ? '：' + d.errors.map((e) => `${e.path} ${e.message}`).join('；') : ''}`,
  );
}
expect(Boolean(schema?.title?.includes('讲解视频模板工具')), G.EXAMPLES, 'examples/schema.json 可解析且为 v2 脚本 Schema', schema?.title ?? '');
{
  const r = spawnSync(process.execPath, [path.join(ROOT, CLI_REL), 'validate', '-', '--json'], {
    cwd: ROOT,
    encoding: 'utf-8',
    input: JSON.stringify({theme: 'swiss-motion', scenes: [{id: 's1', type: 'section_title', title: '标题', narration: '测试预留主题。'}]}),
    env: {...process.env, NO_COLOR: '1'},
  });
  let d = null;
  try {
    d = JSON.parse(r.stdout);
  } catch {
    /* 下面报错 */
  }
  expect(
    r.status === 1 && d?.errors?.some((e) => e.path === '$.theme' && /二期预留候选/.test(e.message)),
    G.EXAMPLES,
    '二期预留主题（swiss-motion）被校验器明确拦下',
    '',
    `exit ${r.status}：${r.stdout.slice(0, 160)}`,
  );
}

/* ------------------------------------------------------------------ 5. 文档健康 */
const extractMarkdownTargets = (md) => {
  const targets = [];
  let inFence = false;
  for (const line of md.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const cleaned = line.replace(/`[^`]*`/g, '');
    const re = /!?\[[^\]]*\]\(([^)]+)\)/g;
    let m;
    while ((m = re.exec(cleaned))) {
      let target = m[1].trim();
      if (target.startsWith('<') && target.includes('>')) target = target.slice(1, target.indexOf('>'));
      else target = target.split(/\s+/)[0];
      targets.push(target);
    }
  }
  return targets;
};

for (const doc of ['README.md', '使用指南.md', 'CHANGELOG.md', 'THIRD_PARTY_NOTICES.md']) {
  const docPath = path.join(ROOT, doc);
  if (!exists(docPath)) continue;
  const md = fs.readFileSync(docPath, 'utf-8');
  const targets = extractMarkdownTargets(md).filter((t) => !/^(https?:|mailto:|#)/i.test(t));
  const broken = [];
  for (const raw of targets) {
    let target = raw.split('#')[0];
    if (!target) continue;
    try {
      target = decodeURIComponent(target);
    } catch {
      /* 保留原样 */
    }
    const abs = path.resolve(ROOT, target);
    if (!exists(abs)) broken.push(raw);
  }
  expect(broken.length === 0, G.DOCS, `${doc} 内 ${targets.length} 个相对链接/图片均可解析`, '', `失效引用：${broken.join('、')}`);
}
try {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf-8');
  const guide = fs.readFileSync(path.join(ROOT, '使用指南.md'), 'utf-8');
  expect(readme.includes(pkg.version), G.DOCS, 'README 标注当前版本号', pkg.version);
  expect(readme.includes('使用指南.md') && readme.includes('CHANGELOG.md'), G.DOCS, 'README 提供使用指南与更新日志入口', '');
  expect(readme.includes('npm run web') && readme.includes('theme-packs.json'), G.DOCS, 'README 包含网页工作台与主题包注册表说明', '');
  expect(readme.includes('docs/style-tests/REPORT.md'), G.DOCS, 'README 链接到风格线测试报告', '');
  expect(readme.includes('scene-types.json') && readme.includes('nav_title'), G.DOCS, 'README 说明内容驱动页签（scene-types 注册表 / nav_title）', '');
  expect(readme.includes('docs/style-tests/PORTRAIT-REPORT.md'), G.DOCS, 'README 链接到竖屏 9:16 测试报告', '');
  expect(guide.includes('script-cli.mjs') && guide.includes('spec --prompt'), G.DOCS, '使用指南包含 CLI 导入流程（spec --prompt）', '');
  expect(guide.includes('validate'), G.DOCS, '使用指南包含脚本校验用法', '');
  expect(guide.includes('npm run web'), G.DOCS, '使用指南包含网页工作台用法（npm run web）', '');
  expect(guide.includes('summary'), G.DOCS, '使用指南覆盖新增 summary 总结页', '');
  expect(guide.includes('9:16') && guide.includes('nav_title'), G.DOCS, '使用指南覆盖竖屏 9:16 与 nav_title', '');
  expect(guide.includes('scene-types.json') || guide.includes('内容驱动'), G.DOCS, '使用指南说明内容驱动页签', '');
  expect(readme.includes('取消导出') && readme.includes('/api/jobs/:id/cancel'), G.DOCS, 'README 说明取消导出按钮与 POST /api/jobs/:id/cancel 接口', '');
  expect(guide.includes('取消导出'), G.DOCS, '使用指南说明如何取消导出与清理边界', '');
  expect(fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf-8').includes('取消导出'), G.DOCS, 'CHANGELOG 记录取消导出', '');
} catch (e) {
  fail(G.DOCS, '文档关键引用检查', String(e?.message ?? e));
}

/* ------------------------------------------------------------------ 6. 成片规格（ffprobe） */
const findFfprobe = () => {
  const map = {
    'win32-x64': '@remotion/compositor-win32-x64-msvc',
    'win32-arm64': '@remotion/compositor-win32-arm64-msvc',
    'darwin-arm64': '@remotion/compositor-darwin-arm64',
    'darwin-x64': '@remotion/compositor-darwin-x64',
    'linux-x64': '@remotion/compositor-linux-x64-gnu',
    'linux-arm64': '@remotion/compositor-linux-arm64-gnu',
  };
  const pkgName = map[`${process.platform}-${process.arch}`];
  if (!pkgName) return null;
  try {
    const dir = path.dirname(require.resolve(`${pkgName}/package.json`));
    const ffprobe = path.join(dir, process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
    return exists(ffprobe) ? ffprobe : null;
  } catch {
    return null;
  }
};
const ffprobe = findFfprobe();
if (!ffprobe) {
  skip(G.MEDIA, 'out/*.mp4 规格探测', '未找到 Remotion 自带 ffprobe（先执行 npm install 再跑 release:check）');
} else {
  const mediaTargets = [
    {file: 'out/example.mp4', min: 60, max: 75, w: 1920, h: 1080},
    {file: 'out/minimal.mp4', min: 15, max: 18, w: 1920, h: 1080},
    {file: 'out/minimal-mint.mp4', min: 15, max: 18, w: 1920, h: 1080},
    {file: 'out/themes/showcase-pixel_grid_orange.mp4', min: 30, max: 45, w: 1920, h: 1080},
    {file: 'out/themes/showcase-dark_keynote.mp4', min: 30, max: 45, w: 1920, h: 1080},
    {file: 'out/themes/showcase-whiteboard.mp4', min: 30, max: 45, w: 1920, h: 1080},
    {file: 'out/themes/showcase-ascii_crt.mp4', min: 30, max: 45, w: 1920, h: 1080},
    {file: 'out/portrait/showcase-pixel_grid_orange.mp4', min: 30, max: 45, w: 1080, h: 1920},
    {file: 'out/portrait/showcase-dark_keynote.mp4', min: 30, max: 45, w: 1080, h: 1920},
    {file: 'out/portrait/showcase-whiteboard.mp4', min: 30, max: 45, w: 1080, h: 1920},
    {file: 'out/portrait/showcase-ascii_crt.mp4', min: 30, max: 45, w: 1080, h: 1920},
  ];
  for (const t of mediaTargets) {
    const abs = path.join(ROOT, t.file);
    if (!isFileNonEmpty(abs)) {
      fail(G.MEDIA, `${t.file} 规格达标`, '文件不存在或为空');
      continue;
    }
    const r = spawnSync(ffprobe, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', abs], {encoding: 'utf-8'});
    let info = null;
    try {
      info = JSON.parse(r.stdout);
    } catch {
      /* 下面报错 */
    }
    if (r.status !== 0 || !info) {
      fail(G.MEDIA, `${t.file} 规格达标`, `ffprobe 失败：${(r.stderr || '').slice(0, 200)}`);
      continue;
    }
    const v = info.streams.find((s) => s.codec_type === 'video');
    const a = info.streams.find((s) => s.codec_type === 'audio');
    const problems = [];
    if (!v) problems.push('缺少视频流');
    if (!a) problems.push('缺少音频流');
    if (v) {
      if (v.codec_name !== 'h264') problems.push(`视频编码 ${v.codec_name}`);
      if (v.pix_fmt !== 'yuv420p') problems.push(`像素格式 ${v.pix_fmt}`);
      if (v.width !== t.w || v.height !== t.h) problems.push(`分辨率 ${v.width}×${v.height}（应为 ${t.w}×${t.h}）`);
      if (v.r_frame_rate !== '30/1') problems.push(`帧率 ${v.r_frame_rate}`);
      const vd = Number(v.duration);
      if (!(vd >= t.min && vd <= t.max)) problems.push(`时长 ${vd.toFixed(2)}s 不在 ${t.min}~${t.max}s`);
    }
    if (a) {
      if (a.codec_name !== 'aac') problems.push(`音频编码 ${a.codec_name}`);
      if (String(a.sample_rate) !== '48000') problems.push(`采样率 ${a.sample_rate}`);
      if (a.channels !== 2) problems.push(`声道 ${a.channels}`);
    }
    const vd = Number(v?.duration ?? 0);
    const ad = Number(a?.duration ?? 0);
    if (Math.abs(vd - ad) > 0.05) problems.push(`音画时长差 ${Math.abs(vd - ad).toFixed(3)}s`);
    const sizeMB = (fs.statSync(abs).size / 1024 / 1024).toFixed(2);
    const detail = `${v?.codec_name}/${v?.pix_fmt} ${v?.width}×${v?.height}@30fps · ${vd.toFixed(2)}s · 音频 ${a?.codec_name} ${a?.sample_rate}Hz ${a?.channels}ch ${ad.toFixed(2)}s · ${sizeMB} MB`;
    expect(problems.length === 0, G.MEDIA, `${t.file} 规格达标`, detail, `${detail}；问题：${problems.join('；')}`);
  }
}

/* ------------------------------------------------------------------ 汇总输出 */
const groups = Object.values(G);
const passed = results.filter((r) => r.level === 'pass').length;
const failed = results.filter((r) => r.level === 'fail');
const skipped = results.filter((r) => r.level === 'skip');

console.log(`pixel-explain v${pkg.version} 发行自检${dim('（npm run release:check）')}`);
console.log('');
for (const g of groups) {
  const list = results.filter((r) => r.group === g);
  if (!list.length) continue;
  const gFail = list.filter((r) => r.level === 'fail').length;
  console.log(`${gFail ? red('✗') : green('✓')} ${bold(g)}${dim(`（${list.length - gFail}/${list.length}）`)}`);
  for (const r of list) {
    const mark = r.level === 'pass' ? green('  ✓') : r.level === 'skip' ? yellow('  ○') : red('  ✗');
    console.log(`${mark} ${r.name}${r.detail ? dim('  ' + r.detail) : ''}`);
  }
  console.log('');
}
if (failed.length) {
  console.log(red(`✗ 发行自检未通过：${passed} 项通过，${failed.length} 项失败${skipped.length ? `，${skipped.length} 项跳过` : ''}`));
  process.exit(1);
} else {
  console.log(green(`✓ 发行自检通过：${passed} 项通过${skipped.length ? `，${skipped.length} 项跳过` : ''}`));
  process.exit(0);
}
