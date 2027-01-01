import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {CaptionBar} from './components/CaptionBar';
import {CrtOverlay, GridBackground} from './components/GridBackground';
import {TopBar} from './components/TopBar';
import {ensureFonts} from './fonts';
import {ASPECTS, PixelContext, THEMES} from './pixelContext';
import {CompareCardsScene} from './scenes/CompareCardsScene';
import {MetaphorUiScene} from './scenes/MetaphorUiScene';
import {SectionTitleScene} from './scenes/SectionTitleScene';
import {SummaryScene} from './scenes/SummaryScene';
import {ThemedScene} from './scenes/ThemedScenes';
import type {CompareCardsData, MetaphorUiData, PixelSceneProps, SectionTitleData, SummaryData} from './types';

/**
 * 单场景合成：一个 Remotion 合成实例 = 一个场景片段（含完整固定底板、顶栏、底栏字幕）。
 * 管线按场景调用 renderMedia 生成独立片段，再与逐句对齐好的场景音轨拼接成片；
 * 因此修改某一句台词时只需重渲染它所在的场景。
 *
 * 主题包分发：theme.pack=pixel（缺省）走 v1 像素场景；
 * dark-keynote / whiteboard / ascii-crt 走 ThemedScene 皮肤。
 */
export const PixelSceneComposition: React.FC<PixelSceneProps> = (props) => {
  ensureFonts();
  const frame = useCurrentFrame();
  const theme = THEMES[props.themeName] ?? THEMES[Object.keys(THEMES)[0]];
  const cfg = ASPECTS[props.aspect] ?? ASPECTS['16:9'];
  const scene = props.scene;
  const pack = theme.pack ?? 'pixel';

  return (
    <PixelContext.Provider value={{prop: props, theme, cfg}}>
      <AbsoluteFill style={{backgroundColor: theme.colors.bg, overflow: 'hidden'}}>
        <GridBackground />
        {pack === 'pixel' ? (
          <>
            {scene.type === 'section_title' ? <SectionTitleScene scene={scene as SectionTitleData & typeof scene} frame={frame} /> : null}
            {scene.type === 'compare_cards' ? <CompareCardsScene scene={scene as CompareCardsData & typeof scene} frame={frame} /> : null}
            {scene.type === 'metaphor_ui' ? <MetaphorUiScene scene={scene as MetaphorUiData & typeof scene} frame={frame} /> : null}
            {scene.type === 'summary' ? <SummaryScene scene={scene as SummaryData & typeof scene} frame={frame} /> : null}
          </>
        ) : (
          <ThemedScene scene={scene} frame={frame} />
        )}
        <TopBar frame={frame} section={scene.section} />
        <CaptionBar frame={frame} />
        <CrtOverlay />
      </AbsoluteFill>
    </PixelContext.Provider>
  );
};
