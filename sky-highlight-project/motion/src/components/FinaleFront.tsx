import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {OverlayProps} from '../config';
import {easeInOut, easeOut, prog, useT} from '../anim';
import {useLayout} from '../layout';
import {LABEL_FONT} from '../fonts';
import {Bullets} from './Bullets';

export const FinaleFront: React.FC<OverlayProps> = ({config: cfg}) => {
  const {t} = useT();
  const {w, h, u, portrait, key} = useLayout(cfg);
  const {colors, text, timing, finale} = cfg;
  if (t < timing.subtitleIn - 0.01) return null;

  const sub = prog(t, timing.subtitleIn, 0.6, easeOut);
  const subRule = prog(t, timing.subtitleIn, 0.7, easeInOut);
  const foot = prog(t, timing.footerIn, 0.55, easeOut);
  const footRule = prog(t, timing.footerIn, 0.7, easeInOut);
  const scrim = prog(t, timing.subtitleIn - 0.1, 0.8, easeOut);

  const subFs = (portrait ? 40 : 50) * u;
  const ruleW = (portrait ? 70 : 170) * u;
  const footRuleW = (portrait ? 150 : 260) * u;

  return (
    <AbsoluteFill>
      {/* gentle legibility scrim for text over footage */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          width: w,
          height: h * (portrait ? 0.4 : 0.34),
          background: 'linear-gradient(to top, rgba(4,8,20,0.5) 0%, rgba(4,8,20,0.22) 55%, rgba(4,8,20,0) 100%)',
          opacity: scrim,
        }}
      />
      {/* subtitle */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          width: w,
          top: h * finale.subtitleY[key],
          transform: 'translateY(-50%)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 28 * u,
        }}
      >
        <div style={{width: ruleW, height: 2 * u, background: colors.accent, transform: `scaleX(${subRule})`, transformOrigin: 'right'}} />
        <div style={{overflow: 'hidden', padding: `${4 * u}px 0`}}>
          <div
            style={{
              fontFamily: LABEL_FONT,
              fontWeight: 600,
              fontSize: subFs,
              letterSpacing: '0.26em',
              marginRight: '-0.26em',
              lineHeight: 1,
              color: colors.ink,
              whiteSpace: 'nowrap',
              transform: `translateY(${(1 - sub) * 110}%)`,
            }}
          >
            <Bullets text={text.subtitle} accent={colors.accent} />
          </div>
        </div>
        <div style={{width: ruleW, height: 2 * u, background: colors.accent, transform: `scaleX(${subRule})`, transformOrigin: 'left'}} />
      </div>
      {/* footer badge */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          width: w,
          top: h * finale.footerY[key],
          transform: 'translateY(-50%)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 22 * u,
        }}
      >
        <div style={{width: footRuleW, height: 1.5 * u, background: 'rgba(255,255,255,0.7)', transform: `scaleX(${footRule})`, transformOrigin: 'right'}} />
        <div
          style={{
            fontFamily: LABEL_FONT,
            fontWeight: 700,
            fontSize: 34 * u,
            letterSpacing: '0.4em',
            lineHeight: 1,
            color: '#0A0F1E',
            background: colors.accent,
            padding: `${10 * u}px ${24 * u}px`,
            opacity: foot,
            clipPath: `inset(0 ${(1 - foot) * 100}% 0 0)`,
          }}
        >
          <span style={{marginRight: '-0.4em'}}>{text.footer}</span>
        </div>
        <div style={{width: footRuleW, height: 1.5 * u, background: 'rgba(255,255,255,0.7)', transform: `scaleX(${footRule})`, transformOrigin: 'left'}} />
      </div>
    </AbsoluteFill>
  );
};
