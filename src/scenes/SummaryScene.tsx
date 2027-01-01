import React from 'react';
import {Sprite} from '../components/Sprite';
import {usePixel} from '../pixelContext';
import type {SummaryData, TimelineMeta} from '../types';
import {popScale, slideInOffset} from '../utils/anim';
import {fitFontSize, textUnits, wrapText} from '../utils/text';

/**
 * 场景 4：summary 总结页（像素皮肤）
 * 左侧大面板：标题 + 标题条 + 编号要点行 + 底部金句条；右侧吉祥物列。
 * 尺寸全部读 cfg.summary（16:9 / 9:16）。
 */
export const SummaryScene: React.FC<{scene: SummaryData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {theme, cfg: A} = usePixel();
  const c = theme.colors;
  const S = A.summary;
  const contentW = A.width - A.safe.left - A.safe.right;
  const contentH = A.height - A.safe.top - A.safe.bottom;

  const innerW = S.panelWidth - S.panelPad * 2;
  // 标题行左侧有固定标题条与 gap，文本可用宽必须扣除，否则竖屏长标题会越过右内边距
  const titleTextW = innerW - S.titleBar.width - S.titleBar.gap;

  const titleUnits = textUnits(scene.title, true);
  let stepIdx = S.titleUnitThresholds.findIndex((th) => titleUnits <= th);
  if (stepIdx === -1) {
    stepIdx = S.titleSteps.length - 1;
  }
  const titleFont = S.titleSteps[stepIdx];
  const titleLines = wrapText(scene.title, titleTextW / titleFont, S.titleMaxLines, true);
  const pointFont = fitFontSize(
    scene.points[0] ?? '',
    [S.points.fontSize, S.points.fontMin],
    innerW - S.points.badgeSize - S.points.padX * 2 - 24,
    false,
  );
  const closingFont = fitFontSize(
    scene.closing,
    [S.closing.fontSize, 30],
    innerW - S.closing.marker * 2 - S.closing.markerGap * 2 - S.closing.padX * 2,
    false,
  );

  const panelTx = -slideInOffset(frame, S.enter.panelDelay, 56, S.enter.stepFrames);
  const titleScale = popScale(frame, S.enter.titleDelay, S.enter.stepFrames);
  const closingTy = slideInOffset(frame, S.enter.closingDelay, 28, S.enter.stepFrames);
  const mascotTy = slideInOffset(frame, S.enter.mascotDelay, 40, S.enter.stepFrames);

  return (
    <div
      style={{
        position: 'absolute',
        left: A.safe.left,
        top: A.safe.top,
        width: contentW,
        height: contentH,
        display: 'flex',
        flexDirection: S.direction,
        alignItems: 'center',
        justifyContent: 'center',
        gap: S.gap,
      }}
    >
      {/* 主面板 */}
      <div
        style={{
          width: S.panelWidth,
          height: S.panelHeight,
          boxSizing: 'border-box',
          backgroundColor: c.paper,
          border: `${S.border}px solid ${c.ink}`,
          boxShadow: `${S.shadow}px ${S.shadow}px 0 ${c.ink}`,
          padding: S.panelPad,
          display: 'flex',
          flexDirection: 'column',
          transform: `translateX(${panelTx}px)`,
          flexShrink: 0,
        }}
      >
        {/* 标题区 */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: S.titleBar.gap,
            transform: `scale(${titleScale})`,
            transformOrigin: 'left center',
          }}
        >
          <div style={{width: S.titleBar.width, height: S.titleBar.height, backgroundColor: c.accent, flexShrink: 0}} />
          <div style={{flex: 1, minWidth: 0}}>
            {titleLines.map((line, i) => (
              <div
                key={i}
                style={{
                  fontFamily: theme.fonts.latin,
                  fontSize: titleFont,
                  lineHeight: S.titleLineHeight,
                  color: c.ink,
                  whiteSpace: 'pre',
                }}
              >
                {line}
              </div>
            ))}
          </div>
        </div>

        {/* 要点行 */}
        <div style={{marginTop: 26, display: 'flex', flexDirection: 'column', gap: S.points.gap, flex: 1, justifyContent: 'center'}}>
          {scene.points.map((p, i) => {
            const d = S.enter.pointsDelay + i * S.points.enterStagger;
            const scale = popScale(frame, d, S.enter.stepFrames);
            const ty = slideInOffset(frame, d, 22, S.enter.stepFrames);
            return (
              <div
                key={i}
                style={{
                  height: S.points.rowHeight,
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 22,
                  backgroundColor: c.paperWarm,
                  border: `${S.points.border}px solid ${c.ink}`,
                  boxShadow: `${S.points.shadow}px ${S.points.shadow}px 0 ${c.ink}`,
                  padding: `0 ${S.points.padX}px`,
                  transform: `translateY(${ty}px) scale(${scale})`,
                  transformOrigin: 'left center',
                  opacity: frame >= d ? 1 : 0,
                }}
              >
                <div
                  style={{
                    width: S.points.badgeSize,
                    height: S.points.badgeSize,
                    flexShrink: 0,
                    backgroundColor: c.accent,
                    border: `${S.points.badgeBorder}px solid ${c.ink}`,
                    boxShadow: `${S.points.badgeShadow}px ${S.points.badgeShadow}px 0 ${c.ink}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: theme.fonts.latin,
                    fontSize: S.points.badgeFont,
                    color: c.ink,
                  }}
                >
                  {i + 1}
                </div>
                <div
                  style={{
                    fontFamily: theme.fonts.cjk,
                    fontSize: pointFont,
                    lineHeight: 1.15,
                    color: c.ink,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {p}
                </div>
              </div>
            );
          })}
        </div>

        {/* 金句条 */}
        {scene.closing ? (
          <div
            style={{
              height: S.closing.height,
              marginTop: S.closing.marginTop,
              boxSizing: 'border-box',
              backgroundColor: c.ink,
              boxShadow: `${S.closing.shadow}px ${S.closing.shadow}px 0 ${c.accent}`,
              padding: `0 ${S.closing.padX}px`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: S.closing.markerGap,
              transform: `translateY(${closingTy}px)`,
              opacity: frame >= S.enter.closingDelay ? 1 : 0,
            }}
          >
            <span style={{width: S.closing.marker, height: S.closing.marker, backgroundColor: c.accent, flexShrink: 0}} />
            <span
              style={{
                fontFamily: theme.fonts.cjk,
                fontSize: closingFont,
                lineHeight: 1.15,
                color: c.cream,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {scene.closing}
            </span>
            <span style={{width: S.closing.marker, height: S.closing.marker, backgroundColor: c.accent, flexShrink: 0}} />
          </div>
        ) : null}
      </div>

      {/* 吉祥物列 */}
      <div
        style={{
          width: S.mascot.columnWidth,
          alignSelf: 'stretch',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          paddingBottom: S.mascot.bottom,
          boxSizing: 'border-box',
          transform: `translateY(${mascotTy}px)`,
          opacity: frame >= S.enter.mascotDelay ? 1 : 0,
        }}
      >
        <Sprite id={scene.mascot} scale={S.mascot.maxScale} />
      </div>
    </div>
  );
};
