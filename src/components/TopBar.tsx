import React from 'react';
import {usePixel, withAlpha} from '../pixelContext';
import {isBlink} from '../utils/anim';
import {textUnits} from '../utils/text';
import {Sprite} from './Sprite';

/** 超长章节名时确定性缩字号，避免顶栏裁切；正常字数返回 base。 */
const fitSectionFont = (text: string, base: number, availWidth: number, letterSpacingEm = 0, min = 13): number => {
  const chars = Array.from(text).length;
  const u = Math.max(textUnits(text, false), 0.001);
  let fs = base;
  while (fs > min && u * fs + chars * fs * letterSpacingEm > availWidth) {
    fs -= 1;
  }
  return fs;
};

/**
 * 固定顶栏，按主题包分发：
 * - pixel：像素猫头像 + 硬边品牌 + 章节标签（v1 原样）
 * - dark-keynote：发丝分隔线、小光点 + Inter 字标、mono 章节标签
 * - whiteboard：手写品牌 + 手绘下划线、手写章节
 * - ascii-crt：反显标签 + 等宽字标 + 字符分隔线
 */
export const TopBar: React.FC<{frame: number; section: string}> = ({frame, section}) => {
  const {theme, cfg, prop} = usePixel();
  const c = theme.colors;
  const B = cfg.topBar;
  const pack = theme.pack ?? 'pixel';
  const blink = isBlink(frame, 116, 8, 30);

  /* ---------------- dark-keynote ---------------- */
  if (pack === 'dark-keynote') {
    const sectionFs = fitSectionFont(section, 19, B.sectionMaxWidth - 36, 0.08);
    return (
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          right: 0,
          height: B.height,
          paddingLeft: B.padLeft,
          paddingRight: B.padRight,
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 20,
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
          <div
            style={{
              width: 30,
              height: 30,
              borderRadius: 9,
              background: 'linear-gradient(180deg,#1B2230,#10141D)',
              border: '1px solid rgba(255,255,255,0.10)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div style={{width: 9, height: 9, borderRadius: '50%', background: c.accent, boxShadow: `0 0 10px ${c.accent}`}} />
          </div>
          <div
            style={{
              fontFamily: theme.fonts.latin,
              fontWeight: 600,
              fontSize: 22,
              letterSpacing: '0.14em',
              color: c.ink,
            }}
          >
            {theme.brand}
          </div>
        </div>
        <div
          style={{
            maxWidth: B.sectionMaxWidth,
            border: '1px solid rgba(255,255,255,0.10)',
            background: 'rgba(255,255,255,0.03)',
            borderRadius: 9,
            padding: '9px 18px',
            boxSizing: 'border-box',
            fontFamily: "'JetBrains Mono','Consolas',monospace",
            fontSize: sectionFs,
            letterSpacing: '0.08em',
            color: c.inkSoft,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {section}
        </div>
      </div>
    );
  }

  /* ---------------- whiteboard ---------------- */
  if (pack === 'whiteboard') {
    const sectionFs = fitSectionFont(section, 28, B.sectionMaxWidth, 0, 16);
    return (
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          right: 0,
          height: B.height,
          paddingLeft: B.padLeft,
          paddingRight: B.padRight,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 20,
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', gap: 16}}>
          <svg width="34" height="34" viewBox="0 0 48 48" style={{display: 'block'}}>
            <rect x="8" y="14" width="26" height="18" rx="3" fill="none" stroke={c.ink} strokeWidth="3" />
            <path d="M34 20l7-4v16l-7-4" fill={c.accent} stroke={c.ink} strokeWidth="3" strokeLinejoin="round" />
          </svg>
          <div style={{position: 'relative'}}>
            <div
              style={{
                fontFamily: theme.fonts.latin,
                fontSize: 30,
                color: c.ink,
                lineHeight: 1,
                letterSpacing: 1,
              }}
            >
              {theme.brand}
            </div>
            <svg width="150" height="10" viewBox="0 0 150 10" style={{position: 'absolute', left: 0, bottom: -8}}>
              <path d="M2 6 C 40 1, 90 9, 148 4" fill="none" stroke={c.accent} strokeWidth="4" strokeLinecap="round" opacity="0.8" />
            </svg>
          </div>
        </div>
        <div
          style={{
            maxWidth: B.sectionMaxWidth,
            fontFamily: theme.fonts.cjk,
            fontSize: sectionFs,
            color: c.inkSoft,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            paddingBottom: 6,
            borderBottom: `3px solid ${c.accent}`,
            borderRadius: 4,
          }}
        >
          {section}
        </div>
      </div>
    );
  }

  /* ---------------- ascii_crt ---------------- */
  if (pack === 'ascii-crt') {
    const sectionFs = fitSectionFont(section, 26, B.sectionMaxWidth, 0, 15);
    // 分隔线列数按实际画幅宽度估算（VT323 等宽字宽约 0.5em），16:9 与旧公式一致
    const ruleCols = Math.floor((prop.width - B.padLeft * 2) / (26 * 0.5));
    return (
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          right: 0,
          height: B.height,
          paddingLeft: B.padLeft,
          paddingRight: B.padRight,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 20,
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
          <span
            style={{
              background: c.accent,
              color: '#140D02',
              fontFamily: "'VT323',monospace",
              fontSize: 24,
              lineHeight: 1,
              padding: '4px 10px 2px',
              fontWeight: 700,
            }}
          >
            [PXL]
          </span>
          <span
            style={{
              fontFamily: theme.fonts.latin,
              fontSize: 28,
              color: c.ink,
              letterSpacing: 2,
              textShadow: `0 0 8px ${c.accent}66`,
            }}
          >
            {theme.brand}
          </span>
        </div>
        <div
          style={{
            maxWidth: B.sectionMaxWidth,
            fontFamily: theme.fonts.cjk,
            fontSize: sectionFs,
            color: c.inkSoft,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {section}
        </div>
        <div
          style={{
            position: 'absolute',
            left: B.padLeft,
            right: B.padRight,
            bottom: 10,
            fontFamily: "'VT323',monospace",
            fontSize: 22,
            color: c.inkMute,
            whiteSpace: 'pre',
            overflow: 'hidden',
          }}
        >
          {'─'.repeat(ruleCols)}
        </div>
      </div>
    );
  }

  /* ---------------- pixel（v1 原样） ---------------- */
  const pixelSectionFs = fitSectionFont(
    section,
    B.sectionSize,
    B.sectionMaxWidth - B.sectionPadX * 2 - 12 - 14,
    0,
    15,
  );
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        right: 0,
        height: B.height,
        paddingLeft: B.padLeft,
        paddingRight: B.padRight,
        backgroundColor: c.bg,
        borderBottom: `4px solid ${c.ink}`,
        boxShadow: `0 6px 0 ${withAlpha(c.ink, 0.14)}`,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        zIndex: 20,
      }}
    >
      <div style={{display: 'flex', alignItems: 'center', gap: B.avatarGap}}>
        <div
          style={{
            width: B.avatarBox,
            height: B.avatarBox,
            backgroundColor: c.paper,
            border: `${B.avatarBorder}px solid ${c.ink}`,
            boxShadow: `${B.avatarShadow}px ${B.avatarShadow}px 0 ${c.ink}`,
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Sprite id={theme.mascot.avatar} scale={B.avatarScale} blink={blink} />
        </div>
        <div style={{display: 'flex', alignItems: 'center', gap: 12}}>
          <div style={{width: B.brandDot, height: B.brandDot, backgroundColor: c.accent}} />
          <div
            style={{
              fontFamily: theme.fonts.latin,
              fontSize: B.brandSize,
              lineHeight: 1,
              color: c.ink,
              letterSpacing: 1,
              whiteSpace: 'nowrap',
            }}
          >
            {theme.brand}
          </div>
        </div>
      </div>

      <div
        style={{
          maxWidth: B.sectionMaxWidth,
          backgroundColor: c.accent,
          color: c.ink,
          border: `${B.sectionBorder}px solid ${c.ink}`,
          boxShadow: `${B.sectionShadow}px ${B.sectionShadow}px 0 ${c.ink}`,
          padding: `${B.sectionPadY}px ${B.sectionPadX}px`,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          fontFamily: theme.fonts.cjk,
          fontSize: pixelSectionFs,
          lineHeight: 1,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
        }}
      >
        <span style={{display: 'inline-block', width: 12, height: 12, backgroundColor: c.ink, flexShrink: 0}} />
        <span style={{overflow: 'hidden', textOverflow: 'ellipsis'}}>{section}</span>
      </div>
    </div>
  );
};
