import React from 'react';
import {staticFile} from 'remotion';
import {usePixel} from '../pixelContext';
import type {AssetEntry} from '../types';

export const resolveAsset = (id: string | undefined, assets: Record<string, AssetEntry>, placeholder: AssetEntry): AssetEntry => {
  if (id && assets[id]) {
    return assets[id];
  }
  return placeholder;
};

interface SpriteProps {
  id?: string;
  /** 整数倍最近邻放大倍数 */
  scale: number;
  blink?: boolean;
  style?: React.CSSProperties;
}

/** 透明底像素 PNG：按整数倍最近邻放大（image-rendering: pixelated），保证硬边像素不糊 */
export const Sprite: React.FC<SpriteProps> = ({id, scale, blink = false, style}) => {
  const {prop} = usePixel();
  const a = resolveAsset(id, prop.assets, prop.placeholder);
  const useBlink = blink && Boolean(a.blink);
  const src = useBlink ? (a.blink as string) : a.src;
  return (
    <img
      src={staticFile(src)}
      width={a.w * scale}
      height={a.h * scale}
      alt={id ?? 'placeholder'}
      draggable={false}
      style={{display: 'block', imageRendering: 'pixelated', ...style}}
    />
  );
};

/** 取某个素材在给定容器内的最大整数放大倍数 */
export const fitSpriteScale = (id: string | undefined, assets: Record<string, AssetEntry>, placeholder: AssetEntry, boxW: number, boxH: number, maxScale: number): number => {
  const a = resolveAsset(id, assets, placeholder);
  const s = Math.floor(Math.min(boxW / a.w, boxH / a.h));
  return Math.max(1, Math.min(maxScale, s));
};
