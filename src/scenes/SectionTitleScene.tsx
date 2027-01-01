import React from 'react';
import {PixelPlus} from '../components/PixelPlus';
import {Sprite} from '../components/Sprite';
import {usePixel} from '../pixelContext';
import type {SectionTitleData, TimelineMeta} from '../types';
import {isBlink, popScale, slideInOffset, stepBob} from '../utils/anim';
import {isCJK, textUnits, wrapText} from '../utils/text';

interface Entry {
  ch: string;
  idx: number;
  line: number;
}

/**
 * 场景 1：section_title 章节标题页
 * 居中超大像素标题（逐字步进显现 + 块状光标）→ 副标题药丸 → 左右对称橙色「+」装饰 → 右下角像素猫吉祥物。
 */
export const SectionTitleScene: React.FC<{scene: SectionTitleData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {theme, cfg: A} = usePixel();
  const c = theme.colors;
  const S = A.sectionTitle;
  const contentW = A.width - A.safe.left - A.safe.right;
  const contentH = A.height - A.safe.top - A.safe.bottom;
  const isPortrait = A.height > A.width;

  // 1. 标题字号自适应 + 最多两行
  const units = textUnits(scene.title, true);
  let stepIdx = S.titleUnitThresholds.findIndex((th) => units <= th);
  if (stepIdx === -1) {
    stepIdx = S.titleSteps.length - 1;
  }
  const fontSize = S.titleSteps[stepIdx];
  const lines = wrapText(scene.title, S.maxWidth / fontSize, 2, true);

  // 2. 逐字显现索引表
  const lineEntries: Entry[][] = [];
  let counter = 0;
  lines.forEach((line, li) => {
    const arr: Entry[] = [];
    Array.from(line).forEach((ch) => {
      arr.push({ch, idx: counter, line: li});
      counter += 1;
    });
    lineEntries.push(arr);
  });
  const totalChars = counter;
  // 投影策略：纯拉丁标题（Press Start 2P 粗笔画）加对齐像素网格的橙色硬投影；
  // 含中文的标题（Fusion Pixel 12px 细笔画、字内留白仅 1 格）不加逐字投影，避免橙色填进字缝破坏可读性。
  const pixelUnit = Math.max(4, Math.round(fontSize / 12));
  const titleHasCJK = Array.from(scene.title).some((ch) => isCJK(ch));
  const shadowPx = titleHasCJK ? 0 : Math.max(4, Math.round(fontSize / 8));
  const start = S.typingStart;
  const elapsed = frame - start;
  const revealed = elapsed < 0 ? 0 : Math.min(totalChars, Math.floor(elapsed / S.typingFramesPerChar) + 1);
  const typingEnd = start + totalChars * S.typingFramesPerChar;

  // 光标所在行：优先跟随“下一个待显字符”所在行
  let cursorLine = lines.length - 1;
  if (revealed < totalChars) {
    for (const arr of lineEntries) {
      const found = arr.find((e) => e.idx === revealed);
      if (found) {
        cursorLine = found.line;
        break;
      }
    }
  }
  const typingDone = revealed >= totalChars;
  const cursorVisible = !typingDone || (frame < typingEnd + 26 && Math.floor((frame - typingEnd) / 6) % 2 === 0);

  // 3. 副标题药丸延迟弹入；满字数时按可用宽度（避开右下吉祥物）确定性缩字
  const subDelay = typingEnd + 4;
  const subScale = popScale(frame, subDelay, 2);
  const subVisible = frame >= subDelay && scene.subtitle.trim().length > 0;
  const subUnits = textUnits(scene.subtitle, false);
  const subChars = Array.from(scene.subtitle).length;
  const subChrome = S.subtitle.padX * 2 + S.subtitle.marker * 2 + 18 * 2;
  // 左侧装饰余量 + 右侧吉祥物安全区（竖屏吉祥物更小、副标题可用宽更紧）
  const subMaxBarW = contentW - (isPortrait ? 48 : 80) - (isPortrait ? 210 : 320);
  let subFontSize = S.subtitle.fontSize;
  while (
    subFontSize > 20 &&
    subUnits * subFontSize + subChars * 1 + subChrome > subMaxBarW
  ) {
    subFontSize -= 2;
  }

  // 4. 装饰「+」离散闪动
  const P = S.plus;
  const phase = (offset: number) => Math.floor((frame + offset) / 7) % 4;
  const bigScaleLeft = [1, 0.88, 1, 0.88][phase(0)];
  const bigScaleRight = [0.88, 1, 0.88, 1][phase(10)];
  const smallSeq = [1, 0.7, 1, 0.7];
  const smallScaleLeft = smallSeq[Math.floor((frame + 6) / 6) % 4];
  const smallScaleRight = smallSeq[Math.floor((frame + 15) / 6) % 4];
  const smallOffset = (size: number, s: number) => `translate(${-Math.round((size * (s - 1)) / 2)}px, ${-Math.round((size * (s - 1)) / 2)}px) scale(${s})`;

  // 5. 吉祥物入场 + 阶梯上下 + 眨眼
  const mascotDelay = 24;
  const mascotVisible = frame >= mascotDelay;
  const mascotY = slideInOffset(frame, mascotDelay, 48, 2) + stepBob(frame, mascotDelay + 12, 12, 6, 4);
  const mascotBlink = isBlink(frame, 112, 8, 48);

  return (
    <div style={{position: 'absolute', left: A.safe.left, top: A.safe.top, width: contentW, height: contentH}}>
      {/* 左右对称橙色十字装饰 */}
      <PixelPlus
        size={P.bigSize}
        color={c.accent}
        shadowColor={c.ink}
        shadowOffset={P.shadowBig}
        style={{position: 'absolute', left: P.bigLeft.x, top: P.bigLeft.y, transform: `scale(${bigScaleLeft})`, transformOrigin: 'center'}}
      />
      <PixelPlus
        size={P.bigSize}
        color={c.accent}
        shadowColor={c.ink}
        shadowOffset={P.shadowBig}
        style={{position: 'absolute', right: P.bigRight.x, top: P.bigRight.y, transform: `scale(${bigScaleRight})`, transformOrigin: 'center'}}
      />
      <PixelPlus
        size={P.smallSize}
        color={c.amber}
        shadowColor={c.ink}
        shadowOffset={P.shadowSmall}
        style={{position: 'absolute', left: P.smallLeft.x, top: P.smallLeft.y, transform: smallOffset(P.smallSize, smallScaleLeft), transformOrigin: 'center'}}
      />
      <PixelPlus
        size={P.smallSize}
        color={c.amber}
        shadowColor={c.ink}
        shadowOffset={P.shadowSmall}
        style={{position: 'absolute', right: P.smallRight.x, top: P.smallRight.y, transform: smallOffset(P.smallSize, smallScaleRight), transformOrigin: 'center'}}
      />

      {/* 居中标题 + 副标题 */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: contentW,
          height: contentH,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div style={{maxWidth: S.maxWidth}}>
          {lineEntries.map((arr, li) => (
            <div
              key={li}
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                height: Math.round(fontSize * S.titleLineHeight),
                fontFamily: theme.fonts.latin,
                fontSize,
                lineHeight: 1,
                fontWeight: 400,
                color: c.ink,
              }}
            >
              {arr.map((e) => {
                const visible = e.idx < revealed;
                const age = frame - (start + e.idx * S.typingFramesPerChar);
                const fresh = visible && age >= 0 && age < S.typingFramesPerChar;
                const showCursorHere = cursorVisible && cursorLine === li && !typingDone && e.idx === revealed;
                return (
                  <React.Fragment key={e.idx}>
                    {showCursorHere ? (
                      <span
                        style={{
                          display: 'inline-block',
                          width: Math.round(fontSize * 0.42),
                          height: Math.round(fontSize * 0.84),
                          marginLeft: 0,
                          marginRight: Math.round(fontSize * 0.1),
                          backgroundColor: c.accent,
                          boxShadow: `${pixelUnit}px ${pixelUnit}px 0 ${c.ink}`,
                        }}
                      />
                    ) : null}
                    <span
                      style={{
                        display: 'inline-block',
                        whiteSpace: 'pre',
                        visibility: visible ? 'visible' : 'hidden',
                        transform: fresh ? `translateY(-${pixelUnit * 2}px)` : 'translateY(0px)',
                        color: fresh ? c.accentDark : c.ink,
                        textShadow: shadowPx > 0 ? `${shadowPx}px ${shadowPx}px 0 ${fresh ? c.ink : c.accent}` : 'none',
                      }}
                    >
                      {e.ch === ' ' ? '\u00A0' : e.ch}
                    </span>
                  </React.Fragment>
                );
              })}
              {cursorVisible && typingDone && cursorLine === li ? (
                <span
                  style={{
                    display: 'inline-block',
                    width: Math.round(fontSize * 0.42),
                    height: Math.round(fontSize * 0.84),
                    marginLeft: Math.round(fontSize * 0.1),
                    backgroundColor: c.accent,
                    boxShadow: `${pixelUnit}px ${pixelUnit}px 0 ${c.ink}`,
                  }}
                />
              ) : null}
            </div>
          ))}
        </div>

        {subVisible ? (
          <div
            style={{
              marginTop: S.subtitle.gapTop,
              transform: `scale(${subScale})`,
              transformOrigin: 'center',
              backgroundColor: c.ink,
              color: c.cream,
              boxShadow: `${S.subtitle.shadow}px ${S.subtitle.shadow}px 0 ${c.accent}`,
              padding: `${S.subtitle.padY}px ${S.subtitle.padX}px`,
              display: 'flex',
              alignItems: 'center',
              gap: 18,
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{width: S.subtitle.marker, height: S.subtitle.marker, backgroundColor: c.accent, display: 'inline-block'}} />
            <span style={{fontFamily: theme.fonts.cjk, fontSize: subFontSize, lineHeight: 1.1, letterSpacing: 1}}>{scene.subtitle}</span>
            <span style={{width: S.subtitle.marker, height: S.subtitle.marker, backgroundColor: c.accent, display: 'inline-block'}} />
          </div>
        ) : null}
      </div>

      {/* 右下角像素猫吉祥物 */}
      {mascotVisible ? (
        <div
          style={{
            position: 'absolute',
            right: S.mascot.right,
            bottom: S.mascot.bottom,
            transform: `translateY(${mascotY}px)`,
          }}
        >
          <Sprite id={scene.mascot} scale={S.mascot.scale} blink={mascotBlink} />
        </div>
      ) : null}
    </div>
  );
};
