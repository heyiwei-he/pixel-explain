import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {usePixel} from '../pixelContext';

/**
 * 固定底板，按主题包分发：
 * - pixel：低饱和暖米色方格纸（细网格 + 主网格线），与 v1 完全一致
 * - dark-keynote：近黑冷色舞台 + 顶部径向提亮 + 偏心冷光 + 48px 发丝网格 + 暗角
 * - whiteboard：暖白渐变光面白板 + 旧字 ghost marks + 缓慢移动的斜向窗光
 * - ascii-crt：暖黑玻壳 + 微弱磷光（扫描线/暗角/闪烁在 CrtOverlay 全局层）
 */
export const GridBackground: React.FC = () => {
  const {theme, cfg, prop} = usePixel();
  const frame = useCurrentFrame();
  const pack = theme.pack ?? 'pixel';
  const c = theme.colors;
  // 以 1920 宽为基准的整体缩放（16:9 时 k=1，竖屏按宽度等比收窄装饰坐标/字号）
  const k = prop.width / 1920;
  const isPortrait = prop.height > prop.width;

  if (pack === 'dark-keynote') {
    const major = Math.round(192 * k);
    const minor = Math.round(48 * k);
    return (
      <AbsoluteFill
        style={{
          backgroundColor: c.bg,
          backgroundImage: [
            `radial-gradient(${Math.round(1100 * k)}px ${Math.round(620 * k)}px at 50% -12%, rgba(96,116,178,0.20), rgba(96,116,178,0) 62%)`,
            `radial-gradient(${Math.round(820 * k)}px ${Math.round(560 * k)}px at 86% 18%, rgba(120,142,210,0.07), rgba(120,142,210,0) 60%)`,
            `radial-gradient(${Math.round(900 * k)}px ${Math.round(700 * k)}px at 12% 88%, rgba(80,100,160,0.06), rgba(80,100,160,0) 60%)`,
            'linear-gradient(180deg,#080B12 0%,#06080D 100%)',
          ].join(','),
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: [
              `linear-gradient(to right, ${c.gridMajor} 0px, ${c.gridMajor} 1px, transparent 1px)`,
              `linear-gradient(to bottom, ${c.gridMajor} 0px, ${c.gridMajor} 1px, transparent 1px)`,
              `linear-gradient(to right, ${c.gridMinor} 0px, ${c.gridMinor} 1px, transparent 1px)`,
              `linear-gradient(to bottom, ${c.gridMinor} 0px, ${c.gridMinor} 1px, transparent 1px)`,
            ].join(','),
            backgroundSize: `${major}px ${major}px, ${major}px ${major}px, ${minor}px ${minor}px, ${minor}px ${minor}px`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 52%, rgba(0,0,0,0.55) 100%)',
          }}
        />
      </AbsoluteFill>
    );
  }

  if (pack === 'whiteboard') {
    // 横屏坐标按 1920×1080 基准；竖屏改用百分比定位 + 字号按宽度缩放，避免右侧/底部 ghost 飞出画面
    const ghosts: {text: string; x: number; y: number; rot: number; size: number; color: string}[] = isPortrait
      ? [
          {text: '定义', x: 0.08, y: 0.10, rot: -7, size: 34, color: 'rgba(35,38,44,0.07)'},
          {text: '→', x: 0.82, y: 0.13, rot: 8, size: 52, color: 'rgba(42,92,179,0.08)'},
          {text: 'x = y + b', x: 0.60, y: 0.55, rot: -4, size: 30, color: 'rgba(35,38,44,0.06)'},
          {text: '？', x: 0.10, y: 0.62, rot: 6, size: 46, color: 'rgba(217,119,87,0.08)'},
          {text: '流程', x: 0.36, y: 0.80, rot: -3, size: 28, color: 'rgba(35,38,44,0.05)'},
        ]
      : [
          {text: '定义', x: 70, y: 150, rot: -7, size: 40, color: 'rgba(35,38,44,0.07)'},
          {text: '→', x: 1680, y: 180, rot: 8, size: 64, color: 'rgba(42,92,179,0.08)'},
          {text: 'x = y + b', x: 1560, y: 900, rot: -4, size: 38, color: 'rgba(35,38,44,0.06)'},
          {text: '？', x: 120, y: 900, rot: 6, size: 56, color: 'rgba(217,119,87,0.08)'},
          {text: '流程', x: 820, y: 980, rot: -3, size: 34, color: 'rgba(35,38,44,0.05)'},
        ];
    const drift = Math.sin(frame / 260) * 240 * k;
    return (
      <AbsoluteFill
        style={{
          backgroundColor: c.bg,
          backgroundImage:
            'radial-gradient(1200px 700px at 50% 0%, #FDFBF5 0%, #F6F1E6 58%, #EFE7D6 100%)',
        }}
      >
        {/* 旧字 ghost marks */}
        {ghosts.map((g, i) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: g.x < 1 ? `${g.x * 100}%` : g.x,
              top: g.y < 1 ? `${g.y * 100}%` : g.y,
              transform: `rotate(${g.rot}deg)`,
              fontFamily: "'Architects Daughter','KaiTi',cursive",
              fontSize: g.size,
              color: g.color,
              whiteSpace: 'nowrap',
            }}
          >
            {g.text}
          </div>
        ))}
        {/* 缓慢移动的斜向窗光 */}
        <div
          style={{
            position: 'absolute',
            inset: -200,
            transform: `translateX(${drift}px)`,
            background:
              'linear-gradient(112deg, rgba(255,255,255,0) 42%, rgba(255,255,255,0.16) 50%, rgba(255,255,255,0) 58%)',
          }}
        />
      </AbsoluteFill>
    );
  }

  if (pack === 'ascii-crt') {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: c.bg,
          backgroundImage:
            'radial-gradient(1000px 620px at 50% 30%, rgba(255,176,0,0.07), rgba(255,176,0,0) 62%)',
        }}
      />
    );
  }

  // pixel：v1 原实现（32px 细网格 + 160px 主网格）
  const cell = cfg.grid.cell;
  const major = cell * cfg.grid.majorEvery;
  const mw = cfg.grid.majorWidth;
  const nw = cfg.grid.minorWidth;

  const image = [
    `linear-gradient(to right, ${c.gridMajor} 0px, ${c.gridMajor} ${mw}px, transparent ${mw}px)`,
    `linear-gradient(to bottom, ${c.gridMajor} 0px, ${c.gridMajor} ${mw}px, transparent ${mw}px)`,
    `linear-gradient(to right, ${c.gridMinor} 0px, ${c.gridMinor} ${nw}px, transparent ${nw}px)`,
    `linear-gradient(to bottom, ${c.gridMinor} 0px, ${c.gridMinor} ${nw}px, transparent ${nw}px)`,
  ].join(', ');

  const size = [
    `${major}px ${major}px`,
    `${major}px ${major}px`,
    `${cell}px ${cell}px`,
    `${cell}px ${cell}px`,
  ].join(', ');

  return <AbsoluteFill style={{backgroundColor: c.bg, backgroundImage: image, backgroundSize: size}} />;
};

/** ASCII 主题全局 CRT 后处理层：扫描线 + 暗角 + 约 1% 闪烁（纯确定性） */
export const CrtOverlay: React.FC = () => {
  const {theme} = usePixel();
  const frame = useCurrentFrame();
  if ((theme.pack ?? 'pixel') !== 'ascii-crt') {
    return null;
  }
  const flicker = 0.012 + 0.008 * (0.5 + 0.5 * Math.sin(frame * 0.9));
  return (
    <AbsoluteFill style={{zIndex: 45, pointerEvents: 'none'}}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(0,0,0,0.22) 0px, rgba(0,0,0,0.22) 1px, transparent 1px, transparent 3px)',
          mixBlendMode: 'multiply',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(0,0,0,0.42) 100%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: `rgba(255,176,0,${flicker * 0.35})`,
        }}
      />
    </AbsoluteFill>
  );
};
