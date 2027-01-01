/**
 * 网页工作台「取消导出」自动化测试（node:test）：
 *   1. 前端 HTML / JS / CSS：取消按钮、状态文案、aria、点击调用取消接口、轮询竞态保护、四皮肤样式；
 *   2. 后端 web.mjs 源码：取消路由、进程树终止（taskkill /T /F 或 POSIX 进程组）、暂存路径不直写 out/、迟到 close 守卫；
 *   3. 临时端口 + 挂起渲染夹具实测：
 *      - 取消进行中的任务：真正杀死子进程树、状态/阶段=「已取消」、进度停止、日志停在中断处；
 *      - 清理本次临时产物（暂存目录、半成品片段、中间文件、新增 TTS 缓存/音轨），不破坏旧缓存与 out/ 既有成片；
 *      - 取消后迟到的子进程 close 不会回写成 done/error；重复取消/对已结束任务取消均返回 200 且不报错；
 *      - 取消后释放串行槽位，可重新导出并成功落盘；排队中的任务可单独取消而不影响正在运行的任务；
 *   4. 发行清单（release-check / pack-release）同步新测试与夹具，文档含取消导出说明。
 *
 * 运行：node --test scripts/test-export-cancel.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
import {spawn, spawnSync} from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WEB_MJS = path.join(__dirname, 'web.mjs');
const FIXTURE = path.join(__dirname, 'test-fixtures', 'cancel-render-fixture.mjs');
const HTML_PATH = path.join(ROOT, 'web', 'index.html');
const APP_JS_PATH = path.join(ROOT, 'web', 'app.js');
const CSS_PATH = path.join(ROOT, 'web', 'styles.css');
const RELEASE_CHECK = path.join(__dirname, 'release-check.mjs');
const PACK_RELEASE = path.join(__dirname, 'pack-release.py');

const read = (p) => fs.readFileSync(p, 'utf-8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ 静态检查：前端 */
test('HTML：导出按钮下方有「取消导出」按钮，初始隐藏且带 disabled / aria-label', () => {
  const html = read(HTML_PATH);
  const exportIdx = html.indexOf('id="btnExport"');
  const cancelIdx = html.indexOf('id="btnCancelExport"');
  assert.ok(exportIdx > 0 && cancelIdx > exportIdx, '取消按钮位于主导出按钮之后');
  const snippet = html.slice(cancelIdx - 260, cancelIdx + 320);
  assert.match(snippet, /<button[^>]*id="btnCancelExport"/, '使用原生 button 元素（支持键盘）');
  assert.match(snippet, /type="button"/, 'type=button');
  assert.match(snippet, /cancel-export/, '带 cancel-export 样式类');
  assert.match(snippet, /danger/, '使用 danger 醒目样式');
  assert.match(snippet, /aria-label="[^"]*取消当前导出任务[^"]*"/, '带可读 aria-label');
  assert.match(snippet, /disabled/, '初始 disabled，提交任务后才启用');
  assert.match(snippet, /✕\s*取消导出/, '按钮文案含「✕ 取消导出」');
  assert.ok(/\bhidden\b/.test(snippet), '初始隐藏（仅导出进行中显示）');
});

test('app.js：取消状态机、调用取消接口、轮询竞态保护、取消后恢复可重新导出', () => {
  const js = read(APP_JS_PATH);
  assert.match(js, /cancelled:\s*'已取消'/, 'PHASE_LABEL 含「已取消」');
  assert.match(js, /'✕ 取消导出'/, '按钮文案含「✕ 取消导出」');
  assert.match(js, /'正在取消…'/, '取消中按钮文案「正在取消…」');
  assert.match(js, /'重新导出'/, '取消/失败后导出按钮恢复为「重新导出」');
  assert.match(js, /\/api\/jobs\/\$\{jobId\}\/cancel/, '调用 POST /api/jobs/:id/cancel');
  const cancelIdx = js.indexOf("/api/jobs/${jobId}/cancel");
  const cancelSnippet = js.slice(cancelIdx - 600, cancelIdx + 1400);
  assert.match(cancelSnippet, /method:\s*'POST'/, '取消请求为 POST');
  assert.match(cancelSnippet, /state\.jobRunning = false/, '取消成功后结束运行态，可再次导出');
  assert.match(cancelSnippet, /stopPolling\(\)/, '取消成功后停止轮询');
  assert.match(cancelSnippet, /取消失败/, '取消失败有可读提示（不静默）');
  assert.match(js, /state\.jobId !== jobId/, '轮询/请求结果带 jobId 竞态保护（旧轮询不覆盖取消态）');
  assert.match(js, /job\.status === 'cancelled'/, '渲染与轮询均处理 cancelled 状态');
  assert.match(js, /已取消导出，进度停在中断处/, '取消后展示可读说明');
  assert.match(js, /setCancelButton/, '取消按钮显隐/禁用/文案统一由状态函数维护');
});

test('styles.css：取消按钮四皮肤高对比、focus-visible、已取消进度条样式', () => {
  const css = read(CSS_PATH);
  assert.match(css, /\.btn\.danger\s*\{/, '定义 .btn.danger');
  assert.match(css, /body\[data-pack='dark-keynote'\] \.btn\.danger/, 'dark-keynote 专属 danger 配色');
  assert.match(css, /body\[data-pack='ascii-crt'\] \.btn\.danger/, 'ascii-crt 专属 danger 配色');
  assert.match(css, /\.btn:focus-visible/, '按钮键盘聚焦描边');
  assert.match(css, /\.job-box\[data-status='cancelled'\] \.progress-bar/, '已取消状态进度条样式（停在当前进度）');
  assert.match(css, /\.cancel-export/, '取消按钮布局样式');
});

/* ------------------------------------------------------------------ 静态检查：后端 */
test('web.mjs：取消接口、进程树终止、暂存输出与迟到 close 守卫', () => {
  const src = read(WEB_MJS);
  assert.ok(src.includes("pathname.startsWith('/api/jobs/') && pathname.endsWith('/cancel')"), '注册 POST /api/jobs/:id/cancel');
  assert.ok(src.includes('cancelExportJob'), '实现 cancelExportJob');
  assert.ok(src.includes('taskkill') && /'\s*\/T\s*'/.test(src) && /'\s*\/F\s*'/.test(src), 'Windows 使用 taskkill /PID /T /F 结束子进程树');
  assert.ok(src.includes("process.kill(-pid, 'SIGKILL')"), 'POSIX 杀进程组');
  assert.ok(src.includes('stagingPath') && src.includes("'--out'"), '渲染输出走任务专属 stagingPath');
  assert.ok(src.includes("job.stagingPath,"), '--out 参数传入 stagingPath 而非 outPath');
  assert.ok(src.includes('/api/jobs/') && src.includes('alreadyFinished'), '重复取消/已结束任务返回 alreadyFinished 不报错');
  const closeIdx = src.indexOf("child.on('close'");
  const closeSnippet = src.slice(closeIdx, closeIdx + 1600);
  assert.ok(/job\.cancelled \|\| job\.status === 'cancelled'/.test(closeSnippet), '迟到 close 事件先判断 cancelled');
  const guardReturn = closeSnippet.indexOf('return;');
  const doneAssign = closeSnippet.indexOf("job.status = 'done'");
  assert.ok(guardReturn > 0 && doneAssign > guardReturn, '取消后直接 return，不会执行 job.status = done 或落盘');
  assert.ok(closeSnippet.indexOf('fs.renameSync') > guardReturn, '取消后不会把暂存成片落盘到 out/');
  assert.ok(src.includes('cleanupJobArtifacts'), '取消时清理临时产物');
  assert.ok(src.includes('cancelledAt'), '任务状态含 cancelledAt');
});

/* ------------------------------------------------------------------ 集成测试辅助 */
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
    await sleep(150);
  }
  throw new Error(`测试服务未在 ${timeoutMs}ms 内就绪：${lastErr?.message || ''}`);
};

const waitFor = async (fn, timeoutMs = 10000, intervalMs = 100) => {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    try {
      const val = await fn();
      if (val) return val;
    } catch (e) {
      last = e;
    }
    await sleep(intervalMs);
  }
  throw new Error(`waitFor 超时（${timeoutMs}ms）${last ? `：${last.message}` : ''}`);
};

const isAlive = (pid) => {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};

const forceKillPid = (pid) => {
  if (!pid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {windowsHide: true, stdio: 'ignore'});
  } else {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // ignore
    }
  }
};

/** 构造一个可被测试夹具识别的最小合法脚本：subtitle=__QUICK__ 走立即完成，否则挂起 */
const makeScript = ({mode = 'hang', title = '取消导出测试'} = {}) => ({
  theme: 'pixel_grid_orange',
  voice: 'zh-CN-YunxiNeural',
  rate: '+0%',
  aspect: '16:9',
  scenes: [
    {
      id: 's1',
      type: 'section_title',
      section: '01 / 测试',
      title,
      subtitle: mode === 'quick' ? '__QUICK__' : '__HANG__',
      narration: '这是一条取消导出自动化测试旁白。',
    },
  ],
});

const startServer = async (t) => {
  const port = await freePort();
  const workDir = path.join(ROOT, 'build', 'web', `cancel-test-work-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`);
  fs.mkdirSync(workDir, {recursive: true});
  const files = {
    workDir,
    pidFile: path.join(workDir, 'pids.json'),
    readyFile: path.join(workDir, 'ready.txt'),
    argvFile: path.join(workDir, 'argv.json'),
  };
  const child = spawn(process.execPath, [WEB_MJS], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      PIXEL_WEB_RENDER_ENTRY: FIXTURE,
      CANCEL_FIXTURE_PID_FILE: files.pidFile,
      CANCEL_FIXTURE_READY_FILE: files.readyFile,
      CANCEL_FIXTURE_ARGV_FILE: files.argvFile,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (d) => (logs += d));
  child.stderr.on('data', (d) => (logs += d));
  t.after(async () => {
    try {
      const p = JSON.parse(fs.readFileSync(files.pidFile, 'utf-8'));
      forceKillPid(p.childPid);
      forceKillPid(p.parentPid);
    } catch {
      // ignore
    }
    try {
      child.kill('SIGTERM');
    } catch {
      // ignore
    }
    await sleep(150);
    try {
      child.kill('SIGKILL');
    } catch {
      // ignore
    }
    try {
      fs.rmSync(workDir, {recursive: true, force: true});
    } catch {
      // ignore
    }
  });
  await waitForServer(port);
  return {base: `http://127.0.0.1:${port}`, files, logs: () => logs};
};

const postJson = async (url, body) => {
  const res = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body ?? {}),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // ignore
  }
  return {status: res.status, data};
};

const getJob = async (base, id) => {
  const res = await fetch(`${base}/api/jobs/${id}`);
  return {status: res.status, data: await res.json()};
};

const cancelJob = (base, id) => postJson(`${base}/api/jobs/${id}/cancel`, {});
const submitExport = (base, {name, mode = 'hang'}) =>
  postJson(`${base}/api/export`, {
    script: makeScript({mode}),
    aspect: '16:9',
    theme: 'pixel_grid_orange',
    voice: 'zh-CN-YunxiNeural',
    rate: '+0%',
    name,
  });

const waitReady = async (files, base, id) => {
  await waitFor(() => fs.existsSync(files.readyFile), 8000, 80);
  await waitFor(async () => {
    const j = await getJob(base, id);
    return j.data.status === 'running' && j.data.progress > 0;
  }, 4000, 80);
};

// 测试用唯一前缀，结束后清理所有测试产物
const PREFIX = 'cancel-test';
const cleanupTestArtifacts = () => {
  const rm = (p) => {
    try {
      fs.rmSync(path.join(ROOT, p), {recursive: true, force: true});
    } catch {
      // ignore
    }
  };
  for (const name of fs.existsSync(path.join(ROOT, 'out')) ? fs.readdirSync(path.join(ROOT, 'out')) : []) {
    if (name.startsWith(`${PREFIX}-`)) rm(path.join('out', name));
  }
  for (const dir of ['build', 'build/web/scripts']) {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) continue;
    for (const name of fs.readdirSync(abs)) {
      if (name.startsWith(`${PREFIX}-`)) rm(path.join(dir, name));
    }
  }
  for (const [dir, names] of [
    ['build/cache/tts', ['cancel-fixture-old.mp3', 'cancel-fixture-new.mp3']],
    ['public/generated/audio', ['cancel-fixture-old.wav', 'cancel-fixture-new.wav']],
  ]) {
    for (const n of names) rm(path.join(dir, n));
  }
};
test.after(() => cleanupTestArtifacts());

/* ------------------------------------------------------------------ 集成测试 1：取消进行中任务 */
test('集成：取消运行中的导出 → 真正杀进程树、清理本次产物、状态停在已取消且不会回写完成', async (t) => {
  cleanupTestArtifacts();
  const {base, files} = await startServer(t);
  const slug = `${PREFIX}-run`;
  const theme = 'pixel_grid_orange';
  const outRel = `out/${slug}--${theme}.mp4`;
  const outAbs = path.join(ROOT, outRel);
  const buildRel = `build/${slug}--${theme}`;
  const buildAbs = path.join(ROOT, buildRel);

  // 预置既有成片（与本次导出目标同名）与旧片段/旧缓存，取消后必须原样保留
  fs.mkdirSync(path.dirname(outAbs), {recursive: true});
  fs.writeFileSync(outAbs, 'OLD-EXISTING-VIDEO');
  const oldStat = fs.statSync(outAbs);
  fs.mkdirSync(path.join(buildAbs, 'clips'), {recursive: true});
  fs.writeFileSync(path.join(buildAbs, 'clips', 's1-keep.mp4'), 'OLD-CLIP-KEEP');
  fs.mkdirSync(path.join(ROOT, 'build', 'cache', 'tts'), {recursive: true});
  fs.mkdirSync(path.join(ROOT, 'public', 'generated', 'audio'), {recursive: true});
  fs.writeFileSync(path.join(ROOT, 'build', 'cache', 'tts', 'cancel-fixture-old.mp3'), 'OLD-TTS');
  fs.writeFileSync(path.join(ROOT, 'public', 'generated', 'audio', 'cancel-fixture-old.wav'), 'OLD-WAV');
  const outBefore = fs.readdirSync(path.join(ROOT, 'out')).sort();

  // 启动挂起任务
  const sub = await submitExport(base, {name: slug, mode: 'hang'});
  assert.equal(sub.status, 200, `提交导出成功：${JSON.stringify(sub.data)}`);
  const id = sub.data.id;
  await waitReady(files, base, id);

  // --out 指向任务专属暂存目录，不直接写 out/
  const argv = JSON.parse(fs.readFileSync(files.argvFile, 'utf-8'));
  const outArg = argv[argv.indexOf('--out') + 1] || '';
  assert.ok(outArg.replace(/\\/g, '/').includes(`build/web/jobs/${id}/out.mp4`), `--out 指向任务暂存路径：${outArg}`);
  assert.ok(!outArg.replace(/\\/g, '/').includes('/out/'), '--out 不是 out/ 下的最终成片');

  // 进行中：子进程树存活、半成品/中间文件已生成、out/ 旧成片未被动过
  const pids = JSON.parse(fs.readFileSync(files.pidFile, 'utf-8'));
  assert.ok(isAlive(pids.parentPid), '渲染父进程存活');
  assert.ok(isAlive(pids.childPid), '渲染子进程存活');
  assert.ok(fs.existsSync(path.join(buildAbs, 'clips', 's1-partial.mp4')), '进行中已产生半成品片段');
  assert.ok(fs.existsSync(path.join(buildAbs, 'final-tmp.mp4')), '进行中已产生中间文件');
  assert.ok(fs.existsSync(path.join(ROOT, 'build', 'cache', 'tts', 'cancel-fixture-new.mp3')), '进行中已产生新 TTS 缓存');
  assert.equal(fs.readFileSync(outAbs, 'utf-8'), 'OLD-EXISTING-VIDEO', '取消前 out/ 既有成片保持原样');

  const jobBefore = (await getJob(base, id)).data;
  const progressBefore = jobBefore.progress;
  assert.equal(jobBefore.status, 'running');
  assert.ok(progressBefore > 0 && progressBefore < 100, `取消前进度在 0~100 之间（实际 ${progressBefore}）`);

  // 执行取消
  const c = await cancelJob(base, id);
  assert.equal(c.status, 200, '取消接口返回 200');
  assert.equal(c.data.status, 'cancelled', '任务状态 = cancelled');
  assert.equal(c.data.phase, 'cancelled', '任务阶段 = cancelled');
  assert.equal(c.data.alreadyFinished, false, '取消进行中任务 alreadyFinished=false');
  assert.equal(c.data.progress, progressBefore, '进度停在中断处（不再前进）');
  assert.equal(c.data.result, null, '取消任务没有成片结果');
  assert.equal(c.data.error, null, '取消不是失败，error 为空');
  assert.ok(c.data.cancelledAt > 0, '记录 cancelledAt');
  assert.ok(c.data.log.some((l) => /已取消导出/.test(l)), '日志末尾有取消记录');

  // 进程树被真正终止
  await waitFor(() => !isAlive(pids.parentPid) && !isAlive(pids.childPid), 5000, 80);

  // 本次临时产物已清理
  assert.ok(!fs.existsSync(path.join(buildAbs, 'clips', 's1-partial.mp4')), '半成品片段已清理');
  assert.ok(!fs.existsSync(path.join(buildAbs, 'final-tmp.mp4')), 'final-tmp 已清理');
  assert.ok(!fs.existsSync(path.join(buildAbs, 'video-only.mp4')), 'video-only 已清理');
  assert.ok(!fs.existsSync(path.join(buildAbs, 'audio-final.wav')), 'audio-final 已清理');
  assert.ok(!fs.existsSync(path.join(buildAbs, 'concat.txt')), 'concat.txt 已清理');
  assert.ok(!fs.existsSync(path.join(buildAbs, 'tts-jobs.json')), 'tts-jobs.json 已清理');
  assert.ok(!fs.existsSync(path.join(buildAbs, 'tts-result.json')), 'tts-result.json 已清理');
  assert.ok(!fs.existsSync(path.join(buildAbs, 'timeline.json')), '中断的 timeline.json 已清理');
  assert.ok(!fs.existsSync(path.join(ROOT, 'build', 'cache', 'tts', 'cancel-fixture-new.mp3')), '本次新增 TTS 缓存已清理');
  assert.ok(!fs.existsSync(path.join(ROOT, 'public', 'generated', 'audio', 'cancel-fixture-new.wav')), '本次新增音轨已清理');
  assert.ok(!fs.existsSync(path.join(ROOT, 'build', 'web', 'jobs', id)), '任务暂存目录已清理');
  assert.ok(!fs.existsSync(path.join(ROOT, 'build', 'web', 'scripts', `${slug}--${theme}.json`)), '本次临时脚本已清理');

  // 旧缓存/旧成片原样保留，out/ 没有新增半成品
  assert.equal(fs.readFileSync(path.join(buildAbs, 'clips', 's1-keep.mp4'), 'utf-8'), 'OLD-CLIP-KEEP', '旧片段缓存未被动');
  assert.equal(fs.readFileSync(path.join(ROOT, 'build', 'cache', 'tts', 'cancel-fixture-old.mp3'), 'utf-8'), 'OLD-TTS', '旧 TTS 缓存未被动');
  assert.equal(fs.readFileSync(path.join(ROOT, 'public', 'generated', 'audio', 'cancel-fixture-old.wav'), 'utf-8'), 'OLD-WAV', '旧音轨未被动');
  assert.equal(fs.readFileSync(outAbs, 'utf-8'), 'OLD-EXISTING-VIDEO', 'out/ 既有成片内容未被破坏');
  assert.equal(fs.statSync(outAbs).mtimeMs, oldStat.mtimeMs, 'out/ 既有成片修改时间未变');
  assert.deepEqual(fs.readdirSync(path.join(ROOT, 'out')).sort(), outBefore, 'out/ 没有留下新的半成品');

  // 迟到的 close / 轮询等待后：状态仍是已取消，不会回写成「导出完成」
  await sleep(600);
  const later = (await getJob(base, id)).data;
  assert.equal(later.status, 'cancelled', '延迟后仍为 cancelled，不会变成 done');
  assert.equal(later.phase, 'cancelled');
  assert.equal(later.progress, progressBefore, '延迟后进度不再变化');
  assert.equal(later.result, null, '没有成片结果');
  assert.equal(later.error, null, '不会被改写成 error');

  // 重复取消不报错、幂等
  const c2 = await cancelJob(base, id);
  assert.equal(c2.status, 200, '重复取消仍返回 200');
  assert.equal(c2.data.status, 'cancelled');
  assert.equal(c2.data.alreadyFinished, true, '重复取消标记 alreadyFinished=true');

  // 取消后释放占用：/api/health 没有 active/queued
  const health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.jobs.active, null, '取消后串行槽位已释放');
  assert.equal(health.jobs.queued, 0, '队列为空');

  // 未知任务返回 404（不误报成功）
  const unknown = await cancelJob(base, 'no-such-job');
  assert.equal(unknown.status, 404);
});

/* ------------------------------------------------------------------ 集成测试 2：取消后可重新导出 */
test('集成：取消后释放占用并可重新导出成功；对已完成任务取消返回 200 且不回退状态', async (t) => {
  cleanupTestArtifacts();
  const {base, files} = await startServer(t);
  const slug = `${PREFIX}-redo`;
  const theme = 'pixel_grid_orange';
  const outAbs = path.join(ROOT, 'out', `${slug}--${theme}.mp4`);
  fs.mkdirSync(path.dirname(outAbs), {recursive: true});
  fs.writeFileSync(outAbs, 'OLD-EXISTING-VIDEO');

  // 第一次：挂起 → 取消
  const first = await submitExport(base, {name: slug, mode: 'hang'});
  assert.equal(first.status, 200);
  const id1 = first.data.id;
  await waitReady(files, base, id1);
  const c1 = await cancelJob(base, id1);
  assert.equal(c1.status, 200);
  assert.equal(c1.data.status, 'cancelled');
  assert.equal(fs.readFileSync(outAbs, 'utf-8'), 'OLD-EXISTING-VIDEO', '取消后旧成片仍在原位');
  const pids = JSON.parse(fs.readFileSync(files.pidFile, 'utf-8'));
  await waitFor(() => !isAlive(pids.parentPid) && !isAlive(pids.childPid), 5000, 80);

  // 第二次：同名重新导出（立即完成夹具）→ 成功落盘，覆盖旧成片
  try {
    fs.rmSync(files.readyFile, {force: true});
  } catch {
    // ignore
  }
  const second = await submitExport(base, {name: slug, mode: 'quick'});
  assert.equal(second.status, 200, `取消后可再次提交导出：${JSON.stringify(second.data)}`);
  const id2 = second.data.id;
  let done = null;
  await waitFor(async () => {
    const r = await getJob(base, id2);
    if (r.data.status === 'done') {
      done = r.data;
      return true;
    }
    if (r.data.status === 'error') throw new Error(`重新导出失败：${r.data.error}`);
    return false;
  }, 8000, 100);
  assert.equal(done.status, 'done');
  assert.equal(done.phase, 'done');
  assert.equal(done.progress, 100);
  assert.equal(done.result.file, `${slug}--${theme}.mp4`);
  assert.equal(done.result.bytes, 'FAKE-MP4-OK'.length);
  assert.equal(fs.readFileSync(outAbs, 'utf-8'), 'FAKE-MP4-OK', '重新导出成功后新成片才落到 out/');
  assert.ok(!fs.existsSync(path.join(ROOT, 'build', 'web', 'jobs', id2)), '成功后任务暂存目录已清理');

  // 对已完成任务再点取消：200 且保持 done，不报错
  const c2 = await cancelJob(base, id2);
  assert.equal(c2.status, 200);
  assert.equal(c2.data.status, 'done', '已完成任务取消后仍为 done');
  assert.equal(c2.data.alreadyFinished, true);
  assert.equal(fs.readFileSync(outAbs, 'utf-8'), 'FAKE-MP4-OK', '已完成成片不受影响');
});

/* ------------------------------------------------------------------ 集成测试 3：排队与串行保护 */
test('集成：同一时间只允许一个任务；排队任务可单独取消；取消运行中任务后自动接手下一任务', async (t) => {
  cleanupTestArtifacts();
  const {base, files} = await startServer(t);

  // 任务 A：挂起运行
  const a = await submitExport(base, {name: `${PREFIX}-q1`, mode: 'hang'});
  assert.equal(a.status, 200);
  const idA = a.data.id;
  await waitReady(files, base, idA);

  // 任务 B：排队中
  const b = await submitExport(base, {name: `${PREFIX}-q2`, mode: 'hang'});
  assert.equal(b.status, 200);
  const idB = b.data.id;
  let jobB = (await getJob(base, idB)).data;
  assert.equal(jobB.status, 'queued', '第二个任务进入排队');
  let health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.jobs.active, idA, '同时只有一个活动任务（A）');
  assert.equal(health.jobs.queued, 1, '队列中有 1 个等待任务（B）');

  // 取消排队中的 B：立即 cancelled，不影响 A
  const cb = await cancelJob(base, idB);
  assert.equal(cb.status, 200);
  assert.equal(cb.data.status, 'cancelled');
  assert.equal(cb.data.alreadyFinished, false);
  assert.ok(cb.data.log.some((l) => /排队中取消/.test(l)), '排队任务取消日志明确');
  assert.equal((await getJob(base, idA)).data.status, 'running', '取消排队任务后 A 继续运行');
  health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.jobs.active, idA);
  assert.equal(health.jobs.queued, 0, '取消排队任务后队列释放');

  // 任务 C：挂起排队（等 A 取消后自动接手）
  const c = await submitExport(base, {name: `${PREFIX}-q3`, mode: 'hang'});
  assert.equal(c.status, 200);
  const idC = c.data.id;
  assert.equal((await getJob(base, idC)).data.status, 'queued');
  // 清除 ready 标记（A 的）；C 真正启动时会重新写入
  fs.rmSync(files.readyFile, {force: true});
  fs.rmSync(files.pidFile, {force: true});

  // 取消运行中的 A → 立即释放并自动接手排队中的 C
  const ca = await cancelJob(base, idA);
  assert.equal(ca.status, 200);
  assert.equal(ca.data.status, 'cancelled');
  await waitFor(async () => (await getJob(base, idC)).data.status === 'running', 5000, 80);
  await waitReady(files, base, idC);
  health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.jobs.active, idC, '取消 A 后 C 自动接手成为唯一活动任务');
  const pidsC = JSON.parse(fs.readFileSync(files.pidFile, 'utf-8'));
  assert.ok(isAlive(pidsC.parentPid) && isAlive(pidsC.childPid), 'C 的进程树正常存活');

  // 取消 C 收尾
  const cc = await cancelJob(base, idC);
  assert.equal(cc.status, 200);
  assert.equal(cc.data.status, 'cancelled');
  await waitFor(() => !isAlive(pidsC.parentPid) && !isAlive(pidsC.childPid), 5000, 80);
  await sleep(300);
  health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.jobs.active, null, '全部取消后无活动任务');
  assert.equal(health.jobs.queued, 0, '全部取消后无排队任务');
  assert.equal((await getJob(base, idA)).data.status, 'cancelled', 'A 保持 cancelled');
  assert.equal((await getJob(base, idC)).data.status, 'cancelled', 'C 保持 cancelled');
});

/* ------------------------------------------------------------------ 发行清单与文档同步 */
test('发行清单与文档：新测试/夹具进入 release-check 与 pack-release，文档说明取消导出', () => {
  const rc = read(RELEASE_CHECK);
  const pr = read(PACK_RELEASE);
  const readme = read(path.join(ROOT, 'README.md'));
  const guide = read(path.join(ROOT, '使用指南.md'));
  const changelog = read(path.join(ROOT, 'CHANGELOG.md'));
  assert.ok(rc.includes('scripts/test-export-cancel.mjs'), 'release-check requiredFiles 含 test-export-cancel.mjs');
  assert.ok(rc.includes('scripts/test-fixtures/cancel-render-fixture.mjs'), 'release-check requiredFiles 含测试夹具');
  assert.ok(pr.includes('scripts/test-export-cancel.mjs'), 'pack-release REQUIRED 含 test-export-cancel.mjs');
  assert.ok(pr.includes('scripts/test-fixtures/cancel-render-fixture.mjs'), 'pack-release REQUIRED 含测试夹具');
  assert.ok(rc.includes('/cancel'), 'release-check 检查取消接口');
  assert.ok(rc.includes('btnCancelExport'), 'release-check 检查取消按钮');
  assert.ok(readme.includes('取消导出') && readme.includes('/api/jobs/:id/cancel'), 'README 说明取消导出与接口');
  assert.ok(guide.includes('取消导出'), '使用指南说明取消导出');
  assert.ok(changelog.includes('取消导出'), 'CHANGELOG 记录取消导出');
});
