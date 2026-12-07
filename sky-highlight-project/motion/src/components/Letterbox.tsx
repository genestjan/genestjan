import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {OverlayProps} from '../config';
import {easeInOut, easeOut, prog, useT} from '../anim';
import {useLayout} from '../layout';

export const Letterbox: React.FC<OverlayProps> = ({config: cfg}) => {
  const {t} = useT();
  const {barH, w} = useLayout(cfg);
  const {timing, bars, colors} = cfg;
  const inP = prog(t, 0, bars.introDuration, easeOut);
  const outP = prog(t, timing.finaleStart, bars.retractDuration, easeInOut);
  const open = inP * (1 - outP);
  const h = barH * open;
  const hair = Math.max(0, 1 - outP * 1.6) * inP;
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: 0, top: 0, width: w, height: h, background: colors.bars}} />
      <div style={{position: 'absolute', left: 0, bottom: 0, width: w, height: h, background: colors.bars}} />
      {/* thin accent hairlines on the inner edges */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: h,
          width: w,
          height: 2,
          background: colors.accent,
          opacity: hair * 0.9,
          transform: `scaleX(${inP})`,
          transformOrigin: 'left',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          bottom: h,
          width: w,
          height: 2,
          background: colors.accent,
          opacity: hair * 0.9,
          transform: `scaleX(${inP})`,
          transformOrigin: 'right',
        }}
      />
    </AbsoluteFill>
  );
};
