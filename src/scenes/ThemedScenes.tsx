import React from 'react';
import {usePixel} from '../pixelContext';
import type {
  CardData,
  CompareCardsData,
  MetaphorUiData,
  SceneData,
  SectionTitleData,
  SummaryData,
  TimelineMeta,
} from '../types';
import {fitFontSize, textUnits, wrapText} from '../utils/text';
import {easeOutBack, easeOutCubic, progress, typedCount, writeSpeed} from '../skin/motion';
import {AsciiGlyph, LineGlyph, NativeMascot} from '../skin/NativeArt';
import {wrapCols} from '../skin/gridText';

/* ================================================================== 通用 */

type FrameProps = {frame: number; delay: number; dur?: number; fromY?: number; scaleFrom?: number};

const enterStyle = ({frame, delay, dur = 14, fromY = 24, scaleFrom = 0.96}: FrameProps): React.CSSProperties => {
  const u = progress(frame, delay, dur);
  const e = easeOutBack(u);
  return {
    opacity: u <= 0 ? 0 : Math.min(1, u * 1.6),
    transform: `translateY(${(1 - e) * fromY}px) scale(${scaleFrom + (1 - scaleFrom) * e})`,
  };
};

/** 白板逐字写出（慢-快-慢），带确定性旋转/基线抖动；当前字后附笔尖 */
const WriteText: React.FC<{
  lines: string[];
  fontSize: number;
  frame: number;
  delay: number;
  perChar?: number;
  color: string;
  lineHeight?: number;
}> = ({lines, fontSize, frame, delay, perChar = 3, color, lineHeight = 1.28}) => {
  const total = lines.reduce((n, l) => n + Array.from(l).length, 0);
  const shown = typedCount(frame, delay, total, perChar);
  let globalIdx = 0;
  let activeLine = -1;
  const lineStart: number[] = [];
  lines.forEach((l) => {
    lineStart.push(globalIdx);
    globalIdx += Array.from(l).length;
  });
  if (shown < total) {
    for (let i = 0; i < lines.length; i++) {
      const end = lineStart[i] + Array.from(lines[i]).length;
      if (shown >= lineStart[i] && shown < end) {
        activeLine = i;
        break;
      }
    }
  }
  let cursor = 0;
  return (
    <div style={{fontFamily: "'Architects Daughter','KaiTi','STKaiti',cursive", color, fontSize, lineHeight}}>
      {lines.map((line, li) => {
        const chars = Array.from(line);
        return (
          <div key={li} style={{height: fontSize * lineHeight, whiteSpace: 'pre'}}>
            {chars.map((ch) => {
              const my = cursor++;
              const visible = my < shown;
              const h = (ch.codePointAt(0) ?? 0) * 31 + my * 17;
              const rot = (((h % 9) + 9) % 9 - 4) * 0.35;
              const dy = (((h >> 3) % 5) - 2) * 0.5;
              return (
                <span
                  key={my}
                  style={{
                    display: 'inline-block',
                    visibility: visible ? 'visible' : 'hidden',
                    transform: `rotate(${rot}deg) translateY(${dy}px)`,
                  }}
                >
                  {ch === ' ' ? '\u00A0' : ch}
                </span>
              );
            })}
            {activeLine === li ? (
              <svg
                width={fontSize * 0.5}
                height={fontSize * 0.7}
                viewBox="0 0 20 28"
                style={{display: 'inline-block', verticalAlign: '-0.18em', marginLeft: 2}}
              >
                <path d="M3 25 L10 4 L17 25 Z" fill={color} opacity="0.85" />
              </svg>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};

/** 终端逐字打字（保留整行占位，块状光标） */
const TypeText: React.FC<{
  lines: string[];
  fontSize: number;
  frame: number;
  delay: number;
  perChar?: number;
  color: string;
  lineHeight?: number;
  cursorColor?: string;
}> = ({lines, fontSize, frame, delay, perChar = 1, color, lineHeight = 1.2, cursorColor}) => {
  const total = lines.reduce((n, l) => n + Array.from(l).length, 0);
  const shown = typedCount(frame, delay, total, perChar);
  let idx = 0;
  return (
    <div style={{fontFamily: "'VT323','Fusion Pixel',monospace", color, fontSize, lineHeight, whiteSpace: 'pre'}}>
      {lines.map((line, li) => {
        const chars = Array.from(line);
        const isActiveLine = shown >= idx && shown < idx + chars.length;
        const localShown = Math.max(0, Math.min(chars.length, shown - idx));
        idx += chars.length;
        return (
          <div key={li} style={{height: fontSize * lineHeight}}>
            {chars.map((ch, ci) => (
              <span key={ci} style={{visibility: ci < localShown ? 'visible' : 'hidden'}}>
                {ch === ' ' ? '\u00A0' : ch}
              </span>
            ))}
            {isActiveLine && shown < total ? (
              <span
                style={{
                  display: 'inline-block',
                  width: fontSize * 0.5,
                  height: fontSize * 0.9,
                  background: cursorColor ?? color,
                  verticalAlign: '-0.1em',
                  marginLeft: 1,
                  boxShadow: `0 0 8px ${color}88`,
                }}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
};

/** 标题自适应字号 + 换行 */
const useTitleLayout = (text: string, maxWidth: number, steps: number[], thresholds: number[], maxLines: number, latin = false) => {
  const units = textUnits(text, latin);
  let si = thresholds.findIndex((th) => units <= th);
  if (si === -1) si = steps.length - 1;
  const fontSize = steps[si];
  const lines = wrapText(text, maxWidth / fontSize, maxLines, latin);
  return {fontSize, lines};
};

/* ================================================================== 暗色/白板 DOM 皮肤 */

interface DomKit {
  pack: 'dark-keynote' | 'whiteboard';
  isDark: boolean;
  panel: (w: number, h: number, extra?: React.CSSProperties) => React.CSSProperties;
  inner: (extra?: React.CSSProperties) => React.CSSProperties;
  titleColor: string;
  bodyColor: string;
  muteColor: string;
  accent: string;
  accentSoft: string;
  ink: string;
  radius: number;
  fontCjk: string;
  fontLatin: string;
}

const useDomKit = (): DomKit => {
  const {theme} = usePixel();
  const c = theme.colors;
  const isDark = theme.pack === 'dark-keynote';
  return {
    pack: theme.pack as 'dark-keynote' | 'whiteboard',
    isDark,
    titleColor: c.ink,
    bodyColor: c.inkSoft,
    muteColor: c.inkMute,
    accent: c.accent,
    accentSoft: c.accentSoft,
    ink: c.ink,
    radius: isDark ? 20 : 16,
    fontCjk: theme.fonts.cjk,
    fontLatin: theme.fonts.latin,
    panel: (w, h, extra) => ({
      width: w,
      height: h,
      boxSizing: 'border-box',
      background: isDark ? 'linear-gradient(180deg,#131824 0%,#0F131D 100%)' : c.paper,
      border: isDark ? '1px solid rgba(255,255,255,0.08)' : `3px solid ${c.ink}`,
      borderRadius: isDark ? 20 : 18,
      boxShadow: isDark
        ? '0 24px 60px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06)'
        : `6px 7px 0 ${c.ink}22`,
      overflow: 'hidden',
      flexShrink: 0,
      ...extra,
    }),
    inner: (extra) => ({...extra}),
  };
};

/** 白板手绘外框（SVG 描边生长）；暗色不用 */
const WbDrawFrame: React.FC<{w: number; h: number; radius: number; delay: number; frame: number; color: string}> = ({
  w,
  h,
  radius,
  delay,
  frame,
  color,
}) => {
  const u = progress(frame, delay, 20);
  const len = 2 * (w + h) - 8 * radius + 2 * Math.PI * radius;
  return (
    <svg
      width={w}
      height={h}
      style={{position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible'}}
      viewBox={`0 0 ${w} ${h}`}
    >
      <rect
        x={3}
        y={3}
        width={w - 6}
        height={h - 6}
        rx={radius}
        fill="none"
        stroke={color}
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - writeSpeed(u))}
        opacity={u <= 0 ? 0 : 0.9}
      />
    </svg>
  );
};

/* ================================================================== section_title */

const DomSection: React.FC<{scene: SectionTitleData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {theme, cfg: A} = usePixel();
  const k = useDomKit();
  const c = theme.colors;
  const S = A.sectionTitle;
  const contentW = A.width - A.safe.left - A.safe.right;
  const contentH = A.height - A.safe.top - A.safe.bottom;
  const {fontSize, lines} = useTitleLayout(scene.title, S.maxWidth, S.titleSteps, S.titleUnitThresholds, 2, true);
  const titleDelay = S.typingStart;

  return (
    <div style={{position: 'absolute', left: A.safe.left, top: A.safe.top, width: contentW, height: contentH}}>
      <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'}}>
        {/* 小 kicker */}
        <div
          style={{
            fontFamily: k.isDark ? "'JetBrains Mono',monospace" : k.fontLatin,
            fontSize: k.isDark ? 20 : 26,
            letterSpacing: k.isDark ? 0.22 : 2,
            color: k.muteColor,
            marginBottom: 26,
            opacity: progress(frame, 4, 12),
          }}
        >
          {k.isDark ? `// ${scene.section}` : scene.section}
        </div>

        {k.isDark ? (
          <div style={{maxWidth: S.maxWidth, textAlign: 'center'}}>
            {lines.map((line, i) => {
              const st = enterStyle({frame, delay: titleDelay + i * 6, dur: 16, fromY: 18, scaleFrom: 0.985});
              return (
                <div
                  key={i}
                  style={{
                    fontFamily: k.fontLatin,
                    fontWeight: 600,
                    fontSize,
                    lineHeight: S.titleLineHeight,
                    color: k.titleColor,
                    letterSpacing: '-0.01em',
                    ...st,
                  }}
                >
                  {line}
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{maxWidth: S.maxWidth, textAlign: 'center'}}>
            <WriteText lines={lines} fontSize={fontSize} frame={frame} delay={titleDelay} color={c.ink} perChar={3} />
          </div>
        )}

        {/* 副标题 */}
        {scene.subtitle ? (
          k.isDark ? (
            <div
              style={{
                marginTop: S.subtitle.gapTop,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                fontFamily: k.fontCjk,
                fontSize: S.subtitle.fontSize - 6,
                color: k.bodyColor,
                ...enterStyle({frame, delay: titleDelay + lines.reduce((n, l) => n + l.length, 0) * 1 + 10, dur: 12}),
              }}
            >
              <span style={{width: 8, height: 8, borderRadius: '50%', background: c.accent, boxShadow: `0 0 10px ${c.accent}`}} />
              {scene.subtitle}
            </div>
          ) : (
            <div
              style={{
                marginTop: S.subtitle.gapTop,
                fontFamily: k.fontCjk,
                fontSize: S.subtitle.fontSize - 8,
                color: c.inkSoft,
                ...enterStyle({frame, delay: titleDelay + 40, dur: 14}),
              }}
            >
              {scene.subtitle}
            </div>
          )
        ) : null}
      </div>

      {/* 吉祥物 */}
      <div style={{position: 'absolute', right: S.mascot.right, bottom: S.mascot.bottom}}>
        <NativeMascot pack={theme.pack ?? 'pixel'} frame={frame} delay={24} size={150} />
      </div>
    </div>
  );
};

const CrtSection: React.FC<{scene: SectionTitleData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {theme, cfg: A} = usePixel();
  const c = theme.colors;
  const S = A.sectionTitle;
  const contentW = A.width - A.safe.left - A.safe.right;
  const contentH = A.height - A.safe.top - A.safe.bottom;
  const {fontSize, lines} = useTitleLayout(scene.title, S.maxWidth, S.titleSteps, S.titleUnitThresholds, 2, true);
  const subLines = wrapText(scene.subtitle, S.maxWidth / 34, 1, false);
  return (
    <div style={{position: 'absolute', left: A.safe.left, top: A.safe.top, width: contentW, height: contentH}}>
      <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{fontFamily: "'VT323',monospace", fontSize: 28, color: c.inkMute, letterSpacing: 2, marginBottom: 20}}>
          {`$ cat ${scene.section.replace(/\s+/g, '_').toLowerCase()}.sh`}
        </div>
        <TypeText lines={lines} fontSize={fontSize} frame={frame} delay={6} perChar={1} color={c.ink} />
        {scene.subtitle ? (
          <div style={{marginTop: 30, fontFamily: "'VT323','Fusion Pixel',monospace", fontSize: 34, color: c.inkSoft}}>
            <TypeText lines={subLines} fontSize={34} frame={frame} delay={40} perChar={1} color={c.inkSoft} />
          </div>
        ) : null}
      </div>
      <div style={{position: 'absolute', right: S.mascot.right, bottom: S.mascot.bottom}}>
        <NativeMascot pack="ascii-crt" frame={frame} delay={30} size={150} />
      </div>
    </div>
  );
};

/* ================================================================== compare_cards */

const DomCompareCard: React.FC<{card: CardData; frame: number; delay: number; index: number}> = ({card, frame, delay, index}) => {
  const {cfg: A, theme} = usePixel();
  const k = useDomKit();
  const c = theme.colors;
  const C = A.compareCards;
  const tint = theme.tints[card.tint] ?? theme.tints.mint;
  const titleAvail = C.cardWidth - C.border * 2 - C.header.padX * 2 - C.header.iconBox - C.header.iconGap;
  const titleFont = fitFontSize(card.title, [C.header.titleSize, C.header.titleSize - 12, C.header.titleMin], titleAvail, true);
  const subFont = fitFontSize(card.sub, [C.header.subSize, C.header.subSize - 8, C.header.subMin], titleAvail, false);
  const descCap = Math.floor((C.cardWidth - C.caption.padX * 2) / C.caption.descSize);
  const descLines = wrapText(card.caption_desc, descCap, C.caption.descMaxLines, false);
  const capTitleFont = fitFontSize(card.caption_title, [C.caption.titleSize, 48, 38], C.cardWidth - C.caption.padX * 2, false);
  const enter = enterStyle({frame, delay, dur: 16, fromY: 40});

  return (
    <div style={k.panel(C.cardWidth, C.cardHeight, enter)}>
      {!k.isDark ? <WbDrawFrame w={C.cardWidth} h={C.cardHeight} radius={k.radius} delay={delay} frame={frame} color={c.ink} /> : null}
      {/* 头部 */}
      <div
        style={{
          height: C.header.height,
          padding: `0 ${C.header.padX}px`,
          display: 'flex',
          alignItems: 'center',
          gap: C.header.iconGap,
          borderBottom: k.isDark ? '1px solid rgba(255,255,255,0.07)' : `3px solid ${c.ink}`,
          background: k.isDark ? 'rgba(255,255,255,0.025)' : 'transparent',
        }}
      >
        <div
          style={{
            width: C.header.iconBox,
            height: C.header.iconBox,
            flexShrink: 0,
            borderRadius: k.isDark ? 14 : 12,
            background: k.isDark ? 'rgba(255,255,255,0.04)' : tint.soft,
            border: k.isDark ? '1px solid rgba(255,255,255,0.09)' : `3px solid ${c.ink}`,
            boxShadow: k.isDark ? 'inset 0 1px 0 rgba(255,255,255,0.06)' : `3px 3px 0 ${c.ink}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <LineGlyph id={card.icon} size={C.header.iconBox * 0.56} color={k.isDark ? tint.base : c.ink} accent={k.accent} strokeWidth={3} />
        </div>
        <div style={{flex: 1, minWidth: 0}}>
          <div style={{fontFamily: k.fontLatin, fontWeight: k.isDark ? 600 : 400, fontSize: titleFont, lineHeight: 1.1, color: k.titleColor, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
            {card.title}
          </div>
          <div style={{marginTop: 8, fontFamily: k.fontCjk, fontSize: subFont, lineHeight: 1.15, color: k.bodyColor, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
            {card.sub}
          </div>
        </div>
      </div>

      {/* 舞台 */}
      <div style={{display: 'flex', justifyContent: 'center', marginTop: C.stage.marginTop}}>
        <div
          style={{
            width: C.stage.width,
            height: C.stage.height,
            borderRadius: k.isDark ? 16 : 14,
            background: k.isDark
              ? `radial-gradient(420px 240px at 50% 40%, ${tint.soft}, rgba(255,255,255,0.015) 70%)`
              : tint.soft,
            border: k.isDark ? '1px solid rgba(255,255,255,0.07)' : `3px dashed ${c.ink}55`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <LineGlyph id={card.illustration || card.icon} size={150} color={k.isDark ? tint.base : c.ink} accent={k.accent} strokeWidth={2.4} />
        </div>
      </div>

      {/* 文案 */}
      <div style={{position: 'absolute', left: 0, right: 0, bottom: C.caption.padBottom, padding: `0 ${C.caption.padX}px`, textAlign: 'center'}}>
        <div style={{display: 'flex', justifyContent: 'center', marginBottom: C.caption.barGap}}>
          <div style={{width: C.caption.barW, height: C.caption.barH, borderRadius: 4, background: k.isDark ? tint.base : c.accent, transform: 'rotate(-2deg)'}} />
        </div>
        <div style={{fontFamily: k.fontCjk, fontSize: capTitleFont, lineHeight: 1.15, color: k.titleColor, whiteSpace: 'nowrap'}}>
          {card.caption_title}
        </div>
        <div style={{marginTop: C.caption.titleDescGap, fontFamily: k.fontCjk, fontSize: C.caption.descSize - 4, lineHeight: C.caption.descLineHeight, color: k.bodyColor}}>
          {descLines.join('\n')}
        </div>
      </div>
      {index === 1 && k.isDark ? null : null}
    </div>
  );
};

const DomCompare: React.FC<{scene: CompareCardsData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {cfg: A} = usePixel();
  const C = A.compareCards;
  const contentW = A.width - A.safe.left - A.safe.right;
  return (
    <div style={{position: 'absolute', left: A.safe.left, top: A.safe.top, width: contentW, height: A.height - A.safe.top - A.safe.bottom, display: 'flex', flexDirection: C.direction, gap: C.gap, alignItems: 'center', justifyContent: 'center'}}>
      {scene.cards.slice(0, 2).map((card, i) => (
        <DomCompareCard key={i} card={card} frame={frame} delay={i === 0 ? C.enter.leftDelay : C.enter.rightDelay} index={i} />
      ))}
    </div>
  );
};

/* ================================================================== metaphor_ui */

const DomMetaphor: React.FC<{scene: MetaphorUiData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {cfg: A, theme} = usePixel();
  const k = useDomKit();
  const c = theme.colors;
  const M = A.metaphorUi;
  const E = M.enter;
  const R = M.right;
  const L = M.left;
  const options = scene.right.options;
  const tags = scene.right.footer_tags;
  const cycleStart = E.chipDelay + 20;
  const activeIndex = options.length ? Math.floor(Math.max(0, frame - cycleStart) / R.chips.cycleFrames) % options.length : -1;
  const ctaU = progress(frame, E.ctaDelay, 14);
  const ctaPress = frame >= E.ctaDelay + 16 && (frame - E.ctaDelay - 16) % R.cta.pressEvery < R.cta.pressHold;

  return (
    <div style={{position: 'absolute', left: A.safe.left, top: A.safe.top, width: A.width - A.safe.left - A.safe.right, height: A.height - A.safe.top - A.safe.bottom, display: 'flex', flexDirection: M.direction, gap: M.gap, alignItems: 'center', justifyContent: 'center'}}>
      {/* 左比喻 */}
      <div style={k.panel(M.leftWidth, M.panelHeight, enterStyle({frame, delay: E.panelDelay, fromY: 30}))}>
        {!k.isDark ? <WbDrawFrame w={M.leftWidth} h={M.panelHeight} radius={k.radius} delay={E.panelDelay} frame={frame} color={c.ink} /> : null}
        <div style={{padding: M.panelPad, height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column'}}>
          <div
            style={{
              flex: 1,
              borderRadius: k.isDark ? 14 : 12,
              background: k.isDark ? c.sceneStage : c.paperWarm,
              border: k.isDark ? '1px solid rgba(255,255,255,0.07)' : `3px dashed ${c.ink}55`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <LineGlyph id={scene.left.scene_asset} size={220} color={k.isDark ? c.inkSoft : c.ink} accent={k.isDark ? c.inkMute : c.accent} strokeWidth={2.2} />
          </div>
          <div
            style={{
              marginTop: L.label.marginTop,
              height: L.label.height,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: L.label.gap,
              borderRadius: k.isDark ? 12 : 10,
              background: k.isDark ? 'rgba(255,255,255,0.04)' : c.ink,
              color: k.isDark ? c.ink : c.cream,
              border: k.isDark ? '1px solid rgba(255,255,255,0.08)' : 'none',
              ...enterStyle({frame, delay: E.itemDelay + 10, fromY: 18}),
            }}
          >
            <span style={{width: L.label.marker, height: L.label.marker, borderRadius: k.isDark ? 50 : 0, background: c.accent}} />
            <span style={{fontFamily: k.fontCjk, fontSize: L.label.fontSize - 6, whiteSpace: 'nowrap'}}>{scene.left.label}</span>
            <span style={{width: L.label.marker, height: L.label.marker, borderRadius: k.isDark ? 50 : 0, background: c.accent}} />
          </div>
        </div>
      </div>

      {/* 右窗口 */}
      <div style={k.panel(M.rightWidth, M.panelHeight, enterStyle({frame, delay: E.windowDelay, fromY: 30}))}>
        {!k.isDark ? <WbDrawFrame w={M.rightWidth} h={M.panelHeight} radius={k.radius} delay={E.windowDelay} frame={frame} color={c.ink} /> : null}
        {/* 标题栏：只有小图标 + 标题，无交通灯/菜单栏 */}
        <div
          style={{
            height: R.titleBar.height,
            padding: `0 ${R.titleBar.padX}px`,
            display: 'flex',
            alignItems: 'center',
            gap: R.titleBar.gap,
            borderBottom: k.isDark ? '1px solid rgba(255,255,255,0.08)' : `3px solid ${c.ink}`,
            background: k.isDark ? 'rgba(255,255,255,0.03)' : 'transparent',
          }}
        >
          <LineGlyph id="terminal_window" size={34} color={k.isDark ? c.inkSoft : c.ink} strokeWidth={2.6} />
          <span style={{fontFamily: k.fontLatin, fontSize: R.titleBar.leftSize - 4, color: k.titleColor, fontWeight: k.isDark ? 600 : 400}}>
            {scene.right.header_left}
          </span>
          <span style={{marginLeft: 'auto', fontFamily: k.fontCjk, fontSize: R.titleBar.rightSize - 8, color: k.bodyColor}}>
            {scene.right.header_right}
          </span>
        </div>

        <div style={{padding: `${R.body.padTop}px ${R.body.padX}px ${R.body.padBottom}px`, display: 'flex', flexDirection: 'column', gap: R.body.gap, height: `calc(100% - ${R.titleBar.height}px)`, boxSizing: 'border-box'}}>
          {/* 列表项 */}
          <div style={{display: 'flex', alignItems: 'center', gap: R.item.gap, ...enterStyle({frame, delay: E.itemDelay, fromY: 18})}}>
            <div
              style={{
                width: R.item.iconBox,
                height: R.item.iconBox,
                flexShrink: 0,
                borderRadius: k.isDark ? 14 : 12,
                background: k.isDark ? 'rgba(255,255,255,0.04)' : c.accentSoft,
                border: k.isDark ? '1px solid rgba(255,255,255,0.09)' : `3px solid ${c.ink}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <LineGlyph id={scene.right.item_asset} size={R.item.iconBox * 0.56} color={k.isDark ? c.inkSoft : c.ink} accent={k.isDark ? c.inkMute : c.accent} strokeWidth={2.6} />
            </div>
            <div style={{fontFamily: k.fontCjk, fontSize: R.item.titleSize - 8, color: k.titleColor, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
              {scene.right.item_title}
            </div>
          </div>

          {/* 选项 */}
          <div style={{display: 'flex', flexWrap: 'wrap', gap: R.chips.gap, rowGap: 14}}>
            {options.map((opt, i) => {
              const active = i === activeIndex;
              const d = E.chipDelay + i * 3;
              return (
                <div
                  key={i}
                  style={{
                    padding: `${R.chips.padY - 2}px ${R.chips.padX - 4}px`,
                    borderRadius: k.isDark ? 10 : 12,
                    fontFamily: k.fontCjk,
                    fontSize: R.chips.fontSize - 4,
                    border: k.isDark ? '1px solid rgba(255,255,255,0.12)' : `3px solid ${c.ink}`,
                    background: active
                      ? k.isDark
                        ? c.ink
                        : c.sky
                      : k.isDark ? 'rgba(255,255,255,0.03)' : c.paper,
                    color: active ? (k.isDark ? '#0B0E14' : '#fff') : k.titleColor,
                    boxShadow: k.isDark ? 'none' : active ? `3px 3px 0 ${c.ink}` : `4px 4px 0 ${c.ink}22`,
                    transform: `scale(${progress(frame, d, 10) > 0 ? easeOutBack(progress(frame, d, 10)) : 0})`,
                    opacity: frame >= d ? 1 : 0,
                  }}
                >
                  {opt}
                </div>
              );
            })}
          </div>

          {/* CTA：唯一强调色 */}
          <div style={{display: 'flex', justifyContent: 'center'}}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: R.cta.gap,
                padding: `${R.cta.padY - 4}px ${R.cta.padX - 6}px`,
                borderRadius: k.isDark ? 14 : 14,
                background: c.accent,
                color: k.isDark ? '#0B0E14' : '#fff',
                border: k.isDark ? '1px solid rgba(255,255,255,0.18)' : `3px solid ${c.ink}`,
                boxShadow: ctaPress
                  ? '0 2px 0 rgba(0,0,0,0.3)'
                  : k.isDark
                    ? `0 10px 30px ${c.accent}33, inset 0 1px 0 rgba(255,255,255,0.35)`
                    : `5px 5px 0 ${c.ink}`,
                fontFamily: k.fontCjk,
                fontSize: R.cta.fontSize - 6,
                transform: `translateY(${ctaPress ? 4 : 0}px) scale(${ctaU <= 0 ? 0.8 : easeOutBack(ctaU)})`,
                opacity: ctaU <= 0 ? 0 : 1,
              }}
            >
              <svg width="26" height="26" viewBox="0 0 12 12"><path d="M0 1 H2 V2 H4 V3 H6 V4 H8 V5 H10 V7 H8 V8 H6 V9 H4 V10 H2 V11 H0 Z" fill="currentColor" /></svg>
              {scene.right.cta}
            </div>
          </div>

          {/* 底部标签 */}
          {tags.length ? (
            <div
              style={{
                marginTop: 'auto',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: R.footer.gap,
                padding: `${R.footer.padY}px ${R.footer.padX}px`,
                borderRadius: k.isDark ? 12 : 12,
                background: k.isDark ? 'rgba(255,255,255,0.03)' : c.paperWarm,
                border: k.isDark ? '1px solid rgba(255,255,255,0.08)' : `3px solid ${c.ink}`,
                ...enterStyle({frame, delay: E.footerDelay, fromY: 16}),
              }}
            >
              {tags.map((tag, i) => (
                <React.Fragment key={i}>
                  {i > 0 ? <span style={{fontFamily: k.fontLatin, fontSize: R.footer.vsSize - 4, color: k.accent, fontWeight: 700}}>VS</span> : null}
                  <span
                    style={{
                      padding: `${R.footer.tagPadY}px ${R.footer.tagPadX}px`,
                      borderRadius: k.isDark ? 8 : 8,
                      background: i === 0 ? (k.isDark ? 'rgba(125,211,176,0.14)' : c.mintSoft) : (k.isDark ? 'rgba(227,192,107,0.14)' : c.amberSoft),
                      color: k.titleColor,
                      border: k.isDark ? '1px solid rgba(255,255,255,0.1)' : `2px solid ${c.ink}`,
                      fontFamily: k.fontCjk,
                      fontSize: R.footer.fontSize - 2,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {tag}
                  </span>
                </React.Fragment>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

/* ================================================================== summary */

const DomSummary: React.FC<{scene: SummaryData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {cfg: A, theme} = usePixel();
  const k = useDomKit();
  const c = theme.colors;
  const S = A.summary;
  const innerW = S.panelWidth - S.panelPad * 2;
  // 标题行左侧有固定标题条与 gap，换行宽度需扣除（竖屏长标题尤其关键）
  const titleTextW = innerW - S.titleBar.width - S.titleBar.gap;
  const titleLayout = useTitleLayout(scene.title, titleTextW, S.titleSteps, S.titleUnitThresholds, S.titleMaxLines, true);
  const pointFont = fitFontSize(scene.points[0] ?? '', [S.points.fontSize, S.points.fontMin], innerW - S.points.badgeSize - S.points.padX * 2 - 24, false);
  const closingFont = fitFontSize(scene.closing, [S.closing.fontSize, 30], innerW - 80, false);

  return (
    <div style={{position: 'absolute', left: A.safe.left, top: A.safe.top, width: A.width - A.safe.left - A.safe.right, height: A.height - A.safe.top - A.safe.bottom, display: 'flex', flexDirection: S.direction, gap: S.gap, alignItems: 'center', justifyContent: 'center'}}>
      <div style={k.panel(S.panelWidth, S.panelHeight, enterStyle({frame, delay: S.enter.panelDelay, fromY: 30}))}>
        {!k.isDark ? <WbDrawFrame w={S.panelWidth} h={S.panelHeight} radius={k.radius} delay={S.enter.panelDelay} frame={frame} color={c.ink} /> : null}
        <div style={{padding: S.panelPad, height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column'}}>
          {/* 标题 */}
          <div style={{display: 'flex', alignItems: 'center', gap: S.titleBar.gap, ...enterStyle({frame, delay: S.enter.titleDelay, fromY: 14})}}>
            <div style={{width: S.titleBar.width, height: S.titleBar.height, borderRadius: 4, background: k.isDark ? c.inkMute : c.accent, transform: 'rotate(-2deg)', flexShrink: 0}} />
            <div style={{flex: 1, minWidth: 0}}>
              {titleLayout.lines.map((line, i) => (
                <div key={i} style={{fontFamily: k.fontLatin, fontWeight: k.isDark ? 600 : 400, fontSize: titleLayout.fontSize, lineHeight: S.titleLineHeight, color: k.titleColor, whiteSpace: 'pre'}}>
                  {line}
                </div>
              ))}
            </div>
          </div>

          {/* 要点 */}
          <div style={{marginTop: 24, display: 'flex', flexDirection: 'column', gap: S.points.gap, flex: 1, justifyContent: 'center'}}>
            {scene.points.map((p, i) => {
              const d = S.enter.pointsDelay + i * S.points.enterStagger;
              return (
                <div
                  key={i}
                  style={{
                    minHeight: S.points.rowHeight,
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 20,
                    padding: `8px ${S.points.padX}px`,
                    borderRadius: k.isDark ? 12 : 12,
                    background: k.isDark ? 'rgba(255,255,255,0.03)' : c.paperWarm,
                    border: k.isDark ? '1px solid rgba(255,255,255,0.07)' : `3px solid ${c.ink}`,
                    ...enterStyle({frame, delay: d, fromY: 18}),
                  }}
                >
                  <div
                    style={{
                      width: S.points.badgeSize,
                      height: S.points.badgeSize,
                      flexShrink: 0,
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: "'JetBrains Mono',monospace",
                      fontWeight: 700,
                      fontSize: S.points.badgeFont - 4,
                      color: k.isDark ? c.accent : c.sky,
                      border: k.isDark ? '1px solid rgba(255,255,255,0.14)' : `3px solid ${c.sky}`,
                      background: k.isDark ? 'rgba(255,255,255,0.03)' : c.skySoft,
                    }}
                  >
                    {i + 1}
                  </div>
                  <div style={{fontFamily: k.fontCjk, fontSize: pointFont, lineHeight: 1.2, color: k.titleColor}}>{p}</div>
                </div>
              );
            })}
          </div>

          {/* 金句：唯一强调重点 */}
          {scene.closing ? (
            <div
              style={{
                marginTop: S.closing.marginTop,
                minHeight: S.closing.height,
                boxSizing: 'border-box',
                borderRadius: k.isDark ? 14 : 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: S.closing.markerGap,
                padding: `0 ${S.closing.padX}px`,
                background: k.isDark ? c.accent : c.accent,
                color: k.isDark ? '#0B0E14' : '#fff',
                ...enterStyle({frame, delay: S.enter.closingDelay, fromY: 18}),
              }}
            >
              <span style={{width: S.closing.marker, height: S.closing.marker, borderRadius: '50%', background: k.isDark ? '#0B0E14' : '#fff'}} />
              <span style={{fontFamily: k.fontCjk, fontSize: closingFont, lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>{scene.closing}</span>
              <span style={{width: S.closing.marker, height: S.closing.marker, borderRadius: '50%', background: k.isDark ? '#0B0E14' : '#fff'}} />
            </div>
          ) : null}
        </div>
      </div>

      <div style={{width: S.mascot.columnWidth, alignSelf: 'stretch', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: S.mascot.bottom}}>
        <NativeMascot pack={theme.pack ?? 'pixel'} frame={frame} delay={S.enter.mascotDelay} size={150} />
      </div>
    </div>
  );
};

/* ================================================================== ascii_crt 字符场景 */

interface CrtLine {
  text: string;
  tone?: 'bright' | 'dim' | 'accent';
  inverse?: boolean;
  /** 弹性空白：吸收剩余行数，把后续内容推到底部 */
  grow?: boolean;
}

const CrtFrame: React.FC<{
  w: number;
  h?: number;
  fs?: number;
  lines: CrtLine[];
  frame: number;
  delay?: number;
  fillRows?: number;
}> = ({w, h, fs = 32, lines, frame, delay = 0, fillRows}) => {
  const {theme} = usePixel();
  const c = theme.colors;
  const cellW = fs * 0.5;
  const cols = Math.max(16, Math.floor(w / cellW) - 3);
  const rowH = fs * 1.14;
  const targetRows = fillRows ?? (h ? Math.max(4, Math.floor(h / rowH) - 2) : 0);

  // 换行 + 展开为物理行；多个 grow 行均分剩余高度
  const physical: {text: string; tone: CrtLine['tone']; inverse?: boolean}[] = [];
  const growAts: number[] = [];
  for (const ln of lines) {
    if (ln.grow) {
      growAts.push(physical.length);
      continue;
    }
    const wrapped = wrapCols(ln.text, cols);
    for (const t of wrapped) {
      physical.push({text: t, tone: ln.tone, inverse: ln.inverse});
    }
  }
  const extra = Math.max(0, targetRows - physical.length);
  if (growAts.length > 0) {
    const per = Math.floor(extra / growAts.length);
    let remainder = extra - per * growAts.length;
    // 从后往前插入，避免索引位移
    for (let g = growAts.length - 1; g >= 0; g--) {
      const count = per + (remainder-- > 0 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        physical.splice(growAts[g] + i, 0, {text: '', tone: 'dim'});
      }
    }
  } else {
    while (physical.length < targetRows) {
      physical.push({text: '', tone: 'dim'});
    }
  }

  const toneColor = (tone?: string) => (tone === 'accent' ? c.accent : tone === 'dim' ? c.inkMute : c.ink);
  const rule = '─'.repeat(cols + 6);

  const BorderRow: React.FC<{left: string; right: string}> = ({left, right}) => (
    <div style={{display: 'flex', color: c.inkSoft, lineHeight: 1.14}}>
      <span>{left}</span>
      <div style={{flex: 1, minWidth: 0, overflow: 'hidden', whiteSpace: 'pre'}}>{rule}</div>
      <span>{right}</span>
    </div>
  );

  return (
    <div
      style={{
        width: w,
        flexShrink: 0,
        opacity: progress(frame, delay, 8),
        fontFamily: "'VT323','Fusion Pixel',monospace",
        fontSize: fs,
        lineHeight: 1.14,
        color: c.ink,
        textShadow: `0 0 6px ${c.accent}44`,
        userSelect: 'none',
      }}
    >
      <BorderRow left="┌" right="┐" />
      {physical.map((p, i) => {
        const shown = frame >= delay + i * 2;
        return (
          <div key={i} style={{display: 'flex', opacity: shown ? 1 : 0, lineHeight: 1.14}}>
            <span style={{color: c.inkSoft, flexShrink: 0}}>│</span>
            <div
              style={{
                flex: 1,
                minWidth: 0,
                whiteSpace: 'pre',
                overflow: 'hidden',
                padding: '0 6px',
                boxSizing: 'border-box',
                background: p.inverse ? c.accent : 'transparent',
                color: p.inverse ? '#140D02' : toneColor(p.tone),
                fontWeight: p.inverse ? 700 : 400,
              }}
            >
              {p.text.length ? p.text : '\u00A0'}
            </div>
            <span style={{color: c.inkSoft, flexShrink: 0}}>│</span>
          </div>
        );
      })}
      <BorderRow left="└" right="┘" />
    </div>
  );
};

const CrtCompare: React.FC<{scene: CompareCardsData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {cfg: A} = usePixel();
  const C = A.compareCards;
  return (
    <div style={{position: 'absolute', left: A.safe.left, top: A.safe.top, width: A.width - A.safe.left - A.safe.right, height: A.height - A.safe.top - A.safe.bottom, display: 'flex', flexDirection: C.direction, gap: C.gap, alignItems: 'center', justifyContent: 'center'}}>
      {scene.cards.slice(0, 2).map((card, i) => {
        const desc = wrapCols(card.caption_desc, 38);
        return (
          <CrtFrame
            key={i}
            w={C.cardWidth}
            h={C.cardHeight}
            fs={32}
            delay={i === 0 ? C.enter.leftDelay : C.enter.rightDelay}
            frame={frame}
            lines={[
              {text: `[0${i + 1}] ${card.title}`, tone: 'bright', inverse: true},
              {text: card.sub, tone: 'dim'},
              {text: '──────────────────────────────────────', tone: 'dim'},
              {text: '', grow: true},
              {text: `      ${card.icon === 'cloud_plug' ? '(~)' : card.icon === 'toolbox' ? '[#]' : '[*]'}`, tone: 'accent'},
              {text: '', grow: true},
              {text: card.caption_title, tone: 'bright'},
              ...desc.map((d) => ({text: d, tone: 'dim' as const})),
            ]}
          />
        );
      })}
    </div>
  );
};

const CrtMetaphor: React.FC<{scene: MetaphorUiData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {cfg: A} = usePixel();
  const M = A.metaphorUi;
  const E = M.enter;
  return (
    <div style={{position: 'absolute', left: A.safe.left, top: A.safe.top, width: A.width - A.safe.left - A.safe.right, height: A.height - A.safe.top - A.safe.bottom, display: 'flex', flexDirection: M.direction, gap: M.gap, alignItems: 'center', justifyContent: 'center'}}>
      <CrtFrame
        w={M.leftWidth}
        h={M.panelHeight}
        fs={32}
        delay={E.panelDelay}
        frame={frame}
        lines={[
          {text: `// ${scene.left.label}`, tone: 'dim'},
          {text: '', grow: true},
          {text: '        .  .  .', tone: 'dim'},
          {text: '      /|     |\\', tone: 'accent'},
          {text: '     / |     | \\', tone: 'accent'},
          {text: '    |  |_____|  |', tone: 'bright'},
          {text: '', grow: true},
          {text: `> asset: ${scene.left.scene_asset}`, tone: 'dim'},
        ]}
      />
      <CrtFrame
        w={M.rightWidth}
        h={M.panelHeight}
        fs={32}
        delay={E.windowDelay}
        frame={frame}
        lines={[
          {text: `[${scene.right.header_left}] ${scene.right.header_right}`, tone: 'bright', inverse: true},
          {text: '──────────────────────────────────────', tone: 'dim'},
          {text: ''},
          {text: `  ${scene.right.item_title}`, tone: 'bright'},
          {text: ''},
          ...scene.right.options.map((o) => ({text: `  > [ ] ${o}`, tone: 'dim' as const})),
          {text: '', grow: true},
          {text: `  [ ${scene.right.cta} ]`, tone: 'accent', inverse: true},
          {text: ''},
          ...scene.right.footer_tags.map((t) => ({text: `  # ${t}`, tone: 'dim' as const})),
        ]}
      />
    </div>
  );
};

const CrtSummary: React.FC<{scene: SummaryData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {cfg: A} = usePixel();
  const S = A.summary;
  const titleLines = wrapCols(scene.title, 60);
  return (
    <div style={{position: 'absolute', left: A.safe.left, top: A.safe.top, width: A.width - A.safe.left - A.safe.right, height: A.height - A.safe.top - A.safe.bottom, display: 'flex', flexDirection: S.direction, gap: S.gap, alignItems: 'center', justifyContent: 'center'}}>
      <CrtFrame
        w={S.panelWidth}
        h={S.panelHeight}
        fs={34}
        delay={S.enter.panelDelay}
        frame={frame}
        lines={[
          ...titleLines.map((t) => ({text: t, tone: 'bright' as const})),
          {text: '────────────────────────────────────────────────', tone: 'dim'},
          {text: ''},
          ...scene.points.map((p, i) => ({text: `  [${i + 1}] ${p}`, tone: 'bright' as const})),
          {text: '', grow: true},
          {text: `> ${scene.closing}`, tone: 'accent', inverse: true},
        ]}
      />
      <div style={{width: S.mascot.columnWidth, display: 'flex', justifyContent: 'center', alignItems: 'flex-end'}}>
        <NativeMascot pack="ascii-crt" frame={frame} delay={S.enter.mascotDelay} size={150} />
      </div>
    </div>
  );
};

/* ================================================================== 入口分发 */

export const ThemedScene: React.FC<{scene: SceneData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {theme} = usePixel();
  const pack = theme.pack ?? 'pixel';

  if (pack === 'ascii-crt') {
    if (scene.type === 'section_title') return <CrtSection scene={scene as SectionTitleData & TimelineMeta} frame={frame} />;
    if (scene.type === 'compare_cards') return <CrtCompare scene={scene as CompareCardsData & TimelineMeta} frame={frame} />;
    if (scene.type === 'metaphor_ui') return <CrtMetaphor scene={scene as MetaphorUiData & TimelineMeta} frame={frame} />;
    return <CrtSummary scene={scene as SummaryData & TimelineMeta} frame={frame} />;
  }

  // dark-keynote / whiteboard 共用 DOM 布局
  if (scene.type === 'section_title') return <DomSection scene={scene as SectionTitleData & TimelineMeta} frame={frame} />;
  if (scene.type === 'compare_cards') return <DomCompare scene={scene as CompareCardsData & TimelineMeta} frame={frame} />;
  if (scene.type === 'metaphor_ui') return <DomMetaphor scene={scene as MetaphorUiData & TimelineMeta} frame={frame} />;
  return <DomSummary scene={scene as SummaryData & TimelineMeta} frame={frame} />;
};
