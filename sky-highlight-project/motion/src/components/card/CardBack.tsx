import React from 'react';
import {AbsoluteFill, Img, spring, staticFile, useVideoConfig} from 'remotion';
import type {SkyConfig} from '../../config';
import {easeInOut, easeOut, prog} from '../../anim';
import {DISPLAY_FONT} from '../../fonts';
import {FoilText} from './FoilText';
import {silverFlipX} from './flip';
import {CARD_H, CARD_W, CardMode, useCardRect} from './geometry';
import {useMetrics} from './metrics';

export const RADIUS = 46;

// rounded-rect path (shadow rings only, so the see-through card interior stays clean)
const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;

/** Everything that sits BEHIND the player cut-out: card face, ghost portrait, foil SKY and number. */
export const CardBack: React.FC<{config: SkyConfig; t: number; mode?: CardMode}> = ({config: cfg, t, mode = 'video'}) => {
  const {fps} = useVideoConfig();
  const r = useCardRect(mode);
  const {timing, text, card, colors} = cfg;
  const m = useMetrics([
    {key: 'title', text: 'SKY', family: DISPLAY_FONT, weight: 400},
    {key: 'num', text: text.number || '5', family: DISPLAY_FONT, weight: 400},
  ]);
  const T0 = timing.finaleStart;
  const sx = silverFlipX(t, timing);
  if (!m || t < T0 - 0.01 || sx <= 0.001) return null;

  const face = prog(t, T0 + 0.1, 0.45, easeOut);
  const ghost = prog(t, T0 + 0.35, 0.8, easeOut);
  const f = (s: number) => Math.max(0, Math.round((t - s) * fps));
  const rise = (start: number) => spring({frame: f(start), fps, config: {damping: 15, stiffness: 120, mass: 0.9}});
  const titleP = rise(timing.titleIn);
  const numP = rise(timing.titleIn + 0.15);
  const titleReveal = prog(t, timing.titleIn, 0.5, easeOut);
  const numReveal = prog(t, timing.titleIn + 0.15, 0.5, easeOut);

  const titleFs = card.titleWidth / (m.title.w - 0.0);
  const numFs = card.numberCap / m.num.cap;
  const shadowStep = [0.1, 0.07, 0.04];

  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: r.x + (r.w * (1 - sx)) / 2, top: r.y, width: CARD_W, height: CARD_H, transform: `scale(${r.k * sx}, ${r.k})`, transformOrigin: '0 0'}}>
        {/* layered translucent drop shadow, no blur */}
        <svg width={CARD_W} height={CARD_H} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
          {shadowStep.map((o, i) => (
            <path
              key={i}
              fillRule="evenodd"
              fill={`rgba(0,0,0,${o * face})`}
              d={`${rr(-(i * 6), 10 + i * 8, CARD_W + i * 12, CARD_H + i * 10, RADIUS + i * 6)} ${rr(0, 0, CARD_W, CARD_H, RADIUS)}`}
            />
          ))}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: RADIUS,
            overflow: 'hidden',
            opacity: face,
            background: `radial-gradient(ellipse at 50% 45%, rgba(255,255,255,${card.faceWash}) 0%, rgba(255,255,255,${card.faceWash}) 55%, rgba(18,22,28,0.3) 100%)`,
          }}
        >
          {/* ghost portrait */}
          <Img
            src={staticFile('portrait_ghost.png')}
            style={{
              position: 'absolute',
              left: 555,
              top: 14,
              width: 417,
              height: 500,
              opacity: card.ghostOpacity * ghost,
              transform: `translateY(${(1 - ghost) * 26}px)`,
            }}
          />
          {/* number */}
          <div style={{position: 'absolute', inset: 0, clipPath: `inset(0 0 ${(1 - numReveal) * 100}% 0)`, transform: `translateY(${(1 - numP) * 70}px)`}}>
            <FoilText text={text.number || '5'} family={DISPLAY_FONT} metrics={m.num} fs={numFs} x={64} baselineY={74 + card.numberCap + 72} t={t} sweepAt={timing.titleIn + 0.4} ink={colors.cardInk} />
          </div>
          {/* hero word */}
          <div style={{position: 'absolute', inset: 0, clipPath: `inset(0 0 ${(1 - titleReveal) * 100}% 0)`, transform: `translateY(${(1 - titleP) * 110}px)`}}>
            <FoilText text={text.athlete} family={DISPLAY_FONT} metrics={m.title} fs={titleFs} x={CARD_W / 2} centred baselineY={card.titleBaselineY} t={t} sweepAt={timing.titleIn + 0.25} ink={colors.cardInk} letterSpacing={0} />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
