import React from 'react';
import {AbsoluteFill, Img, spring, staticFile, useVideoConfig} from 'remotion';
import type {SkyConfig} from '../../config';
import {easeInOut, easeOut, prog} from '../../anim';
import {DISPLAY_FONT} from '../../fonts';
import {FoilText} from './FoilText';
import {CARD_H, CARD_W, CardMode, useCardRect} from './geometry';
import {useMetrics} from './metrics';

export const RADIUS = 46;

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
  if (!m || t < T0 - 0.01) return null;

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
      <div style={{position: 'absolute', left: r.x, top: r.y, width: CARD_W, height: CARD_H, transform: `scale(${r.k})`, transformOrigin: '0 0'}}>
        {/* layered translucent drop shadow, no blur */}
        {shadowStep.map((o, i) => (
          <div
            key={i}
            style={{position: 'absolute', left: -(i * 6), top: 10 + i * 8, width: CARD_W + i * 12, height: CARD_H + i * 10, borderRadius: RADIUS + i * 6, background: `rgba(0,0,0,${o * face})`}}
          />
        ))}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: RADIUS,
            overflow: 'hidden',
            opacity: face,
            background: 'linear-gradient(158deg, #ffffff 0%, #eef1f6 38%, #dfe4ec 62%, #f7f8fb 100%)',
          }}
        >
          {/* faint holo wash */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `url(${staticFile('foil.jpg')})`,
              backgroundSize: '1500px 1500px',
              backgroundPosition: `${-t * 30}px ${-t * 18}px`,
              opacity: 0.2,
            }}
          />
          {/* ghost portrait */}
          <Img
            src={staticFile('portrait_ghost.png')}
            style={{
              position: 'absolute',
              left: 500,
              top: 24,
              width: 450,
              height: 540,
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
