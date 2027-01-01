import React from 'react';
import {Sprite, fitSpriteScale} from '../components/Sprite';
import {usePixel} from '../pixelContext';
import type {CardData, CompareCardsData, ThemeDef, TimelineMeta} from '../types';
import {popScale, slideInOffset, stepBob} from '../utils/anim';
import {fitFontSize, wrapText} from '../utils/text';

interface CardProps {
  card: CardData;
  frame: number;
  delay: number;
  theme: ThemeDef;
}

const CompareCard: React.FC<CardProps> = ({card, frame, delay, theme}) => {
  const {cfg: A, prop} = usePixel();
  const C = A.compareCards;
  const c = theme.colors;
  const tint = theme.tints[card.tint] ?? theme.tints.mint;

  const scale = popScale(frame, delay, 2);
  const ty = slideInOffset(frame, delay, 40, 2);
  const visible = frame >= delay;

  const innerW = C.cardWidth - C.border * 2;
  const titleAvail = innerW - C.header.padX * 2 - C.header.iconBox - C.header.iconGap;
  const titleSteps = [48, 36, 24].filter((s) => s <= C.header.titleSize && s >= C.header.titleMin);
  const subSteps = [36, 24].filter((s) => s <= C.header.subSize && s >= C.header.subMin);
  const titleFont = fitFontSize(card.title, titleSteps.length ? titleSteps : [C.header.titleSize], titleAvail, true);
  const subFont = fitFontSize(card.sub, subSteps.length ? subSteps : [C.header.subSize], titleAvail, false);

  const iconDelay = delay + 6;
  const iconScale = popScale(frame, iconDelay, 2);
  const iconBob = stepBob(frame, delay + 18, 8, 7, 4);

  const illustrationId = card.illustration || card.icon;
  const stageInnerW = C.stage.width - C.stage.border * 2 - 24;
  const stageInnerH = C.stage.height - C.stage.border * 2 - 24;
  const spriteScale = fitSpriteScale(illustrationId, prop.assets, prop.placeholder, stageInnerW, stageInnerH, C.stage.spriteMaxScale);
  const spriteAsset = prop.assets[illustrationId] ?? prop.placeholder;
  const spriteDelay = delay + 12;
  const spriteScaleAnim = popScale(frame, spriteDelay, 2);
  const spriteBob = stepBob(frame, delay + 26, 8, 6, 4);

  const capDelay = delay + 18;
  const capVisible = frame >= capDelay;
  const capTy = slideInOffset(frame, capDelay, 20, 2);
  const descUnitsPerLine = (innerW - C.caption.padX * 2) / C.caption.descSize;
  const descLines = wrapText(card.caption_desc, descUnitsPerLine, C.caption.descMaxLines, false);

  if (!visible) {
    return <div style={{width: C.cardWidth, height: C.cardHeight}} />;
  }

  return (
    <div
      style={{
        width: C.cardWidth,
        height: C.cardHeight,
        boxSizing: 'border-box',
        backgroundColor: c.paper,
        border: `${C.border}px solid ${c.ink}`,
        boxShadow: `${C.shadow}px ${C.shadow}px 0 ${c.ink}`,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        transform: `translateY(${ty}px) scale(${scale})`,
        transformOrigin: 'center bottom',
        flexShrink: 0,
      }}
    >
      {/* 色块头条：标题 + 副标题 + 小图标 */}
      <div
        style={{
          height: C.header.height,
          boxSizing: 'border-box',
          backgroundColor: tint.base,
          borderBottom: `${C.border}px solid ${c.ink}`,
          padding: `0 ${C.header.padX}px`,
          display: 'flex',
          alignItems: 'center',
          gap: C.header.iconGap,
          position: 'relative',
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        {/* 像素点缀：右上角阶梯方块 */}
        <div style={{position: 'absolute', right: 18, top: 0, width: 14, height: 14, backgroundColor: tint.soft}} />
        <div style={{position: 'absolute', right: 32, top: 0, width: 8, height: 22, backgroundColor: tint.soft}} />
        <div style={{display: 'flex', flexDirection: 'column', gap: C.header.titleGap, flex: 1, minWidth: 0, position: 'relative'}}>
          <div
            style={{
              fontFamily: theme.fonts.latin,
              fontSize: titleFont,
              lineHeight: 1.08,
              fontWeight: 400,
              color: c.ink,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {card.title}
          </div>
          <div
            style={{
              fontFamily: theme.fonts.cjk,
              fontSize: subFont,
              lineHeight: 1.12,
              color: c.ink,
              opacity: 0.82,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {card.sub}
          </div>
        </div>
        <div
          style={{
            width: C.header.iconBox,
            height: C.header.iconBox,
            flexShrink: 0,
            backgroundColor: c.paper,
            border: `${C.header.iconBorder}px solid ${c.ink}`,
            boxShadow: `${C.header.iconShadow}px ${C.header.iconShadow}px 0 ${c.ink}`,
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            visibility: frame >= iconDelay ? 'visible' : 'hidden',
            transform: `translateY(${iconBob * 0.5}px) scale(${iconScale})`,
          }}
        >
          <Sprite id={card.icon} scale={C.header.iconScale} />
        </div>
      </div>

      {/* 居中大号像素插画舞台 */}
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, minHeight: 0}}>
        <div
          style={{
            marginTop: C.stage.marginTop,
            width: C.stage.width,
            height: C.stage.height,
            boxSizing: 'border-box',
            backgroundColor: tint.soft,
            backgroundImage: `radial-gradient(${tint.base} ${C.stage.dotSize}px, transparent ${C.stage.dotSize}px)`,
            backgroundSize: `${C.stage.dotStep}px ${C.stage.dotStep}px`,
            border: `${C.stage.border}px solid ${c.ink}`,
            boxShadow: `${C.stage.shadow}px ${C.stage.shadow}px 0 ${c.ink}`,
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: '50%',
              bottom: 18,
              width: Math.round(spriteAsset.w * spriteScale * 0.62),
              height: 10,
              marginLeft: -Math.round((spriteAsset.w * spriteScale * 0.62) / 2),
              backgroundColor: 'rgba(36,28,51,0.16)',
            }}
          />
          <div
            style={{
              visibility: frame >= spriteDelay ? 'visible' : 'hidden',
              transform: `translateY(${spriteBob}px) scale(${spriteScaleAnim})`,
              transformOrigin: 'center bottom',
            }}
          >
            <Sprite id={illustrationId} scale={spriteScale} />
          </div>
        </div>

        {/* 底部名词标题 + 一句说明 */}
        <div
          style={{
            marginTop: 'auto',
            width: '100%',
            boxSizing: 'border-box',
            padding: `0 ${C.caption.padX}px ${C.caption.padBottom}px`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            visibility: capVisible ? 'visible' : 'hidden',
            transform: `translateY(${capTy}px)`,
          }}
        >
          <div style={{width: C.caption.barW, height: C.caption.barH, backgroundColor: c.accent, marginBottom: C.caption.barGap}} />
          <div
            style={{
              fontFamily: theme.fonts.cjk,
              fontSize: C.caption.titleSize,
              lineHeight: 1.15,
              color: c.ink,
              whiteSpace: 'nowrap',
            }}
          >
            {card.caption_title}
          </div>
          <div
            style={{
              marginTop: C.caption.titleDescGap,
              fontFamily: theme.fonts.cjk,
              fontSize: C.caption.descSize,
              lineHeight: C.caption.descLineHeight,
              color: c.inkSoft,
              whiteSpace: 'pre-line',
              textAlign: 'center',
            }}
          >
            {descLines.join('\n')}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * 场景 2：compare_cards 双栏对比卡
 * 左右对称两张大卡片，填满横向安全区；每张 = 色块头条 + 居中大像素插画 + 底部名词标题与说明。
 */
export const CompareCardsScene: React.FC<{scene: CompareCardsData & TimelineMeta; frame: number}> = ({scene, frame}) => {
  const {theme, cfg: A} = usePixel();
  const C = A.compareCards;
  const contentW = A.width - A.safe.left - A.safe.right;
  const contentH = A.height - A.safe.top - A.safe.bottom;

  return (
    <div
      style={{
        position: 'absolute',
        left: A.safe.left,
        top: A.safe.top,
        width: contentW,
        height: contentH,
        display: 'flex',
        flexDirection: C.direction,
        alignItems: 'center',
        justifyContent: 'center',
        gap: C.gap,
      }}
    >
      {scene.cards.slice(0, 2).map((card, i) => (
        <CompareCard key={i} card={card} frame={frame} delay={i === 0 ? C.enter.leftDelay : C.enter.rightDelay} theme={theme} />
      ))}
    </div>
  );
};
