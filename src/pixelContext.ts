import {createContext, useContext} from 'react';
import rawAspects from '../config/aspects.json';
import rawThemes from '../config/themes.json';
import type {AspectDef, AspectKey, PixelSceneProps, ThemeDef} from './types';

export const THEMES = rawThemes as unknown as Record<string, ThemeDef>;
export const ASPECTS = rawAspects as unknown as Record<AspectKey, AspectDef>;

export interface PixelCtxValue {
  prop: PixelSceneProps;
  theme: ThemeDef;
  cfg: AspectDef;
}

export const PixelContext = createContext<PixelCtxValue | null>(null);

export const usePixel = (): PixelCtxValue => {
  const v = useContext(PixelContext);
  if (!v) {
    throw new Error('usePixel 必须在 PixelContext.Provider 内使用');
  }
  return v;
};

/** 把 #RRGGBB 转成 rgba() */
export const withAlpha = (hex: string, alpha: number): string => {
  const h = hex.replace('#', '');
  if (h.length !== 6) {
    return hex;
  }
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
};
