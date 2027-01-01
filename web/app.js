/* PIXEL NOTES STUDIO · 网页工作台前端（无框架，原生 JS）
 * v2.1：场景页签完全由当前脚本 scenes 动态生成（内容标题 + 注册表版式元数据，不硬编码版式）；
 *       支持 16:9 横屏 / 9:16 竖屏切换（以 /api/meta 的 enabled 为准）。
 */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const state = {
    meta: null,
    scriptText: '',
    script: null,
    validation: null,
    theme: 'pixel_grid_orange',
    pack: 'pixel',
    aspect: '16:9',
    typeMap: new Map(),
    sceneId: null,
    scenes: [],
    previewUrl: null,
    previewSeq: 0,
    previewBusy: false,
    exampleFile: 'quickstart.json',
    jobId: null,
    jobTimer: null,
    jobRunning: false,
    cancelling: false,
    pendingScene: null,
    pendingExample: null,
  };

  const PHASE_LABEL = {
    queued: '排队中',
    starting: '启动渲染进程',
    normalize: '解析脚本',
    assets: '解析素材',
    tts: '合成配音（TTS）',
    rendering: '渲染画面片段',
    muxing: '拼接与封装',
    verify: '校验成片',
    done: '导出完成',
    error: '导出失败',
    cancelled: '已取消',
  };

  /* ------------------------------------------------------------------ 通用 */
  const api = async (url, opts = {}) => {
    const res = await fetch(url, {
      headers: {'Content-Type': 'application/json', ...(opts.headers || {})},
      ...opts,
    });
    if (!res.ok) {
      let msg = `请求失败（${res.status}）`;
      try {
        const j = await res.json();
        msg = j.error || msg;
      } catch {
        /* ignore */
      }
      throw new Error(msg);
    }
    return res;
  };

  let toastTimer = null;
  const toast = (msg, ms = 2600) => {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
  };

  const debounce = (fn, ms) => {
    let t = null;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  };

  const fmtMB = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);

  /* ------------------------------------------------------------------ 版式元数据（全部来自后台注册表 /api/meta） */
  const genericSceneMeta = (type) => {
    const name = String(type ?? '?') || '?';
    return {type: name, label: name, short: name, glyph: '◇', desc: '未注册的版式：按类型名兜底显示', known: false};
  };
  const typeMeta = (type) => state.typeMap.get(type) || genericSceneMeta(type);
  const sceneMeta = (scene) => scene?.typeMeta || typeMeta(scene?.type);

  /* ------------------------------------------------------------------ 画幅 */
  const aspectDef = (key = state.aspect) => state.meta?.aspects?.find((a) => a.key === key) || null;
  const aspectLabel = (key = state.aspect) => {
    const a = aspectDef(key);
    return a?.label || (key === '9:16' ? '竖屏' : key === '16:9' ? '横屏' : '画幅');
  };

  const renderAspectSwitch = () => {
    const wrap = $('#aspectSwitch');
    const defs = state.meta.aspects || [];
    wrap.innerHTML = defs
      .map((a) => {
        const active = a.key === state.aspect;
        const sub = a.enabled ? `${a.label} · 已开放` : `${a.label} · 预留`;
        const title = a.enabled
          ? `${a.label} ${a.width}×${a.height} @ ${a.fps}fps`
          : `画幅 ${a.key}（${a.width}×${a.height}）尚未开放（config/aspects.json enabled=false）`;
        return `<button class="aspect-btn ${a.enabled ? '' : 'disabled'} ${active ? 'active' : ''}" data-aspect="${escapeHtml(a.key)}" role="tab" aria-selected="${active}" ${a.enabled ? '' : 'disabled'} title="${escapeHtml(title)}">
          <b>${escapeHtml(a.key)}</b><span>${escapeHtml(sub)}</span>
        </button>`;
      })
      .join('');
    $$('.aspect-btn', wrap).forEach((btn) => btn.addEventListener('click', () => setAspect(btn.dataset.aspect)));
  };

  const applyAspectUi = () => {
    $$('#aspectSwitch .aspect-btn').forEach((btn) => {
      const active = btn.dataset.aspect === state.aspect;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    const a = aspectDef();
    $('#aspectPill').textContent = a ? `${a.width}×${a.height} · ${a.fps}fps · ${a.key}` : state.aspect;
    const frame = $('#stageFrame');
    frame.classList.toggle('portrait', state.aspect === '9:16');
    frame.dataset.aspect = state.aspect;
    $('#stageCap').textContent = `${state.aspect} ${aspectLabel()}静帧预览 · 按估算时间轴取帧，不含音轨`;
    if (!state.sceneId) {
      const empty = $('#stageEmptyText');
      if (empty) empty.textContent = `在左侧编辑或载入脚本，这里显示当前场景的 ${state.aspect} ${aspectLabel()}静帧预览`;
    }
    updateExportNote();
  };

  const setAspect = (key) => {
    const a = aspectDef(key);
    if (!a || !a.enabled || state.aspect === key) return;
    state.aspect = key;
    state.previewSeq += 1; // 丢弃旧画幅的在途预览
    applyAspectUi();
    // 画幅影响字幕切句/单行容量校验与静帧预览：切画幅后重新校验并刷新
    if (state.script) onScriptChanged(true);
    toast(`已切换画幅：${key} ${a.label}（${a.width}×${a.height}）`);
  };

  /* ------------------------------------------------------------------ 元数据渲染 */
  const renderMeta = () => {
    const {meta} = state;
    $('#verLabel').textContent = meta.version;
    // 版式注册表 → 前端查表（未知类型走 genericSceneMeta 兜底）
    state.typeMap = new Map((meta.sceneTypes || []).filter((t) => t && t.type).map((t) => [t.type, {...t, known: t.known !== false}]));
    // 画幅：默认取后台下发 / 第一个已开放画幅
    if (!aspectDef(state.aspect) || !aspectDef(state.aspect)?.enabled) {
      const first = (meta.aspects || []).find((a) => a.enabled);
      if (first) state.aspect = first.key;
    }
    renderAspectSwitch();
    applyAspectUi();
    // 音色 / 语速
    const voiceSel = $('#voiceSel');
    voiceSel.innerHTML = meta.voices.map((v) => `<option value="${v.id}">${escapeHtml(v.label)}</option>`).join('');
    voiceSel.value = meta.defaults.voice;
    // 试听说明文案由 /api/meta 下发（缺省回退到固定文案）
    const previewNote = $('#voicePreviewNote');
    if (previewNote) previewNote.textContent = meta.voices?.[0]?.previewNote || '试听为预生成样音（固定语速 +0%，不实时调用 TTS）';
    updateVoicePreviewUi();
    const rateSel = $('#rateSel');
    rateSel.innerHTML = meta.rates.map((r) => `<option value="${r}">${r === '+0%' ? '+0%（原速）' : r}</option>`).join('');
    rateSel.value = meta.defaults.rate;
    // 主题包
    renderThemeList();
    renderPlanned();
    // 示例
    const list = $('#exampleList');
    list.innerHTML = meta.examples
      .map(
        (ex) => `<button class="example-card" data-file="${escapeHtml(ex.file)}">
          <span class="ex-title">${escapeHtml(ex.title)}</span>
          <span class="ex-desc">${escapeHtml(ex.desc)}</span>
          <span class="ex-meta"><span>${ex.scenes} 个场景</span><span>${escapeHtml(ex.file)}</span></span>
        </button>`,
      )
      .join('');
    $$('.example-card', list).forEach((btn) =>
      btn.addEventListener('click', async () => {
        const file = btn.dataset.file;
        try {
          const r = await fetch(`/api/example?file=${encodeURIComponent(file)}`);
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || '载入失败');
          state.exampleFile = file;
          setEditorText(j.text);
          const base = file.replace(/\.json$/i, '');
          $('#nameInput').value = base === 'example' ? 'ai-mcp-notes' : base;
          toast(`已载入示例：${file}`);
          onScriptChanged(true);
        } catch (e) {
          toast(e.message);
        }
      }),
    );
  };

  const renderThemeList = () => {
    const {meta} = state;
    const ready = meta.packs.filter((p) => p.status === 'ready');
    $('#themeCount').textContent = `${ready.length} 套已实现`;
    const list = $('#themeList');
    list.innerHTML = ready
      .map((p) => {
        const active = p.id === state.pack;
        const badge = p.id === 'pixel' ? '<span class="theme-badge">默认</span>' : '';
        const sw = (p.swatch || []).map((c) => `<span style="background:${escapeHtml(c)}"></span>`).join('');
        return `<button class="theme-card ${active ? 'active' : ''}" data-pack="${p.id}" data-theme="${p.defaultTheme}" aria-pressed="${active}">
          ${badge}
          <span class="theme-swatch">${sw}</span>
          <span class="theme-info">
            <span class="theme-name">${escapeHtml(p.label)}</span>
            <span class="theme-en">${escapeHtml(p.english || p.id)}</span>
            <span class="theme-tagline">${escapeHtml(p.tagline)}</span>
            <span class="theme-use">${escapeHtml(p.useCase)}</span>
          </span>
        </button>`;
      })
      .join('');
    $$('.theme-card', list).forEach((btn) => btn.addEventListener('click', () => selectPack(btn.dataset.pack, btn.dataset.theme)));
  };

  const renderPlanned = () => {
    const planned = state.meta.packs.filter((p) => p.status !== 'ready');
    $('#plannedCount').textContent = `（${planned.length}）`;
    $('#plannedList').innerHTML = planned
      .map(
        (p) => `<div class="planned-item" title="二期候选：仅保留主题接口，尚未实现">
          <span>◌</span><b>${escapeHtml(p.label)}</b><span>${escapeHtml(p.tagline)}</span><code>${escapeHtml(p.id)}</code>
        </div>`,
      )
      .join('');
  };

  const selectPack = (packId, themeName) => {
    state.pack = packId;
    state.theme = themeName;
    document.body.dataset.pack = packId;
    renderThemeList();
    updateExportNote();
    requestPreview();
  };

  const updateExportNote = () => {
    if (!state.meta) return;
    const a = aspectDef();
    const pack = state.meta.packs.find((p) => p.id === state.pack);
    const dims = a ? `${a.width}×${a.height} · ${a.fps}fps` : '—';
    $('#exportNote').textContent = `${dims} · H.264 + AAC · ${state.aspect} ${aspectLabel()} · 主题：${pack ? pack.label : state.theme}`;
  };

  /* ------------------------------------------------------------------ 编辑器 */
  const editor = $('#scriptEditor');
  const gutter = $('#editorGutter');
  const setEditorText = (text) => {
    editor.value = text;
    syncGutter();
  };
  const syncGutter = () => {
    const n = editor.value.split('\n').length;
    let out = '';
    for (let i = 1; i <= n; i++) out += i + '\n';
    gutter.textContent = out;
    gutter.scrollTop = editor.scrollTop;
  };
  editor.addEventListener('scroll', () => {
    gutter.scrollTop = editor.scrollTop;
  });
  editor.addEventListener('input', () => {
    syncGutter();
    onScriptChanged(false);
  });
  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      editor.value = editor.value.slice(0, start) + '  ' + editor.value.slice(end);
      editor.selectionStart = editor.selectionEnd = start + 2;
      syncGutter();
      onScriptChanged(false);
    }
  });

  $('#btnFormat').addEventListener('click', () => {
    try {
      const obj = JSON.parse(editor.value);
      setEditorText(JSON.stringify(obj, null, 2) + '\n');
      onScriptChanged(true);
      toast('已格式化');
    } catch (e) {
      toast(`JSON 语法错误：${e.message}`);
    }
  });

  $('#btnValidate').addEventListener('click', () => onScriptChanged(true));

  /* ------------------------------------------------------------------ 脚本校验与场景解析 */
  const debouncedValidate = debounce(() => onScriptChanged(true), 550);

  const onScriptChanged = async (immediate) => {
    state.scriptText = editor.value;
    try {
      state.script = JSON.parse(state.scriptText.replace(/^\uFEFF/, ''));
    } catch (e) {
      state.script = null;
      state.scenes = [];
      state.sceneId = null;
      state.validation = {
        ok: false,
        errors: [{path: '$', message: `JSON 语法错误：${e.message}`, hint: '检查引号、逗号与括号配对'}],
        warnings: [],
        scenes: [],
        stats: {},
      };
      renderSceneTabs();
      showValidation(state.validation);
      clearStage('脚本 JSON 还无法解析，场景页签已停用 —— 修好语法后页签会按 scenes 自动生成');
      return;
    }
    let result;
    try {
      const res = await api('/api/validate', {method: 'POST', body: JSON.stringify({script: state.script, aspect: state.aspect})});
      result = await res.json();
    } catch (e) {
      state.validation = {ok: false, errors: [{path: '$', message: e.message}], warnings: [], scenes: [], stats: {}};
      state.scenes = [];
      state.sceneId = null;
      renderSceneTabs();
      showValidation(state.validation);
      clearStage(`校验服务不可用：${e.message}`);
      return;
    }
    state.validation = result;
    showValidation(result);
    state.scenes = result.ok ? result.scenes || [] : [];
    if (!result.ok) {
      state.sceneId = null;
    } else if (state.scenes.length) {
      if (!state.sceneId || !state.scenes.some((s) => s.id === state.sceneId)) {
        state.sceneId = state.scenes[0].id;
      }
      if (state.pendingScene && state.scenes.some((s) => s.id === state.pendingScene)) {
        state.sceneId = state.pendingScene;
      }
      state.pendingScene = null;
    } else {
      state.sceneId = null;
    }
    renderSceneTabs();
    if (result.ok) {
      requestPreview();
    } else {
      const errCount = result.errors?.length ?? 0;
      clearStage(`脚本校验未通过（${errCount} 处错误），场景页签已停用 —— 修正左侧报错后自动恢复`);
    }
  };

  const showValidation = (result) => {
    const box = $('#validationBox');
    const {ok, errors = [], warnings = [], stats = {}, meta = {}} = result;
    const stat = $('#scriptStat');
    const scenes = stats.scenes ?? 0;
    const captions = stats.captionUnits ?? 0;
    stat.textContent = ok
      ? `${scenes} 个场景 · ${captions} 句字幕 · ${stats.narrationChars ?? 0} 字 · ${stats.slots ?? 0} 个文案槽位`
      : `${scenes} 个场景 · 待修正`;
    const lines = [];
    if (ok) {
      lines.push(
        `<div class="v-summary"><span>✓ 规范校验通过</span><span class="pill subtle">theme=${escapeHtml(meta.theme || '-')} · aspect=${escapeHtml(meta.aspect || '-')}</span></div>`,
      );
    } else {
      lines.push(`<div class="v-summary"><span>✗ 发现 ${errors.length} 处需要修正</span></div>`);
    }
    if (errors.length) {
      lines.push('<ul class="v-list">');
      errors
        .slice(0, 12)
        .forEach((e) =>
          lines.push(
            `<li><span class="v-path">${escapeHtml(e.path)}</span>${escapeHtml(e.message)}${e.hint ? `<br><span style="opacity:.75">→ ${escapeHtml(e.hint)}</span>` : ''}</li>`,
          ),
        );
      if (errors.length > 12) lines.push(`<li>… 还有 ${errors.length - 12} 处错误</li>`);
      lines.push('</ul>');
    }
    if (warnings.length) {
      lines.push('<ul class="v-list v-warn">');
      warnings.slice(0, 8).forEach((w) => lines.push(`<li><span class="v-path">${escapeHtml(w.path)}</span>${escapeHtml(w.message)}</li>`));
      if (warnings.length > 8) lines.push(`<li>… 还有 ${warnings.length - 8} 条提示</li>`);
      lines.push('</ul>');
    }
    box.className = `validation ${ok ? 'ok' : 'err'}`;
    box.innerHTML = lines.join('');
  };

  /* ------------------------------------------------------------------ 场景页签（严格随当前脚本 scenes 动态生成） */
  const renderSceneTabs = () => {
    const tabs = $('#sceneTabs');
    const count = $('#sceneCount');
    const valid = Boolean(state.validation?.ok);
    if (!valid || !state.scenes.length) {
      const errCount = state.validation?.errors?.length ?? 0;
      const reason = !state.script ? 'JSON 语法错误' : errCount ? `校验未通过（${errCount} 处错误）` : '没有可显示的场景';
      tabs.innerHTML = `<div class="scene-tabs-invalid" role="status" aria-live="polite">
        <span class="sti-mark" aria-hidden="true">!</span>
        <b>脚本暂不可解析</b>
        <span class="sti-msg">${escapeHtml(reason)} · 页签已停用，修正后按当前脚本的 scenes 自动生成</span>
      </div>`;
      count.textContent = '页签已停用';
      count.classList.add('warn');
      updateSceneBar();
      return;
    }
    count.classList.remove('warn');
    const total = state.scenes.length;
    count.textContent = `共 ${total} 个场景（来自当前脚本）`;
    tabs.innerHTML = state.scenes
      .map((s, i) => {
        const tm = sceneMeta(s);
        const active = s.id === state.sceneId;
        const nav = s.navTitle || s.title || s.id;
        const unknown = tm.known === false;
        const tip = `第 ${i + 1} / ${total} 页 · ${tm.label}${unknown ? '（未注册版式）' : ''} · ${tm.desc || ''}`;
        return `<button class="scene-tab ${active ? 'active' : ''} ${unknown ? 'unknown' : ''}" data-id="${escapeHtml(s.id)}" role="tab" aria-selected="${active}" title="${escapeHtml(tip)}">
          <span class="st-index">${String(i + 1).padStart(2, '0')}<span class="st-of">/${String(total).padStart(2, '0')}</span></span>
          <span class="st-body">
            <span class="st-title">${escapeHtml(nav)}</span>
            <span class="st-type"><span class="st-glyph" aria-hidden="true">${escapeHtml(tm.glyph || '◇')}</span>${escapeHtml(tm.label || tm.type || s.type)}</span>
          </span>
        </button>`;
      })
      .join('');
    $$('.scene-tab', tabs).forEach((btn) =>
      btn.addEventListener('click', () => {
        if (state.sceneId === btn.dataset.id) return;
        state.sceneId = btn.dataset.id;
        renderSceneTabs();
        updateSceneBar();
        requestPreview();
      }),
    );
    // 场景多时横向滚动：把当前页签滚进可见范围（只滚页签容器，不动整页）
    const activeBtn = tabs.querySelector('.scene-tab.active');
    if (activeBtn) {
      const ar = activeBtn.getBoundingClientRect();
      const tr = tabs.getBoundingClientRect();
      if (ar.left < tr.left) tabs.scrollLeft -= tr.left - ar.left + 16;
      else if (ar.right > tr.right) tabs.scrollLeft += ar.right - tr.right + 16;
    }
    updateSceneBar();
  };

  const updateSceneBar = () => {
    const s = state.scenes.find((x) => x.id === state.sceneId);
    const tag = $('#sceneTypeTag');
    if (!s) {
      tag.textContent = '—';
      tag.className = 'scene-type-tag muted';
      tag.title = '';
      $('#sceneTitle').textContent = '未载入脚本';
      $('#scenePage').textContent = '';
      $('#sceneNarration').textContent = '载入脚本后，这里显示当前场景的旁白与字幕切句。';
      $('#captionChips').innerHTML = '';
      return;
    }
    const idx = state.scenes.findIndex((x) => x.id === s.id);
    const total = state.scenes.length;
    const tm = sceneMeta(s);
    const unknown = tm.known === false;
    tag.textContent = `${tm.glyph || '◇'} ${tm.label || tm.type || s.type}${unknown ? '（未注册版式）' : ''}`;
    tag.className = `scene-type-tag ${unknown ? 'unknown' : ''}`;
    tag.title = tm.desc || '';
    $('#sceneTitle').textContent = s.navTitle || s.title || s.id;
    $('#scenePage').textContent = `第 ${idx + 1} / ${total} 页 · ${s.id}`;
    const rawScene = Array.isArray(state.script?.scenes)
      ? state.script.scenes.find((x) => x && typeof x === 'object' && x.id === s.id)
      : null;
    $('#sceneNarration').textContent = rawScene?.narration || '（无旁白）';
    const chips = (s.captions || []).map((c, i) => `<span class="caption-chip"><i>${String(i + 1).padStart(2, '0')}</i>${escapeHtml(c)}</span>`).join('');
    $('#captionChips').innerHTML = chips;
  };

  /* ------------------------------------------------------------------ 静帧预览 */
  let loadingTimer = null;
  const setStageLoading = (on, text) => {
    const box = $('#stageLoading');
    box.classList.toggle('hidden', !on);
    if (on) {
      $('#stageLoadingText').textContent = text || '正在渲染静帧预览…';
      const t0 = Date.now();
      clearInterval(loadingTimer);
      loadingTimer = setInterval(() => {
        $('#stageLoadingText').textContent = `${text || '正在渲染静帧预览…'} ${((Date.now() - t0) / 1000).toFixed(1)}s`;
      }, 200);
    } else {
      clearInterval(loadingTimer);
    }
  };

  const clearStage = (msg) => {
    const img = $('#previewImg');
    img.hidden = true;
    img.removeAttribute('src');
    $('#stageEmpty').classList.remove('hidden');
    $('#stageEmptyText').textContent =
      msg || `在左侧编辑或载入脚本，这里显示当前场景的 ${state.aspect} ${aspectLabel()}静帧预览`;
    $('#stageFrameInfo').textContent = '—';
    setStageLoading(false);
  };

  const requestPreview = async () => {
    if (!state.script || !state.validation?.ok || !state.sceneId) {
      if (!state.script) clearStage('脚本 JSON 还无法解析，场景页签已停用 —— 修好语法后页签会按 scenes 自动生成');
      return;
    }
    const seq = ++state.previewSeq;
    const reqTheme = state.theme;
    const reqScene = state.sceneId;
    const reqAspect = state.aspect;
    state.previewBusy = true;
    setStageLoading(true, '正在渲染静帧预览（首次需打包，约 10~30 秒）');
    try {
      const res = await api('/api/preview', {
        method: 'POST',
        body: JSON.stringify({script: state.script, theme: reqTheme, sceneId: reqScene, aspect: reqAspect}),
      });
      if (seq !== state.previewSeq) return; // 过期请求丢弃
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
      state.previewUrl = url;
      const img = $('#previewImg');
      img.src = url;
      img.hidden = false;
      $('#stageEmpty').classList.add('hidden');
      setStageLoading(false);
      try {
        const meta = JSON.parse(decodeURIComponent(res.headers.get('X-Preview-Meta') || '%7B%7D'));
        if (meta.frame !== undefined) {
          const fps = meta.fps || aspectDef()?.fps || 30;
          const secs = (meta.frame / fps).toFixed(1);
          const dims = meta.width && meta.height ? `${meta.width}×${meta.height} · ` : '';
          $('#stageFrameInfo').textContent = `第 ${meta.frame + 1}/${meta.frames} 帧 · 约 ${secs}s · ${dims}${meta.aspect || reqAspect} · ${meta.theme}`;
        }
      } catch {
        /* ignore */
      }
    } catch (e) {
      if (seq !== state.previewSeq) return;
      setStageLoading(false);
      clearStage(`预览渲染失败：${e.message}`);
      toast(`预览失败：${e.message}`, 4200);
    } finally {
      if (seq === state.previewSeq) state.previewBusy = false;
    }
  };

  /* ------------------------------------------------------------------ AI 提示词 */
  $('#btnSpec').addEventListener('click', async () => {
    const topic = $('#aiTopic').value.trim();
    $('#btnSpec').disabled = true;
    try {
      const res = await api('/api/spec', {method: 'POST', body: JSON.stringify({topic, theme: state.theme, aspect: state.aspect})});
      const j = await res.json();
      $('#specOut').value = j.prompt;
      toast('提示词已生成，复制后发给 AI 即可');
    } catch (e) {
      toast(`生成失败：${e.message}`);
    } finally {
      $('#btnSpec').disabled = false;
    }
  });

  $('#btnCopySpec').addEventListener('click', async () => {
    const text = $('#specOut').value;
    if (!text) {
      toast('先生成提示词');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast('已复制到剪贴板');
    } catch {
      $('#specOut').select();
      document.execCommand('copy');
      toast('已复制到剪贴板');
    }
  });

  /* ------------------------------------------------------------------ 导出任务 */
  const setCancelButton = (job) => {
    const cancelBtn = $('#btnCancelExport');
    if (!cancelBtn) return;
    const running = job.status === 'queued' || job.status === 'running';
    cancelBtn.classList.toggle('hidden', !running);
    if (running) {
      cancelBtn.disabled = Boolean(state.cancelling);
      cancelBtn.textContent = state.cancelling ? '正在取消…' : '✕ 取消导出';
    }
  };

  const renderJob = (job) => {
    const box = $('#jobBox');
    box.classList.remove('hidden');
    box.dataset.status = job.status || '';
    $('#jobPhase').textContent = PHASE_LABEL[job.phase] || job.phase;
    $('#jobPct').textContent = `${job.progress ?? 0}%`;
    $('#jobBar').style.width = `${job.status === 'error' ? 100 : job.progress ?? 0}%`;
    if (job.status === 'error') $('#jobBar').style.background = '#d64545';
    const log = $('#jobLog');
    log.textContent = (job.log || []).join('\n');
    log.scrollTop = log.scrollHeight;
    const result = $('#jobResult');
    if (job.status === 'done' && job.result) {
      result.classList.remove('hidden');
      const url = job.result.url;
      const file = job.result.file;
      if (result.dataset.file !== file) {
        result.dataset.file = file;
        result.innerHTML = `<video controls preload="metadata" src="${url}"></video>
          <div class="result-row"><span>${escapeHtml(file)} · ${fmtMB(job.result.bytes)}</span></div>
          <a class="btn primary block" href="${url}?download=1" download>下载 MP4</a>`;
      }
    } else if (job.status === 'error') {
      result.classList.remove('hidden');
      result.dataset.file = '';
      result.innerHTML = `<div class="result-row" style="color:#d64545">${escapeHtml(job.error || '导出失败')}</div>`;
    } else if (job.status === 'cancelled') {
      result.classList.remove('hidden');
      result.dataset.file = '';
      result.innerHTML =
        '<div class="result-row cancelled-note"><span>已取消导出，进度停在中断处，本次临时产物已清理；可继续编辑或重新导出</span></div>';
    } else {
      result.classList.add('hidden');
    }
    setCancelButton(job);
  };

  const stopPolling = () => {
    clearInterval(state.jobTimer);
    state.jobTimer = null;
  };

  const pollJob = async () => {
    const jobId = state.jobId;
    if (!jobId) return;
    try {
      const res = await fetch(`/api/jobs/${jobId}`);
      const job = await res.json();
      if (!res.ok) throw new Error(job.error || '查询任务失败');
      // 取消或新任务已接手时，丢弃迟到的旧轮询结果
      if (state.jobId !== jobId) return;
      renderJob(job);
      if (job.status === 'done') {
        stopPolling();
        state.jobRunning = false;
        state.cancelling = false;
        state.jobId = null;
        $('#btnExport').disabled = false;
        $('#btnExport').textContent = '导出 MP4';
        toast(`导出完成：${job.result?.file || ''}`);
        refreshOutputs();
      } else if (job.status === 'error') {
        stopPolling();
        state.jobRunning = false;
        state.cancelling = false;
        state.jobId = null;
        $('#btnExport').disabled = false;
        $('#btnExport').textContent = '重新导出';
        toast(`导出失败：${job.error || ''}`, 4200);
      } else if (job.status === 'cancelled') {
        stopPolling();
        state.jobRunning = false;
        state.cancelling = false;
        state.jobId = null;
        $('#btnExport').disabled = false;
        $('#btnExport').textContent = '重新导出';
        toast('已取消导出', 3200);
      }
    } catch (e) {
      if (state.jobId !== jobId) return;
      stopPolling();
      state.jobRunning = false;
      state.cancelling = false;
      state.jobId = null;
      $('#btnExport').disabled = false;
      toast(`任务查询失败：${e.message}`);
    }
  };

  $('#btnExport').addEventListener('click', async () => {
    if (state.jobRunning) return;
    if (!state.validation?.ok || !state.script) {
      toast('脚本校验通过后才能导出，请先修好左侧的报错');
      return;
    }
    const btn = $('#btnExport');
    btn.disabled = true;
    btn.textContent = '正在提交…';
    try {
      const res = await api('/api/export', {
        method: 'POST',
        body: JSON.stringify({
          script: state.script,
          aspect: state.aspect,
          theme: state.theme,
          voice: $('#voiceSel').value,
          rate: $('#rateSel').value,
          name: $('#nameInput').value.trim() || 'my-video',
        }),
      });
      const job = await res.json();
      state.jobId = job.id;
      state.jobRunning = true;
      state.cancelling = false;
      renderJob(job);
      $('#jobBar').style.background = '';
      btn.textContent = '导出中…';
      stopPolling();
      state.jobTimer = setInterval(pollJob, 1200);
      pollJob();
    } catch (e) {
      btn.disabled = false;
      btn.textContent = '导出 MP4';
      toast(`提交失败：${e.message}`, 4200);
    }
  });

  $('#btnCancelExport').addEventListener('click', async () => {
    if (!state.jobRunning || !state.jobId || state.cancelling) return;
    const jobId = state.jobId;
    state.cancelling = true;
    const btn = $('#btnCancelExport');
    btn.disabled = true;
    btn.textContent = '正在取消…';
    try {
      const res = await api(`/api/jobs/${jobId}/cancel`, {method: 'POST', body: '{}'});
      const job = await res.json();
      stopPolling();
      state.jobRunning = false;
      state.cancelling = false;
      state.jobId = null;
      renderJob(job);
      const finalStatus = job.status;
      $('#btnExport').disabled = false;
      $('#btnExport').textContent = finalStatus === 'done' ? '导出 MP4' : '重新导出';
      if (finalStatus === 'done') {
        toast('任务刚好已完成，无法取消');
        refreshOutputs();
      } else if (finalStatus === 'error') {
        toast('任务已结束（失败），无需取消');
      } else {
        toast('已取消导出', 3200);
      }
    } catch (e) {
      // 取消失败（网络/服务异常）：恢复按钮与轮询，任务继续按原状态运行
      state.cancelling = false;
      if (state.jobId === jobId) {
        btn.disabled = false;
        btn.textContent = '✕ 取消导出';
      }
      toast(`取消失败：${e.message}`, 4200);
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (state.jobRunning) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  /* ------------------------------------------------------------------ 已有成片 */
  const refreshOutputs = async () => {
    try {
      const res = await fetch('/api/outputs');
      const j = await res.json();
      const items = j.outputs || [];
      $('#outputsCount').textContent = `（${items.length}）`;
      $('#outputsList').innerHTML = items.length
        ? items
            .map(
              (o) => `<a class="output-item" href="${o.url}" target="_blank" rel="noopener" title="${escapeHtml(o.file)}">
                <span class="out-name">${escapeHtml(o.file)}</span><span class="out-size">${fmtMB(o.bytes)}</span>
              </a>`,
            )
            .join('')
        : '<div class="hint">还没有导出过成片</div>';
    } catch {
      /* ignore */
    }
  };

  /* ------------------------------------------------------------------ 音色试听（预生成静态 MP3，不实时调用 TTS） */
  // 状态机：idle（待播）→ loading（加载中）→ playing（播放中）→ ended（播完）/ error（失败）
  const voicePreview = {audio: null, state: 'idle', token: 0};

  const voicePreviewEls = () => ({
    btn: $('#btnVoicePreview'),
    status: $('#voicePreviewStatus'),
    sel: $('#voiceSel'),
  });

  const currentVoice = () => {
    const id = $('#voiceSel')?.value;
    return (state.meta?.voices || []).find((v) => v.id === id) || null;
  };

  const VOICE_BTN_TEXT = {
    idle: '▶ 试听',
    loading: '加载中…',
    playing: '⏹ 停止',
    ended: '↻ 重播',
    error: '↻ 重试',
  };

  const voiceAriaLabel = (voice, s) => {
    const name = voice?.label || voice?.id || '当前音色';
    const map = {
      idle: `试听${name}的预生成样音`,
      loading: `正在加载${name}的试听样音`,
      playing: `停止播放${name}的试听样音`,
      ended: `重新播放${name}的试听样音`,
      error: `重试播放${name}的试听样音`,
    };
    return map[s] || `试听${name}的样音`;
  };

  const updateVoicePreviewUi = (statusMsg = null) => {
    const {btn, status} = voicePreviewEls();
    if (!btn) return;
    const voice = currentVoice();
    btn.textContent = VOICE_BTN_TEXT[voicePreview.state] || VOICE_BTN_TEXT.idle;
    btn.setAttribute('aria-pressed', String(voicePreview.state === 'playing'));
    btn.setAttribute('aria-busy', String(voicePreview.state === 'loading'));
    btn.setAttribute('aria-label', voiceAriaLabel(voice, voicePreview.state));
    if (!status) return;
    if (statusMsg) {
      status.textContent = statusMsg;
      status.classList.toggle('error', voicePreview.state === 'error');
    } else if (voicePreview.state === 'idle') {
      status.textContent = '';
      status.classList.remove('error');
    }
  };

  const ensureVoiceAudio = () => {
    if (voicePreview.audio) return voicePreview.audio;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.addEventListener('playing', () => {
      if (voicePreview.state !== 'loading') return;
      voicePreview.state = 'playing';
      updateVoicePreviewUi(`正在播放${currentVoice()?.label || ''}的预生成样音（固定语速 +0%）`);
    });
    audio.addEventListener('ended', () => {
      if (voicePreview.state !== 'playing') return;
      voicePreview.state = 'ended';
      updateVoicePreviewUi('样音播放结束，可点击重播');
    });
    audio.addEventListener('error', () => {
      // 主动停止/切换会清空 src，此时的 error 忽略；只有加载/播放中出错才提示
      if (voicePreview.state === 'loading' || voicePreview.state === 'playing') {
        failVoicePreview('试听样音加载或播放失败，请确认本地服务正常后重试');
      }
    });
    voicePreview.audio = audio;
    return audio;
  };

  const failVoicePreview = (msg) => {
    if (voicePreview.state === 'error' || voicePreview.state === 'idle') return;
    voicePreview.state = 'error';
    try {
      voicePreview.audio?.pause();
    } catch {
      /* ignore */
    }
    updateVoicePreviewUi(msg);
  };

  const stopVoicePreview = () => {
    voicePreview.token += 1; // 使在途的 play() 结果失效
    const audio = voicePreview.audio;
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
        audio.removeAttribute('src');
        audio.load();
      } catch {
        /* ignore */
      }
    }
    voicePreview.state = 'idle';
    updateVoicePreviewUi('');
  };

  const playVoicePreview = async () => {
    const voice = currentVoice();
    if (!voice?.preview) {
      voicePreview.state = 'error';
      updateVoicePreviewUi('当前音色没有可用的试听样音，请检查 /api/meta 配置');
      return;
    }
    const audio = ensureVoiceAudio();
    const token = ++voicePreview.token;
    if (voicePreview.state === 'ended' || voicePreview.state === 'error') {
      try {
        audio.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
    voicePreview.state = 'loading';
    updateVoicePreviewUi(`正在加载${voice.label}的试听样音…`);
    audio.src = voice.preview;
    try {
      await audio.play();
      if (token !== voicePreview.token) return; // 已被停止或切换音色
      voicePreview.state = 'playing';
      updateVoicePreviewUi(`正在播放${voice.label}的预生成样音（固定语速 +0%）`);
    } catch (err) {
      if (token !== voicePreview.token) return;
      // AbortError 来自主动停止/切换，不算失败
      if (err?.name === 'AbortError') return;
      failVoicePreview('试听播放失败，请点击「重试」或检查本地服务后再试');
    }
  };

  const onVoicePreviewClick = () => {
    if (voicePreview.state === 'playing' || voicePreview.state === 'loading') {
      stopVoicePreview(); // 播放中再点 / 加载中再点 = 停止/取消
    } else {
      playVoicePreview(); // idle / ended / error：试听、重播或重试
    }
  };

  const bindVoicePreview = () => {
    const {btn, sel} = voicePreviewEls();
    if (btn && !btn.dataset.bound) {
      btn.dataset.bound = '1';
      btn.addEventListener('click', onVoicePreviewClick);
    }
    if (sel && !sel.dataset.previewBound) {
      sel.dataset.previewBound = '1';
      // 切换音色：立即停止上一条（含加载中/播完态），音源随下拉切换；不自动播放新音色。
      // 即使当前是空闲态也要刷新 aria-label（音色名随选择变化）。
      sel.addEventListener('change', () => stopVoicePreview());
    }
  };
  bindVoicePreview();

  /* ------------------------------------------------------------------ 启动 */
  const boot = async () => {
    try {
      const res = await fetch('/api/meta');
      state.meta = await res.json();
      $('#serverDot').classList.remove('off');
      $('#serverLabel').textContent = `本地服务 ${state.meta.server.host}:${state.meta.server.port}`;
      renderMeta();
      // 支持深链：?aspect=9:16&theme=dark_keynote&example=quickstart.json&scene=s2&name=my-video
      const q = new URLSearchParams(location.search);
      const qAspect = q.get('aspect');
      if (qAspect) {
        const ad = (state.meta.aspects || []).find((a) => a.key === qAspect);
        if (ad && ad.enabled) {
          state.aspect = qAspect;
          applyAspectUi();
        }
      }
      const qTheme = q.get('theme');
      if (qTheme && state.meta.themes.some((t) => t.name === qTheme)) {
        const t = state.meta.themes.find((x) => x.name === qTheme);
        state.theme = qTheme;
        state.pack = t.pack || 'pixel';
        document.body.dataset.pack = state.pack;
        renderThemeList();
      }
      state.pendingExample = q.get('example');
      state.pendingScene = q.get('scene');
      updateExportNote();
      refreshOutputs();
      // 默认载入内容驱动的默认示例（不是「一页一种凑四页」的验收脚本）
      const exFile =
        state.pendingExample && state.meta.examples.some((e) => e.file === state.pendingExample)
          ? state.pendingExample
          : state.meta.examples.some((e) => e.file === 'quickstart.json')
            ? 'quickstart.json'
            : state.meta.examples[0]?.file || 'showcase.json';
      const ex = await fetch(`/api/example?file=${encodeURIComponent(exFile)}`).then((r) => r.json());
      state.exampleFile = exFile;
      setEditorText(ex.text);
      $('#nameInput').value = q.get('name') || (exFile === 'showcase.json' ? 'api-intro' : exFile.replace(/\.json$/i, ''));
      onScriptChanged(true);
    } catch (e) {
      $('#serverDot').classList.add('off');
      $('#serverLabel').textContent = '本地服务未连接';
      toast(`加载失败：${e.message}`, 5000);
    }
  };

  boot();
})();
