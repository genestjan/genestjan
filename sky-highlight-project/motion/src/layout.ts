import {useVideoConfig} from 'remotion';
import type {SkyConfig} from './config';

export const useLayout = (cfg: SkyConfig) => {
  const {width: w, height: h} = useVideoConfig();
  const portrait = h > w;
  const u = Math.min(w, h) / 1080; // unit scale (1 for both formats)
  const barH = portrait
    ? Math.round(h * cfg.bars.portraitFraction)
    : Math.round((h - w / cfg.bars.landscapeAspect) / 2);
  const safeX = Math.round(w * 0.05);
  const safeY = Math.round(h * 0.05);
  const key = portrait ? 'portrait' : 'landscape';
  return {w, h, portrait, u, barH, safeX, safeY, key} as const;
};

/** Renders a string, colouring each "•" with the accent colour. */
export const splitBullets = (s: string) => s.split('•');
