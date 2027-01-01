#!/usr/bin/env node
/**
 * 脚本规范 CLI 自动化测试（Node 内置测试运行器，零额外依赖）
 * 运行：npm test   （即 node --test scripts/test-cli.mjs）
 *
 * 只覆盖纯本地逻辑（不联网、不渲染视频）：
 *   - 示例脚本校验通过
 *   - spec / spec --prompt / spec --json 输出完整可解析
 *   - new 生成骨架并自检通过、覆盖保护
 *   - 非法脚本被逐条准确拦下（严格 / 宽松 / --json / stdin / 语法错误）
 *   - 退出码约定：0 通过、1 校验失败、2 用法错误
 */
import {test, after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'scripts', 'script-cli.mjs');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-script-test-'));

after(() => {
  fs.rmSync(TMP, {recursive: true, force: true});
});

const runCli = (args, {input} = {}) =>
  spawnSync(process.execPath, [CLI, ...args], {
    cwd: ROOT,
    encoding: 'utf-8',
    input,
    env: {...process.env, NO_COLOR: '1'},
  });

const runCliJson = (args, opts) => {
  const r = runCli([...args, '--json'], opts);
  let data;
  try {
    data = JSON.parse(r.stdout);
  } catch {
    assert.fail(`CLI 输出不是合法 JSON（exit=${r.status}）：\n${r.stdout}\n${r.stderr}`);
  }
  return {status: r.status, data, stderr: r.stderr};
};

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));

/* 一份「错得很全面」的脚本，用来检查校验器的拦截能力 */
const BAD_SCRIPT = {
  aspect: '4:3',
  theme: 'nope',
  rate: 'fast',
  extra: true,
  scenes: [
    {
      id: 's1',
      type: 'section_title',
      title: '一二三四五六七八九十一二三四五六七八九十一二三四五', // 25 字 > 24
      subtitle: 123,
      mascot: 'ghost',
      narration: '第一场。',
    },
    {
      id: 's1', // 与上一场重复
      type: 'compare_cards',
      cards: [{title: 'OnlyOne', icon: 'missing_icon', tint: 'violet', caption_title: '标题', wrong_key: 1}],
      narration: '第二场。',
    },
    {
      id: 's3',
      type: 'metaphor_ui',
      left: {label: '比喻'},
      right: {options: ['1', '2', '3', '4', '5'], footer_tags: ['a', 'b', 'c']},
      narration: '',
    },
  ],
};

/** 只有「宽松项」的脚本：超长标题 + 缺失素材 */
const SOFT_ONLY = {
  scenes: [
    {
      id: 'a1',
      type: 'section_title',
      title: '一二三四五六七八九十一二三四五六七八九十一二三四五', // 25 字 > 24
      mascot: 'ghost_nonexistent',
      narration: '这是一段宽松模式测试。',
    },
  ],
};

test('--version 与 package.json 版本一致', () => {
  const r = runCli(['--version']);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), `pixel-script ${pkg.version}`);
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
});

test('--help 列出全部命令与 AI 导入流程', () => {
  const r = runCli(['--help']);
  assert.equal(r.status, 0);
  for (const cmd of ['spec', 'new', 'validate', 'list']) {
    assert.match(r.stdout, new RegExp(`\\b${cmd}\\b`));
  }
  assert.match(r.stdout, /spec --prompt/);
  assert.match(r.stdout, /validate/);
});

test('examples/example.json 严格校验通过', () => {
  const {status, data} = runCliJson(['validate', 'examples/example.json']);
  assert.equal(status, 0);
  assert.equal(data.ok, true);
  assert.equal(data.file, path.join('examples', 'example.json'));
  assert.equal(data.errors.length, 0);
  assert.equal(data.stats.scenes, 7);
  assert.equal(data.stats.captionUnits, 15);
  assert.equal(data.meta.theme, 'pixel_grid_orange');
  assert.equal(data.meta.aspect, '16:9');
  assert.ok(data.scenes.every((s) => s.captions.length >= 1));
  assert.equal(data.scenes[5].captions.length, 3);
});

test('examples/minimal.json 严格校验通过', () => {
  const {status, data} = runCliJson(['validate', 'examples/minimal.json']);
  assert.equal(status, 0);
  assert.equal(data.ok, true);
  assert.equal(data.stats.scenes, 3);
  assert.equal(data.stats.captionUnits, 3);
  assert.deepEqual(
    data.scenes.map((s) => s.type),
    ['section_title', 'compare_cards', 'metaphor_ui'],
  );
});

test('examples/showcase.json 严格校验通过（四种场景 × 多主题验收脚本）', () => {
  const {status, data} = runCliJson(['validate', 'examples/showcase.json']);
  assert.equal(status, 0, JSON.stringify(data.errors));
  assert.equal(data.ok, true);
  assert.equal(data.stats.scenes, 4);
  assert.deepEqual(
    data.scenes.map((s) => s.type),
    ['section_title', 'compare_cards', 'metaphor_ui', 'summary'],
  );
});

test('summary 场景：合法写法通过，缺要点/超上限被拦截', () => {
  const ok = runCliJson(['validate', '-'], {
    input: JSON.stringify({
      theme: 'dark_keynote',
      scenes: [
        {
          id: 'sum1',
          type: 'summary',
          section: '04 / 总结',
          title: '记住这三件事',
          points: ['第一条要点', '第二条要点', '第三条要点'],
          closing: '会调用，也要会看文档',
          mascot: 'cat_wave',
          narration: '记住三点：它是窗口，点单要看文档，拿到结果就直接用。',
        },
      ],
    }),
  });
  assert.equal(ok.status, 0, JSON.stringify(ok.data.errors));
  assert.equal(ok.data.ok, true);
  assert.equal(ok.data.scenes[0].type, 'summary');
  assert.equal(ok.data.scenes[0].title, '记住这三件事');

  const bad = runCliJson(['validate', '-'], {
    input: JSON.stringify({
      scenes: [
        {id: 'b1', type: 'summary', title: '缺要点', narration: '要点太少。'},
        {
          id: 'b2',
          type: 'summary',
          title: '要点太多且超长',
          points: ['一', '二', '三', '四', '五'],
          closing: '一二三四五六七八九十一二三四五六七八九十一二三四五',
          narration: '要点太多。',
        },
        {id: 'b3', type: 'summary', title: '单条太长', points: ['一二三四五六七八九十一二三四五六七八九十一二三', '短'], narration: '单条太长。'},
      ],
    }),
  });
  assert.equal(bad.status, 1);
  const paths = bad.data.errors.map((e) => `${e.path}=${e.message}`);
  const has = (p, re) => assert.ok(paths.some((s) => s.startsWith(`${p}=`) && re.test(s)), `未拦截 ${p}，实际：\n${paths.join('\n')}`);
  has('scenes[0].points', /缺少 points/);
  has('scenes[1].points', /最多 4 条要点（当前 5 条）/);
  has('scenes[1].closing', /超过 24 字上限/);
  has('scenes[2].points[0]', /超过 22 字上限/);
});

test('二期预留主题（swiss-motion / blueprint / ink-wash 等）只保留接口，写入脚本会被拦下', () => {
  for (const planned of ['swiss-motion', 'swiss_motion', 'caption-news', 'blueprint', 'paper-popup', 'ink-wash']) {
    const {status, data} = runCliJson(['validate', '-'], {
      input: JSON.stringify({
        theme: planned,
        scenes: [{id: 's1', type: 'section_title', title: '标题', narration: '测试预留主题。'}],
      }),
    });
    assert.equal(status, 1, `${planned} 应被拦截`);
    assert.ok(
      data.errors.some((e) => e.path === '$.theme' && /二期预留候选/.test(e.message)),
      `${planned} 的报错应说明是二期预留：${JSON.stringify(data.errors)}`,
    );
  }
});

test('spec --json 输出完整的机器可读规范', () => {
  const r = runCli(['spec', '--json']);
  assert.equal(r.status, 0);
  const d = JSON.parse(r.stdout);
  assert.equal(d.version, pkg.version);
  assert.deepEqual(d.aspects, {available: ['16:9', '9:16'], reserved: []});
  assert.ok(d.aspects.available.includes('16:9') && d.aspects.available.includes('9:16'));
  assert.equal(d.defaults.aspect, '16:9');
  assert.equal(d.defaults.theme, 'pixel_grid_orange');
  assert.equal(d.defaults.voice, 'zh-CN-YunxiNeural');
  assert.equal(d.defaults.rate, '+0%');
  assert.deepEqual(Object.keys(d.themes).sort(), ['ascii_crt', 'dark_keynote', 'pixel_grid_mint', 'pixel_grid_orange', 'whiteboard']);
  assert.deepEqual(d.sceneTypes, ['section_title', 'compare_cards', 'metaphor_ui', 'summary']);
  const readyPacks = d.themePacks.filter((p) => p.status === 'ready').map((p) => p.id).sort();
  assert.deepEqual(readyPacks, ['ascii-crt', 'dark-keynote', 'pixel', 'whiteboard']);
  const plannedPacks = d.themePacks.filter((p) => p.status === 'planned').map((p) => p.id).sort();
  assert.deepEqual(plannedPacks, ['blueprint', 'caption-news', 'ink-wash', 'paper-popup', 'swiss-motion']);
  assert.equal(d.limits.summary.title, 20);
  assert.equal(d.limits.summary.point, 22);
  assert.equal(d.limits.summary.points_min, 2);
  assert.equal(d.limits.summary.points_max, 4);
  assert.equal(d.limits.compare_cards.cards, 2);
  assert.equal(d.caption.maxLines, 2);
  assert.ok(d.assets.cat_laptop && d.assets.pine_tree && d.assets.ramen_shop_cat);
  assert.equal(d.assets['_placeholder']?.placeholder, true);
  assert.ok(Object.keys(d.assets).length >= 11);
  assert.match(d.commands.validate, /validate/);
  assert.match(d.commands.render, /render\.mjs/);
});

test('spec 文本包含完整规范章节', () => {
  const r = runCli(['spec']);
  assert.equal(r.status, 0);
  for (const kw of ['硬规则', 'section_title', 'compare_cards', 'metaphor_ui', 'summary', '可用素材', '可用主题与色块', '二期预留主题接口', '台词与字幕规则', '完整示例', '校验器会检查什么']) {
    assert.ok(r.stdout.includes(kw), `spec 缺少「${kw}」`);
  }
  assert.ok(r.stdout.includes(pkg.version));
  for (const asset of ['cat_laptop', 'pine_tree', 'ramen_shop_cat', 'cloud_plug']) {
    assert.ok(r.stdout.includes(asset), `spec 素材清单缺少 ${asset}`);
  }
  // 9:16 开启后，规范正文必须把它列为可用画幅并给出分辨率
  assert.ok(r.stdout.includes('9:16'), 'spec 正文缺少可用画幅 9:16');
  assert.ok(r.stdout.includes('1080×1920'), 'spec 正文缺少 9:16 分辨率 1080×1920');
});

test('spec --json 的 aspects 含 16:9 与 9:16，且默认仍是 16:9', () => {
  const r = runCli(['spec', '--json']);
  assert.equal(r.status, 0);
  const d = JSON.parse(r.stdout);
  assert.deepEqual(d.aspects.available, ['16:9', '9:16']);
  assert.deepEqual(d.aspects.reserved, []);
  assert.equal(d.defaults.aspect, '16:9');
});

test('spec --prompt 是可直接导入给 AI 的提示词', () => {
  const r = runCli(['spec', '--prompt']);
  assert.equal(r.status, 0);
  for (const kw of ['工作流程', '硬规则', '自检清单', 'spec', 'validate', 'JSON']) {
    assert.ok(r.stdout.includes(kw), `prompt 缺少「${kw}」`);
  }
  assert.match(r.stdout, /validate <文件>/);
  assert.match(r.stdout, /```json/); // 内置一份完整合法示例
});

test('list assets / themes 可读且包含关键条目', () => {
  const a = runCli(['list', 'assets']);
  assert.equal(a.status, 0);
  for (const kw of ['cat_laptop', 'cat_wave', 'pine_tree', 'ramen_shop_cat', '含眨眼']) {
    assert.ok(a.stdout.includes(kw), `list assets 缺少 ${kw}`);
  }
  const t = runCli(['list', 'themes']);
  assert.equal(t.status, 0);
  assert.ok(t.stdout.includes('pixel_grid_orange'));
  assert.ok(t.stdout.includes('pixel_grid_mint'));
  for (const name of ['dark_keynote', 'whiteboard', 'ascii_crt']) {
    assert.ok(t.stdout.includes(name), `list themes 缺少 ${name}`);
  }
  assert.ok(t.stdout.includes('二期预留接口'));
  for (const tint of ['mint', 'amber', 'orange', 'sky', 'pink']) {
    assert.ok(t.stdout.includes(tint));
  }
});

test('new 生成规范骨架、自带校验通过，且默认不覆盖已有文件', () => {
  const file = path.join(TMP, 'nested', 'starter.json');
  const r = runCli(['new', file]);
  assert.equal(r.status, 0);
  assert.ok(fs.existsSync(file));
  const data = JSON.parse(fs.readFileSync(file, 'utf-8'));
  assert.equal(data.aspect, '16:9');
  assert.equal(data.scenes.length, 1);
  assert.equal(data.scenes[0].type, 'section_title');

  const v = runCliJson(['validate', file]);
  assert.equal(v.status, 0);
  assert.equal(v.data.ok, true);

  const again = runCli(['new', file]);
  assert.equal(again.status, 1);
  assert.match(again.stderr, /文件已存在/);

  const forced = runCli(['new', file, '--force']);
  assert.equal(forced.status, 0);
});

test('严格模式：坏脚本被逐条准确拦下（退出码 1）', () => {
  const {status, data} = runCliJson(['validate', '-'], {input: JSON.stringify(BAD_SCRIPT)});
  assert.equal(status, 1);
  assert.equal(data.ok, false);
  const paths = data.errors.map((e) => `${e.path}=${e.message}`);
  const has = (p, re) => assert.ok(paths.some((s) => s.startsWith(`${p}=`) && re.test(s)), `未拦截 ${p}，实际：\n${paths.join('\n')}`);
  has('$', /未知的顶层字段 "extra"/);
  has('$.aspect', /未知画幅 "4:3"/);
  has('$.theme', /未知主题 "nope"/);
  has('$.rate', /语速格式不对/);
  has('scenes[0].title', /超过 24 字上限（当前 25 字）/);
  has('scenes[0].subtitle', /必须是字符串/);
  has('scenes[0].mascot', /素材 "ghost" 不存在/);
  has('scenes[1].id', /重复/);
  has('scenes[1].cards', /恰好 2 张卡片（当前 1 张）/);
  has('scenes[1].cards[0].icon', /素材 "missing_icon" 不存在/);
  has('scenes[1].cards[0].tint', /不受支持/);
  has('scenes[1].cards[0].wrong_key', /没有 "wrong_key" 这个字段/);
  has('scenes[2].right.options', /最多 4 个（当前 5 个）/);
  has('scenes[2].right.footer_tags', /最多 2 个（当前 3 个）/);
  has('scenes[2].narration', /非空/);
  assert.ok(data.errors.every((e) => typeof e.message === 'string' && e.message.length > 0));
  assert.ok(data.errors.some((e) => e.path === '$.aspect' && e.hint && e.hint.includes('16:9')));
});

test('9:16 竖屏画幅已开放：portrait.json 校验通过，meta.aspect=9:16', () => {
  const {status, data} = runCliJson(['validate', 'examples/portrait.json']);
  assert.equal(status, 0, JSON.stringify(data.errors));
  assert.equal(data.ok, true);
  assert.equal(data.meta.aspect, '9:16');
  assert.equal(data.stats.scenes, 4);
  assert.deepEqual(
    data.scenes.map((s) => s.type),
    ['section_title', 'compare_cards', 'metaphor_ui', 'summary'],
  );
});

test('--lenient：只把渲染端可兜底的项降级为提示', () => {
  // 1) 坏脚本：仍然失败，但超长/缺素材/多余项变成 warning
  const bad = runCliJson(['validate', '-', '--lenient'], {input: JSON.stringify(BAD_SCRIPT)});
  assert.equal(bad.status, 1);
  assert.equal(bad.data.ok, false);
  const errPaths = bad.data.errors.map((e) => e.path);
  assert.ok(errPaths.includes('$.aspect'));
  assert.ok(!errPaths.includes('scenes[0].title'), '超长标题在宽松模式下不应是错误');
  assert.ok(!errPaths.includes('scenes[0].mascot'));
  assert.ok(!errPaths.includes('scenes[1].cards'));
  assert.ok(!errPaths.includes('scenes[2].right.options'));
  const warnPaths = bad.data.warnings.map((w) => w.path);
  assert.ok(warnPaths.includes('scenes[0].title'));
  assert.ok(warnPaths.includes('scenes[0].mascot'));
  assert.ok(warnPaths.includes('scenes[1].cards'));
  assert.ok(warnPaths.includes('scenes[2].right.options'));
  assert.ok(bad.data.warnings.length >= 5);

  // 2) 只有宽松项：宽松模式通过，严格模式失败
  const softStrict = runCliJson(['validate', '-'], {input: JSON.stringify(SOFT_ONLY)});
  assert.equal(softStrict.status, 1);
  assert.equal(softStrict.data.ok, false);
  const softLenient = runCliJson(['validate', '-', '--lenient'], {input: JSON.stringify(SOFT_ONLY)});
  assert.equal(softLenient.status, 0);
  assert.equal(softLenient.data.ok, true);
  assert.equal(softLenient.data.errors.length, 0);
  assert.equal(softLenient.data.warnings.length, 2);
});

test('JSON 语法错误：退出码 1，给出可读提示', () => {
  const r = runCli(['validate', '-', '--json'], {input: '{ "scenes": [ }'});
  assert.equal(r.status, 1);
  const d = JSON.parse(r.stdout);
  assert.equal(d.ok, false);
  assert.equal(d.errors[0].path, '$');
  assert.match(d.errors[0].message, /JSON 语法错误/);
  assert.match(d.errors[0].hint, /逗号|引号|配对/);

  const human = runCli(['validate', '-'], {input: '{ "scenes": [ }'});
  assert.equal(human.status, 1);
  assert.match(human.stdout, /JSON 解析失败/);
});

test('stdin 合法脚本校验通过（退出码 0）', () => {
  const input = JSON.stringify({
    theme: 'pixel_grid_mint',
    voice: 'zh-CN-XiaoxiaoNeural',
    rate: '+10%',
    scenes: [
      {
        id: 'a1',
        type: 'section_title',
        title: '测试标题',
        subtitle: '副标题',
        narration: '这是一句测试台词。',
      },
    ],
  });
  const {status, data} = runCliJson(['validate', '-'], {input});
  assert.equal(status, 0);
  assert.equal(data.ok, true);
  assert.equal(data.file, '<stdin>');
  assert.equal(data.meta.theme, 'pixel_grid_mint');
  assert.equal(data.meta.voice, 'zh-CN-XiaoxiaoNeural');
  assert.equal(data.meta.rate, '+10%');
  assert.equal(data.stats.captionUnits, 1);
});

test('用法错误与缺失文件：退出码 2 / 1', () => {
  assert.equal(runCli([]).status, 2);
  assert.equal(runCli(['unknown-command']).status, 2);
  assert.equal(runCli(['validate']).status, 2);
  assert.equal(runCli(['validate', 'build/definitely-not-exists.json']).status, 1);
  assert.equal(runCli(['spec', '--no-such-flag']).status, 2);
  assert.equal(runCli(['new']).status, 2);
  const missing = runCli(['validate', 'build/definitely-not-exists.json', '--json']);
  assert.equal(missing.status, 1);
  const d = JSON.parse(missing.stdout);
  assert.equal(d.ok, false);
  assert.match(d.errors[0].message, /找不到脚本文件/);
});
