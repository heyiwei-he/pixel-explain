import React from 'react';
import {PixelPlus} from '../components/PixelPlus';
import {Sprite, fitSpriteScale} from '../components/Sprite';
import {usePixel} from '../pixelContext';
import type {MetaphorUiData, ThemeDef, TimelineMeta} from '../types';
import {popScale, slideInOffset, stepBob} from '../utils/anim';
import {textUnits} from '../utils/text';

const PixelPlay: React.FC<{color: string; size: number}> = ({color, size}) => (
  <svg width={size} height={size} viewBox="0 0 12 12" shapeRendering="crispEdges" style={{display: 'block', flexShrink: 0}}>
    <path d="M0 1 H2 V2 H4 V3 H6 V4 H8 V5 H10 V7 H8 V8 H6 V9 H4 V10 H2 V11 H0 Z" fill={color} />
  </svg>
);

const panelBase = (theme: ThemeDef, border: number, shadow: number): React.CSSProperties => ({
  boxSizing: 'border-box',
  backgroundColor: theme.colors.paper,
  border: `${border}px solid ${theme.colors.ink}`,
  boxShadow: `${shadow}px ${shadow}px 0 ${theme.colors.ink}`,
  flexShrink: 0,
});

/**
 * 场景 3：metaphor_ui 左比喻 + 右界面示意
 * 左：像素场景比喻框 + 底部标签；右：模拟软件窗口（标题栏 / 列表项 / 按钮组 / 主操作按钮 / 底部对比标签）。
 */
export const MetaphorUiScene: React.FC<{scene: MetaphorUiData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {theme, cfg: A, prop} = usePixel();
  const c = theme.colors;
  const M = A.metaphorUi;
  const E = M.enter;
  const L = M.left;
  const R = M.right;
  const contentW = A.width - A.safe.left - A.safe.right;
  const contentH = A.height - A.safe.top - A.safe.bottom;

  /* ---------------- 左侧：比喻场景框 ---------------- */
  const leftTx = -slideInOffset(frame, E.panelDelay, 72, E.stepFrames);
  const stageW = M.leftWidth - M.border * 2 - M.panelPad * 2;
  const stageH = M.panelHeight - M.border * 2 - M.panelPad * 2 - L.label.height - L.label.marginTop;
  const spriteBoxW = stageW - L.stageBorder * 2 - L.stagePad * 2;
  const spriteBoxH = stageH - L.stageBorder * 2 - L.stagePad * 2;
  const sceneScale = fitSpriteScale(scene.left.scene_asset, prop.assets, prop.placeholder, spriteBoxW, spriteBoxH, L.spriteMaxScale);
  const sceneDelay = E.itemDelay;
  const scenePop = popScale(frame, sceneDelay, E.stepFrames);
  const sceneBob = stepBob(frame, sceneDelay + 16, 6, 9, 4);
  const labelDelay = E.itemDelay + 10;
  const labelVisible = frame >= labelDelay;
  const labelTy = slideInOffset(frame, labelDelay, 24, E.stepFrames);

  /* ---------------- 右侧：模拟软件界面 ---------------- */
  const rightTx = slideInOffset(frame, E.windowDelay, 72, E.stepFrames);
  const itemVisible = frame >= E.itemDelay;
  const itemTy = slideInOffset(frame, E.itemDelay, 24, E.stepFrames);

  const options = scene.right.options;
  const nOpt = options.length;
  const cycleStart = E.chipDelay + 20;
  const activeIndex = nOpt > 0 ? Math.floor(Math.max(0, frame - cycleStart) / R.chips.cycleFrames) % nOpt : -1;
  const slotAge = frame >= cycleStart ? (frame - cycleStart) % R.chips.cycleFrames : 999;

  const ctaVisible = frame >= E.ctaDelay;
  const ctaPop = popScale(frame, E.ctaDelay, E.stepFrames);
  const pressStart = E.ctaDelay + 16;
  const pressPhase = frame >= pressStart ? (frame - pressStart) % R.cta.pressEvery : 999;
  const pressed = pressPhase < R.cta.pressHold;
  const cursorOn = ctaVisible && Math.floor((frame - E.ctaDelay) / R.cta.cursorBlink) % 2 === 0;

  const tags = scene.right.footer_tags.slice(0, R.footer.maxTags);
  const footerVisible = frame >= E.footerDelay;
  const footerTy = slideInOffset(frame, E.footerDelay, 24, E.stepFrames);

  const rightInnerW = M.rightWidth - M.border * 2;
  const bodyInnerW = rightInnerW - R.body.padX * 2;
  const stripInnerW = bodyInnerW - R.footer.border * 2 - R.footer.padX * 2;
  const vsW = R.footer.vsSize * 2;
  const tagAvail = tags.length > 0 ? (stripInnerW - (tags.length === 2 ? vsW + R.footer.gap * 2 : 0)) / tags.length : 0;
  const tagContentAvail = tagAvail - R.footer.tagPadX * 2 - R.footer.tagBorder * 2;
  const maxTagUnits = Math.max(...tags.map((t) => textUnits(t, false)), 0.001);
  const tagSteps = [...R.footer.fontSteps].sort((a, b) => b - a);
  const tagFont = tagSteps.find((s) => maxTagUnits * s <= tagContentAvail) ?? tagSteps[tagSteps.length - 1];

  // 标题栏左右两段在极端字数下等比缩字，避免右段被裁切
  const titleBarInnerW = rightInnerW - R.titleBar.padX * 2;
  const titleDotsW = R.titleBar.dot * 3 + R.titleBar.dotGap * 2;
  const headLeftUnits = textUnits(scene.right.header_left, true);
  const headRightUnits = textUnits(scene.right.header_right, false);
  const headNaturalW =
    titleDotsW +
    R.titleBar.gap +
    headLeftUnits * R.titleBar.leftSize +
    R.titleBar.gap +
    headRightUnits * R.titleBar.rightSize;
  const headScale = headNaturalW > titleBarInnerW ? titleBarInnerW / headNaturalW : 1;
  const headLeftFs = Math.max(14, Math.round(R.titleBar.leftSize * headScale));
  const headRightFs = Math.max(14, Math.round(R.titleBar.rightSize * headScale));

  // 列表项标题按图标右侧可用宽度缩字（正常字数保持原字号）
  const itemTitleAvail = bodyInnerW - R.item.iconBox - R.item.gap;
  const itemTitleUnits = textUnits(scene.right.item_title, false);
  let itemTitleFs = R.item.titleSize;
  while (itemTitleFs > 18 && itemTitleUnits * itemTitleFs > itemTitleAvail) {
    itemTitleFs -= 2;
  }

  return (
    <div
      style={{
        position: 'absolute',
        left: A.safe.left,
        top: A.safe.top,
        width: contentW,
        height: contentH,
        display: 'flex',
        flexDirection: M.direction,
        alignItems: 'center',
        justifyContent: 'center',
        gap: M.gap,
      }}
    >
      {/* ======================= 左侧比喻面板 ======================= */}
      <div
        style={{
          ...panelBase(theme, M.border, M.shadow),
          width: M.leftWidth,
          height: M.panelHeight,
          padding: M.panelPad,
          display: 'flex',
          flexDirection: 'column',
          transform: `translateX(${leftTx}px)`,
        }}
      >
        <div
          style={{
            width: '100%',
            height: stageH,
            boxSizing: 'border-box',
            backgroundColor: c.sceneStage,
            backgroundImage: `radial-gradient(rgba(244,123,42,0.20) ${L.dotSize}px, transparent ${L.dotSize}px)`,
            backgroundSize: `${L.dotStep}px ${L.dotStep}px`,
            border: `${L.stageBorder}px solid ${c.ink}`,
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          <PixelPlus size={36} color={c.accent} shadowColor={c.ink} shadowOffset={4} style={{position: 'absolute', left: 22, top: 20}} />
          <PixelPlus size={24} color={c.amber} shadowColor={c.ink} shadowOffset={3} style={{position: 'absolute', right: 24, bottom: 22}} />
          <div
            style={{
              visibility: frame >= sceneDelay ? 'visible' : 'hidden',
              transform: `translateY(${sceneBob}px) scale(${scenePop})`,
              transformOrigin: 'center bottom',
            }}
          >
            <Sprite id={scene.left.scene_asset} scale={sceneScale} />
          </div>
        </div>

        <div
          style={{
            marginTop: L.label.marginTop,
            height: L.label.height,
            flexShrink: 0,
            backgroundColor: c.ink,
            color: c.cream,
            boxShadow: `${L.label.shadow}px ${L.label.shadow}px 0 ${c.accent}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: L.label.gap,
            visibility: labelVisible ? 'visible' : 'hidden',
            transform: `translateY(${labelTy}px)`,
          }}
        >
          <span style={{width: L.label.marker, height: L.label.marker, backgroundColor: c.accent, display: 'inline-block'}} />
          <span style={{fontFamily: theme.fonts.cjk, fontSize: L.label.fontSize, lineHeight: 1.1, letterSpacing: 2, whiteSpace: 'nowrap'}}>
            {scene.left.label}
          </span>
          <span style={{width: L.label.marker, height: L.label.marker, backgroundColor: c.accent, display: 'inline-block'}} />
        </div>
      </div>

      {/* ======================= 右侧模拟软件界面 ======================= */}
      <div
        style={{
          ...panelBase(theme, M.border, M.shadow),
          width: M.rightWidth,
          height: M.panelHeight,
          display: 'flex',
          flexDirection: 'column',
          transform: `translateX(${rightTx}px)`,
          overflow: 'hidden',
        }}
      >
        {/* 窗口标题栏 */}
        <div
          style={{
            height: R.titleBar.height,
            flexShrink: 0,
            backgroundColor: c.ink,
            color: c.cream,
            padding: `0 ${R.titleBar.padX}px`,
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{display: 'flex', alignItems: 'center', gap: R.titleBar.gap}}>
            <div style={{display: 'flex', alignItems: 'center', gap: R.titleBar.dotGap}}>
              <span style={{width: R.titleBar.dot, height: R.titleBar.dot, backgroundColor: c.accent, display: 'inline-block'}} />
              <span style={{width: R.titleBar.dot, height: R.titleBar.dot, backgroundColor: c.amber, display: 'inline-block'}} />
              <span style={{width: R.titleBar.dot, height: R.titleBar.dot, backgroundColor: c.mint, display: 'inline-block'}} />
            </div>
            <div style={{fontFamily: theme.fonts.latin, fontSize: headLeftFs, lineHeight: 1, color: c.cream, whiteSpace: 'nowrap'}}>
              {scene.right.header_left}
            </div>
          </div>
          <div style={{fontFamily: theme.fonts.cjk, fontSize: headRightFs, lineHeight: 1, color: c.cream, opacity: 0.9, whiteSpace: 'nowrap'}}>
            {scene.right.header_right}
          </div>
        </div>

        {/* 窗口主体 */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            padding: `${R.body.padTop}px ${R.body.padX}px ${R.body.padBottom}px`,
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            gap: R.body.gap,
          }}
        >
          {/* 列表项：图标 + 名词标题 */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: R.item.gap,
              visibility: itemVisible ? 'visible' : 'hidden',
              transform: `translateY(${itemTy}px)`,
              flexShrink: 0,
            }}
          >
            <div
              style={{
                width: R.item.iconBox,
                height: R.item.iconBox,
                flexShrink: 0,
                boxSizing: 'border-box',
                backgroundColor: c.accentSoft,
                border: `${R.item.iconBorder}px solid ${c.ink}`,
                boxShadow: `${R.item.iconShadow}px ${R.item.iconShadow}px 0 ${c.ink}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sprite id={scene.right.item_asset} scale={R.item.iconScale} />
            </div>
            <div
              style={{
                fontFamily: theme.fonts.cjk,
                fontSize: itemTitleFs,
                lineHeight: 1.1,
                color: c.ink,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                flex: 1,
                minWidth: 0,
              }}
            >
              {scene.right.item_title}
            </div>
          </div>

          {/* 选项按钮组（每 54 帧阶梯切换一次选中态，示意“点选”） */}
          {nOpt > 0 ? (
            <div style={{display: 'flex', flexWrap: 'wrap', gap: R.chips.gap, rowGap: 16, flexShrink: 0}}>
              {options.map((opt, i) => {
                const d = E.chipDelay + i * 3;
                const show = frame >= d;
                const pop = popScale(frame, d, E.stepFrames);
                const active = i === activeIndex;
                const pressedNow = active && slotAge < 6;
                return (
                  <div
                    key={i}
                    style={{
                      visibility: show ? 'visible' : 'hidden',
                      backgroundColor: active ? c.accent : c.paper,
                      color: active ? c.cream : c.ink,
                      border: `${R.chips.border}px solid ${c.ink}`,
                      boxShadow: active ? `2px 2px 0 ${c.ink}` : `${R.chips.shadow}px ${R.chips.shadow}px 0 ${c.ink}`,
                      padding: `${R.chips.padY}px ${R.chips.padX}px`,
                      fontFamily: theme.fonts.cjk,
                      fontSize: R.chips.fontSize,
                      lineHeight: 1.1,
                      whiteSpace: 'nowrap',
                      boxSizing: 'border-box',
                      transform: active
                        ? `translate(3px, 3px) scale(${pop * (pressedNow ? 1.05 : 1)})`
                        : `translate(0px, 0px) scale(${pop})`,
                      transformOrigin: 'center',
                    }}
                  >
                    {opt}
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* 主操作按钮（周期性“按下 → 回弹”） */}
          <div style={{display: 'flex', justifyContent: 'center', flexShrink: 0}}>
            <div
              style={{
                visibility: ctaVisible ? 'visible' : 'hidden',
                display: 'inline-flex',
                alignItems: 'center',
                gap: R.cta.gap,
                backgroundColor: c.accent,
                color: c.cream,
                border: `${R.cta.border}px solid ${c.ink}`,
                boxShadow: pressed ? `3px 3px 0 ${c.ink}` : `${R.cta.shadow}px ${R.cta.shadow}px 0 ${c.ink}`,
                padding: `${R.cta.padY}px ${R.cta.padX}px`,
                fontFamily: theme.fonts.cjk,
                fontSize: R.cta.fontSize,
                lineHeight: 1.1,
                whiteSpace: 'nowrap',
                boxSizing: 'border-box',
                transform: `translate(${pressed ? 5 : 0}px, ${pressed ? 5 : 0}px) scale(${ctaPop})`,
              }}
            >
              <PixelPlay color={c.cream} size={30} />
              <span>{scene.right.cta}</span>
              <span
                style={{
                  display: 'inline-block',
                  width: 14,
                  height: Math.round(R.cta.fontSize * 0.62),
                  backgroundColor: c.cream,
                  opacity: cursorOn ? 1 : 0,
                }}
              />
            </div>
          </div>

          {/* 底部对比标签 */}
          {tags.length > 0 ? (
            <div
              style={{
                marginTop: 'auto',
                width: '100%',
                boxSizing: 'border-box',
                backgroundColor: c.amberSoft,
                border: `${R.footer.border}px solid ${c.ink}`,
                padding: `${R.footer.padY}px ${R.footer.padX}px`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: R.footer.gap,
                visibility: footerVisible ? 'visible' : 'hidden',
                transform: `translateY(${footerTy}px)`,
              }}
            >
              {tags.map((tag, i) => (
                <React.Fragment key={i}>
                  {i > 0 ? (
                    <span style={{fontFamily: theme.fonts.latin, fontSize: R.footer.vsSize, lineHeight: 1, color: c.accentDark, flexShrink: 0}}>VS</span>
                  ) : null}
                  <div
                    style={{
                      backgroundColor: i === 0 ? c.mint : c.amber,
                      color: c.ink,
                      border: `${R.footer.tagBorder}px solid ${c.ink}`,
                      boxShadow: `${R.footer.tagShadow}px ${R.footer.tagShadow}px 0 ${c.ink}`,
                      padding: `${R.footer.tagPadY}px ${R.footer.tagPadX}px`,
                      fontFamily: theme.fonts.cjk,
                      fontSize: tagFont,
                      lineHeight: 1.1,
                      whiteSpace: 'nowrap',
                      boxSizing: 'border-box',
                    }}
                  >
                    {tag}
                  </div>
                </React.Fragment>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
