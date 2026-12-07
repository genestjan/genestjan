// Pure card-rect maths (no imports) so scripts/export_card_rect.mjs can reuse it.
export const CARD_RADIUS = 46; // design units (card is 1000 x 1400)
export type CardMode = 'video' | 'poster';

export const cardRectFor = (W: number, H: number, mode: CardMode) => {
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
  return {x, y, w, h: w * 1.4, k: w / 1000, radius: (CARD_RADIUS * w) / 1000};
};
