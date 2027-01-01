/**
 * 网页工作台「内容驱动页签」单元测试：
 *   - 版式注册表读取与未知版式兜底
 *   - 页签主标题推导规则（nav_title / title / 卡片组合 / left.label / item_title / 旁白首句）
 *   - 页签严格随当前脚本 scenes 生成：数量、顺序、重复与缺省版式都不固定，不补页不凑四页
 * 运行：node --test scripts/test-scene-nav.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {loadSceneRegistry, buildTypeMap, fallbackTypeMeta, resolveNavTitle, decorateScenes} from './lib/scene-registry.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const registry = loadSceneRegistry(ROOT);

test('注册表：config/scene-types.json 提供 4 种版式元数据（中文名/图标/说明/页签标题规则）', () => {
  assert.equal(registry.length, 4);
  assert.deepEqual(
    registry.map((t) => t.type),
    ['section_title', 'compare_cards', 'metaphor_ui', 'summary'],
  );
  for (const t of registry) {
    assert.ok(t.label && t.label !== t.type, `${t.type} 应有中文名`);
    assert.ok(t.glyph, `${t.type} 应有图标字符`);
    assert.ok(t.desc, `${t.type} 应有说明`);
    assert.ok(t.navHint, `${t.type} 应有页签标题规则说明`);
  }
});

test('类型映射：已注册类型 known=true；未注册类型可读兜底', () => {
  const map = buildTypeMap(registry);
  assert.equal(map.get('summary').known, true);
  assert.equal(map.get('summary').label, '总结页');
  assert.equal(map.has('timeline'), false);
  const fb = fallbackTypeMeta('timeline');
  assert.equal(fb.known, false);
  assert.equal(fb.label, 'timeline');
  assert.equal(fb.type, 'timeline');
  assert.match(fb.desc, /未注册/);
  assert.equal(fallbackTypeMeta(undefined).label, '?');
});

test('navTitle：section_title / summary 取 title', () => {
  assert.deepEqual(resolveNavTitle({type: 'section_title', title: '为什么熬夜越熬越精神？'}, null), {
    title: '为什么熬夜越熬越精神？',
    source: 'title',
    fullTitle: '为什么熬夜越熬越精神？',
  });
  assert.equal(resolveNavTitle({type: 'summary', title: '记住这三件事'}, null).title, '记住这三件事');
  // 校验结果里有 navTitleSource 时优先采用
  assert.equal(
    resolveNavTitle({type: 'summary', title: '原标题'}, {type: 'summary', title: '总结标题', navTitle: '总结标题', navTitleSource: 'title'}).title,
    '总结标题',
  );
});

test('navTitle：compare_cards 取两张卡片标题组合（A vs B）', () => {
  const raw = {type: 'compare_cards', cards: [{title: '咖啡因'}, {title: '补觉'}]};
  assert.equal(resolveNavTitle(raw, null).title, '咖啡因 vs 补觉');
  assert.equal(resolveNavTitle(raw, null).source, 'cards.title');
  // 卡片残缺时只拼接存在的标题
  assert.equal(resolveNavTitle({type: 'compare_cards', cards: [{title: '甲'}]}, null).title, '甲');
});

test('navTitle：metaphor_ui 依次取 left.label → right.item_title → 旁白首句', () => {
  const withLabel = {type: 'metaphor_ui', left: {label: '比喻示意 · 占座'}, right: {item_title: '困意账单'}, narration: '旁白第一句。第二句。'};
  assert.equal(resolveNavTitle(withLabel, null).title, '比喻示意 · 占座');
  assert.equal(resolveNavTitle(withLabel, null).source, 'left.label');

  const withItem = {type: 'metaphor_ui', left: {}, right: {item_title: '困意账单'}, narration: '旁白第一句。'};
  assert.equal(resolveNavTitle(withItem, null).title, '困意账单');
  assert.equal(resolveNavTitle(withItem, null).source, 'right.item_title');

  const narrationOnly = {type: 'metaphor_ui', narration: '明明困得不行，为什么再撑一会儿反而清醒了？后半句不要。'};
  const n = resolveNavTitle(narrationOnly, null);
  assert.equal(n.source, 'narration');
  // 旁白首句超过 16 字时截断并加省略号；fullTitle 保留完整首句
  assert.equal(n.title, '明明困得不行，为什么再撑一会儿…');
  assert.equal(n.fullTitle, '明明困得不行，为什么再撑一会儿反而清醒了');
  // 旁白首句过长时按 16 字截断并加省略号
  const longNar = resolveNavTitle({type: 'metaphor_ui', narration: '这是一个非常非常非常非常非常长的旁白第一句没有标点'}, null);
  assert.equal(Array.from(longNar.title).length, 16);
  assert.ok(longNar.title.endsWith('…'));
});

test('navTitle：显式 nav_title 优先于一切自动提取', () => {
  const raw = {type: 'section_title', title: '很长的原标题', nav_title: '自定义页签'};
  const r = resolveNavTitle(raw, {type: 'section_title', title: '很长的原标题', navTitleSource: 'title'});
  assert.equal(r.title, '自定义页签');
  assert.equal(r.source, 'nav_title');
  // 超过 16 字会被截断
  const over = resolveNavTitle({type: 'summary', nav_title: '一二三四五六七八九十一二三四五六七八'}, null);
  assert.equal(Array.from(over.title).length, 16);
  assert.ok(over.title.endsWith('…'));
});

test('navTitle：未知版式可读兜底（title → 旁白 → type 名）', () => {
  assert.equal(resolveNavTitle({type: 'timeline', title: '时间轴开场'}, null).title, '时间轴开场');
  assert.equal(resolveNavTitle({type: 'timeline', narration: '第一句讲时间线。第二句。'}, null).title, '第一句讲时间线');
  assert.equal(resolveNavTitle({type: 'timeline'}, null).title, 'timeline');
  assert.equal(resolveNavTitle({}, null).title, '?');
});

test('页签严格随脚本 scenes 动态生成：重复 / 缺省版式都不固定，绝不凑四页', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/quickstart.json'), 'utf-8'));
  // quickstart：5 个场景，section_title×2、metaphor_ui×2、compare_cards×1、没有 summary
  const fakeValidation = {
    ok: true,
    scenes: raw.scenes.map((s, i) => ({
      id: s.id,
      type: s.type,
      title: '（待补充）',
      navTitleSource: 'none',
      captionCount: 0,
      captions: [],
      index: i,
    })),
  };
  const out = decorateScenes(fakeValidation, raw, registry);
  assert.equal(out.length, 5, '脚本有 5 场就只出 5 个页签，不补到 4 或更多');
  assert.deepEqual(out.map((s) => s.id), ['s1', 's2', 's3', 's4', 's5'], '顺序严格跟脚本一致');
  assert.deepEqual(out.map((s) => s.type), ['section_title', 'metaphor_ui', 'compare_cards', 'metaphor_ui', 'section_title']);
  assert.deepEqual(out.map((s) => s.navTitle), ['为什么熬夜越熬越精神？', '比喻示意 · 占座', '咖啡因 vs 补觉', '比喻示意 · 透支', '清醒不是免费的']);
  assert.deepEqual(out.map((s) => s.index), [1, 2, 3, 4, 5]);
  assert.ok(out.every((s) => s.total === 5));
  assert.ok(out.every((s) => s.typeMeta && s.typeMeta.known === true));
  assert.ok(!out.some((s) => s.type === 'summary'), '没有 summary 场景就不该出现总结页页签');
});

test('单场景脚本 / 同类型重复脚本都按原样生成页签', () => {
  const single = {
    ok: true,
    scenes: [{id: 'only', type: 'summary', title: '只有一个总结页', navTitleSource: 'title'}],
  };
  const out1 = decorateScenes(single, {scenes: [{id: 'only', type: 'summary', title: '只有一个总结页'}]}, registry);
  assert.equal(out1.length, 1);
  assert.equal(out1[0].navTitle, '只有一个总结页');

  const dupRaw = {
    scenes: [
      {id: 'a', type: 'metaphor_ui', left: {label: '比喻一'}, narration: '甲。'},
      {id: 'b', type: 'metaphor_ui', left: {label: '比喻二'}, narration: '乙。'},
      {id: 'c', type: 'metaphor_ui', narration: '丙第一句。'},
    ],
  };
  const dup = decorateScenes(
    {ok: true, scenes: dupRaw.scenes.map((s) => ({id: s.id, type: s.type, title: '（待补充）', navTitleSource: 'none'}))},
    dupRaw,
    registry,
  );
  assert.equal(dup.length, 3);
  assert.deepEqual(dup.map((s) => s.navTitle), ['比喻一', '比喻二', '丙第一句']);
});

test('未注册版式：decorateScenes 返回 known=false 的可读兜底元数据', () => {
  const raw = {scenes: [{id: 'x1', type: 'timeline', title: '时间线演示', nav_title: '时间线', narration: '讲时间线。'}]};
  const out = decorateScenes({ok: true, scenes: [{id: 'x1', type: 'timeline', title: '（待补充）', navTitleSource: 'none'}]}, raw, registry);
  assert.equal(out.length, 1);
  assert.equal(out[0].navTitle, '时间线');
  assert.equal(out[0].navTitleSource, 'nav_title');
  assert.equal(out[0].typeMeta.known, false);
  assert.equal(out[0].typeMeta.label, 'timeline');
});

test('CLI 校验结果：quickstart 派生标题 + nav_title 支持与超长拦截', () => {
  const run = (obj) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/script-cli.mjs'), 'validate', '-', '--json'], {
      cwd: ROOT,
      input: JSON.stringify(obj),
      encoding: 'utf-8',
      env: {...process.env, NO_COLOR: '1'},
    });
    return {status: r.status, data: JSON.parse(r.stdout)};
  };
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/quickstart.json'), 'utf-8'));

  const okRes = run(base);
  assert.equal(okRes.status, 0);
  assert.equal(okRes.data.ok, true);
  assert.deepEqual(
    okRes.data.scenes.map((s) => s.navTitle),
    ['为什么熬夜越熬越精神？', '比喻示意 · 占座', '咖啡因 vs 补觉', '比喻示意 · 透支', '清醒不是免费的'],
  );
  assert.deepEqual(
    okRes.data.scenes.map((s) => s.navTitleSource),
    ['title', 'left.label', 'cards.title', 'left.label', 'title'],
  );

  const withNav = structuredClone(base);
  withNav.scenes[2].nav_title = '咖啡 vs 补觉';
  const navRes = run(withNav);
  assert.equal(navRes.status, 0, '合法 nav_title 应通过校验');
  assert.equal(navRes.data.scenes[2].navTitle, '咖啡 vs 补觉');
  assert.equal(navRes.data.scenes[2].navTitleSource, 'nav_title');

  const tooLong = structuredClone(base);
  tooLong.scenes[0].nav_title = '一二三四五六七八九十一二三四五六七';
  const longRes = run(tooLong);
  assert.equal(longRes.status, 1, 'nav_title 超过 16 字应被拦截');
  assert.ok(longRes.data.errors.some((e) => e.path === 'scenes[0].nav_title'));
});
