/**
 * 阶梯帧率动效工具：所有动画只取离散档位 + 整数像素位移，
 * 不使用 CSS transition / 缓动曲线，保证像素风“弹入 / 跳动”的干脆感与逐帧确定性。
 */

export interface StepOpts {
  delay?: number;
  steps?: number;
  stepFrames?: number;
}

/** 阶梯进度：0 → 1，共 steps 档；delay 之前为 0，结束后恒为 1 */
export const steppedProgress = (frame: number, {delay = 0, steps = 6, stepFrames = 2}: StepOpts = {}): number => {
  if (frame < delay) {
    return 0;
  }
  const total = steps * stepFrames;
  if (frame >= delay + total) {
    return 1;
  }
  return Math.ceil((frame - delay) / stepFrames) / steps;
};

/** 离散弹入缩放序列：0.72 → 0.88 → 0.98 → 1.06 → 1.0（之后恒 1） */
const POP_SEQUENCE = [0.72, 0.86, 0.96, 1.06, 1.0];

export const popScale = (frame: number, delay: number, stepFrames = 2): number => {
  if (frame < delay) {
    return 0;
  }
  const idx = Math.floor((frame - delay) / stepFrames);
  return idx >= POP_SEQUENCE.length ? 1 : POP_SEQUENCE[idx];
};

/** 离散滑入位移（px）：dist → dist*0.55 → dist*0.2 → 0 */
export const slideInOffset = (frame: number, delay: number, dist: number, stepFrames = 2): number => {
  if (frame < delay) {
    return dist;
  }
  const idx = Math.floor((frame - delay) / stepFrames);
  const seq = [1, 0.55, 0.2, 0];
  return Math.round(dist * seq[Math.min(idx, seq.length - 1)]);
};

/** 台阶式上下浮动：返回整数像素偏移 */
export const stepBob = (frame: number, delay: number, amp = 8, stepFrames = 6, period = 4): number => {
  if (frame < delay) {
    return 0;
  }
  const seq = [0, -0.5, -1, -0.5];
  const idx = Math.floor((frame - delay) / stepFrames) % period;
  return Math.round(seq[idx] * amp);
};

/** 眨眼窗口：每 period 帧里取前 hold 帧 */
export const isBlink = (frame: number, period = 104, hold = 8, offset = 0): boolean => {
  const t = frame - offset;
  if (t < 0) {
    return false;
  }
  return t % period < hold;
};

/** 阶梯脉冲：0..1 的离散值循环（用于按钮呼吸、装饰闪烁） */
export const stepPulse = (frame: number, delay: number, period: number, stepFrames = 3): number => {
  if (frame < delay) {
    return 0;
  }
  const t = Math.floor((frame - delay) / stepFrames);
  const p = Math.floor(period / stepFrames);
  return (t % p) / Math.max(p - 1, 1);
};
