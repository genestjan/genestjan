import {SkyConfig} from '../../config';
import {Easing, interpolate} from 'remotion';

const clamp01 = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** Horizontal squeeze of the silver card while it flips away (1 -> 0 between flipStart and flipEnd). */
export const silverFlipX = (t: number, tm: SkyConfig['timing']) =>
  tm.externalFlip ? (t < tm.flipEnd ? 1 : 0) :
  t < tm.flipStart ? 1 : t >= tm.flipEnd ? 0 : Math.cos(interpolate(t, [tm.flipStart, tm.flipEnd], [0, Math.PI / 2], clamp01));

/** BOOM card flips in right at boomStart (0 -> 1 over 0.15 s). */
export const boomFlipX = (t: number, tm: SkyConfig['timing']) =>
  tm.externalFlip ? 1 :
  Math.sin(interpolate(t, [tm.boomStart, tm.boomStart + 0.15], [0, Math.PI / 2], {...clamp01, easing: Easing.out(Easing.quad)}));

/** First time the BOOM layers are drawn. With externalFlip the compositor needs the BOOM face during the flip. */
export const boomVisibleFrom = (tm: SkyConfig['timing']) => (tm.externalFlip ? tm.flipStart : tm.boomStart);
