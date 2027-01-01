/**
 * 网页工作台（scripts/web.mjs）专用的脚本规范化 / 预览时间轴工具。
 * 逻辑与 scripts/render.mjs 的 normalizeScenes / splitCaptionUnits / buildAssetResolver 保持同源，
 * 但独立实现（不改动渲染管线），用于「不调 TTS 也能出静帧预览」。
 */
import fs from 'node:fs';
import path from 'node:path';

export const chars = (s) => Array.from(String(s ?? ''));

export const normalizeText = (s) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();

export const stripDisplay = (s) => {
  const stripped = s.replace(/[\s，,、；;。.：:]+$/u, '').trim();
  return stripped || s.trim();
};

export const splitCaptionUnits = (narration, softChars) => {
  const clean = String(narration ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  const sentences = clean.match(/[^。！？!?；;…]+[。！？!?；;…]*/gu) ?? [clean];
  const units = [];
  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (chars(sentence).length <= softChars) {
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

const clampText = (value, max, where, warnings, fallback = '') => {
  let s = normalizeText(value);
  if (!s) s = fallback;
  const arr = chars(s);
  if (arr.length > max) {
    const cut = arr.slice(0, max - 1).join('') + '…';
    warnings.push(`${where} 超过 ${max} 字上限，渲染时会被截断为「${cut}」`);
    return cut;
  }
  return s;
};

/**
 * 规范化脚本（与 render.mjs 的 normalizeScenes 同规则）。
 * @returns {{themeName:string, aspectKey:string, scenes:Array<{id:string,data:object,narration:string}>, warnings:string[]}}
 */
export const normalizeScript = (raw, {themes, limits, aspects}) => {
  const warnings = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('脚本最外层必须是 JSON 对象 { ... }');
  }
  let themeName = raw.theme && themes[raw.theme] ? raw.theme : 'pixel_grid_orange';
  if (raw.theme && !themes[raw.theme]) warnings.push(`未知主题 "${raw.theme}"，预览回退到 pixel_grid_orange`);
  const aspectKey = raw.aspect || '16:9';
  const aspect = aspects[aspectKey];
  if (!aspect) throw new Error(`未知画幅 "${aspectKey}"`);
  if (!aspect.enabled) throw new Error(`画幅 "${aspectKey}" 尚未开放（config/aspects.json 中 enabled=false）`);
  if (!Array.isArray(raw.scenes) || raw.scenes.length === 0) throw new Error('脚本缺少非空 scenes 数组');
  const seen = new Set();
  const scenes = raw.scenes.map((r, idx) => {
    if (!r || typeof r !== 'object') throw new Error(`第 ${idx + 1} 个场景不是对象`);
    const id = String(r.id ?? `s${idx + 1}`).trim() || `s${idx + 1}`;
    if (seen.has(id)) throw new Error(`场景 id 重复：${id}`);
    seen.add(id);
    const narration = String(r.narration ?? '').trim();
    if (!narration) throw new Error(`场景 ${id} 缺少 narration（每一场都需要配音台词）`);
    const section = clampText(r.section, limits.section, `${id}.section`, warnings, `${String(idx + 1).padStart(2, '0')} / SCENE`);
    const type = r.type;
    if (type === 'section_title') {
      const L = limits.section_title;
      return {
        id,
        narration,
        data: {
          id,
          type,
          section,
          title: clampText(r.title, L.title, `${id}.title`, warnings, '未命名标题'),
          subtitle: clampText(r.subtitle, L.subtitle, `${id}.subtitle`, warnings, ''),
          mascot: clampText(r.mascot || themes[themeName].mascot.default, L.mascot, `${id}.mascot`, warnings),
        },
      };
    }
    if (type === 'compare_cards') {
      const L = limits.compare_cards;
      const rawCards = Array.isArray(r.cards) ? r.cards : [];
      if (rawCards.length < 2) throw new Error(`场景 ${id} 的 compare_cards 需要恰好 2 张卡片`);
      if (rawCards.length > 2) warnings.push(`场景 ${id} 只取前 2 张卡片`);
      const cards = rawCards.slice(0, 2).map((rc, ci) => {
        const cw = `${id}.cards[${ci}]`;
        const fallbackTint = ci === 0 ? 'mint' : 'amber';
        let tint = String(rc?.tint ?? fallbackTint);
        if (!themes[themeName].tints[tint]) tint = fallbackTint;
        const title = clampText(rc?.title, L.title, `${cw}.title`, warnings, '未命名');
        return {
          title,
          sub: clampText(rc?.sub, L.sub, `${cw}.sub`, warnings, ''),
          icon: clampText(rc?.icon || 'placeholder', L.icon, `${cw}.icon`, warnings),
          illustration: rc?.illustration ? clampText(rc.illustration, L.illustration, `${cw}.illustration`, warnings) : '',
          tint,
          caption_title: clampText(rc?.caption_title, L.caption_title, `${cw}.caption_title`, warnings, title),
          caption_desc: clampText(rc?.caption_desc, L.caption_desc, `${cw}.caption_desc`, warnings, ''),
        };
      });
      return {id, narration, data: {id, type, section, cards}};
    }
    if (type === 'metaphor_ui') {
      const L = limits.metaphor_ui;
      const rl = r.left ?? {};
      const rr = r.right ?? {};
      let options = Array.isArray(rr.options) ? rr.options.map((o) => String(o ?? '').trim()).filter(Boolean) : [];
      if (options.length > L.options_max) options = options.slice(0, L.options_max);
      options = options.map((o, oi) => clampText(o, L.option, `${id}.right.options[${oi}]`, warnings));
      let tags = Array.isArray(rr.footer_tags) ? rr.footer_tags.map((t) => String(t ?? '').trim()).filter(Boolean) : [];
      if (tags.length > L.footer_tags_max) tags = tags.slice(0, L.footer_tags_max);
      tags = tags.map((t, ti) => clampText(t, L.footer_tag, `${id}.right.footer_tags[${ti}]`, warnings));
      return {
        id,
        narration,
        data: {
          id,
          type,
          section,
          left: {
            label: clampText(rl.label, L.left_label, `${id}.left.label`, warnings, '比喻示意'),
            scene_asset: clampText(rl.scene_asset || 'ramen_shop_cat', L.scene_asset, `${id}.left.scene_asset`, warnings),
          },
          right: {
            header_left: clampText(rr.header_left, L.header_left, `${id}.right.header_left`, warnings, 'GUI'),
            header_right: clampText(rr.header_right, L.header_right, `${id}.right.header_right`, warnings, '界面'),
            item_asset: clampText(rr.item_asset || 'ramen_bowl', L.item_asset, `${id}.right.item_asset`, warnings),
            item_title: clampText(rr.item_title, L.item_title, `${id}.right.item_title`, warnings, '示例项目'),
            options,
            cta: clampText(rr.cta, L.cta, `${id}.right.cta`, warnings, '确认'),
            footer_tags: tags,
          },
        },
      };
    }
    if (type === 'summary') {
      const L = limits.summary;
      let rawPoints = Array.isArray(r.points) ? r.points.map((p) => String(p ?? '').trim()).filter(Boolean) : [];
      if (rawPoints.length < L.points_min) throw new Error(`场景 ${id} 的 summary 至少需要 ${L.points_min} 个要点（当前 ${rawPoints.length} 个）`);
      if (rawPoints.length > L.points_max) rawPoints = rawPoints.slice(0, L.points_max);
      const points = rawPoints.map((p, pi) => clampText(p, L.point, `${id}.points[${pi}]`, warnings));
      return {
        id,
        narration,
        data: {
          id,
          type,
          section,
          title: clampText(r.title, L.title, `${id}.title`, warnings, '本集要点'),
          points,
          closing: clampText(r.closing, L.closing, `${id}.closing`, warnings, ''),
          mascot: clampText(r.mascot || themes[themeName].mascot.default, L.mascot, `${id}.mascot`, warnings),
        },
      };
    }
    throw new Error(`场景 ${id} 的 type "${type}" 不受支持（可选：section_title / compare_cards / metaphor_ui / summary）`);
  });
  return {themeName, aspectKey, scenes, warnings};
};

export const collectRefs = (scene, theme) => {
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

/** 从 assets/manifest.json 构造素材解析器（缺素材回退占位图） */
export const buildAssetResolver = (manifest, rootDir) => {
  const pe = manifest.assets._placeholder;
  const placeholder = {src: `assets/${pe.file}`, w: pe.w, h: pe.h, blink: undefined};
  const resolve = (id) => {
    const e = manifest.assets[id];
    if (id && e && fs.existsSync(path.join(rootDir, 'assets', e.file))) {
      return {src: `assets/${e.file}`, w: e.w, h: e.h, ...(e.blink ? {blink: `assets/${e.blink}`} : {})};
    }
    return {...placeholder};
  };
  return {placeholder, resolve};
};

/**
 * 伪时间轴（不调 TTS）：按字数估算每句配音时长，用于静帧预览的字幕与动画取帧。
 * 为了让预览帧总能落在某句字幕内，最后一句会延伸到场景尾部（仅预览用，成片仍由真实音频时间戳驱动）。
 */
export const buildPseudoTimeline = (narration, {fps, softChars, minSeconds = 3.6}) => {
  const units = splitCaptionUnits(narration, softChars);
  const lead = 0.25;
  const gap = 0.16;
  if (units.length === 0) {
    const frames = Math.ceil(minSeconds * fps);
    return {sentences: [{text: stripDisplay(narration), start: 0, end: frames / fps}], frames};
  }
  const durations = units.map((u) => Math.max(0.7, 0.16 * chars(u.tts).length + 0.28));
  const body = durations.reduce((a, b) => a + b, 0) + gap * (units.length - 1);
  let total = lead + body + 0.55;
  if (total < minSeconds) total = minSeconds;
  const frames = Math.ceil(total * fps);
  const totalSec = frames / fps;
  const sentences = [];
  let t = lead;
  units.forEach((u, i) => {
    const start = t;
    let end = t + durations[i];
    if (i === units.length - 1) {
      end = Math.max(end, totalSec - 0.1);
    }
    sentences.push({text: u.display, start: Math.min(start, totalSec - 0.05), end: Math.min(Math.max(end, start + 0.2), totalSec)});
    t += durations[i] + gap;
  });
  return {sentences, frames};
};

/** 预览取帧：取 78% 处（动效基本落定，且落在最后一句字幕内） */
export const pickPreviewFrame = (frames) => Math.max(0, Math.min(frames - 1, Math.round(frames * 0.78)));
