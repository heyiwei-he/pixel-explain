import React from 'react';

interface PixelPlusProps {
  /** 总尺寸，必须能被 3 整除 */
  size: number;
  color: string;
  shadowColor?: string;
  shadowOffset?: number;
  style?: React.CSSProperties;
}

/** 像素十字装饰「+」：由 5 个整数像素块拼成，可带硬偏移投影 */
export const PixelPlus: React.FC<PixelPlusProps> = ({size, color, shadowColor, shadowOffset = 0, style}) => {
  const cell = Math.max(1, Math.round(size / 3));
  const total = cell * 3;
  const cells: [number, number][] = [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
    [1, 2],
  ];
  const layer = (fill: string, dx: number, dy: number, key: string) => (
    <div key={key} style={{position: 'absolute', left: dx, top: dy, width: total, height: total}}>
      {cells.map(([cx, cy], i) => (
        <div key={i} style={{position: 'absolute', left: cx * cell, top: cy * cell, width: cell, height: cell, background: fill}} />
      ))}
    </div>
  );
  return (
    <div style={{position: 'relative', width: total + shadowOffset, height: total + shadowOffset, ...style}}>
      {shadowColor && shadowOffset > 0 ? layer(shadowColor, shadowOffset, shadowOffset, 'shadow') : null}
      {layer(color, 0, 0, 'front')}
    </div>
  );
};
