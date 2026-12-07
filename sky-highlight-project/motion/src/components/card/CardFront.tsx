import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import type {SkyConfig} from '../../config';
import {easeInOut, easeOut, prog} from '../../anim';
import {DISPLAY_FONT, LABEL_FONT, SCRIPT_FONT} from '../../fonts';
import {Bullets} from '../Bullets';
import {silverFlipX} from './flip';
import {CARD_H, CARD_W, CardMode, useCardRect} from './geometry';
import {RADIUS} from './CardBack';

const HOLO = 'linear-gradient(90deg, #8fe9f2, #b7a6f5, #f6a9d8, #f3d98c, #8fe9f2)';

/** Name label with the S, K, Y initials emphasised. */
const FullName: React.FC<{text: string; color: string; hi: string}> = ({text, color, hi}) => {
  const words = text.split(' ');
  return (
    <>
      {words.map((w, i) => (
        <React.Fragment key={i}>
          {i > 0 && ' '}
          {i < 3 ? (
            <>
              <span style={{color: hi, fontWeight: 800}}>{w[0]}</span>
              {w.slice(1)}
            </>
          ) : (
            w
          )}
        </React.Fragment>
      ))}
    </>
  );
};

/** Everything that sits IN FRONT of the player cut-out: border, labels, crests, signature, badge, shine. */
export const CardFront: React.FC<{config: SkyConfig; t: number; mode?: CardMode}> = ({config: cfg, t, mode = 'video'}) => {
  const r = useCardRect(mode);
  const {timing, text, card, colors} = cfg;
  const T0 = timing.finaleStart;
  const sx = silverFlipX(t, timing);
  if (t < T0 - 0.01 || sx <= 0.001) return null;

  const stagger = (start: number, dur = 0.55) => {
    const p = prog(t, start, dur, easeOut);
    return {opacity: p, transform: `translateY(${(1 - p) * 22}px)`} as React.CSSProperties;
  };
  const border = prog(t, T0, 0.4, easeInOut);
  const shimmerX = -((t * card.holoSpeed) % 1000);
  const sigReveal = prog(t, timing.subtitleIn + 0.3, 0.9, easeInOut);
  const shine = prog(t, timing.flipStart - card.shineDuration, card.shineDuration, easeInOut);
  const ink = colors.cardInk;
  const label: React.CSSProperties = {fontFamily: LABEL_FONT, color: ink, whiteSpace: 'nowrap', lineHeight: 1};
  const ruleP = prog(t, timing.subtitleIn, 0.7, easeInOut);

  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: r.x + (r.w * (1 - sx)) / 2, top: r.y, width: CARD_W, height: CARD_H, transform: `scale(${r.k * sx}, ${r.k})`, transformOrigin: '0 0'}}>
        {/* holo border */}
        <svg width={CARD_W} height={CARD_H} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
          <defs>
            <linearGradient id="holoStroke" gradientUnits="userSpaceOnUse" x1={shimmerX} y1="0" x2={shimmerX + 1000} y2="300" spreadMethod="repeat">
              <stop offset="0" stopColor="#7fe3ee" />
              <stop offset="0.28" stopColor="#b09cf6" />
              <stop offset="0.55" stopColor="#f7a3d3" />
              <stop offset="0.8" stopColor="#f4d98a" />
              <stop offset="1" stopColor="#7fe3ee" />
            </linearGradient>
          </defs>
          <rect x={4} y={4} width={CARD_W - 8} height={CARD_H - 8} rx={RADIUS - 3} fill="none" stroke="url(#holoStroke)" strokeWidth={8} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - border} />
          <rect x={14} y={14} width={CARD_W - 28} height={CARD_H - 28} rx={RADIUS - 12} fill="none" stroke="rgba(120,130,155,0.35)" strokeWidth={1.5} opacity={border} />
        </svg>

        {/* clipped content */}
        <div style={{position: 'absolute', inset: 0, borderRadius: RADIUS, overflow: 'hidden'}}>
          {/* dotted rainbow accents */}
          {Array.from({length: 11}).map((_, i) => {
            const p = prog(t, T0 + 0.4 + i * 0.03, 0.35, easeOut);
            return (
              <div key={i} style={{position: 'absolute', left: 500 + (i - 5) * 26 - 5, top: 40, width: 10, height: 10, borderRadius: 5, background: `hsl(${185 + i * 17},75%,72%)`, transform: `scale(${p})`}} />
            );
          })}
          {/* position label */}
          {text.position && (
            <div style={{...label, position: 'absolute', left: 64, top: 84, fontWeight: 700, fontSize: card.positionSize, letterSpacing: '0.3em', ...stagger(timing.titleIn + 0.2)}}>
              {text.position}
            </div>
          )}
          {/* full name above the hero word */}
          <div style={{...label, position: 'absolute', left: 0, width: CARD_W, textAlign: 'center', top: card.titleBaselineY - card.titleWidth * 0.652 - card.fullNameGap, fontWeight: 600, fontSize: card.fullNameSize, letterSpacing: '0.24em', ...stagger(timing.titleIn + 0.35)}}>
            <FullName text={text.fullName} color={ink} hi={colors.cardGreen} />
          </div>

          {/* swatches + signature: left column under the number */}
          <div style={{position: 'absolute', left: 64, top: card.swatchTop, display: 'flex', gap: 12, ...stagger(timing.footerIn)}}>
            {[colors.primary, colors.accent, '#FFFFFF'].map((c, i) => (
              <div key={i} style={{width: 30, height: 30, background: c, border: `2px solid ${colors.cardInk}`}} />
            ))}
          </div>
          <div style={{position: 'absolute', left: 60, top: card.signatureTop, transform: 'rotate(-4deg)', transformOrigin: '0 100%'}}>
            <div style={{clipPath: `inset(-20% ${(1 - sigReveal) * 100}% -20% 0)`, position: 'relative'}}>
              <div style={{fontFamily: SCRIPT_FONT, fontSize: card.signatureSize, lineHeight: 1, color: 'rgba(60,40,0,0.5)', whiteSpace: 'nowrap', position: 'absolute', left: 2, top: 3}}>{text.signature}</div>
              <div
                style={{
                  fontFamily: SCRIPT_FONT,
                  fontSize: card.signatureSize,
                  lineHeight: 1,
                  whiteSpace: 'nowrap',
                  color: 'transparent',
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  backgroundImage: `linear-gradient(100deg, ${colors.gold1} 0%, ${colors.gold2} 35%, ${colors.gold1} 60%, ${colors.gold2} 100%)`,
                  position: 'relative',
                  padding: '0 10px',
                }}
              >
                {text.signature}
              </div>
            </div>
          </div>

          {/* footer line + rule */}
          <div style={{...label, position: 'absolute', left: 0, width: CARD_W, textAlign: 'center', top: 1148, fontWeight: 700, fontSize: card.footerLineSize, letterSpacing: '0.2em', ...stagger(timing.subtitleIn)}}>
            <Bullets text={text.footerLine} accent={colors.cardGreen} />
          </div>
          <div style={{position: 'absolute', left: 64, top: 1198, width: 872, height: 2, background: 'linear-gradient(90deg, rgba(150,158,176,0), #9aa3b8 20%, #9aa3b8 80%, rgba(150,158,176,0))', transform: `scaleX(${ruleP})`}} />

          {/* bottom row: name | crests + swatches | badge */}
          <div style={{position: 'absolute', left: 64, top: 1224, ...stagger(timing.footerIn)}}>
            <div style={{fontFamily: DISPLAY_FONT, fontSize: card.nameSize, lineHeight: 1, color: ink, letterSpacing: '0.01em'}}>{text.athlete}</div>
            <div style={{...label, fontWeight: 600, fontSize: 26, letterSpacing: '0.34em', marginTop: 8}}>{text.surname}</div>
            <div style={{width: 64, height: 5, background: colors.accent, marginTop: 14, boxShadow: 'none', outline: `1px solid ${ink}`}} />
          </div>

          <div style={{position: 'absolute', left: 0, width: CARD_W, top: 1214, display: 'flex', justifyContent: 'center', gap: 22, ...stagger(timing.subtitleIn + 0.15)}}>
            <Img src={staticFile('crest_rangers.png')} style={{height: card.crestHeight, width: card.crestHeight}} />
            <Img src={staticFile('crest_coachjames.png')} style={{height: card.crestHeight, width: card.crestHeight}} />
          </div>
          <div style={{position: 'absolute', right: 64, top: 1242, ...stagger(timing.footerIn + 0.1), textAlign: 'right'}}>
            <div style={{...label, fontWeight: 800, fontSize: card.badgeSize, letterSpacing: '0.22em', marginRight: '-0.22em'}}>{text.badgeCard}</div>
            <div style={{height: 6, marginTop: 12, backgroundImage: HOLO, backgroundSize: '200% 100%', backgroundPosition: `${-(t * 60) % 200}% 0`}} />
          </div>

          {/* final shine sweep */}
          {shine > 0 && shine < 1 && (
            <div
              style={{
                position: 'absolute',
                left: -300 + shine * 1700,
                top: -200,
                width: 240,
                height: 1800,
                transform: 'rotate(22deg)',
                background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.55), rgba(255,255,255,0))',
              }}
            />
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};
