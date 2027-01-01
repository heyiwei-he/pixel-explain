#!/usr/bin/env node
/**
 * pixel-script · 像素风讲解视频「脚本规范 CLI」
 * =====================================================================
 * 目的：把脚本格式规范收进一个可执行工具里，让「写脚本」这件事有章可循：
 *
 *   - spec      打印完整规范；`--prompt` 输出可直接导入给 AI 的生成提示词
 *   - new       生成一份规范的脚本骨架
 *   - validate  严格校验脚本（字段/字数上限/素材/主题/台词切句），可机器读
 *   - list      列出可用素材 / 主题
 *
 * 所有规范数据都从项目配置实时读取（config/limits.json、config/themes.json、
 * config/aspects.json、assets/manifest.json），与渲染端保持同源，不会过期。
 *
 * 本文件只依赖 Node.js 内置模块，无需 npm install 即可运行：
 *   node scripts/script-cli.mjs <命令> [参数]
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CLI_REL = 'scripts/script-cli.mjs';
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8')).version;

const DEFAULTS = {
  aspect: '16:9',
  theme: 'pixel_grid_orange',
  voice: 'zh-CN-YunxiNeural',
  rate: '+0%',
};
const RATE_RE = /^[+-]\d+%$/;
const ID_RE = /^[A-Za-z0-9_-]+$/;
const MAX_NARRATION = 400;
const MAX_CAPTION_LINES = 2;
/**
 * 场景版式注册表（config/scene-types.json）：type 顺序、中文名与说明的唯一来源。
 * 读取失败时才回退到内置 4 类，保证 CLI 在缺文件时仍可用。
 */
const SCENE_REGISTRY = (() => {
  try {
    const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/scene-types.json'), 'utf-8'));
    if (Array.isArray(reg.types) && reg.types.length) return reg.types;
  } catch {
    // fall through
  }
  return [
    {type: 'section_title', label: '标题页', short: '标题', glyph: 'T', desc: '章节标题 · 逐字显现 · 吉祥物', navHint: '页签主标题取 title 字段'},
    {type: 'compare_cards', label: '对比卡', short: '对比', glyph: '⇄', desc: '双栏对比 · 两张卡片', navHint: '页签主标题取两张卡片标题组合（A vs B）'},
    {type: 'metaphor_ui', label: '比喻界面', short: '比喻', glyph: '◧', desc: '左比喻场景 + 右界面示意', navHint: '页签主标题取 left.label，缺省用列表项标题或旁白首句'},
    {type: 'summary', label: '总结页', short: '总结', glyph: '☰', desc: '要点清单 + 收尾金句', navHint: '页签主标题取 title 字段'},
  ];
})();
const SCENE_TYPES = SCENE_REGISTRY.map((t) => t.type);
const SCENE_TYPE_LABELS = Object.fromEntries(SCENE_REGISTRY.map((t) => [t.type, t.label]));
const COMMON_SCENE_KEYS = ['id', 'type', 'section', 'nav_title', 'narration'];
const TYPE_KEYS = {
  section_title: ['title', 'subtitle', 'mascot'],
  compare_cards: ['cards'],
  metaphor_ui: ['left', 'right'],
  summary: ['title', 'points', 'closing', 'mascot'],
};
const CARD_KEYS = ['title', 'sub', 'icon', 'illustration', 'tint', 'caption_title', 'caption_desc'];
const LEFT_KEYS = ['label', 'scene_asset'];
const RIGHT_KEYS = ['header_left', 'header_right', 'item_asset', 'item_title', 'options', 'cta', 'footer_tags'];

/* ------------------------------------------------------------------ 终端颜色 */
const useColor = !process.env.NO_COLOR && Boolean(process.stdout.isTTY);
const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const red = paint(31);
const green = paint(32);
const yellow = paint(33);
const cyan = paint(36);
const dim = paint(2);
const bold = paint(1);

/* ------------------------------------------------------------------ 基础工具 */
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf-8'));
const chars = (s) => Array.from(String(s ?? ''));
const charLen = (s) => chars(s).length;
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const normalizeText = (s) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
const truncateHint = (s, max) => chars(s).slice(0, Math.max(max - 1, 1)).join('') + '…';
const pad2 = (n) => String(n).padStart(2, '0');

/** 读取规范数据源（与渲染端共用同一批配置文件） */
const loadContext = () => {
  const themes = readJson('config/themes.json');
  const aspects = readJson('config/aspects.json');
  const limits = readJson('config/limits.json');
  const manifest = readJson('assets/manifest.json');
  let themePacks = {version: 2, default: 'pixel', packs: []};
  try {
    themePacks = readJson('config/theme-packs.json');
  } catch {
    // theme-packs.json 可选：旧项目没有该文件时只按 themes.json 工作
  }
  return {themes, aspects, limits, assets: manifest.assets ?? {}, themePacks, sceneRegistry: SCENE_REGISTRY};
};

/** 二期预留（status=planned）的主题包 id 及其下划线别名 → 用于给出更清楚的报错 */
const plannedPackLookup = (ctx) => {
  const map = new Map();
  for (const p of ctx.themePacks?.packs ?? []) {
    if (p.status !== 'planned') continue;
    map.set(p.id, p);
    map.set(p.id.replace(/-/g, '_'), p);
  }
  return map;
};

/* ------------------------------------------------------------------ 台词切句（与 scripts/render.mjs 保持一致） */
const stripDisplay = (s) => {
  const stripped = s.replace(/[\s，,、；;。.：:]+$/u, '').trim();
  return stripped || s.trim();
};

/** 模拟渲染端的旁白切分：句末标点切句，超长句按逗号等切小句并贪心打包 */
const splitCaptionUnits = (narration, softChars) => {
  const clean = narration.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  const sentences = clean.match(/[^。！？!?；;…]+[。！？!?；;…]*/gu) ?? [clean];
  const units = [];
  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (charLen(sentence) <= softChars) {
      units.push({tts: sentence, display: stripDisplay(sentence)});
      continue;
    }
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
      if (charLen(clause) > softChars) {
        flush();
        const arr = chars(clause);
        while (arr.length > softChars) {
          const chunk = arr.splice(0, softChars).join('');
          units.push({tts: chunk, display: stripDisplay(chunk)});
        }
        pending = arr.join('');
        continue;
      }
      if (charLen(pending) + charLen(clause) <= softChars) {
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

/* 字幕宽度估算（与 src/utils/text.ts 的 cjk 字体栈一致：全角 1，ASCII 0.6，空格 0.4） */
const CJK_RE = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]/;
const captionUnits = (text) => {
  let u = 0;
  for (const ch of chars(text)) u += ch === ' ' ? 0.4 : CJK_RE.test(ch) ? 1 : 0.6;
  return u;
};

/* ------------------------------------------------------------------ 校验器 */
/**
 * 校验一份脚本对象。
 * @returns {{ok:boolean, errors:Array, warnings:Array, scenes:Array, stats:Object, meta:Object}}
 */
const validateScript = (raw, ctx, {lenient = false} = {}) => {
  const errors = [];
  const warnings = [];
  const addMsg = (level, p, message, hint) => {
    const item = {path: p, message};
    if (hint) item.hint = hint;
    (level === 'error' ? errors : warnings).push(item);
  };
  const err = (p, message, hint) => addMsg('error', p, message, hint);
  const warn = (p, message, hint) => addMsg('warn', p, message, hint);
  /** 渲染端会自动兜底、但规范上不应出现的问题：严格模式判错，--lenient 降级为警告 */
  const slack = (p, message, hint) => (lenient ? warn(p, message, hint) : err(p, message, hint));

  const enabledAspectKeys = Object.keys(ctx.aspects).filter((k) => ctx.aspects[k].enabled);
  const reservedAspectKeys = Object.keys(ctx.aspects).filter((k) => !ctx.aspects[k].enabled);
  const fallbackAspectKey = enabledAspectKeys[0] ?? Object.keys(ctx.aspects)[0] ?? DEFAULTS.aspect;
  const themeKeys = Object.keys(ctx.themes);
  const fallbackThemeKey = ctx.themes[DEFAULTS.theme] ? DEFAULTS.theme : themeKeys[0];

  let aspectKey = fallbackAspectKey;
  let themeName = fallbackThemeKey;
  let voice = DEFAULTS.voice;
  let rate = DEFAULTS.rate;
  let softChars = ctx.aspects[fallbackAspectKey]?.caption?.softChars ?? 28;
  let lineCapacity = ctx.aspects[fallbackAspectKey]?.caption?.lineCapacity ?? 30;
  const assetIds = Object.keys(ctx.assets).filter((k) => !k.startsWith('_'));
  const sceneSummaries = [];
  const seenIds = new Set();
  let narrationChars = 0;

  const finish = () => ({
    ok: errors.length === 0,
    errors,
    warnings,
    scenes: sceneSummaries,
    stats: {
      scenes: sceneSummaries.length,
      captionUnits: sceneSummaries.reduce((n, s) => n + s.captionCount, 0),
      narrationChars,
    },
    meta: {aspect: aspectKey, theme: themeName, voice, rate},
  });

  if (!isPlainObject(raw)) {
    err('$', '脚本最外层必须是一个 JSON 对象 { ... }');
    return finish();
  }

  /* ---------- 顶层字段 ---------- */
  const allowedTop = ['aspect', 'theme', 'voice', 'rate', 'scenes'];
  for (const key of Object.keys(raw)) {
    if (!allowedTop.includes(key)) {
      err('$', `未知的顶层字段 "${key}"`, `顶层只允许：${allowedTop.join(' / ')}`);
    }
  }

  if (raw.aspect !== undefined) {
    if (typeof raw.aspect !== 'string') {
      err('$.aspect', 'aspect 必须是字符串 "16:9"');
    } else if (!ctx.aspects[raw.aspect]) {
      err('$.aspect', `未知画幅 ${JSON.stringify(raw.aspect)}`, `可选：${Object.keys(ctx.aspects).join(' / ')}`);
    } else if (!ctx.aspects[raw.aspect].enabled) {
      err(
        '$.aspect',
        `画幅 "${raw.aspect}" 尚未开放（config/aspects.json 中 enabled=false）`,
        `请改用已开放的画幅：${enabledAspectKeys.join(' / ')}`,
      );
    } else {
      aspectKey = raw.aspect;
    }
  }
  const aspect = ctx.aspects[aspectKey] ?? ctx.aspects[fallbackAspectKey];
  softChars = aspect?.caption?.softChars ?? 28;
  lineCapacity = aspect?.caption?.lineCapacity ?? 30;

  if (raw.theme !== undefined) {
    const planned = plannedPackLookup(ctx).get(raw.theme);
    if (typeof raw.theme !== 'string') {
      err('$.theme', 'theme 必须是字符串（主题名）');
    } else if (planned) {
      err(
        '$.theme',
        `主题 "${raw.theme}"（${planned.label}）是二期预留候选，尚未实现，当前不能导出`,
        `已实现的主题：${themeKeys.join(' / ')}；预留接口见 config/theme-packs.json`,
      );
    } else if (!ctx.themes[raw.theme]) {
      err('$.theme', `未知主题 "${raw.theme}"`, `可选：${themeKeys.join(' / ')}`);
    } else {
      themeName = raw.theme;
    }
  }
  const theme = ctx.themes[themeName] ?? ctx.themes[fallbackThemeKey];
  const tintNames = Object.keys(theme?.tints ?? ctx.limits.compare_cards.tints);

  if (raw.voice !== undefined) {
    if (typeof raw.voice !== 'string' || !raw.voice.trim()) {
      err('$.voice', 'voice 必须是非空字符串（edge-tts 音色名，如 "zh-CN-YunxiNeural"）');
    } else {
      voice = raw.voice.trim();
    }
  }

  if (raw.rate !== undefined) {
    if (typeof raw.rate !== 'string' || !RATE_RE.test(raw.rate.trim())) {
      err('$.rate', `语速格式不对：${JSON.stringify(raw.rate)}`, '写成 "[+-]数字%"，例如 "+0%"、"+10%"、"-5%"');
    } else {
      rate = raw.rate.trim();
    }
  }

  /* ---------- 文本槽位 / 素材槽位工具 ---------- */
  let slotsChecked = 0;

  /**
   * 校验一个文字槽位（自动折叠空白并按字符数计上限）。
   * @returns {string|undefined} 规范化后的文字；缺失/非法时返回 fallback
   */
  const checkText = (obj, key, p, max, {required = false, label = '', fallback = undefined} = {}) => {
    const full = `${p}.${key}`;
    const v = obj[key];
    const desc = label ? `${label}（${key}）` : key;
    if (v === undefined || v === null) {
      if (required) err(full, `缺少 ${desc}${max ? `，最多 ${max} 字` : ''}`);
      return fallback;
    }
    if (typeof v !== 'string') {
      err(full, `${desc}必须是字符串，当前是 ${Array.isArray(v) ? '数组' : typeof v}`);
      return fallback;
    }
    const norm = normalizeText(v);
    if (!norm) {
      if (required) err(full, `${desc}不能为空`);
      return fallback;
    }
    slotsChecked += 1;
    const len = charLen(norm);
    if (max && len > max) {
      slack(
        full,
        `${desc}超过 ${max} 字上限（当前 ${len} 字）「${norm}」`,
        `请精简到 ${max} 字以内（渲染时会被截断成「${truncateHint(norm, max)}」）`,
      );
    }
    return norm;
  };

  /** 校验一个素材槽位（必须存在于 assets/manifest.json） */
  const checkAsset = (obj, key, p, {required = false, label = '', fallback = undefined} = {}) => {
    const full = `${p}.${key}`;
    const v = obj[key];
    const desc = label ? `${label}（${key}）` : key;
    if (v === undefined || v === null) return fallback;
    if (typeof v !== 'string' || !v.trim()) {
      err(full, `${desc} 必须是非空的素材名（icon_id），不能写空字符串`);
      return fallback;
    }
    const id = v.trim();
    slotsChecked += 1;
    if (!Object.prototype.hasOwnProperty.call(ctx.assets, id)) {
      slack(
        full,
        `素材 "${id}" 不存在于 assets/manifest.json`,
        `可用素材：${assetIds.join('、')}`,
      );
    }
    return id;
  };

  const checkUnknownKeys = (obj, allowed, p, what) => {
    for (const key of Object.keys(obj)) {
      if (!allowed.includes(key)) {
        err(`${p}.${key}`, `${what}里没有 "${key}" 这个字段（可能是拼写错误）`, `允许的字段：${allowed.join(' / ')}`);
      }
    }
  };

  /* ---------- 场景 ---------- */
  if (raw.scenes === undefined) {
    err('$.scenes', '缺少 scenes 数组（至少 1 场）');
    return finish();
  }
  if (!Array.isArray(raw.scenes)) {
    err('$.scenes', 'scenes 必须是数组 [ ... ]');
    return finish();
  }
  if (raw.scenes.length === 0) {
    err('$.scenes', 'scenes 不能为空，至少写 1 场');
    return finish();
  }

  raw.scenes.forEach((rs, idx) => {
    const p = `scenes[${idx}]`;
    if (!isPlainObject(rs)) {
      err(p, '每个场景必须是一个 JSON 对象 { ... }');
      sceneSummaries.push({id: `#${idx + 1}`, type: '?', title: '（无效场景）', captionCount: 0, captions: []});
      return;
    }

    const idRaw = rs.id;
    let id = undefined;
    if (typeof idRaw !== 'string' || !idRaw.trim()) {
      err(`${p}.id`, '缺少 id（每场唯一的编号，如 "s1"）', 'id 只能用英文字母、数字、下划线和短横线；--scene 靠它点名');
    } else {
      id = idRaw.trim();
      if (!ID_RE.test(id)) {
        err(`${p}.id`, `id "${id}" 含有不允许的字符`, '只能用英文字母、数字、下划线和短横线，例如 s1、s2、intro');
      } else if (seenIds.has(id)) {
        err(`${p}.id`, `场景 id 重复："${id}"`, '每个场景的 id 必须唯一（后面重做某一场时靠 id 定位）');
      } else {
        seenIds.add(id);
      }
    }

    const type = rs.type;
    const typeOk = typeof type === 'string' && SCENE_TYPES.includes(type);
    if (!typeOk) {
      err(
        `${p}.type`,
        type === undefined ? '缺少 type（场景类型）' : `未知的场景类型 ${JSON.stringify(type)}`,
        `只能是：${SCENE_TYPES.join(' / ')}`,
      );
    }

    // 未知字段检查（只在 type 合法时才能判断该类型允许哪些字段）
    if (typeOk) {
      checkUnknownKeys(rs, [...COMMON_SCENE_KEYS, ...TYPE_KEYS[type]], p, `${type} 场景`);
    }

    // 章节标签
    checkText(rs, 'section', p, ctx.limits.section, {label: '章节标签'});
    // 可选：网页工作台场景页签的短标题；不写则按内容自动提取（见各版式分支）
    const navTitleRaw = checkText(rs, 'nav_title', p, ctx.limits.nav_title ?? 16, {label: '页签短标题'});

    // 旁白台词 + 字幕切句
    let captionCount = 0;
    let captions = [];
    const nr = rs.narration;
    if (nr === undefined || nr === null) {
      err(`${p}.narration`, '缺少 narration（这一场要念的台词，不能为空）');
    } else if (typeof nr !== 'string' || !nr.trim()) {
      err(`${p}.narration`, 'narration 必须是非空的台词文本');
    } else {
      const narration = nr.trim();
      const nLen = charLen(narration);
      narrationChars += nLen;
      if (nLen > MAX_NARRATION) {
        warn(
          `${p}.narration`,
          `台词 ${nLen} 字，超过建议的 ${MAX_NARRATION} 字`,
          '建议拆成 2 个场景，画面和节奏都会更舒服',
        );
      }
      if (/[\r\n]/.test(nr)) {
        warn(`${p}.narration`, '台词里的换行会被折叠为空格，一句话请写成一行');
      }
      const units = splitCaptionUnits(narration, softChars).filter((u) => u.tts && u.display);
      if (units.length === 0) {
        err(`${p}.narration`, '台词里没有可朗读的有效内容');
      }
      captions = units.map((u) => u.display);
      captionCount = captions.length;
      for (const u of units) {
        const w = captionUnits(u.display);
        if (w > lineCapacity * MAX_CAPTION_LINES) {
          warn(
            `${p}.narration`,
            `字幕「${u.display}」宽约 ${w.toFixed(1)} 个全角字，超出 ${MAX_CAPTION_LINES} 行容量（${lineCapacity}/行）`,
            '请在台词里多加点标点断句，或精简这一句',
          );
        } else if (w > lineCapacity) {
          warn(`${p}.narration`, `字幕「${u.display}」宽约 ${w.toFixed(1)} 个全角字，超过单行容量 ${lineCapacity}，会自动换行`);
        }
      }
    }

    const summary = {id: id ?? `#${idx + 1}`, type: typeOk ? type : '?', title: '（待补充）', navTitleSource: 'none', captionCount, captions};

    /* ---------- 各场景类型的槽位 ---------- */
    if (type === 'section_title') {
      const L = ctx.limits.section_title;
      const title = checkText(rs, 'title', p, L.title, {required: true, label: '主标题'});
      checkText(rs, 'subtitle', p, L.subtitle, {label: '副标题'});
      checkAsset(rs, 'mascot', p, {label: '吉祥物', fallback: theme?.mascot?.default});
      if (title) {
        summary.title = title;
        summary.navTitleSource = 'title';
      }
    } else if (type === 'compare_cards') {
      const L = ctx.limits.compare_cards;
      const cardsRaw = rs.cards;
      const cardTitles = [];
      if (cardsRaw === undefined || cardsRaw === null) {
        err(`${p}.cards`, '缺少 cards 数组（需要恰好 2 张卡片）');
      } else if (!Array.isArray(cardsRaw)) {
        err(`${p}.cards`, 'cards 必须是数组 [ {...}, {...} ]');
      } else {
        if (cardsRaw.length !== 2) {
          slack(
            `${p}.cards`,
            `compare_cards 需要恰好 2 张卡片（当前 ${cardsRaw.length} 张）`,
            cardsRaw.length > 2 ? '渲染时只取前 2 张，请删掉多余的卡片' : '请再补一张卡片，左右各一张才对称',
          );
        }
        cardsRaw.forEach((card, ci) => {
          const cp = `${p}.cards[${ci}]`;
          if (!isPlainObject(card)) {
            err(cp, `第 ${ci + 1} 张卡片必须是对象 { ... }`);
            return;
          }
          checkUnknownKeys(card, CARD_KEYS, cp, '卡片');
          const cTitle = checkText(card, 'title', cp, L.title, {required: true, label: '卡片标题'});
          checkText(card, 'sub', cp, L.sub, {label: '卡片副标题'});
          if (card.icon === undefined || card.icon === null) {
            err(`${cp}.icon`, '缺少 icon（卡片右上角小图标，必须是素材清单里的 icon_id）');
          } else {
            checkAsset(card, 'icon', cp, {label: '卡片小图标'});
          }
          checkAsset(card, 'illustration', cp, {label: '卡片大插画'});
          checkText(card, 'caption_title', cp, L.caption_title, {required: true, label: '卡片下方大字名词'});
          checkText(card, 'caption_desc', cp, L.caption_desc, {label: '卡片说明'});

          const tintRaw = card.tint;
          if (tintRaw === undefined || tintRaw === null) {
            // 默认按位置取色：第 1 张 mint，第 2 张 amber
          } else if (typeof tintRaw !== 'string' || !tintNames.includes(tintRaw) || !L.tints.includes(tintRaw)) {
            slack(
              `${cp}.tint`,
              `颜色 tint ${JSON.stringify(tintRaw)} 不受支持`,
              `可选：${L.tints.filter((t) => tintNames.includes(t)).join(' / ')}`,
            );
          }
          if (ci < 2 && cTitle) cardTitles.push(cTitle);
        });
      }
      if (cardTitles.length) {
        summary.title = cardTitles.join(' vs ');
        summary.navTitleSource = 'cards.title';
      }
    } else if (type === 'metaphor_ui') {
      const L = ctx.limits.metaphor_ui;
      let metaLabel = '';
      let metaItem = '';

      const left = rs.left;
      if (!isPlainObject(left)) {
        err(`${p}.left`, '缺少 left 对象（左侧比喻框：label / scene_asset）');
      } else {
        const lp = `${p}.left`;
        checkUnknownKeys(left, LEFT_KEYS, lp, 'left 对象');
        metaLabel = checkText(left, 'label', lp, L.left_label, {label: '左侧标签'}) || '';
        checkAsset(left, 'scene_asset', lp, {label: '左侧场景图', fallback: 'ramen_shop_cat'});
      }

      const right = rs.right;
      if (!isPlainObject(right)) {
        err(`${p}.right`, '缺少 right 对象（右侧软件界面：header_left / item_asset / options / cta …）');
      } else {
        const rp = `${p}.right`;
        checkUnknownKeys(right, RIGHT_KEYS, rp, 'right 对象');
        checkText(right, 'header_left', rp, L.header_left, {label: '窗口标题栏左字'});
        checkText(right, 'header_right', rp, L.header_right, {label: '窗口标题栏右字'});
        checkAsset(right, 'item_asset', rp, {label: '列表项图标', fallback: 'ramen_bowl'});
        metaItem = checkText(right, 'item_title', rp, L.item_title, {label: '列表项名称'}) || '';

        // options：最多 4 个、每个最多 6 字
        if (right.options !== undefined && right.options !== null) {
          if (!Array.isArray(right.options)) {
            err(`${rp}.options`, 'options 必须是字符串数组，例如 ["多葱", "硬面", "加蛋 +1"]');
          } else {
            if (right.options.length > L.options_max) {
              slack(
                `${rp}.options`,
                `options 最多 ${L.options_max} 个（当前 ${right.options.length} 个）`,
                `只保留前 ${L.options_max} 个，或把多余文案并入台词`,
              );
            }
            right.options.forEach((opt, oi) => {
              const op = `${rp}.options[${oi}]`;
              if (typeof opt !== 'string') {
                err(op, `选项必须是字符串，当前是 ${typeof opt}`);
                return;
              }
              const norm = normalizeText(opt);
              if (!norm) {
                err(op, '选项文字不能为空');
                return;
              }
              slotsChecked += 1;
              const len = charLen(norm);
              if (len > L.option) {
                slack(`${op}`, `选项「${norm}」超过 ${L.option} 字上限（当前 ${len} 字）`, `精简到 ${L.option} 字以内`);
              }
            });
          }
        }

        checkText(right, 'cta', rp, L.cta, {label: '主按钮文字'});

        // footer_tags：最多 2 个、每个最多 12 字
        if (right.footer_tags !== undefined && right.footer_tags !== null) {
          if (!Array.isArray(right.footer_tags)) {
            err(`${rp}.footer_tags`, 'footer_tags 必须是字符串数组，例如 ["CLI 靠记参数", "GUI 直接点选"]');
          } else {
            if (right.footer_tags.length > L.footer_tags_max) {
              slack(
                `${rp}.footer_tags`,
                `footer_tags 最多 ${L.footer_tags_max} 个（当前 ${right.footer_tags.length} 个）`,
                `只保留前 ${L.footer_tags_max} 个`,
              );
            }
            right.footer_tags.forEach((tag, ti) => {
              const tp = `${rp}.footer_tags[${ti}]`;
              if (typeof tag !== 'string') {
                err(tp, `标签必须是字符串，当前是 ${typeof tag}`);
                return;
              }
              const norm = normalizeText(tag);
              if (!norm) {
                err(tp, '标签文字不能为空');
                return;
              }
              slotsChecked += 1;
              const len = charLen(norm);
              if (len > L.footer_tag) {
                slack(`${tp}`, `标签「${norm}」超过 ${L.footer_tag} 字上限（当前 ${len} 字）`, `精简到 ${L.footer_tag} 字以内`);
              }
            });
          }
        }
        if (metaLabel) {
          summary.title = metaLabel;
          summary.navTitleSource = 'left.label';
        } else if (metaItem) {
          summary.title = metaItem;
          summary.navTitleSource = 'right.item_title';
        } else if (captions[0]) {
          summary.title = truncateHint(captions[0], ctx.limits.nav_title ?? 16);
          summary.navTitleSource = 'narration';
        }
      }
    } else if (type === 'summary') {
      const L = ctx.limits.summary;
      const title = checkText(rs, 'title', p, L.title, {required: true, label: '总结页标题'});
      const pointsRaw = rs.points;
      if (pointsRaw === undefined || pointsRaw === null) {
        err(`${p}.points`, `缺少 points 数组（${L.points_min}~${L.points_max} 条要点，每条最多 ${L.point} 字）`);
      } else if (!Array.isArray(pointsRaw)) {
        err(`${p}.points`, 'points 必须是字符串数组，例如 ["要点一", "要点二", "要点三"]');
      } else {
        if (pointsRaw.length < L.points_min) {
          err(`${p}.points`, `summary 至少需要 ${L.points_min} 条要点（当前 ${pointsRaw.length} 条）`, `建议写 ${L.points_min}~${L.points_max} 条`);
        }
        if (pointsRaw.length > L.points_max) {
          slack(`${p}.points`, `summary 最多 ${L.points_max} 条要点（当前 ${pointsRaw.length} 条）`, `只保留前 ${L.points_max} 条`);
        }
        pointsRaw.forEach((pt, pi) => {
          const pp = `${p}.points[${pi}]`;
          if (typeof pt !== 'string') {
            err(pp, `要点必须是字符串，当前是 ${typeof pt}`);
            return;
          }
          const norm = normalizeText(pt);
          if (!norm) {
            err(pp, '要点文字不能为空');
            return;
          }
          slotsChecked += 1;
          const len = charLen(norm);
          if (len > L.point) {
            slack(pp, `要点超过 ${L.point} 字上限（当前 ${len} 字）「${norm}」`, `请精简到 ${L.point} 字以内（渲染时会被截断成「${truncateHint(norm, L.point)}」）`);
          }
        });
      }
      checkText(rs, 'closing', p, L.closing, {label: '收尾金句'});
      checkAsset(rs, 'mascot', p, {label: '吉祥物', fallback: theme?.mascot?.default});
      if (title) {
        summary.title = title;
        summary.navTitleSource = 'title';
      }
    }

    // 显式 nav_title 优先于自动提取
    if (navTitleRaw) {
      summary.title = navTitleRaw;
      summary.navTitleSource = 'nav_title';
    }
    summary.navTitle = summary.title;
    sceneSummaries.push(summary);
  });

  const result = finish();
  result.stats.slots = slotsChecked;
  return result;
};

/* ------------------------------------------------------------------ 规范文本生成 */
const getEnabledInfo = (ctx) => {
  const aspectKeys = Object.keys(ctx.aspects);
  return {
    availableAspects: aspectKeys.filter((k) => ctx.aspects[k].enabled),
    reservedAspects: aspectKeys.filter((k) => !ctx.aspects[k].enabled),
    themeKeys: Object.keys(ctx.themes),
    tintNames: Object.keys(ctx.themes[Object.keys(ctx.themes)[0]]?.tints ?? ctx.limits.compare_cards.tints),
    assetIds: Object.keys(ctx.assets).filter((k) => !k.startsWith('_')),
  };
};

const buildRulesList = (ctx) => {
  const {availableAspects, reservedAspects, themeKeys, tintNames, assetIds} = getEnabledInfo(ctx);
  const plannedNames = (ctx.themePacks?.packs ?? []).filter((p) => p.status === 'planned').map((p) => `"${p.id}"`);
  return [
    `合法 JSON：双引号、无注释、无尾逗号；顶层只允许 ${'`aspect`、`theme`、`voice`、`rate`、`scenes`'} 这 5 个字段，不要新增任何字段。`,
    `\`aspect\` 只能写 ${availableAspects.map((a) => `"${a}"`).join('、')}${reservedAspects.length ? `（${reservedAspects.map((a) => `"${a}"`).join('、')} 尚未开放，禁止写入脚本）` : ''}；不写默认 "${DEFAULTS.aspect}"。`,
    `\`theme\` 只能从以下主题里选：${themeKeys.map((t) => `"${t}"`).join('、')}；不写默认 "${DEFAULTS.theme}"。（二期预留主题 ${plannedNames.length ? plannedNames.join('、') : '（无）'} 仅保留接口，尚未实现，禁止写入脚本。）`,
    `\`voice\` 不写默认 "${DEFAULTS.voice}"；\`rate\` 不写默认 "${DEFAULTS.rate}"，格式为 [+-]数字%，如 "+10%"、"-5%"。`,
    `\`scenes\` 至少 1 场（建议 3~8 场，每场约 8~12 秒）；每场的 \`id\` 必须唯一（s1、s2、s3 …），\`type\` 从版式工具箱里按内容选（${SCENE_TYPES.map((t) => `\`${t}\``).join(' / ')}），\`narration\` 必填。`,
    '**版式按内容选、宁缺毋滥**：版式只是工具箱——同一种可以重复用，也可以整条视频都不用某一种，**不要求四类齐全**。先想清楚这一段要表达什么，再挑最合适的版式：抛主题/转场用 `section_title`；讲两者差异才用 `compare_cards`；把抽象概念讲成生活经验或用界面/流程打比方才用 `metaphor_ui`；要收束 2~4 条要点才用 `summary`。没有对比不要硬拆对比卡，没有要点清单不要硬加总结页。',
    `每个场景可选 \`nav_title\`（≤${ctx.limits.nav_title ?? 16} 字）：网页工作台场景页签的短标题。不写时页签自动取内容：\`section_title\` / \`summary\` 取 \`title\`，\`compare_cards\` 取两张卡片标题（A vs B），\`metaphor_ui\` 取 \`left.label\`，缺省用列表项标题或旁白首句。`,
    '每个文字槽位都不得超过字段表里的字数上限（超限会被校验判错；渲染端也会截断并告警）；不要在文字里自己加换行或省略号。',
    `\`compare_cards\` 的 \`cards\` 必须恰好 2 张；\`metaphor_ui\` 的 \`options\` 最多 4 个、\`footer_tags\` 最多 2 个；\`summary\` 的 \`points\` 必须 ${ctx.limits.summary.points_min}~${ctx.limits.summary.points_max} 条、每条最多 ${ctx.limits.summary.point} 字。`,
    `\`tint\` 只能从 ${tintNames.map((t) => `"${t}"`).join('、')} 里选；所有素材名（\`mascot\`、\`icon\`、\`illustration\`、\`scene_asset\`、\`item_asset\`）只能从「可用素材」清单里选：${assetIds.map((a) => `"${a}"`).join('、')}。`,
    '`narration` 是给配音念的口语台词：每场 1~3 句自然中文（约 20~70 字）、带正常标点；不要写 Markdown、括号注释、舞台说明或镜头描述（它们会被念出来）；超过 400 字应拆成两个场景。',
    '只写文案（标题、短句、台词、素材名、颜色名），不要写坐标、像素值、颜色代码、动画方式、帧数、时长或字幕时间戳——排版、动效、配音、字幕同步全部由模板自动完成。',
  ];
};

const buildBody = (ctx) => {
  const {themes, limits, assets} = ctx;
  const {availableAspects, reservedAspects} = getEnabledInfo(ctx);
  const L = limits;
  const assetRows = Object.entries(assets)
    .filter(([id]) => !id.startsWith('_'))
    .map(([id, a]) => {
      const tags = Array.isArray(a.tags) && a.tags.length ? a.tags.join('/') : '—';
      const blink = a.blink ? '（含眨眼动画）' : '';
      return `| \`${id}\` | ${a.w}×${a.h} | ${tags} | ${a.note ?? ''}${blink} |`;
    })
    .join('\n');
  const themeRows = Object.entries(themes)
    .map(
      ([name, t]) =>
        `| \`${name}\` | ${t.label} | ${Object.keys(t.tints).join(' / ')} | \`${t.mascot?.default ?? ''}\` |`,
    )
    .join('\n');
  const examplePath = path.join(ROOT, 'examples/quickstart.json');
  const fallbackExamplePath = path.join(ROOT, 'examples/minimal.json');
  const exampleRel = fs.existsSync(examplePath) ? 'examples/quickstart.json' : 'examples/minimal.json';
  const exampleJson = fs.existsSync(examplePath)
    ? fs.readFileSync(examplePath, 'utf-8').trim()
    : fs.existsSync(fallbackExamplePath)
      ? fs.readFileSync(fallbackExamplePath, 'utf-8').trim()
      : '';

  const lines = [];
  lines.push('## 顶层字段');
  lines.push('');
  lines.push('| 字段 | 必填 | 说明 |');
  lines.push('| --- | --- | --- |');
  lines.push(`| \`aspect\` | 否 | 画幅，默认 "${DEFAULTS.aspect}"；可用：${availableAspects.map((a) => `\`${a}\``).join('、')}${reservedAspects.length ? `；尚未开放：${reservedAspects.map((a) => `\`${a}\``).join('、')}` : ''} |`);
  lines.push(`| \`theme\` | 否 | 配色主题，默认 "${DEFAULTS.theme}"；可选：${Object.keys(themes).map((t) => `\`${t}\``).join('、')} |`);
  lines.push(`| \`voice\` | 否 | edge-tts 音色，默认 "${DEFAULTS.voice}"；常用：\`zh-CN-YunxiNeural\`（男）、\`zh-CN-XiaoxiaoNeural\`（女）、\`zh-CN-YunjianNeural\`（男） |`);
  lines.push(`| \`rate\` | 否 | 语速，默认 "${DEFAULTS.rate}"；格式 [+-]数字%，如 \`+10%\`、\`-5%\` |`);
  lines.push('| `scenes` | 是 | 场景数组，至少 1 场，按顺序播放 |');
  lines.push('');
  lines.push('## 场景通用字段（每种类型都必须有）');
  lines.push('');
  lines.push('| 字段 | 必填 | 上限 | 说明 |');
  lines.push('| --- | --- | --- | --- |');
  lines.push('| `id` | 是 | — | 唯一编号，仅限英文字母、数字、下划线、短横线，如 `s1`、`s2` |');
  lines.push(`| \`type\` | 是 | — | ${SCENE_TYPES.map((t) => `\`${t}\``).join(' / ')} |`);
  lines.push(`| \`section\` | 否 | ${L.section} 字 | 顶栏右上角的章节标签，如 "02 / SECTION"、"04 · 为什么只给一个接 MCP?"；不写自动填 "01 / SCENE" |`);
  lines.push(`| \`nav_title\` | 否 | ${L.nav_title ?? 16} 字 | 网页工作台场景页签的短标题；不写按内容自动提取（标题页/总结页取 \`title\`，对比卡取两张卡标题，比喻界面取 \`left.label\` → 列表项标题 → 旁白首句） |`);
  lines.push(`| \`narration\` | 是 | 建议 ≤${MAX_NARRATION} 字 | 这一场的配音台词，同时按句切成底部字幕（见「台词与字幕」） |`);
  lines.push('');
  lines.push('## 版式工具箱（4 种版式，按内容选，可重复 / 可缺省）');
  lines.push('');
  lines.push('> 版式只是工具箱，**不是每类都要用一次**：同一版式可以连续用，整条视频不用某一种也完全正常。先按内容列好要讲的几段，再给每段挑最合适的版式。');
  lines.push('');
  lines.push('### 1) `section_title` · 章节标题页');
  lines.push('');
  lines.push('什么时候用：开场抛出主题、中间转场、结尾收束观点。布局：居中超大标题 + 副标题胶囊 + 左右对称装饰 + 右下角吉祥物。');
  lines.push('');
  lines.push('| 字段 | 必填 | 上限 | 默认 | 说明 |');
  lines.push('| --- | --- | --- | --- | --- |');
  lines.push(`| \`title\` | 是 | ${L.section_title.title} 字 | — | 主标题（中英混排均可，会自动逐字显现） |`);
  lines.push(`| \`subtitle\` | 否 | ${L.section_title.subtitle} 字 | — | 副标题，如 "MCP / 工具清单" |`);
  lines.push(`| \`mascot\` | 否 | — | 主题默认吉祥物（\`cat_laptop\`） | 右下角吉祥物 icon_id（\`cat_laptop\` / \`cat_wave\` 等，见素材清单） |`);
  lines.push('');
  lines.push('### 2) `compare_cards` · 双栏对比卡');
  lines.push('');
  lines.push('什么时候用：确实要对比两个概念、工具或方案时才用，**不要为了凑版式硬拆对比**。布局：两张卡片（横屏左右分栏，竖屏上下堆叠），必须**恰好 2 张**。每张卡片的字段：');
  lines.push('');
  lines.push('| 字段 | 必填 | 上限 | 默认 | 说明 |');
  lines.push('| --- | --- | --- | --- | --- |');
  lines.push(`| \`title\` | 是 | ${L.compare_cards.title} 字 | — | 卡片顶部色块标题（适合短英文名或中文名词） |`);
  lines.push(`| \`sub\` | 否 | ${L.compare_cards.sub} 字 | — | 标题下面的一句话 |`);
  lines.push('| `icon` | 是 | — | — | 卡片右上角小图标 icon_id |');
  lines.push('| `illustration` | 否 | — | 同 `icon` | 卡片中间大插画 icon_id（想让大图和小图标不同时再写） |');
  lines.push('| `tint` | 否 | — | 第 1 张 `mint`，第 2 张 `amber` | 卡片色块颜色：mint / amber / orange / sky / pink |');
  lines.push(`| \`caption_title\` | 是 | ${L.compare_cards.caption_title} 字 | — | 卡片下方的大字名词 |`);
  lines.push(`| \`caption_desc\` | 否 | ${L.compare_cards.caption_desc} 字 | — | 大字名词下面的一句说明 |`);
  lines.push('');
  lines.push('### 3) `metaphor_ui` · 左比喻 + 右界面示意');
  lines.push('');
  lines.push('什么时候用：把抽象概念讲成生活化场景、或用界面操作打比方时才用（同一视频里可以出现多次）。布局：一边是场景插画框（底部标签），另一边是模拟软件窗口（标题栏、列表项、按钮组、主按钮、底部对比标签）；横屏左右排布，竖屏上下堆叠。');
  lines.push('');
  lines.push('| 字段 | 必填 | 上限 | 默认 | 说明 |');
  lines.push('| --- | --- | --- | --- | --- |');
  lines.push('| `left` | 是 | 对象 | — | 左侧比喻框（内部字段都可选，有默认值） |');
  lines.push(`| └ \`label\` | 否 | ${L.metaphor_ui.left_label} 字 | "比喻示意" | 左侧底部深色标签 |`);
  lines.push('| └ `scene_asset` | 否 | — | `ramen_shop_cat` | 左侧像素场景图 icon_id |');
  lines.push('| `right` | 是 | 对象 | — | 右侧软件界面（内部字段都可选，有默认值） |');
  lines.push(`| └ \`header_left\` | 否 | ${L.metaphor_ui.header_left} 字 | "GUI" | 窗口标题栏左侧文字（可英文） |`);
  lines.push(`| └ \`header_right\` | 否 | ${L.metaphor_ui.header_right} 字 | "界面" | 窗口标题栏右侧文字 |`);
  lines.push('| └ `item_asset` | 否 | — | `ramen_bowl` | 列表项前的图标 icon_id |');
  lines.push(`| └ \`item_title\` | 否 | ${L.metaphor_ui.item_title} 字 | "示例项目" | 列表项名称 |`);
  lines.push(`| └ \`options\` | 否 | 最多 ${L.metaphor_ui.options_max} 个，每个 ${L.metaphor_ui.option} 字 | \`[]\` | 选项按钮文字数组，如 \`["多葱", "硬面", "加蛋 +1"]\` |`);
  lines.push(`| └ \`cta\` | 否 | ${L.metaphor_ui.cta} 字 | "确认" | 橙色主按钮文字 |`);
  lines.push(`| └ \`footer_tags\` | 否 | 最多 ${L.metaphor_ui.footer_tags_max} 个，每个 ${L.metaphor_ui.footer_tag} 字 | \`[]\` | 底部对比标签数组，如 \`["CLI 人靠记", "GUI 直接点"]\` |`);
  lines.push('');
  lines.push('### 4) `summary` · 总结页');
  lines.push('');
  lines.push('什么时候用：结尾确实要收束成 2~4 条要点时才用；没有要点清单就用 `section_title` 收尾即可，不要硬加。布局：要点面板（标题 + 编号要点逐条弹入 + 底部强调色收尾金句）+ 吉祥物；横屏左右排布，竖屏上下堆叠。');
  lines.push('');
  lines.push('| 字段 | 必填 | 上限 | 默认 | 说明 |');
  lines.push('| --- | --- | --- | --- | --- |');
  lines.push(`| \`title\` | 是 | ${L.summary.title} 字 | — | 总结页标题，如 "记住这三件事" |`);
  lines.push(`| \`points\` | 是 | ${L.summary.points_min}~${L.summary.points_max} 条，每条 ${L.summary.point} 字 | — | 要点数组，逐条弹入，建议 3 条 |`);
  lines.push(`| \`closing\` | 否 | ${L.summary.closing} 字 | — | 面板底部强调色收尾金句 |`);
  lines.push(`| \`mascot\` | 否 | — | 主题默认吉祥物 | 右侧吉祥物 icon_id |`);
  lines.push('');
  lines.push('## 可用素材（`icon_id`，只能从这里选）');
  lines.push('');
  lines.push('| icon_id | 原始尺寸 | 标签 | 说明 |');
  lines.push('| --- | --- | --- | --- |');
  lines.push(assetRows);
  lines.push('');
  lines.push('> 尺寸只是告诉你原图多大，脚本里不用写尺寸；画面按整数倍最近邻放大，保持像素锐利。');
  lines.push('');
  lines.push('## 可用主题与色块');
  lines.push('');
  lines.push('| 主题名 | 名称 | 可用色块 tint | 默认吉祥物 |');
  lines.push('| --- | --- | --- | --- |');
  lines.push(themeRows);
  lines.push('');
  const plannedPacks = (ctx.themePacks?.packs ?? []).filter((p) => p.status === 'planned');
  const readyPacks = (ctx.themePacks?.packs ?? []).filter((p) => p.status === 'ready');
  if (readyPacks.length) {
    lines.push(`- 已实现主题包（config/theme-packs.json）：${readyPacks.map((p) => `\`${p.id}\`（${p.label}，主题名 ${p.themes.map((t) => `\`${t}\``).join(' / ')}）`).join('；')}。`);
  }
  if (plannedPacks.length) {
    lines.push(`- 二期预留主题接口（仅占位，禁止使用）：${plannedPacks.map((p) => `\`${p.id}\`（${p.label}）`).join('、')}。`);
  }
  lines.push('');
  const a16 = ctx.aspects[availableAspects[0] ?? '16:9'];
  lines.push('## 画幅与字幕规格');
  lines.push('');
  lines.push(`- 可用画幅：${availableAspects.map((a) => `\`${a}\`（${ctx.aspects[a].width}×${ctx.aspects[a].height} @ ${ctx.aspects[a].fps}fps）`).join('、')}${reservedAspects.length ? `；尚未开放：${reservedAspects.map((a) => `\`${a}\``).join('、')}（脚本里禁止使用）` : ''}。`);
  lines.push(`- 底部字幕条：单行优先、自动换行，最多 ${MAX_CAPTION_LINES} 行；单行容量 ${a16?.caption?.lineCapacity ?? 30} 个全角字宽（英文/数字约按 0.6 个全角字宽计）；每个配音单元建议不超过 ${a16?.caption?.softChars ?? 28} 字。`);
  lines.push(`- 最短场景时长 ${a16?.minSceneSeconds ?? 3.6} 秒；实际时长由配音的真实音频长度决定，不需要也不要在脚本里写时长。`);
  lines.push('');
  lines.push('## 台词与字幕规则');
  lines.push('');
  lines.push(`- \`narration\` 按 \`。！？；…\` 等句末标点自动切句；一句超过 ${a16?.caption?.softChars ?? 28} 字时，会再按逗号/顿号/冒号切小句并打包，每一段单独配音、单独显示一条字幕。`);
  lines.push('- 字幕会自动去掉末尾的逗号、句号、分号等停顿标点；问号、叹号保留。');
  lines.push('- 建议每场 1~3 句、约 20~70 字，念完约 8~12 秒；超过 400 字会提示拆场。');
  lines.push('- 英文、数字直接写（如 "MCP"、"GUI"、"API + CLI"），配音会照读。');
  lines.push('- 不要在台词里写舞台说明（如「（停顿两秒）」「镜头拉近」），它们会被原样念出来。');
  lines.push('');
  lines.push('## 怎么写好一场（内容规划建议）');
  lines.push('');
  lines.push('- **先内容、后版式**：先把讲解拆成 3~8 段（每段一个意思），再给每段挑版式；版式可以重复，也可以缺省，**不要为了「四类齐全」硬凑一页一种**。');
  lines.push('- **抛主题 / 转场 / 收束观点**：`section_title`，一句话点题；开场和结尾都用它很正常。');
  lines.push('- **确实在对比两者**：`compare_cards`，两张卡的标题风格尽量对称（短词对短词），`caption_desc` 各一句、长度相近。没有对比关系就别用。');
  lines.push('- **打比方、讲界面或流程**：`metaphor_ui`，一边用生活化场景，另一边对应软件窗口；`footer_tags` 用来点出两者差别。同一个视频里可以多次用。');
  lines.push('- **确实有 2~4 条要点要收束**：`summary`，标题一句话 + 2~4 条要点（建议 3 条，每条一个短句）+ 一句 `closing` 金句；没有要点清单就省略。');
  lines.push('- **换主题**：同一份脚本只需改 `theme`（或命令行 `--theme`）即可切换像素 / 暗色科技发布 / 白板讲解 / ASCII 终端等主题包，文案不用改。');
  lines.push('- 3~8 个场景讲清一个小知识点，成片约 30~90 秒，最适合 B 站知识区节奏。');
  lines.push('- 配色建议：第 1 张卡 `mint`、第 2 张卡 `amber`；需要更醒目时用 `orange`；补充说明用 `sky`。');
  lines.push('');
  if (exampleJson) {
    lines.push(`## 完整示例（合法且可直接渲染，源文件 ${exampleRel}）`);
    lines.push('');
    lines.push('> 这份示例的版式是内容驱动的：`section_title` 和 `metaphor_ui` 各用了两次，没有出现 `summary`——版式按需取用即可。');
    lines.push('');
    lines.push('```json');
    lines.push(exampleJson);
    lines.push('```');
    lines.push('');
  }
  return lines.join('\n');
};

/** 生成完整规范（人或 AI 阅读） */
const buildSpecText = (ctx, {promptMode = false} = {}) => {
  const rules = buildRulesList(ctx);
  const body = buildBody(ctx);
  const out = [];
  if (promptMode) {
    out.push('# 讲解视频脚本生成提示词（把本提示词整段导入给 AI）');
    out.push('');
    out.push('你是一名「知识讲解视频」的脚本编剧兼结构化数据生成器。你的唯一任务是：把用户的需求写成一份**完全符合下方规范**的脚本 JSON。');
    out.push('');
    out.push('## 你的工作流程');
    out.push('');
    out.push('1. 读需求，先按内容规划 3~8 个场景：**先想清楚每段要表达什么，再挑版式**（版式工具箱：`section_title` / `compare_cards` / `metaphor_ui` / `summary`）。版式按需取用——同一种可以重复，也可以整段视频都不用某一种，**不要为了凑齐四类硬拆一页一种**：有对比才用对比卡，有要点清单才用总结页，抛主题/转场/收束观点用标题页就够。');
    out.push('2. 只写文案（标题、短句、台词、素材名、颜色名），不要写坐标、像素值、颜色代码、动画、时长或字幕时间戳——这些由模板自动完成。');
    out.push('3. 把脚本写成合法 JSON 文件：用户指定了路径就写到那里，没指定默认写 `examples/generated.json`。');
    out.push('4. 如果你能运行命令：写完立刻运行 `node scripts/script-cli.mjs validate <文件>` 自检；有错误就按提示逐条修正并重跑，直到看到「✓ 规范校验通过」再结束。用户要成片时，再运行 `node scripts/render.mjs --script <文件> --out out/<名字>.mp4`。');
    out.push('5. 如果当前环境不能运行命令：直接输出**一个** ```json 代码块（不要附加解释文字），并逐条对照下面的硬规则自检。');
    out.push('');
    out.push('## 硬规则（违反任意一条都会被校验判错）');
    out.push('');
    rules.forEach((r, i) => out.push(`${i + 1}. ${r}`));
    out.push('');
    out.push('---');
    out.push('');
    out.push(body);
    out.push('');
    out.push('---');
    out.push('');
    out.push('## 自检清单（输出前逐条确认）');
    out.push('');
    out.push('- [ ] 顶层只有 `aspect` / `theme` / `voice` / `rate` / `scenes`，没有多余字段，字段名没有拼错。');
    out.push('- [ ] 版式是按每段内容挑的：可以重复、可以缺省，没有为了「四类齐全」硬加对比卡或总结页。');
    out.push('- [ ] 每个场景都有唯一的 `id`、合法的 `type`、非空 `narration`；可选的 `nav_title` 不超过上限。');
    out.push('- [ ] 每个文字槽位都没有超过上限（数一下中文字符和英文字符，各算 1 个）。');
    out.push('- [ ] `compare_cards` 恰好 2 张卡片；每张卡片的 `icon` 都来自素材清单。');
    out.push('- [ ] `metaphor_ui` 的 `options` ≤4 个且每个 ≤6 字，`footer_tags` ≤2 个且每个 ≤12 字。');
    out.push(`- [ ] \`summary\` 的 \`points\` 有 ${ctx.limits.summary.points_min}~${ctx.limits.summary.points_max} 条、每条 ≤${ctx.limits.summary.point} 字，\`closing\` ≤${ctx.limits.summary.closing} 字。`);
    out.push('- [ ] 所有素材名都在「可用素材」清单里，`tint` 都在允许列表里。');
    out.push('- [ ] JSON 语法合法：双引号、无注释、无尾逗号。');
    out.push('');
    out.push('现在，等用户描述需求，然后按上述规范产出脚本。');
  } else {
    out.push(`# 讲解视频脚本规范 · v${VERSION}`);
    out.push('');
    out.push('一句话：脚本是一份 JSON 文案，只写**每一场用什么版式 + 填什么字 + 念什么台词**；排版、动画、配音、字幕同步全部由模板自动完成。');
    out.push('');
    out.push('## 推荐流程');
    out.push('');
    out.push('1. 生成骨架：`node scripts/script-cli.mjs new examples/my-video.json`（或复制 `examples/example.json` 改名）。');
    out.push('2. 按本规范修改文案。');
    out.push('3. 校验：`node scripts/script-cli.mjs validate examples/my-video.json` —— 看到「✓ 规范校验通过」再继续。');
    out.push('4. 出片：`node scripts/render.mjs --script examples/my-video.json --out out/my-video.mp4`。');
    out.push('');
    out.push('> 让 AI 帮你写？运行 `node scripts/script-cli.mjs spec --prompt`，把输出整段粘贴给 AI，然后直接描述你的需求即可。');
    out.push('');
    out.push('## 硬规则');
    out.push('');
    rules.forEach((r, i) => out.push(`${i + 1}. ${r}`));
    out.push('');
    out.push('---');
    out.push('');
    out.push(body);
    out.push('');
    out.push('## 校验器会检查什么');
    out.push('');
    out.push('- **错误（必须改，退出码 1）**：JSON 语法、未知字段、缺少必填字段、类型不对、`aspect` 用了不可用/预留画幅、未知主题、`id` 非法或重复、`type` 非法、文字槽位超过上限、卡片不是 2 张、`options` 超过 4 个、`footer_tags` 超过 2 个、素材名不存在、`tint` 不受支持、语速格式错误、空台词等。');
    out.push('- **提示（不拦通过）**：台词超过 400 字、台词里有换行、字幕偏宽需要换行、空的可选槽位等。');
    out.push('- `--lenient` 可把「渲染端本来就会自动兜底」的项（文字超长、多余卡片/选项/标签、不支持的颜色、缺失素材）降级为提示，方便检查旧脚本；**新写脚本请直接用默认严格模式**。');
    out.push('- `--json` 输出机器可读结果（`ok` / `errors` / `warnings` / `scenes` / `stats`），方便 AI 或脚本自动循环修正。');
    out.push('');
  }
  return out.join('\n');
};

/** 机器可读规范摘要 */
const buildSpecData = (ctx) => {
  const {themes, aspects, limits, assets} = ctx;
  const {availableAspects, reservedAspects} = getEnabledInfo(ctx);
  const a16 = aspects[availableAspects[0] ?? '16:9'] ?? {};
  return {
    name: 'pixel-explain script spec',
    version: VERSION,
    defaults: {...DEFAULTS},
    aspects: {available: availableAspects, reserved: reservedAspects},
    caption: {
      softChars: a16.caption?.softChars ?? 28,
      lineCapacity: a16.caption?.lineCapacity ?? 30,
      maxLines: MAX_CAPTION_LINES,
      minSceneSeconds: a16.minSceneSeconds ?? 3.6,
      maxNarrationChars: MAX_NARRATION,
    },
    sceneTypes: SCENE_TYPES,
    sceneRegistry: SCENE_REGISTRY.map((t) => ({type: t.type, label: t.label ?? t.type, short: t.short ?? t.label ?? t.type, glyph: t.glyph ?? '◇', desc: t.desc ?? '', navHint: t.navHint ?? ''})),
    themePacks: (ctx.themePacks?.packs ?? []).map((p) => ({id: p.id, label: p.label, status: p.status, themes: p.themes, defaultTheme: p.defaultTheme})),
    themes: Object.fromEntries(
      Object.entries(themes).map(([name, t]) => [
        name,
        {label: t.label, tints: Object.keys(t.tints), defaultMascot: t.mascot?.default, avatar: t.mascot?.avatar},
      ]),
    ),
    assets: Object.fromEntries(
      Object.entries(assets).map(([id, a]) => [
        id,
        {w: a.w, h: a.h, tags: a.tags ?? [], note: a.note ?? '', blink: Boolean(a.blink), placeholder: id.startsWith('_')},
      ]),
    ),
    limits,
    commands: {
      validate: `node ${CLI_REL} validate <脚本.json> [--json] [--lenient]`,
      render: 'node scripts/render.mjs --script <脚本.json> --out out/<名字>.mp4',
      new: `node ${CLI_REL} new <脚本.json>`,
      prompt: `node ${CLI_REL} spec --prompt`,
    },
  };
};

/* ------------------------------------------------------------------ 输出辅助 */
const printReportHuman = (report, {file, lenient}) => {
  const {ok, errors, warnings, scenes, stats, meta} = report;
  const lines = [];
  if (ok) {
    lines.push(`${green('✓')} ${bold('规范校验通过')}  ${cyan(file)}`);
  } else {
    lines.push(`${red('✗')} ${bold(`发现 ${errors.length} 处不符合规范`)}  ${cyan(file)}${warnings.length ? dim(`（另有 ${warnings.length} 条提示）`) : ''}`);
  }
  const summaryMeta = ok ? ` · theme=${meta.theme} · aspect=${meta.aspect}` : '';
  lines.push(dim(`  ${stats.scenes} 个场景 · ${stats.captionUnits} 句字幕 · 台词 ${stats.narrationChars} 字 · 文案槽位 ${stats.slots ?? 0} 个${summaryMeta}`));
  if (scenes.length) {
    lines.push('');
    scenes.forEach((s, i) => {
      const idx = pad2(i + 1);
      const idCol = String(s.id).padEnd(6, ' ');
      const typeCol = String(s.type).padEnd(14, ' ');
      lines.push(`  ${dim(idx)} ${cyan(idCol)} ${typeCol} ${String(s.captionCount)} 句字幕   ${dim('「' + s.title + '」')}`);
    });
  }
  if (errors.length) {
    lines.push('');
    lines.push(red('错误（请逐条修正后重新校验）：'));
    errors.forEach((e, i) => {
      lines.push(`  ${i + 1}. ${red(e.path)}：${e.message}`);
      if (e.hint) lines.push(`     ${dim('→ ' + e.hint)}`);
    });
  }
  if (warnings.length) {
    lines.push('');
    lines.push(yellow(ok ? '提示（不影响通过）：' : '提示：'));
    warnings.forEach((w) => {
      lines.push(`  - ${yellow(w.path)}：${w.message}`);
      if (w.hint) lines.push(`    ${dim('→ ' + w.hint)}`);
    });
  }
  if (lenient && warnings.some((w) => /上限|恰好|最多|不存在|不受支持/.test(w.message))) {
    lines.push('');
    lines.push(dim('（当前是 --lenient 宽松模式：以上渲染端会自动兜底的项只作提示；新脚本建议去掉 --lenient 严格校验。）'));
  }
  lines.push('');
  if (ok) {
    if (file === '-' || file === '<stdin>') {
      lines.push(dim('下一步：把脚本保存成文件（如 examples/my-video.json），再运行：'));
      lines.push(dim('  node scripts/render.mjs --script examples/my-video.json --out out/my-video.mp4'));
    } else {
      lines.push(dim(`下一步：node scripts/render.mjs --script "${file}" --out out/my-video.mp4`));
    }
  } else {
    lines.push(dim(`修复后重新运行：node ${CLI_REL} validate "${file === '-' || file === '<stdin>' ? 'examples/my-video.json' : file}"`));
  }
  process.stdout.write(lines.join('\n') + '\n');
};

/* ------------------------------------------------------------------ 命令实现 */
const STARTER = {
  aspect: '16:9',
  theme: 'pixel_grid_orange',
  voice: 'zh-CN-YunxiNeural',
  rate: '+0%',
  scenes: [
    {
      id: 's1',
      type: 'section_title',
      section: '01 / SECTION',
      title: '在这里写主标题',
      subtitle: '在这里写副标题',
      mascot: 'cat_laptop',
      narration: '在这里写这一场要念的台词，一到三句自然的口语就好。',
    },
  ],
};

const cmdNew = (args, ctx) => {
  let file = null;
  let force = false;
  for (const a of args) {
    if (a === '--force') force = true;
    else if (a === '--help' || a === '-h') {
      console.log('用法: node scripts/script-cli.mjs new <文件路径> [--force]');
      return 0;
    } else if (a.startsWith('--')) {
      console.error(red(`✗ 未知参数 ${a}`));
      return 2;
    } else if (!file) {
      file = a;
    } else {
      console.error(red(`✗ 多余的位置参数：${a}`));
      return 2;
    }
  }
  if (!file) {
    console.error(red('✗ 缺少输出文件路径，例如：node scripts/script-cli.mjs new examples/my-video.json'));
    return 2;
  }
  const target = path.resolve(process.cwd(), file);
  if (fs.existsSync(target) && !force) {
    console.error(red(`✗ 文件已存在：${target}`));
    console.error(dim('  想覆盖它请加 --force（或换一个新文件名）'));
    return 1;
  }
  fs.mkdirSync(path.dirname(target), {recursive: true});
  fs.writeFileSync(target, JSON.stringify(STARTER, null, 2) + '\n', 'utf-8');
  const report = validateScript(STARTER, ctx);
  const relName = path.relative(process.cwd(), target) || target;
  console.log(`${green('✓')} 已生成脚本骨架  ${cyan(relName)}`);
  console.log(dim(`  骨架自检：${report.ok ? '规范校验通过' : '存在 %d 个问题'}`.replace('%d', String(report.errors.length))));
  console.log('');
  console.log('下一步：');
  console.log(`  1. 用编辑器打开它，按「使用指南.md」或 spec 规范把文案换成你的内容`);
  console.log(`  2. 校验：node ${CLI_REL} validate "${relName}"`);
  console.log(`  3. 出片：node scripts/render.mjs --script "${relName}" --out out/my-video.mp4`);
  return 0;
};

const cmdSpec = (args, ctx) => {
  let promptMode = false;
  let jsonMode = false;
  for (const a of args) {
    if (a === '--prompt') promptMode = true;
    else if (a === '--json') jsonMode = true;
    else if (a === '--help' || a === '-h') {
      console.log('用法: node scripts/script-cli.mjs spec [--prompt | --json]');
      console.log('  （默认）  打印完整脚本规范');
      console.log('  --prompt  输出可直接粘贴/导入给 AI 的脚本生成提示词');
      console.log('  --json    输出机器可读的规范摘要（主题/素材/上限等）');
      return 0;
    } else {
      console.error(red(`✗ 未知参数 ${a}（可用：--prompt / --json）`));
      return 2;
    }
  }
  if (jsonMode) {
    console.log(JSON.stringify(buildSpecData(ctx), null, 2));
  } else {
    console.log(buildSpecText(ctx, {promptMode}));
  }
  return 0;
};

const cmdValidate = (args, ctx) => {
  let source = null;
  let jsonMode = false;
  let lenient = false;
  for (const a of args) {
    if (a === '--json') jsonMode = true;
    else if (a === '--lenient') lenient = true;
    else if (a === '--help' || a === '-h') {
      console.log('用法: node scripts/script-cli.mjs validate <脚本.json|-> [--json] [--lenient]');
      console.log('  --json      输出机器可读的 JSON 校验结果');
      console.log('  --lenient   把超长文本/多余卡片或选项/非法 tint/缺失素材降级为提示');
      return 0;
    } else if (a.startsWith('--')) {
      console.error(red(`✗ 未知参数 ${a}（可用：--json / --lenient）`));
      return 2;
    } else if (source === null) {
      source = a;
    } else {
      console.error(red(`✗ 多余的位置参数：${a}（一次只校验一个文件）`));
      return 2;
    }
  }
  if (!source) {
    console.error(red('✗ 缺少要校验的脚本路径，例如：node scripts/script-cli.mjs validate examples/example.json（用 - 从标准输入读）'));
    return 2;
  }

  let label = source;
  let text;
  if (source === '-') {
    label = '<stdin>';
    text = fs.readFileSync(0, 'utf-8');
  } else {
    const target = path.resolve(process.cwd(), source);
    label = path.relative(process.cwd(), target) || target;
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
      const msg = `找不到脚本文件：${target}`;
      if (jsonMode) {
        console.log(JSON.stringify({ok: false, file: label, errors: [{path: '$', message: msg, hint: '检查路径是否正确'}], warnings: [], scenes: [], stats: {scenes: 0, captionUnits: 0, narrationChars: 0}}, null, 2));
      } else {
        console.error(red(`✗ ${msg}`));
      }
      return 1;
    }
    text = fs.readFileSync(target, 'utf-8');
  }

  let raw;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (e) {
    const msg = String(e?.message ?? e).replace(/\s+/g, ' ').trim();
    const report = {
      ok: false,
      errors: [
        {
          path: '$',
          message: `JSON 语法错误：${msg}`,
          hint: '检查是否多了逗号、少了引号、用了中文引号“”或 { } [ ] 没有配对；可以复制到任意 JSON 校验器里定位',
        },
      ],
      warnings: [],
      scenes: [],
      stats: {scenes: 0, captionUnits: 0, narrationChars: 0},
    };
    if (jsonMode) {
      console.log(JSON.stringify({file: label, ...report}, null, 2));
    } else {
      process.stdout.write(`${red('✗')} ${bold('JSON 解析失败')}  ${cyan(label)}\n`);
      errorsHuman(report.errors);
    }
    return 1;
  }

  const report = validateScript(raw, ctx, {lenient});
  if (jsonMode) {
    console.log(JSON.stringify({file: label, ...report}, null, 2));
  } else {
    printReportHuman(report, {file: label, lenient});
  }
  return report.ok ? 0 : 1;
};

const errorsHuman = (errors) => {
  errors.forEach((e, i) => {
    console.log(`  ${i + 1}. ${red(e.path)}：${e.message}`);
    if (e.hint) console.log(`     ${dim('→ ' + e.hint)}`);
  });
};

const cmdList = (args, ctx) => {
  let what = 'all';
  for (const a of args) {
    if (a === 'assets' || a === 'themes') what = a;
    else if (a === '--help' || a === '-h') {
      console.log('用法: node scripts/script-cli.mjs list [assets|themes]');
      return 0;
    } else {
      console.error(red(`✗ 未知参数 ${a}（用法：list [assets|themes]）`));
      return 2;
    }
  }
  if (what === 'assets' || what === 'all') {
    console.log(bold('可用素材（assets/manifest.json）'));
    for (const [id, a] of Object.entries(ctx.assets)) {
      if (id.startsWith('_')) continue;
      const tags = Array.isArray(a.tags) && a.tags.length ? a.tags.join('/') : '—';
      console.log(`  - ${cyan(id.padEnd(16, ' '))} ${String(a.w + '×' + a.h).padEnd(6, ' ')} [${tags}] ${a.note ?? ''}${a.blink ? '（含眨眼）' : ''}`);
    }
    console.log(dim('  （"_placeholder" 为缺素材时的内部占位图，不要主动引用）'));
    if (what === 'all') console.log('');
  }
  if (what === 'themes' || what === 'all') {
    console.log(bold('可用主题（config/themes.json，已实现）'));
    for (const [name, t] of Object.entries(ctx.themes)) {
      console.log(`  - ${cyan(name.padEnd(20, ' '))} ${t.label} · 色块：${Object.keys(t.tints).join(' / ')} · 默认吉祥物：${t.mascot?.default}`);
    }
    const plannedPacks = (ctx.themePacks?.packs ?? []).filter((p) => p.status === 'planned');
    if (plannedPacks.length) {
      console.log(dim('二期预留接口（未实现，暂不可用）：'));
      for (const p of plannedPacks) {
        console.log(dim(`  - ${p.id.padEnd(20, ' ')} ${p.label} · ${p.tagline ?? ''}`));
      }
    }
  }
  return 0;
};

/* ------------------------------------------------------------------ 帮助与入口 */
const printHelp = () => {
  console.log(`pixel-script · 像素风讲解视频脚本规范 CLI v${VERSION}

用法：node ${CLI_REL} <命令> [参数]

命令：
  spec                    打印脚本规范（给人和 AI 读的完整格式说明）
      --prompt            输出可直接「导入」给 AI 的脚本生成提示词（规范 + 工作流 + 输出要求）
      --json              以 JSON 输出机器可读的规范数据（主题/素材/上限/默认值）
  new <文件>              生成一份规范的脚本骨架（自检通过）
      --force             文件已存在时覆盖
  validate <文件|->       严格校验脚本是否符合规范：通过退出码 0，失败 1，"-" 表示从标准输入读
      --json              输出机器可读的校验结果（ok / errors / warnings / scenes / stats）
      --lenient           把渲染端会自动兜底的项（超长/多余/非法 tint/缺素材）降级为提示
  list [assets|themes]    列出可用素材或主题

常用示例：
  node ${CLI_REL} new examples/my-video.json
  node ${CLI_REL} validate examples/example.json
  node ${CLI_REL} validate examples/my-video.json --json
  node ${CLI_REL} spec
  node ${CLI_REL} spec --prompt

让 AI 写规范脚本（先导入 CLI，再描述需求）：
  1) 让 AI 运行：node ${CLI_REL} spec --prompt      ← 导入规范
  2) 直接向 AI 描述你的视频需求，AI 会写脚本文件并自检
  3) AI 自检：node ${CLI_REL} validate <脚本文件>   ← 直到「✓ 规范校验通过」
  4) 出片：node scripts/render.mjs --script <脚本文件> --out out/<名字>.mp4

环境变量：NO_COLOR=1 关闭彩色输出；DEBUG=1 报错时打印堆栈。`);
};

const main = () => {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const rest = argv.slice(1);

  if (cmd === '--version' || cmd === '-v' || cmd === 'version') {
    console.log(`pixel-script ${VERSION}`);
    return 0;
  }
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
    printHelp();
    return cmd ? 0 : 2;
  }
  if (!['spec', 'new', 'validate', 'list'].includes(cmd)) {
    console.error(red(`✗ 未知命令 "${cmd}"`));
    console.error(dim(`  运行 node ${CLI_REL} --help 查看可用命令`));
    return 2;
  }
  const ctx = loadContext();
  if (cmd === 'spec') return cmdSpec(rest, ctx);
  if (cmd === 'new') return cmdNew(rest, ctx);
  if (cmd === 'validate') return cmdValidate(rest, ctx);
  if (cmd === 'list') return cmdList(rest, ctx);
  return 2;
};

try {
  process.exit(main());
} catch (e) {
  console.error(red(`✗ ${e?.message || e}`));
  if (process.env.DEBUG) console.error(e?.stack || '');
  process.exit(1);
}
