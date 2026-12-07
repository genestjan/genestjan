import {useVideoConfig} from 'remotion';

export const CARD_W = 1000;
export const CARD_H = 1400;
export type CardMode = 'video' | 'poster';

/** Card rectangle in frame pixels. Video: 5:7 card, 5% side inset (9:16) or centred (16:9). */
export const useCardRect = (mode: CardMode) => {
  const {width: W, height: H} = useVideoConfig();
  let w: number;
  let x: number;
  let y: number;
  if (mode === 'poster') {
    x = Math.round(W * 0.024);
    w = W - 2 * x;
    y = (H - w * 1.4) / 2;
  } else if (H > W) {
    w = W * 0.9;
    x = W * 0.05;
    y = H * 0.075; // card bottom ~79% of height, clear of Reels UI
  } else {
    w = (H * 0.9) / 1.4;
    x = (W - w) / 2;
    y = H * 0.05;
  }
  return {x, y, w, h: w * 1.4, k: w / CARD_W, W, H};
};
