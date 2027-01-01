/**
 * 版式相关的纯函数：字宽估算、自动换行、字号自适应。
 * 渲染端确定性使用（不依赖 DOM 测量），保证同一脚本在任意机器上排版一致。
 */

export const isCJK = (ch: string): boolean => /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]/.test(ch);

/**
 * 估算字符串宽度（单位：em）。
 * latinStack=true 时按 Press Start 2P 等宽方块字估算（ASCII 也接近 1em）；
 * 否则按 Fusion Pixel 比例字估算（ASCII 约 0.58em）。
 */
export const textUnits = (text: string, latinStack = false): number => {
  let u = 0;
  for (const ch of Array.from(text)) {
    if (ch === ' ') {
      u += latinStack ? 0.5 : 0.4;
    } else if (isCJK(ch)) {
      u += 1;
    } else if (latinStack) {
      u += 1;
    } else {
      u += 0.6;
    }
  }
  return u;
};

/** 在候选字号中挑一个能让 text 单行放进 maxWidth 的最大字号 */
export const fitFontSize = (text: string, steps: number[], maxWidth: number, latinStack = false): number => {
  const u = Math.max(textUnits(text, latinStack), 0.001);
  for (const size of steps) {
    if (u * size <= maxWidth) {
      return size;
    }
  }
  return steps[steps.length - 1];
};

interface Token {
  text: string;
  units: number;
  breakableBefore: boolean;
}

const tokenize = (text: string, latinStack: boolean): Token[] => {
  const tokens: Token[] = [];
  const chars = Array.from(text);
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    if (ch === ' ') {
      tokens.push({text: ' ', units: textUnits(' ', latinStack), breakableBefore: true});
      i += 1;
    } else if (!isCJK(ch) && /[A-Za-z0-9_\-+./:%]/.test(ch)) {
      // 连续 ASCII 单词保持完整
      let word = '';
      while (i < chars.length && /[A-Za-z0-9_\-+./:%]/.test(chars[i])) {
        word += chars[i];
        i += 1;
      }
      tokens.push({text: word, units: textUnits(word, latinStack), breakableBefore: true});
    } else {
      tokens.push({text: ch, units: textUnits(ch, latinStack), breakableBefore: true});
      i += 1;
    }
  }
  return tokens;
};

/**
 * 贪心换行：最多 maxLines 行，每行不超过 maxUnits（单位 em）；超出则末行省略号截断。
 */
export const wrapText = (text: string, maxUnits: number, maxLines: number, latinStack = false): string[] => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) {
    return [''];
  }
  const tokens = tokenize(clean, latinStack);
  const lines: string[] = [];
  let line = '';
  let lineUnits = 0;

  const pushLine = () => {
    lines.push(line.replace(/\s+$/, ''));
    line = '';
    lineUnits = 0;
  };

  for (const tk of tokens) {
    const wouldOverflow = lineUnits + tk.units > maxUnits;
    if (wouldOverflow && line.length > 0) {
      pushLine();
      if (tk.text === ' ') {
        continue;
      }
    }
    if (tk.units > maxUnits) {
      // 单词本身比整行还宽：按字符硬切
      for (const c of Array.from(tk.text)) {
        const cu = textUnits(c, latinStack);
        if (lineUnits + cu > maxUnits && line.length > 0) {
          pushLine();
        }
        line += c;
        lineUnits += cu;
      }
      continue;
    }
    line += tk.text;
    lineUnits += tk.units;
  }
  if (line.trim().length > 0) {
    pushLine();
  }
  if (lines.length === 0) {
    lines.push('');
  }
  if (lines.length <= maxLines) {
    return lines;
  }
  // 截断：保留前 maxLines 行，末行加省略号
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  const ellipsis = '…';
  const ellUnits = textUnits(ellipsis, latinStack);
  while (last.length > 0 && textUnits(last, latinStack) + ellUnits > maxUnits) {
    last = Array.from(last).slice(0, -1).join('');
  }
  kept[maxLines - 1] = last.trimEnd() + ellipsis;
  return kept;
};
