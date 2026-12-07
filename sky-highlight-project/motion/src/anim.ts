import {Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Keyframe} from './config';

export const easeOut = Easing.bezier(0.16, 1, 0.3, 1); // snappy expo-style settle
export const easeIn = Easing.bezier(0.7, 0, 0.84, 0);
export const easeInOut = Easing.bezier(0.76, 0, 0.24, 1);
export const linear = (x: number) => x;

/** Progress 0..1 of a tween starting at `start` (s) lasting `dur` (s). */
export const prog = (t: number, start: number, dur: number, easing: (x: number) => number = easeOut) =>
  interpolate(t, [start, start + dur], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing,
  });

export const useT = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return {t: frame / fps, frame, fps};
};

export const sampleKeyframes = (kfs: Keyframe[], t: number) => {
  if (t <= kfs[0].t) return {x: kfs[0].x, y: kfs[0].y};
  const last = kfs[kfs.length - 1];
  if (t >= last.t) return {x: last.x, y: last.y};
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (t >= a.t && t <= b.t) {
      const k = (t - a.t) / (b.t - a.t);
      return {x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k};
    }
  }
  return {x: last.x, y: last.y};
};

/** Mix a hex colour toward white (amt>0) or black (amt<0). */
export const shade = (hex: string, amt: number) => {
  const n = parseInt(hex.replace('#', ''), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const target = amt >= 0 ? 255 : 0;
    return Math.round(c + (target - c) * Math.abs(amt));
  });
  return `rgb(${ch[0]},${ch[1]},${ch[2]})`;
};
