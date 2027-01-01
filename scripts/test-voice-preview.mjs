/**
 * 音色试听功能测试（node:test）：
 *   1. 前端 HTML 含试听按钮、aria 属性、预生成说明文案；
 *   2. 前端 JS 实现状态机、切换音色停止旧样音、不自动播放；
 *   3. public/voice-previews/ 下 5 个音色各有且仅有 1 条非空 MP3（ID3/帧同步头）；
 *   4. 起临时端口跑 scripts/web.mjs：/api/meta 的 preview 与真实文件一一对应，
 *      样音 GET 返回 200/audio/mpeg/Content-Length>0，支持 Range（206），路径穿越被拦；
 *   5. web.mjs 含 /voice-previews/ 路由与 audio/mpeg；
 *   6. 发行自检/打包清单同步了样音、本测试与截图，且移除的 piper wav 不被放行。
 *
 * 运行：node --test scripts/test-voice-preview.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WEB_MJS = path.join(__dirname, 'web.mjs');
const HTML_PATH = path.join(ROOT, 'web', 'index.html');
const APP_JS_PATH = path.join(ROOT, 'web', 'app.js');
const CSS_PATH = path.join(ROOT, 'web', 'styles.css');
const PREVIEW_DIR = path.join(ROOT, 'public', 'voice-previews');
const RELEASE_CHECK = path.join(__dirname, 'release-check.mjs');
const PACK_RELEASE = path.join(__dirname, 'pack-release.py');

const VOICE_IDS = [
  'zh-CN-YunxiNeural',
  'zh-CN-XiaoxiaoNeural',
  'zh-CN-YunjianNeural',
  'zh-CN-XiaoyiNeural',
  'zh-CN-YunyangNeural',
];
const PREVIEW_SENTENCE = '大家好，欢迎来到今天的知识小课堂。今天我们用一分钟，讲清楚 API 到底是什么。';

const read = (p) => fs.readFileSync(p, 'utf-8');
const isMp3 = (buf) => {
  if (buf.length < 4) return false;
  // ID3v2 头："ID3"
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true;
  // MPEG 音频帧同步：11 个 1 位（0xFFE0 掩码）
  return buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
};

/* ------------------------------------------------------------------ 前端 HTML */
test('HTML：配音下拉旁有试听按钮、aria-pressed/aria-describedby 与 aria-live 状态区', () => {
  const html = read(HTML_PATH);
  assert.match(html, /id="voiceSel"[\s\S]*?<\/select>/, '配音下拉 #voiceSel 存在');
  assert.match(
    html,
    /<button[^>]*id="btnVoicePreview"[^>]*aria-pressed="false"[^>]*aria-describedby="voicePreviewNote"[^>]*>/,
    '试听按钮带 id、初始 aria-pressed=false 与 aria-describedby',
  );
  assert.match(html, /id="voicePreviewStatus"[^>]*role="status"[^>]*aria-live="polite"/, '存在 aria-live 状态区');
  assert.match(html, /id="voicePreviewNote"[^>]*>[^<]*预生成样音/, '小字说明含「预生成样音」');
  assert.match(html, /不实时调用\s*TTS/, '小字说明含「不实时调用 TTS」');
  assert.ok(!/\bautoplay\b/i.test(html), '页面没有 autoplay 属性（不自动播放）');
});

test('HTML：试听按钮位于 #voiceSel 同一行容器（窄屏不溢出结构）', () => {
  const html = read(HTML_PATH);
  const selIdx = html.indexOf('id="voiceSel"');
  const btnIdx = html.indexOf('id="btnVoicePreview"');
  assert.ok(selIdx > 0 && btnIdx > selIdx, '按钮在下拉之后');
  const rowStart = html.lastIndexOf('voice-select-row', selIdx);
  const rowEnd = html.indexOf('</div>', btnIdx);
  assert.ok(rowStart > 0 && rowEnd > btnIdx, '下拉与按钮包在 .voice-select-row 内');
});

/* ------------------------------------------------------------------ 前端 JS/CSS */
test('app.js：试听状态机、键盘原生点击、切换音色停止且不自动播放', () => {
  const js = read(APP_JS_PATH);
  assert.match(js, /btnVoicePreview/, '引用试听按钮');
  assert.match(js, /aria-label/, '动态更新 aria-label');
  assert.match(js, /setAttribute\('aria-pressed'/, '更新 aria-pressed');
  assert.match(js, /VOICE_BTN_TEXT/, '按钮文案状态表（试听/加载/停止/重播/重试）');
  for (const label of ['▶ 试听', '加载中', '⏹ 停止', '↻ 重播', '↻ 重试']) {
    assert.ok(js.includes(label), `状态文案包含「${label}」`);
  }
  // 切换音色：停止上一条（stopVoicePreview），但不调用 playVoicePreview
  const changeIdx = js.indexOf("sel.addEventListener('change'");
  assert.ok(changeIdx > 0, '存在 voiceSel change 监听');
  const changeSnippet = js.slice(changeIdx, changeIdx + 240);
  assert.ok(/stopVoicePreview\(\)/.test(changeSnippet), '切换音色时停止旧样音');
  assert.ok(!/playVoicePreview/.test(changeSnippet), '切换音色不自动播放新样音');
  // 播放只由按钮点击触发，启动流程 boot 不自动播放
  assert.match(js, /addEventListener\('click', onVoicePreviewClick\)/, '点击处理绑定');
  const bootMatch = js.match(/const boot = async \(\) => \{[\s\S]*?\n  \};/);
  assert.ok(bootMatch, '能定位 boot 函数');
  assert.ok(!/playVoicePreview/.test(bootMatch[0]), '页面加载/启动不自动播放');
  // 失败可读提示
  assert.match(js, /试听.*(失败|重试)/, '加载/播放失败有可读提示与重试');
});

test('styles.css：试听按钮使用主题变量且有 focus-visible 与四皮肤错误色', () => {
  const css = read(CSS_PATH);
  assert.match(css, /\.voice-preview-btn/, '有试听按钮样式');
  assert.match(css, /var\(--accent\)/, '使用主题强调色变量');
  assert.match(css, /:focus-visible/, '有键盘聚焦样式');
  assert.match(css, /aria-pressed='true'/, '播放中/按下态样式');
  for (const pack of ['dark-keynote', 'whiteboard', 'ascii-crt']) {
    assert.ok(css.includes(`body[data-pack='${pack}']`), `皮肤 ${pack} 有专属规则/变量覆盖`);
  }
});

/* ------------------------------------------------------------------ 样音文件 */
test('public/voice-previews/：5 个音色各恰好 1 条非空 MP3，且可识别 MP3 头', () => {
  assert.ok(fs.existsSync(PREVIEW_DIR), '样音目录存在');
  const files = fs.readdirSync(PREVIEW_DIR).filter((f) => f.toLowerCase().endsWith('.mp3'));
  assert.deepEqual(files.sort(), VOICE_IDS.map((id) => `${id}.mp3`).sort(), '恰好 5 个指定音色文件');
  for (const id of VOICE_IDS) {
    const p = path.join(PREVIEW_DIR, `${id}.mp3`);
    const buf = fs.readFileSync(p);
    assert.ok(buf.length > 10 * 1024, `${id}.mp3 非空且 >10KB（实际 ${buf.length}B）`);
    assert.ok(isMp3(buf), `${id}.mp3 具有 ID3 或 MPEG 帧同步头`);
  }
});

/* ------------------------------------------------------------------ 后端路由与 meta */
const freePort = () =>
  new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const {port} = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });

const waitForServer = async (port, timeoutMs = 15000) => {
  const deadline = Date.now() + timeoutMs;
  let lastErr;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.ok) return;
    } catch (e) {
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`测试服务未在 ${timeoutMs}ms 内就绪：${lastErr?.message || ''}`);
};

test('web.mjs：含 /voice-previews/ 路由、audio/mpeg 与路径穿越防护', () => {
  const src = read(WEB_MJS);
  assert.ok(src.includes('/voice-previews/'), '注册 /voice-previews/ 静态前缀');
  assert.ok(src.includes("'audio/mpeg'") || src.includes('audio/mpeg'), 'MIME 为 audio/mpeg');
  assert.ok(src.includes('Accept-Ranges'), '支持 Range 请求');
  assert.ok(/\.\./.test(src), '存在路径穿越拒绝逻辑');
  assert.ok(src.includes('previewText') && src.includes('previewRate') && src.includes('previewNote'), 'meta 下发试听句子/语速/说明字段');
});

test('起临时端口：/api/meta 的 preview 与真实文件一一对应，GET/Range/穿越防护正确', async (t) => {
  const port = await freePort();
  const child = spawn(process.execPath, [WEB_MJS], {
    cwd: ROOT,
    env: {...process.env, PORT: String(port), HOST: '127.0.0.1'},
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (d) => (logs += d));
  child.stderr.on('data', (d) => (logs += d));
  t.after(() => child.kill('SIGTERM'));

  await waitForServer(port);
  const base = `http://127.0.0.1:${port}`;

  const metaRes = await fetch(`${base}/api/meta`);
  assert.equal(metaRes.status, 200);
  const meta = await metaRes.json();
  assert.ok(Array.isArray(meta.voices), 'voices 是数组');
  assert.equal(meta.voices.length, 5, '恰好 5 个音色');

  for (const id of VOICE_IDS) {
    const v = meta.voices.find((x) => x.id === id);
    assert.ok(v, `meta 含 ${id}`);
    assert.equal(v.preview, `/voice-previews/${id}.mp3`, `${id} 的 preview 地址正确`);
    assert.equal(v.previewRate, '+0%', `${id} 固定语速 +0%`);
    assert.equal(v.previewText, PREVIEW_SENTENCE, `${id} 试听句子一致`);
    assert.ok(/预生成样音/.test(v.previewNote), `${id} 含试听说明`);

    const filePath = path.join(ROOT, 'public', v.preview.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `${id} preview 对应文件存在：${v.preview}`);
    const size = fs.statSync(filePath).size;

    const res = await fetch(`${base}${v.preview}`);
    assert.equal(res.status, 200, `${id} GET 200`);
    assert.match(res.headers.get('content-type') || '', /audio\/mpeg/, `${id} Content-Type audio/mpeg`);
    const len = Number(res.headers.get('content-length'));
    assert.ok(len > 0 && len === size, `${id} Content-Length 与磁盘一致（${len}）`);
    const buf = Buffer.from(await res.arrayBuffer());
    assert.ok(isMp3(buf), `${id} 响应体是 MP3`);

    // Range：bytes=0-99
    const rangeRes = await fetch(`${base}${v.preview}`, {headers: {Range: 'bytes=0-99'}});
    assert.equal(rangeRes.status, 206, `${id} Range 返回 206`);
    assert.match(rangeRes.headers.get('content-range') || '', /^bytes 0-99\//, `${id} Content-Range 正确`);
    const rangeBuf = Buffer.from(await rangeRes.arrayBuffer());
    assert.equal(rangeBuf.length, 100, `${id} 分片长度 100`);
  }

  // 不存在的样音 → 404
  const missing = await fetch(`${base}/voice-previews/zh-CN-NotExist.mp3`);
  assert.equal(missing.status, 404);

  // 路径穿越（编码后的 ../）不得读到项目其它文件
  const attack = await fetch(`${base}/voice-previews/%2e%2e%2f%2e%2e%2fpackage.json`);
  assert.notEqual(attack.status, 200, '穿越请求不得返回 200');
  const attackBody = await attack.text();
  assert.ok(!attackBody.includes('"version"'), '穿越响应不包含 package.json 内容');

  // 非 mp3 扩展名被拒
  const weird = await fetch(`${base}/voice-previews/..%2fpackage.json`);
  assert.notEqual(weird.status, 200);

  // 服务日志没有未捕获异常
  assert.ok(!/Uncaught|Error:/.test(logs), `服务启动日志无异常：${logs.slice(-300)}`);
});

/* ------------------------------------------------------------------ 发行清单与移除文件 */
test('release-check / pack-release 同步样音、测试与截图；移除的 piper wav 有缺席检查', () => {
  const rc = read(RELEASE_CHECK);
  const pr = read(PACK_RELEASE);
  for (const id of VOICE_IDS) {
    const rel = `public/voice-previews/${id}.mp3`;
    assert.ok(rc.includes(rel), `release-check requiredFiles 含 ${rel}`);
    assert.ok(pr.includes(rel), `pack-release REQUIRED 含 ${rel}`);
  }
  assert.ok(rc.includes('scripts/test-voice-preview.mjs'), 'release-check 含新测试文件');
  assert.ok(pr.includes('scripts/test-voice-preview.mjs'), 'pack-release 含新测试文件');
  assert.ok(rc.includes('docs/screenshots/web-studio-voice-preview-pixel.png'), 'release-check 含 pixel 试听截图');
  assert.ok(rc.includes('docs/screenshots/web-studio-voice-preview-dark-keynote.png'), 'release-check 含 dark 试听截图');
  assert.ok(pr.includes('docs/screenshots/web-studio-voice-preview-pixel.png'), 'pack-release 含 pixel 试听截图');
  assert.ok(pr.includes('docs/screenshots/web-studio-voice-preview-dark-keynote.png'), 'pack-release 含 dark 试听截图');
  assert.ok(
    rc.includes('03_piper-zh_CN-huayan-medium.wav'),
    'release-check 增加已移除 piper 样音的缺席检查',
  );
});
