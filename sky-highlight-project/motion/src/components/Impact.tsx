import React from 'react';
import {AbsoluteFill, Easing} from 'remotion';
import type {OverlayProps} from '../config';
import {interpolate} from 'remotion';
import {useT} from '../anim';
import {useLayout} from '../layout';

const ringEase = Easing.bezier(0.15, 0.7, 0.2, 1);

export const Impact: React.FC<OverlayProps> = ({config: cfg}) => {
  const {frame, fps} = useT();
  const {w, h, u, key} = useLayout(cfg);
  const f0 = Math.round(cfg.timing.impact * fps);
  const rel = frame - f0;
  const dur = Math.round(fps * 1.1);
  if (rel < 0 || rel > dur) return null;

  const p = cfg.impactPoint[key];
  const cx = p.x * w;
  const cy = p.y * h;
  const maxR = Math.max(w, h) * 0.6;

  // 4-frame white flash, hard hit then decay
  const flashOpacity = [0.92, 0.6, 0.3, 0.12][rel] ?? 0;
  // central glow (radial gradient, no blur filter)
  const glow = interpolate(rel, [0, 24], [0.75, 0], {extrapolateRight: 'clamp'});
  const glowScale = interpolate(rel, [0, 24], [0.6, 1.5], {extrapolateRight: 'clamp', easing: ringEase});

  const ring = (delay: number, len: number, sw0: number, color: string, peak: number) => {
    const k = interpolate(rel - delay, [0, len], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: ringEase,
    });
    const fade = interpolate(rel - delay, [0, len * 0.25, len], [0, 1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    return {
      r: 30 * u + k * maxR,
      sw: Math.max(1, sw0 * u * (1 - k * 0.85)),
      o: fade * peak,
      color,
    };
  };
  const rings = [
    ring(0, Math.round(fps * 0.95), 18, '#FFFFFF', 0.95),
    ring(4, Math.round(fps * 0.85), 7, cfg.colors.accent, 0.9),
    ring(8, Math.round(fps * 0.75), 3, '#FFFFFF', 0.6),
  ];
  const GR = 420 * u;

  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', inset: 0, background: '#fff', opacity: flashOpacity}} />
      <div
        style={{
          position: 'absolute',
          left: cx - GR,
          top: cy - GR,
          width: GR * 2,
          height: GR * 2,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.35) 30%, rgba(255,255,255,0) 68%)',
          opacity: glow,
          transform: `scale(${glowScale})`,
        }}
      />
      <svg width={w} height={h} style={{position: 'absolute', left: 0, top: 0}}>
        {rings.map((r, i) => (
          <circle key={i} cx={cx} cy={cy} r={r.r} fill="none" stroke={r.color} strokeWidth={r.sw} opacity={r.o} />
        ))}
      </svg>
    </AbsoluteFill>
  );
};
