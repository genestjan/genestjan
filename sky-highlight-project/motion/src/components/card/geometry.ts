import {useVideoConfig} from 'remotion';
import {CardMode, cardRectFor} from './rect';

export const CARD_W = 1000;
export const CARD_H = 1400;
export type {CardMode};

/** Card rectangle in frame pixels (shared by the silver and BOOM cards). */
export const useCardRect = (mode: CardMode) => {
  const {width: W, height: H} = useVideoConfig();
  return {...cardRectFor(W, H, mode), W, H};
};
