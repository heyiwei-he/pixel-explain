import React from 'react';
import {usePixel} from '../pixelContext';
import {isBlink} from '../utils/anim';
import {easeOutBack, progress} from './motion';

/**
 * 新主题的原生代码绘制装饰：
 * - dark_keynote：玻璃小方块 + 强调色光点（不使用像素 PNG 精灵）
 * - whiteboard：悬浮马克笔（带投影），无手/手臂/光标
 * - ascii_crt：ASCII 字符猫（真字符，非图片）
 * 像素主题仍走 Sprite PNG，不在这里。
 */

const ASCII_CAT = [
  '   /\\_/\\   ',
  '  ( o.o )  ',
  '   > ^ <   ',
];

export const AsciiCat: React.FC<{size?: number; color: string; blink?: boolean; glow?: string}> = ({
  size = 26,
  color,
  blink = false,
  glow,
}) => {
  const eyes = blink ? '-' : 'o';
  const lines = [
    '   /\\_/\\   ',
    `  ( ${eyes}.${eyes} )  `,
    '   > ^ <   ',
  ];
  return (
    <pre
      aria-hidden
      style={{
        margin: 0,
        fontFamily: "'VT323','Fusion Pixel',monospace",
        fontSize: size,
        lineHeight: 1.05,
        color,
        textShadow: glow ? `0 0 8px ${glow}, 0 0 22px ${glow}` : undefined,
        whiteSpace: 'pre',
        userSelect: 'none',
      }}
    >
      {lines.map((l, i) => (
        <div key={i}>{l}</div>
      ))}
    </pre>
  );
};

/** 白板悬浮马克笔：白笔杆 + 颜色笔帽/笔尾 + 毛毡笔尖，自带软投影 */
export const WbMarker: React.FC<{size?: number; color: string; delay?: number; frame: number}> = ({
  size = 120,
  color,
  delay = 0,
  frame,
}) => {
  const u = progress(frame, delay, 16);
  const scale = u <= 0 ? 0.6 : easeOutBack(u);
  const drop = (1 - easeOutBack(u)) * -30;
  return (
    <div
      style={{
        width: size,
        height: size * 0.5,
        transform: `translateY(${drop}px) scale(${scale}) rotate(-18deg)`,
        transformOrigin: 'center',
        opacity: u <= 0 ? 0 : 1,
        position: 'relative',
      }}
    >
      <svg width={size} height={size * 0.5} viewBox="0 0 160 80" style={{display: 'block', overflow: 'visible'}}>
        <ellipse cx="80" cy="66" rx="52" ry="9" fill="rgba(35,38,44,0.16)" />
        {/* 笔尾 */}
        <rect x="10" y="26" width="18" height="28" rx="6" fill={color} />
        {/* 笔杆 */}
        <rect x="26" y="24" width="92" height="32" rx="8" fill="#FFFFFF" stroke="#23262C" strokeWidth="3" />
        <rect x="40" y="32" width="46" height="6" rx="3" fill={color} opacity="0.85" />
        {/* 笔颈 + 毛毡尖 */}
        <path d="M118 28 L136 34 L136 46 L118 52 Z" fill={color} stroke="#23262C" strokeWidth="3" strokeLinejoin="round" />
        <path d="M136 34 L150 40 L136 46 Z" fill="#23262C" />
      </svg>
    </div>
  );
};

/** 暗色发布主题的几何吉祥物：三层抬升表面 + 强调色光点 */
export const DarkMark: React.FC<{size?: number; frame: number; delay?: number; accent: string}> = ({
  size = 96,
  frame,
  delay = 0,
  accent,
}) => {
  const u = progress(frame, delay, 14);
  const scale = u <= 0 ? 0.7 : easeOutBack(u);
  return (
    <div
      style={{
        width: size,
        height: size,
        transform: `scale(${scale})`,
        opacity: u <= 0 ? 0 : 1,
        position: 'relative',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: 22,
          background: 'linear-gradient(180deg,#1B2230,#10141D)',
          border: '1px solid rgba(255,255,255,0.10)',
          boxShadow: '0 18px 44px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.08)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: size * 0.34,
          height: size * 0.34,
          marginLeft: -size * 0.17,
          marginTop: -size * 0.17,
          borderRadius: '50%',
          background: accent,
          boxShadow: `0 0 24px ${accent}66, 0 0 60px ${accent}33`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: size * 0.12,
          height: size * 0.12,
          marginLeft: -size * 0.06,
          marginTop: -size * 0.06,
          borderRadius: '50%',
          background: '#0B0E06',
        }}
      />
    </div>
  );
};

/** 主题吉祥物入口：按 pack 分发 */
export const NativeMascot: React.FC<{
  pack: string;
  frame: number;
  delay?: number;
  size?: number;
  color?: string;
}> = ({pack, frame, delay = 20, size = 120, color}) => {
  const {theme} = usePixel();
  const c = theme.colors;
  if (pack === 'dark-keynote') {
    return <DarkMark size={size * 0.8} frame={frame} delay={delay} accent={c.accent} />;
  }
  if (pack === 'whiteboard') {
    return <WbMarker size={size} color={c.accent} frame={frame} delay={delay} />;
  }
  if (pack === 'ascii-crt') {
    const blink = isBlink(frame, 104, 8, 30);
    const u = progress(frame, delay, 10);
    return (
      <div style={{opacity: u, transform: `translateY(${(1 - u) * 10}px)`}}>
        <AsciiCat size={Math.round(size / 4.2)} color={c.accent} blink={blink} glow={`${c.accent}55`} />
      </div>
    );
  }
  return null;
};

/** 新主题的线性小图标（替代像素 PNG 精灵）；id 命中不了时给通用圆点/首字符 */
export const LineGlyph: React.FC<{
  id?: string;
  size?: number;
  color: string;
  accent?: string;
  strokeWidth?: number;
}> = ({id = '', size = 48, color, accent, strokeWidth = 3}) => {
  const sw = strokeWidth;
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 48 48',
    fill: 'none',
    stroke: color,
    strokeWidth: sw,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  const key = id.toLowerCase();
  let body: React.ReactNode = null;
  if (key.includes('tool') || key.includes('box') || key.includes('wrench')) {
    body = (
      <>
        <path d="M10 18h28l-3 20H13L10 18Z" />
        <path d="M17 18v-4a7 7 0 0 1 14 0v4" />
        <path d="M24 25v7" stroke={accent ?? color} />
      </>
    );
  } else if (key.includes('cloud') || key.includes('plug') || key.includes('api')) {
    body = (
      <>
        <path d="M16 34h17a7 7 0 0 0 1-13.9A11 11 0 0 0 13 23a6 6 0 0 0 3 11Z" />
        <path d="M24 34v6M20 40h8" stroke={accent ?? color} />
      </>
    );
  } else if (key.includes('ramen') || key.includes('bowl') || key.includes('food')) {
    body = (
      <>
        <path d="M8 24h32a16 16 0 0 1-32 0Z" />
        <path d="M14 18c2-3 4-3 6 0M22 18c2-3 4-3 6 0" />
        <path d="M18 12l-2-4M26 12l2-4" stroke={accent ?? color} />
      </>
    );
  } else if (key.includes('term') || key.includes('window') || key.includes('code')) {
    body = (
      <>
        <rect x="7" y="10" width="34" height="28" rx="3" />
        <path d="M7 17h34" />
        <path d="M16 25l-4 4 4 4M24 33h8" stroke={accent ?? color} />
      </>
    );
  } else if (key.includes('cat') || key.includes('mascot')) {
    body = (
      <>
        <path d="M14 16l-2-6 7 4M34 16l2-6-7 4" />
        <circle cx="24" cy="26" r="13" />
        <path d="M19 25h.1M29 25h.1" strokeWidth={4} />
        <path d="M22 30c1.5 1.5 2.5 1.5 4 0" />
      </>
    );
  } else {
    body = (
      <>
        <rect x="10" y="10" width="28" height="28" rx="6" />
        <path d="M18 24h12M24 18v12" stroke={accent ?? color} />
      </>
    );
  }
  return (
    <svg {...common} style={{display: 'block'}}>
      {body}
    </svg>
  );
};

/** ASCII 主题的字符图标（真字符，等宽） */
export const AsciiGlyph: React.FC<{id?: string; size?: number; color: string}> = ({id = '', size = 40, color}) => {
  const key = id.toLowerCase();
  let art = '[?]';
  if (key.includes('tool') || key.includes('box')) {
    art = '[#]';
  } else if (key.includes('cloud') || key.includes('plug') || key.includes('api')) {
    art = '(~)';
  } else if (key.includes('ramen') || key.includes('bowl')) {
    art = '(=)';
  } else if (key.includes('term') || key.includes('window') || key.includes('code')) {
    art = '>_';
  } else if (key.includes('cat')) {
    art = '/\\_/\\';
  }
  return (
    <span
      style={{
        fontFamily: "'VT323','Fusion Pixel',monospace",
        fontSize: size,
        lineHeight: 1,
        color,
        textShadow: `0 0 8px ${color}55`,
        whiteSpace: 'pre',
      }}
    >
      {art}
    </span>
  );
};
