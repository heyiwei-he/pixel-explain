import React, {useMemo} from 'react';
import {usePixel} from '../pixelContext';
import type {SceneSentence} from '../types';
import {wrapText} from '../utils/text';
import {captionCharFrames, easeOutCubic} from '../skin/motion';

const findSentence = (frame: number, fps: number, sentences: SceneSentence[]): SceneSentence | null => {
  for (const s of sentences) {
    const sf = Math.round(s.start * fps);
    const ef = Math.round(s.end * fps);
    if (frame >= sf && frame < ef) {
      return s;
    }
  }
  return null;
};

/**
 * 固定底栏字幕条，按主题包分发。字幕切换始终由真实音频时间戳驱动：
 * - pixel：深色硬边像素药丸（v1 原样）
 * - dark-keynote：底部居中深色半透明 toast，1px 浅描边 + 柔和阴影 + 强调色说话圆点，~0.16s 上浮淡入
 * - whiteboard：米白烧录标签（~90% 不透明）+ 手写体 + 强调色马克横线
 * - ascii-crt：底部 LOG 条：暗分隔线 + 反显 [LOG] + 提示符 > + 逐字打出（在句时间戳内完成）
 */
export const CaptionBar: React.FC<{frame: number}> = ({frame}) => {
  const {prop, theme, cfg} = usePixel();
  const C = cfg.caption;
  const c = theme.colors;
  const pack = theme.pack ?? 'pixel';
  const current = findSentence(frame, prop.fps, prop.scene.sentences);

  // 竖屏宽度收窄，暗色/白板/ASCII 字幕字号按 0.9 收敛；pixel 字号由 aspects 配置给出
  const isPortrait = prop.height > prop.width;
  const baseFontSize = pack === 'dark-keynote' ? 40 : pack === 'whiteboard' ? 44 : pack === 'ascii-crt' ? 44 : C.fontSize;
  const fontSize = isPortrait && pack !== 'pixel' ? Math.round(baseFontSize * 0.9) : baseFontSize;
  // 容量按“文本可用宽”估算：扣除各主题实际的左右内边距、首行标记/[LOG] 徽标与箭头占位，再留 1 字符余量。
  // 否则 flex 文本项的 min-content 会把字幕条撑出屏幕（竖屏宽度尤其紧）。
  const chromePx = pack === 'ascii-crt'
    ? (fontSize - 6) * 0.52 * 5 + 20 + fontSize * 0.6 + 14 * 2 // [LOG] 徽标 + › + 两个 14 gap
    : pack === 'dark-keynote'
      ? 30 * 2 + 10 + 14 // 圆点 + gap
      : pack === 'whiteboard'
        ? 30 * 2 + 46 + 18 // 手绘短横 + gap
        : C.padX * 2 + 12 + 22; // 像素方块 + gap
  const borderPx = pack === 'ascii-crt' ? 0 : pack === 'dark-keynote' ? 1 : pack === 'whiteboard' ? 2 : C.border;
  const textAvailW = C.maxWidth - chromePx - borderPx * 2;
  // 竖屏额外留 1 字符余量（像素字体标点/字宽估算偏紧）；横屏保持 v2 的 floor 结果
  const capacity = Math.max(12, Math.floor(textAvailW / fontSize) - (isPortrait ? 1 : 0));

  const fullLines = useMemo(() => {
    if (!current) {
      return [];
    }
    return wrapText(current.text, capacity, C.maxLines, false);
  }, [current, capacity, C.maxLines]);

  if (!current || fullLines.length === 0) {
    return null;
  }

  const sf = Math.round(current.start * prop.fps);
  const age = frame - sf;

  /* ---------------- dark-keynote toast ---------------- */
  if (pack === 'dark-keynote') {
    const enter = easeOutCubic(Math.min(1, age / 5));
    return (
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: C.bottom,
          display: 'flex',
          justifyContent: 'center',
          zIndex: 30,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            maxWidth: C.maxWidth,
            backgroundColor: c.captionBg,
            color: c.captionText,
            borderRadius: 16,
            border: '1px solid rgba(255,255,255,0.10)',
            boxShadow: '0 18px 50px rgba(0,0,0,0.45)',
            padding: '15px 30px',
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            opacity: enter,
            transform: `translateY(${(1 - enter) * 12}px)`,
            backdropFilter: 'blur(8px)',
          }}
        >
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              backgroundColor: c.accent,
              boxShadow: `0 0 10px ${c.accent}aa`,
              flexShrink: 0,
            }}
          />
          <div
            style={{
              flex: 1,
              minWidth: 0,
              fontFamily: theme.fonts.cjk,
              fontWeight: 500,
              fontSize,
              lineHeight: 1.32,
              textAlign: 'center',
              whiteSpace: 'pre',
              letterSpacing: 0.2,
            }}
          >
            {fullLines.join('\n')}
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- whiteboard burned label ---------------- */
  if (pack === 'whiteboard') {
    const enter = easeOutCubic(Math.min(1, age / 5));
    return (
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: C.bottom,
          display: 'flex',
          justifyContent: 'center',
          zIndex: 30,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            maxWidth: C.maxWidth,
            backgroundColor: c.captionBg,
            color: c.captionText,
            borderRadius: 20,
            border: '2px solid rgba(35,38,44,0.14)',
            boxShadow: '0 10px 26px rgba(35,38,44,0.14)',
            padding: '14px 30px 16px',
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            gap: 18,
            opacity: enter,
            transform: `scale(${0.97 + 0.03 * enter})`,
          }}
        >
          <span
            style={{
              width: 46,
              height: 9,
              borderRadius: 5,
              backgroundColor: c.accent,
              flexShrink: 0,
              transform: 'rotate(-3deg)',
              boxShadow: '0 2px 0 rgba(35,38,44,0.12)',
            }}
          />
          <div
            style={{
              flex: 1,
              minWidth: 0,
              fontFamily: theme.fonts.cjk,
              fontSize,
              lineHeight: 1.3,
              textAlign: 'center',
              whiteSpace: 'pre',
            }}
          >
            {fullLines.join('\n')}
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- ascii-crt LOG strip ---------------- */
  if (pack === 'ascii-crt') {
    const ef = Math.round(current.end * prop.fps);
    const durationFrames = Math.max(1, ef - sf);
    const totalChars = Array.from(current.text).length;
    const perChar = captionCharFrames(durationFrames, totalChars, 1);
    const shown = Math.min(totalChars, Math.max(0, Math.floor(age / perChar) + 1));
    const typed = Array.from(current.text).slice(0, shown).join('');
    const typedLines = wrapText(typed, capacity, C.maxLines, false);
    const typing = shown < totalChars;
    const ruleCols = Math.floor(C.maxWidth / (fontSize * 0.5));
    return (
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: C.bottom,
          display: 'flex',
          justifyContent: 'center',
          zIndex: 30,
          pointerEvents: 'none',
        }}
      >
        <div style={{width: C.maxWidth, maxWidth: '100%'}}>
          <div
            style={{
              fontFamily: "'VT323',monospace",
              fontSize: 22,
              color: c.inkMute,
              whiteSpace: 'pre',
              overflow: 'hidden',
              marginBottom: 8,
            }}
          >
            {'─'.repeat(ruleCols)}
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 14,
              fontFamily: theme.fonts.cjk,
              fontSize,
              lineHeight: 1.28,
              color: c.captionText,
              textShadow: `0 0 8px ${c.accent}66`,
            }}
          >
            <span
              style={{
                background: c.accent,
                color: '#140D02',
                fontFamily: "'VT323',monospace",
                fontSize: fontSize - 6,
                lineHeight: 1.25,
                padding: '2px 10px',
                fontWeight: 700,
                flexShrink: 0,
                marginTop: 2,
              }}
            >
              [LOG]
            </span>
            <span
              style={{
                fontFamily: "'VT323',monospace",
                color: c.accent,
                fontSize,
                lineHeight: 1.28,
                flexShrink: 0,
              }}
            >
              &gt;
            </span>
            <div style={{whiteSpace: 'pre', flex: 1, minWidth: 0}}>
              {typedLines.join('\n')}
              {typing ? (
                <span
                  style={{
                    display: 'inline-block',
                    width: fontSize * 0.52,
                    height: fontSize * 0.92,
                    background: c.accent,
                    verticalAlign: '-0.12em',
                    marginLeft: 2,
                    boxShadow: `0 0 8px ${c.accent}`,
                  }}
                />
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- pixel（v1 原样） ---------------- */
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: C.bottom,
        display: 'flex',
        justifyContent: 'center',
        zIndex: 30,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          maxWidth: C.maxWidth,
          backgroundColor: c.captionBg,
          color: c.captionText,
          borderRadius: C.radius,
          border: `${C.border}px solid ${c.captionBorder}`,
          boxShadow: `${C.shadow}px ${C.shadow}px 0 ${c.captionShadow}`,
          padding: `${C.padY}px ${C.padX}px`,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          gap: 22,
        }}
      >
        <span style={{display: 'inline-block', width: 12, height: 12, backgroundColor: c.accent, flexShrink: 0}} />
        <div
          style={{
            flex: 1,
            minWidth: 0,
            fontFamily: theme.fonts.cjk,
            fontSize: C.fontSize,
            lineHeight: C.lineHeight,
            textAlign: 'center',
            whiteSpace: 'pre',
            letterSpacing: 0.5,
          }}
        >
          {fullLines.join('\n')}
        </div>
      </div>
    </div>
  );
};
