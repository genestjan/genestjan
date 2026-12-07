import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {OverlayProps} from '../config';
import {easeIn, easeInOut, easeOut, prog, useT} from '../anim';
import {useLayout} from '../layout';
import {LABEL_FONT} from '../fonts';
import {Bullets} from './Bullets';

export const Badge: React.FC<OverlayProps> = ({config: cfg}) => {
  const {t} = useT();
  const {portrait, barH, safeX, h, u} = useLayout(cfg);
  const {timing, colors, text} = cfg;
  const tIn = timing.badgeIn;
  const tOut = timing.badgeOut;
  if (t < tIn - 0.01 || t > tOut + 0.01) return null;

  const lineIn = prog(t, tIn, 0.4, easeInOut);
  const lineOut = prog(t, tOut - 0.25, 0.25, easeInOut);
  const panelIn = prog(t, tIn + 0.15, 0.5, easeOut);
  const panelOut = prog(t, tOut - 0.3, 0.25, easeIn);

  const top = barH + Math.round(h * 0.03);
  const fs = 34 * u;
  const pos: React.CSSProperties = portrait
    ? {left: 0, right: 0, display: 'flex', justifyContent: 'center'}
    : {left: safeX};

  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', top, ...pos}}>
        <div style={{position: 'relative', display: 'inline-block'}}>
          <div
            style={{
              clipPath: `inset(0 ${(1 - panelIn) * 100}% 0 ${panelOut * 100}%)`,
              display: 'flex',
              alignItems: 'stretch',
              background: colors.panel,
            }}
          >
            <div style={{width: 8 * u, background: colors.accent}} />
            <div
              style={{
                fontFamily: LABEL_FONT,
                fontWeight: 700,
                fontSize: fs,
                letterSpacing: '0.16em',
                lineHeight: 1,
                color: colors.ink,
                padding: `${16 * u}px ${28 * u}px ${15 * u}px ${24 * u}px`,
                whiteSpace: 'nowrap',
              }}
            >
              <Bullets text={text.badge} accent={colors.accent} />
            </div>
          </div>
          {/* thin accent line wipe */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: -4 * u,
              height: 3 * u,
              background: colors.accent,
              transform: `translateX(${lineOut * 100}%) scaleX(${lineIn})`,
              transformOrigin: 'left',
              overflow: 'hidden',
            }}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};
