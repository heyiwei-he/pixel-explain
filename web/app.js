/* PIXEL NOTES STUDIO · 网页工作台前端（无框架，原生 JS） */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const state = {
    meta: null,
    scriptText: '',
    script: null,
    validation: null,
    theme: 'pixel_grid_orange',
    pack: 'pixel',
    sceneId: null,
    scenes: [],
    previewUrl: null,
    previewSeq: 0,
    previewBusy: false,
    exampleFile: 'showcase.json',
    jobId: null,
    jobTimer: null,
    jobRunning: false,
    pendingScene: null,
    pendingExample: null,
  };

  const TYPE_LABEL = {section_title: '标题页', compare_cards: '对比卡', metaphor_ui: '比喻界面', summary: '总结页'};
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

  /* ------------------------------------------------------------------ 元数据渲染 */
  const renderMeta = () => {
    const {meta} = state;
    $('#verLabel').textContent = meta.version;
    // 画幅
    const a169 = meta.aspects.find((a) => a.key === '16:9');
    if (a169) $('#aspectPill').textContent = `${a169.width}×${a169.height} · ${a169.fps}fps · 16:9`;
    // 音色 / 语速
    const voiceSel = $('#voiceSel');
    voiceSel.innerHTML = meta.voices.map((v) => `<option value="${v.id}">${v.label}</option>`).join('');
    voiceSel.value = meta.defaults.voice;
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
        (ex) => `<button class="example-card" data-file="${ex.file}">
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

  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);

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
    const pack = state.meta?.packs.find((p) => p.id === state.pack);
    $('#exportNote').textContent = `1920×1080 · 30fps · H.264 + AAC · 16:9 · 主题：${pack ? pack.label : state.theme}`;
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
      renderSceneTabs();
      showValidation({
        ok: false,
        errors: [{path: '$', message: `JSON 语法错误：${e.message}`, hint: '检查引号、逗号与括号配对'}],
        warnings: [],
        scenes: [],
        stats: {},
      });
      clearStage('脚本 JSON 还无法解析，修好语法后这里会显示预览');
      return;
    }
    // 先做一次同步校验（走 CLI，约几十毫秒）
    let result;
    try {
      const res = await api('/api/validate', {method: 'POST', body: JSON.stringify({script: state.script})});
      result = await res.json();
    } catch (e) {
      showValidation({ok: false, errors: [{path: '$', message: e.message}], warnings: [], scenes: [], stats: {}});
      return;
    }
    state.validation = result;
    showValidation(result);
    state.scenes = result.scenes || [];
    if (result.scenes?.length) {
      if (!state.sceneId || !result.scenes.some((s) => s.id === state.sceneId)) {
        state.sceneId = result.scenes[0].id;
      }
      if (state.pendingScene && result.scenes.some((s) => s.id === state.pendingScene)) {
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
      // 校验没过时不渲染预览，但保留已有画面提示
      const errCount = result.errors?.length ?? 0;
      $('#stageFrameInfo').textContent = `校验未通过（${errCount} 处），修正后再预览`;
    }
  };

  const showValidation = (result) => {
    const box = $('#validationBox');
    const {ok, errors = [], warnings = [], stats = {}, meta = {}} = result;
    const stat = $('#scriptStat');
    const scenes = stats.scenes ?? 0;
    const captions = stats.captionUnits ?? 0;
    stat.textContent = ok ? `${scenes} 个场景 · ${captions} 句字幕 · ${stats.narrationChars ?? 0} 字 · ${stats.slots ?? 0} 个文案槽位` : `${scenes} 个场景 · 待修正`;
    const lines = [];
    if (ok) {
      lines.push(`<div class="v-summary"><span>✓ 规范校验通过</span><span class="pill subtle">theme=${escapeHtml(meta.theme || '-')} · aspect=${escapeHtml(meta.aspect || '-')}</span></div>`);
    } else {
      lines.push(`<div class="v-summary"><span>✗ 发现 ${errors.length} 处需要修正</span></div>`);
    }
    if (errors.length) {
      lines.push('<ul class="v-list">');
      errors.slice(0, 12).forEach((e) => lines.push(`<li><span class="v-path">${escapeHtml(e.path)}</span>${escapeHtml(e.message)}${e.hint ? `<br><span style="opacity:.75">→ ${escapeHtml(e.hint)}</span>` : ''}</li>`));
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

  const renderSceneTabs = () => {
    const tabs = $('#sceneTabs');
    tabs.innerHTML = state.scenes
      .map((s, i) => {
        const active = s.id === state.sceneId;
        return `<button class="scene-tab ${active ? 'active' : ''}" data-id="${escapeHtml(s.id)}" role="tab" aria-selected="${active}">
          <span class="st-id">${String(i + 1).padStart(2, '0')}</span>
          <span class="st-type">${escapeHtml(TYPE_LABEL[s.type] || s.type)}</span>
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
    updateSceneBar();
  };

  const updateSceneBar = () => {
    const s = state.scenes.find((x) => x.id === state.sceneId);
    if (!s) {
      $('#sceneType').textContent = '未载入脚本';
      $('#sceneNarration').textContent = '载入脚本后，这里显示当前场景的旁白与字幕切句。';
      $('#captionChips').innerHTML = '';
      return;
    }
    const rawScene = Array.isArray(state.script?.scenes) ? state.script.scenes.find((x) => x.id === s.id) : null;
    $('#sceneType').textContent = `${s.id} · ${TYPE_LABEL[s.type] || s.type} · ${s.title || ''}`;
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
    $('#stageEmpty').querySelector('p').textContent = msg || '在左侧编辑或载入脚本，这里显示当前场景的 16:9 静帧预览';
    $('#stageFrameInfo').textContent = '—';
    setStageLoading(false);
  };

  const requestPreview = async () => {
    if (!state.script || !state.validation?.ok || !state.sceneId) {
      if (!state.script) clearStage('脚本 JSON 还无法解析，修好语法后这里会显示预览');
      return;
    }
    const seq = ++state.previewSeq;
    const reqTheme = state.theme;
    const reqScene = state.sceneId;
    state.previewBusy = true;
    setStageLoading(true, '正在渲染静帧预览（首次需打包，约 10~30 秒）');
    try {
      const res = await api('/api/preview', {
        method: 'POST',
        body: JSON.stringify({script: state.script, theme: reqTheme, sceneId: reqScene}),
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
          const secs = (meta.frame / 30).toFixed(1);
          $('#stageFrameInfo').textContent = `第 ${meta.frame + 1}/${meta.frames} 帧 · 约 ${secs}s · 估算时间轴 · ${meta.theme}`;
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
      const res = await api('/api/spec', {method: 'POST', body: JSON.stringify({topic, theme: state.theme})});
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
  const renderJob = (job) => {
    const box = $('#jobBox');
    box.classList.remove('hidden');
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
    } else {
      result.classList.add('hidden');
    }
  };

  const pollJob = async () => {
    if (!state.jobId) return;
    try {
      const res = await fetch(`/api/jobs/${state.jobId}`);
      const job = await res.json();
      if (!res.ok) throw new Error(job.error || '查询任务失败');
      renderJob(job);
      if (job.status === 'done') {
        stopPolling();
        state.jobRunning = false;
        $('#btnExport').disabled = false;
        $('#btnExport').textContent = '导出 MP4';
        toast(`导出完成：${job.result?.file || ''}`);
        refreshOutputs();
      } else if (job.status === 'error') {
        stopPolling();
        state.jobRunning = false;
        $('#btnExport').disabled = false;
        $('#btnExport').textContent = '重新导出';
        toast(`导出失败：${job.error || ''}`, 4200);
      }
    } catch (e) {
      stopPolling();
      state.jobRunning = false;
      $('#btnExport').disabled = false;
      toast(`任务查询失败：${e.message}`);
    }
  };

  const stopPolling = () => {
    clearInterval(state.jobTimer);
    state.jobTimer = null;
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
          theme: state.theme,
          voice: $('#voiceSel').value,
          rate: $('#rateSel').value,
          name: $('#nameInput').value.trim() || 'my-video',
        }),
      });
      const job = await res.json();
      state.jobId = job.id;
      state.jobRunning = true;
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

  /* ------------------------------------------------------------------ 启动 */
  const boot = async () => {
    try {
      const res = await fetch('/api/meta');
      state.meta = await res.json();
      $('#serverDot').classList.remove('off');
      $('#serverLabel').textContent = `本地服务 ${state.meta.server.host}:${state.meta.server.port}`;
      renderMeta();
      // 支持深链：?theme=dark_keynote&example=showcase.json&scene=s2&name=api-intro
      const q = new URLSearchParams(location.search);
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
      // 默认载入四主题验收示例
      const exFile = state.pendingExample && state.meta.examples.some((e) => e.file === state.pendingExample) ? state.pendingExample : 'showcase.json';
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
