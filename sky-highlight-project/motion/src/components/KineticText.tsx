import React from 'react';
import {AbsoluteFill, Easing} from 'remotion';
import type {OverlayProps} from '../config';
import {easeIn, prog, useT} from '../anim';
import {useLayout} from '../layout';
import {DISPLAY_FONT} from '../fonts';

const punch = Easing.bezier(0.18, 1.45, 0.32, 1); // fast in, slight overshoot, settle

/** One punchy word block: scale-punch in with zoom-blur ghosts, hold, then push through and out before the snap. */
export const KineticText: React.FC<OverlayProps> = ({config: cfg}) => {
  const {t} = useT();
  const {w, h, u, portrait} = useLayout(cfg);
  const k = cfg.kinetic;
  const p = portrait ? k.portrait : k.landscape;
  if (t < k.in - 0.01 || t > k.out + 0.02) return null;

  const pin = prog(t, k.in, 0.2, punch); // 0 -> 1 (overshoots slightly)
  const pout = prog(t, k.out - 0.2, 0.2, easeIn); // 0 -> 1
  const base = 2.3 - 1.3 * pin; // 2.3x -> 1.0x
  const drift = 1 + 0.04 * prog(t, k.in + 0.2, k.out - k.in, (x) => x);
  const scale = (base + 0.32 * pout) * drift;
  const opacity = Math.min(1, prog(t, k.in, 0.05, (x) => x)) * (1 - pout);

  // radial zoom ghosts: strength follows how fast the scale is changing
  const vin = Math.max(0, 1 - pin);
  const speed = Math.max(vin, pout);
  const ghosts = speed > 0.04 ? [1, 2, 3, 4] : [];

  const fs = p.size * u;
  const word = (
    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', transform: 'skewX(-8deg)'}}>
      <div
        style={{
          fontFamily: DISPLAY_FONT,
          fontSize: fs,
          lineHeight: 1,
          letterSpacing: '0.02em',
          color: '#fff',
          whiteSpace: 'nowrap',
          textTransform: 'uppercase',
          textShadow: `0 ${6 * u}px ${28 * u}px rgba(0,0,0,0.55), 0 ${2 * u}px ${4 * u}px rgba(0,0,0,0.5)`,
        }}
      >
        {k.text}
      </div>
      <div
        style={{
          marginTop: 10 * u,
          height: Math.max(6, 9 * u),
          width: `${prog(t, k.in + 0.12, 0.3, Easing.bezier(0.16, 1, 0.3, 1)) * 100}%`,
          background: cfg.colors.accent,
          alignSelf: 'flex-start',
          boxShadow: `0 0 ${18 * u}px ${cfg.colors.accent}`,
        }}
      />
    </div>
  );

  const place = (s: number, o: number, key: string | number) => (
    <div
      key={key}
      style={{
        position: 'absolute',
        left: p.x * w,
        top: p.y * h,
        transform: `translate(-50%, -50%) scale(${s})`,
        opacity: o,
        willChange: 'transform',
      }}
    >
      {word}
    </div>
  );

  return (
    <AbsoluteFill>
      {ghosts.map((g) => place(scale * (1 + (pout > vin ? -1 : 1) * 0.045 * g * speed), opacity * 0.3 * (1 - g / 5) * speed, g))}
      {place(scale, opacity, 'main')}
    </AbsoluteFill>
  );
};
