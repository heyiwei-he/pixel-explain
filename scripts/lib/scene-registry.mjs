/**
 * 场景版式注册表读取 + 场景页签内容标题推导（网页工作台用）。
 * 版式元数据唯一来源：config/scene-types.json；/api/meta 原样下发，前端不硬编码任何版式名称。
 * 页签主标题（navTitle）规则：
 *   1) 显式 nav_title 优先；
 *   2) section_title / summary → title；
 *   3) compare_cards → 两张卡片标题组合（A vs B）；
 *   4) metaphor_ui → left.label → right.item_title → 旁白首句；
 *   5) 未知版式 → nav_title → title → 旁白首句 → type 名兜底。
 */
import fs from 'node:fs';
import path from 'node:path';

const FALLBACK_TYPES = [
  {type: 'section_title', label: '标题页', short: '标题', glyph: 'T', desc: '章节标题 · 逐字显现 · 吉祥物', navHint: '页签主标题取 title 字段'},
  {type: 'compare_cards', label: '对比卡', short: '对比', glyph: '⇄', desc: '双栏对比 · 两张卡片', navHint: '页签主标题取两张卡片标题组合（A vs B）'},
  {type: 'metaphor_ui', label: '比喻界面', short: '比喻', glyph: '◧', desc: '左比喻场景 + 右界面示意', navHint: '页签主标题取 left.label，缺省用列表项标题或旁白首句'},
  {type: 'summary', label: '总结页', short: '总结', glyph: '☰', desc: '要点清单 + 收尾金句', navHint: '页签主标题取 title 字段'},
];

const normEntry = (t) => ({
  type: String(t?.type ?? ''),
  label: String(t?.label ?? t?.type ?? ''),
  short: String(t?.short ?? t?.label ?? t?.type ?? ''),
  glyph: String(t?.glyph ?? '◇'),
  desc: String(t?.desc ?? ''),
  navHint: String(t?.navHint ?? ''),
});

/** 读取注册表（types 数组，顺序即规范展示顺序） */
export const loadSceneRegistry = (root) => {
  try {
    const reg = JSON.parse(fs.readFileSync(path.join(root, 'config/scene-types.json'), 'utf-8'));
    const list = Array.isArray(reg.types) ? reg.types.map(normEntry).filter((t) => t.type) : [];
    if (list.length) return list;
  } catch {
    // 读不到时回退内置 4 类
  }
  return FALLBACK_TYPES.map(normEntry);
};

/** type → 元数据（都带 known 标记） */
export const buildTypeMap = (registry) => {
  const map = new Map();
  for (const t of registry) map.set(t.type, {...t, known: true});
  return map;
};

/** 未注册版式的可读兜底 */
export const fallbackTypeMeta = (type) => {
  const name = String(type ?? '?') || '?';
  return {type: name, label: name, short: name, glyph: '◇', desc: '未注册的版式：前端按类型名兜底显示', navHint: '', known: false};
};

const clean = (v) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
const cutChars = (s, max) => {
  const arr = Array.from(s);
  if (arr.length <= max) return s;
  return arr.slice(0, Math.max(1, max - 1)).join('') + '…';
};

/** 按规则推导场景页签主标题 */
export const resolveNavTitle = (rawScene, summary, maxLen = 16) => {
  const raw = rawScene && typeof rawScene === 'object' && !Array.isArray(rawScene) ? rawScene : {};
  const type = String(raw.type ?? summary?.type ?? '?');
  const explicit = clean(raw.nav_title);
  if (explicit) return {title: cutChars(explicit, maxLen), source: 'nav_title', fullTitle: explicit};
  const fromSummary = clean(summary?.navTitle ?? summary?.title);
  const summaryUsable = fromSummary && fromSummary !== '（待补充）' && fromSummary !== '（无效场景）' && summary?.navTitleSource && summary.navTitleSource !== 'none';
  if (summaryUsable) return {title: fromSummary, source: summary.navTitleSource, fullTitle: fromSummary};
  if (type === 'section_title' || type === 'summary') {
    const t = clean(raw.title);
    if (t) return {title: t, source: 'title', fullTitle: t};
  }
  if (type === 'compare_cards') {
    const cards = Array.isArray(raw.cards) ? raw.cards : [];
    const titles = cards
      .slice(0, 2)
      .map((c) => clean(c?.title))
      .filter(Boolean);
    if (titles.length) return {title: titles.join(' vs '), source: 'cards.title', fullTitle: titles.join(' vs ')};
  }
  if (type === 'metaphor_ui') {
    const label = clean(raw.left?.label);
    if (label) return {title: label, source: 'left.label', fullTitle: label};
    const item = clean(raw.right?.item_title);
    if (item) return {title: item, source: 'right.item_title', fullTitle: item};
  }
  // 未注册版式或上面没取到内容时的通用兜底：任何版式带 title 都先用 title
  const genericTitle = clean(raw.title);
  if (genericTitle) return {title: genericTitle, source: 'title', fullTitle: genericTitle};
  const narration = clean(raw.narration);
  if (narration) {
    const first = narration.split(/[。！？!?；;…]/)[0]?.trim() || narration;
    return {title: cutChars(first, maxLen), source: 'narration', fullTitle: first};
  }
  return {title: type, source: 'type', fullTitle: type};
};

/**
 * 给校验结果里的 scenes[] 补上：index / total / navTitle / navTitleSource / typeMeta。
 * 只按当前脚本 scenes 原样映射，不补页、不重排、不凑数。
 */
export const decorateScenes = (validation, rawScript, registry) => {
  const map = buildTypeMap(registry);
  const scenes = Array.isArray(validation?.scenes) ? validation.scenes : [];
  const rawScenes = Array.isArray(rawScript?.scenes) ? rawScript.scenes : [];
  const total = scenes.length;
  return scenes.map((s, i) => {
    const raw = rawScenes[i] && typeof rawScenes[i] === 'object' ? rawScenes[i] : rawScenes.find((r) => r && typeof r === 'object' && String(r.id ?? '').trim() === s.id);
    const nav = resolveNavTitle(raw, s, 16);
    const tm = map.get(s.type) ?? fallbackTypeMeta(s.type);
    return {...s, index: i + 1, total, navTitle: nav.title, navTitleSource: nav.source, typeMeta: tm};
  });
};
