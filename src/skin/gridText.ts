/**
 * 等宽字符网格工具（ascii_crt）：
 * 中文/全角字符占 2 列，ASCII 占 1 列；按列宽贪心换行并补齐右侧空格，
 * 让 ┌─┐ / │…│ / └─┘ 边框严格对齐。
 */
import {isCJK} from '../utils/text';

export const charCols = (ch: string): number => (isCJK(ch) ? 2 : 1);

export const displayWidth = (text: string): number =>
  Array.from(text).reduce((n, ch) => n + charCols(ch), 0);

/** 按最大列数换行（尽量在空格/ASCII 词边界断行），返回每行字符串（不含补齐） */
export const wrapCols = (text: string, maxCols: number): string[] => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) {
    return [''];
  }
  const lines: string[] = [];
  let line = '';
  let width = 0;
  const push = () => {
    lines.push(line.replace(/\s+$/, ''));
    line = '';
    width = 0;
  };
  const chars = Array.from(clean);
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    const w = charCols(ch);
    if (ch === ' ') {
      if (width + 1 > maxCols) {
        push();
      } else {
        line += ch;
        width += 1;
      }
      i += 1;
      continue;
    }
    // 连续 ASCII 单词尽量整体放下
    if (!isCJK(ch) && /[A-Za-z0-9_\-+./:%]/.test(ch)) {
      let word = '';
      while (i < chars.length && /[A-Za-z0-9_\-+./:%]/.test(chars[i])) {
        word += chars[i];
        i += 1;
      }
      const ww = displayWidth(word);
      if (width > 0 && width + 1 + ww > maxCols) {
        push();
      }
      if (ww > maxCols) {
        // 单词本身超宽：硬切
        for (const c of Array.from(word)) {
          if (width + charCols(c) > maxCols && line) {
            push();
          }
          line += c;
          width += charCols(c);
        }
      } else {
        if (width > 0) {
          line += ' ';
          width += 1;
        }
        line += word;
        width += ww;
      }
      continue;
    }
    if (width + w > maxCols && line) {
      push();
    }
    line += ch;
    width += w;
    i += 1;
  }
  if (line.trim().length > 0 || lines.length === 0) {
    push();
  }
  return lines;
};

/** 右侧补空格到指定显示列宽 */
export const padCols = (text: string, cols: number): string => {
  const w = displayWidth(text);
  if (w >= cols) {
    return text;
  }
  return text + ' '.repeat(cols - w);
};

export interface AsciiBoxLines {
  top: string;
  bottom: string;
  rows: string[];
}

/**
 * 生成字符边框。内容行需已按 cols 换行；rows 为内部文本行。
 * 若 fillRows>0，在内容下方补空行，使盒子达到目标行数（固定高度）。
 */
export const asciiBox = (contentLines: string[], cols: number, fillRows = 0): AsciiBoxLines => {
  const inner = Math.max(cols, 1);
  const top = '┌' + '─'.repeat(inner) + '┐';
  const bottom = '└' + '─'.repeat(inner) + '┘';
  const rows: string[] = [];
  const all = [...contentLines];
  while (all.length < fillRows) {
    all.push('');
  }
  for (const ln of all) {
    rows.push('│' + padCols(ln, inner) + '│');
  }
  return {top, bottom, rows};
};

/** 由像素宽与字号估算可用列数（VT323 等宽 ASCII 字宽 ≈ 0.5em，中文=1em） */
export const pxToCols = (pxWidth: number, fontSize: number): number =>
  Math.max(8, Math.floor(pxWidth / (fontSize * 0.5)));
