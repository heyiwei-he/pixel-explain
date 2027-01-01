#!/usr/bin/env node
/**
 * 测试夹具：模拟 scripts/render.mjs 的导出子进程，用于自动化验证「取消导出」的后端语义。
 * 不参与真实渲染，也不在正常 npm run web / render 中使用；由 scripts/test-export-cancel.mjs 通过
 * PIXEL_WEB_RENDER_ENTRY 临时替换渲染入口。
 *
 * 环境变量：
 *   CANCEL_FIXTURE_PID_FILE    写出 {parentPid, childPid} 的路径（验证进程树被杀）
 *   CANCEL_FIXTURE_READY_FILE  ready 标记文件（测试据此确认挂起任务已进入渲染阶段）
 *   CANCEL_FIXTURE_ARGV_FILE   写出本次 argv 的路径（验证 --out 指向任务暂存目录而非 out/）
 *
 * 脚本 JSON 的 subtitle 标记（由测试传入，避免引入额外字段）：
 *   '__QUICK__' —— 立即把合法占位内容写到 --out 指定暂存路径并以 0 退出，用于验证取消后可重新导出
 *   其余（含 '__HANG__'，默认）—— 写进度日志、生成半成品片段/中间文件后挂起（含一个子进程，模拟 TTS/FFmpeg/Chrome 子进程树）
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');

const argv = process.argv.slice(2);
const argOf = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : null;
};
const scriptPath = argOf('script');
const outPath = argOf('out');

const rawScript = scriptPath && fs.existsSync(scriptPath) ? JSON.parse(fs.readFileSync(scriptPath, 'utf-8')) : {};
const mode = rawScript.scenes?.[0]?.subtitle === '__QUICK__' ? 'quick' : 'hang';

if (process.env.CANCEL_FIXTURE_ARGV_FILE) {
  fs.writeFileSync(process.env.CANCEL_FIXTURE_ARGV_FILE, JSON.stringify(argv, null, 2));
}

const log = (line) => process.stdout.write(line + '\n');

if (mode === 'quick') {
  log('[1/6] 脚本 quick-fixture');
  log('[2/6] 场景 1 个');
  log('[3/6] TTS 合成跳过（夹具）');
  log('[4/6] Remotion 渲染片段（夹具）');
  log('    · s1 渲染中 100%');
  log('[5/6] FFmpeg 拼接与封装（夹具）');
  log('[6/6] 成片校验通过');
  fs.mkdirSync(path.dirname(outPath), {recursive: true});
  fs.writeFileSync(outPath, 'FAKE-MP4-OK');
  log('✓ 完成');
  process.exit(0);
}

// ---- hang 模式
const scriptKey = path.basename(scriptPath, '.json');
const buildDir = path.join(ROOT, 'build', scriptKey);
const clipsDir = path.join(buildDir, 'clips');
const cacheDir = path.join(ROOT, 'build', 'cache', 'tts');
const audioDir = path.join(ROOT, 'public', 'generated', 'audio');
for (const d of [clipsDir, cacheDir, audioDir]) fs.mkdirSync(d, {recursive: true});

// 模拟本次渲染新生成的片段与中间产物（取消后应被清理）
fs.writeFileSync(path.join(clipsDir, 's1-partial.mp4'), 'PARTIAL-CLIP');
fs.writeFileSync(path.join(buildDir, 'final-tmp.mp4'), 'PARTIAL-FINAL');
fs.writeFileSync(path.join(buildDir, 'video-only.mp4'), 'PARTIAL-VIDEO');
fs.writeFileSync(path.join(buildDir, 'audio-final.wav'), 'PARTIAL-AUDIO');
fs.writeFileSync(path.join(buildDir, 'concat.txt'), 'PARTIAL-CONCAT');
fs.writeFileSync(path.join(buildDir, 'tts-jobs.json'), '{}');
fs.writeFileSync(path.join(buildDir, 'tts-result.json'), '{}');
fs.writeFileSync(path.join(buildDir, 'timeline.json'), '{"partial":true}');
fs.writeFileSync(path.join(cacheDir, 'cancel-fixture-new.mp3'), 'NEW-TTS');
fs.writeFileSync(path.join(audioDir, 'cancel-fixture-new.wav'), 'NEW-WAV');

// 模拟 TTS / FFmpeg / Remotion Chrome 之类的下级子进程
const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {stdio: 'ignore', windowsHide: true});

log('[1/6] 脚本 hang-fixture');
log('[2/6] 场景 1 个');
log('[3/6] TTS 合成 1 个场景（取消夹具）…');
log('[4/6] Remotion 渲染片段：s1…');
log('    · s1 渲染中 41%');

if (process.env.CANCEL_FIXTURE_PID_FILE) {
  fs.writeFileSync(
    process.env.CANCEL_FIXTURE_PID_FILE,
    JSON.stringify({parentPid: process.pid, childPid: child.pid}),
  );
}
if (process.env.CANCEL_FIXTURE_READY_FILE) {
  fs.writeFileSync(process.env.CANCEL_FIXTURE_READY_FILE, String(process.pid));
}

// 保持挂起，等待被取消（taskkill /T /F 或 SIGKILL 结束整个进程树）
const timer = setInterval(() => {}, 1000);
process.on('SIGTERM', () => {
  clearInterval(timer);
  process.exit(143);
});
