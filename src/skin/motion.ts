/**
 * 非像素主题的确定性动效曲线（纯 frame 计算，无随机、无 CSS transition）。
 * - dark_keynote：快出 + 一次小回弹（back s≈1.3），立刻停稳。
 * - whiteboard：慢-快-慢手写速度曲线 u - sin(2πu)/2π × 0.8。
 * - ascii_crt：逐字/逐词离散跳出（由调用方按帧切分）。
 */

export const clamp01 = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);

/** 线性进度 0..1（delay 前 0，duration 后 1） */
export const progress = (frame: number, delay: number, duration: number): number => {
  if (frame < delay || duration <= 0) {
    return frame < delay ? 0 : 1;
  }
  return clamp01((frame - delay) / duration);
};

/** easeOutCubic：快出 */
export const easeOutCubic = (u: number): number => 1 - Math.pow(1 - clamp01(u), 3);

/** easeOutBack：快出后一次小过冲；s=1.3 为暗色发布风格的轻回弹 */
export const easeOutBack = (u: number, s = 1.3): number => {
  const x = clamp01(u) - 1;
  const c1 = s;
  const c3 = c1 + 1;
  return 1 + c3 * x * x * x + c1 * x * x;
};

/** 白板手写速度：慢-快-慢（u - sin(2πu)/(2π) × 0.8），返回 0..1 的书写进度 */
export const writeSpeed = (u: number): number => {
  const x = clamp01(u);
  return x - (Math.sin(2 * Math.PI * x) / (2 * Math.PI)) * 0.8;
};

/** 逐字显现：返回已显现字符数（每 charFrames 帧一个，离散） */
export const typedCount = (frame: number, delay: number, total: number, charFrames: number): number => {
  if (frame < delay) {
    return 0;
  }
  const f = Math.max(1, charFrames);
  return Math.min(total, Math.floor((frame - delay) / f) + 1);
};

/** 一句话可用帧数内，逐字打出所需的每字帧数（保证在句时间戳内打完） */
export const captionCharFrames = (durationFrames: number, chars: number, minFrames = 1): number => {
  if (chars <= 0) {
    return 1;
  }
  return Math.max(minFrames, Math.floor(durationFrames / chars));
};
