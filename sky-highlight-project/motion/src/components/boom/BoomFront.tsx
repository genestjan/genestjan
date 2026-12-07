import {boomVisibleFrom} from '../card/flip';
import React from 'react';
import {AbsoluteFill, Easing, Img, interpolate, staticFile} from 'remotion';
import type {SkyConfig} from '../../config';
import {easeOut, prog} from '../../anim';
import {COMIC_FONT, LABEL_FONT} from '../../fonts';
import {CARD_H, CARD_W, CardMode, useCardRect} from '../card/geometry';
import {boomFlipX} from '../card/flip';
import {useMetrics} from '../card/metrics';
import {BOOM_RADIUS} from './BoomBack';
import {ComicText, starPath} from './comic';

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** One diagonal speed-slash pair (orange + blue) for the top-left corner; mirrored for the others. */
const Slash: React.FC<{slide: number}> = ({slide}) => (
  <g transform={`translate(${-slide * 170} ${-slide * 170})`}>
    <path d="M0 150 L150 0 L198 0 L0 198 Z" fill="#ff7a1a" stroke="#14141c" strokeWidth={6} strokeLinejoin="round" />
    <path d="M0 88 L88 0 L121 0 L0 121 Z" fill="#2b6fff" stroke="#14141c" strokeWidth={6} strokeLinejoin="round" />
    <path d="M0 127 L127 0 L137 0 L0 137 Z" fill="#fff" />
  </g>
);

/** Everything IN FRONT of the player: name lettering, crests, #5 burst, slab edges, corner slashes. */
export const BoomFront: React.FC<{config: SkyConfig; t: number; mode?: CardMode}> = ({config: cfg, t, mode = 'video'}) => {
  const r = useCardRect(mode);
  const {timing, text, boom} = cfg;
  const m = useMetrics([
    {key: 'surname', text: text.surname, family: COMIC_FONT, weight: 400},
    {key: 'first', text: text.athlete, family: COMIC_FONT, weight: 400},
  ]);
  const sx = boomFlipX(t, timing);
  if (!m || t < boomVisibleFrom(timing) - 0.01) return null;

  const nameAt = timing.boomHit + 0.25;
  const slam = interpolate(t - nameAt, [0, 0.12, 0.26], [1.8, 0.94, 1], {...clamp, easing: Easing.out(Easing.cubic)});
  const nameOn = t >= nameAt ? 1 : 0;
  const shake = (1 - prog(t, nameAt, 0.3, easeOut)) * 7 * Math.sin((t - nameAt) * 90);
  const slashP = prog(t, timing.boomStart + 0.05, 0.4, easeOut);
  const lower = prog(t, nameAt + 0.2, 0.4, easeOut);
  const burst5 = interpolate(t - (nameAt + 0.3), [0, 0.1, 0.22], [0, 1.2, 1], {...clamp, easing: Easing.out(Easing.cubic)});

  const badge = interpolate(t - (timing.boomHit + 0.1), [0, 0.1, 0.24], [0, 1.15, 1], {...clamp, easing: Easing.out(Easing.cubic)});
  const fsS = boom.nameWidth / m.surname.w;
  const capS = m.surname.cap * fsS;
  const fsF = boom.firstSize;
  const capF = m.first.cap * fsF;
  const nameBase = boom.nameBaselineY;
  const stripY = 1268;
  const crest = boom.crestSize;

  const crestRing = (x: number, y: number, size: number, src: string) => (
    <g opacity={lower} transform={`translate(0 ${(1 - lower) * 24})`}>
      <circle cx={x + size / 2} cy={y + size / 2} r={size / 2 + 9} fill="#fff" stroke="#14141c" strokeWidth={6} />
      <image href={staticFile(src)} x={x} y={y} width={size} height={size} />
      <circle cx={x + size / 2} cy={y + size / 2} r={size / 2} fill="none" stroke="#14141c" strokeWidth={3} />
    </g>
  );

  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: r.x + (r.w * (1 - sx)) / 2, top: r.y, width: CARD_W, height: CARD_H, transform: `scale(${r.k * sx}, ${r.k})`, transformOrigin: '0 0'}}>
        <div style={{position: 'absolute', inset: 0, borderRadius: BOOM_RADIUS, overflow: 'hidden'}}>
          <svg width={CARD_W} height={CARD_H} style={{position: 'absolute', left: 0, top: 0}}>
            <defs>
              <linearGradient id="bevel" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
                <stop offset="0.35" stopColor="#fff" stopOpacity="0.25" />
                <stop offset="0.65" stopColor="#bcd6ff" stopOpacity="0.2" />
                <stop offset="1" stopColor="#fff" stopOpacity="0.75" />
              </linearGradient>
              <linearGradient id="gloss" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* corner slashes */}
            <g opacity={slashP}>
              <Slash slide={1 - slashP} />
              <g transform={`translate(${CARD_W} 0) scale(-1 1)`}>
                <Slash slide={1 - slashP} />
              </g>
              <g transform={`translate(0 ${CARD_H}) scale(1 -1)`}>
                <Slash slide={1 - slashP} />
              </g>
              <g transform={`translate(${CARD_W} ${CARD_H}) scale(-1 -1)`}>
                <Slash slide={1 - slashP} />
              </g>
            </g>

            {/* name: small SKY above big RAMIREZ, tilted */}
            {nameOn > 0 && (
              <g transform={`translate(${500 + shake} ${nameBase - capS / 2}) rotate(${boom.nameTilt}) scale(${slam}) translate(-500 ${-(nameBase - capS / 2)})`}>
                <ComicText id="surFill" text={text.surname} family={COMIC_FONT} fs={fsS} x={500} y={nameBase} capTop={nameBase - capS} white={34} black={20} shadow={10} />
                <ComicText id="firstFill" text={text.athlete} family={COMIC_FONT} fs={fsF} x={500 - boom.nameWidth / 2 + 20} y={nameBase - capS - 36} capTop={nameBase - capS - 36 - capF} anchor="start" white={26} black={15} shadow={8} letterSpacing={0.06} fill="#fff" />
              </g>
            )}

            {/* bottom strip: crests, GSCAA tag, #5 burst */}
            {crestRing(60, stripY, crest, 'crest_rangers.png')}
            {crestRing(60 + crest + 28, stripY, crest, 'crest_coachjames.png')}
            <g opacity={lower} transform={`translate(0 ${(1 - lower) * 24})`}>
              <path d="M330 1296 L470 1296 L452 1346 L312 1346 Z" fill="#14141c" stroke="#fff" strokeWidth={5} strokeLinejoin="miter" />
              <text x={391} y={1334} textAnchor="middle" fontFamily={LABEL_FONT} fontWeight={800} fontSize={36} letterSpacing={7} fill="#fff">
                {text.badgeCard}
              </text>
            </g>
            <g transform={`translate(868 1318) scale(${burst5}) translate(-868 -1318)`}>
              <path d={starPath(868, 1318, 70, 11, 0.68)} fill="#fff" stroke="#fff" strokeWidth={18} strokeLinejoin="round" />
              <path d={starPath(868, 1318, 70, 11, 0.68)} fill="#ffd21a" stroke="#14141c" strokeWidth={7} strokeLinejoin="round" />
              <text x={868} y={1340} textAnchor="middle" fontFamily={COMIC_FONT} fontSize={66} fill="#14141c">
                #{text.number}
              </text>
            </g>

            {/* colour headshot badge, top-left: starburst + white/black rings + SKY ribbon */}
            <g transform={`translate(${boom.headshotX} ${boom.headshotY}) scale(${badge}) translate(${-boom.headshotX} ${-boom.headshotY})`}>
              <path d={starPath(boom.headshotX, boom.headshotY, boom.headshotSize * 0.66, 13, 0.7, 0.2)} fill="#ffd21a" stroke="#14141c" strokeWidth={8} strokeLinejoin="round" />
              <circle cx={boom.headshotX} cy={boom.headshotY} r={boom.headshotSize / 2 + 16} fill="#14141c" />
              <circle cx={boom.headshotX} cy={boom.headshotY} r={boom.headshotSize / 2 + 8} fill="#fff" />
              <clipPath id="hsClip">
                <circle cx={boom.headshotX} cy={boom.headshotY} r={boom.headshotSize / 2} />
              </clipPath>
              <image href={staticFile('headshot_circle.png')} x={boom.headshotX - boom.headshotSize / 2} y={boom.headshotY - boom.headshotSize / 2} width={boom.headshotSize} height={boom.headshotSize} clipPath="url(#hsClip)" />
              <circle cx={boom.headshotX} cy={boom.headshotY} r={boom.headshotSize / 2} fill="none" stroke="#14141c" strokeWidth={4} />
              <g transform={`rotate(-6 ${boom.headshotX} ${boom.headshotY + boom.headshotSize / 2})`}>
                <path d={`M${boom.headshotX - 70} ${boom.headshotY + boom.headshotSize / 2 - 6} h140 l-10 46 h-140 z`} fill="#ff7a1a" stroke="#14141c" strokeWidth={5} strokeLinejoin="round" />
                <text x={boom.headshotX - 5} y={boom.headshotY + boom.headshotSize / 2 + 32} textAnchor="middle" fontFamily={COMIC_FONT} fontSize={42} letterSpacing={3} fill="#fff" stroke="#14141c" strokeWidth={1.5}>
                  {text.athlete}
                </text>
              </g>
            </g>

            {/* clear acrylic slab: bevelled translucent edge + highlights */}
            <rect x={5} y={5} width={CARD_W - 10} height={CARD_H - 10} rx={BOOM_RADIUS - 3} fill="none" stroke="url(#bevel)" strokeWidth={10} />
            <rect x={13} y={13} width={CARD_W - 26} height={CARD_H - 26} rx={BOOM_RADIUS - 11} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth={2} />
            <rect x={1} y={1} width={CARD_W - 2} height={CARD_H - 2} rx={BOOM_RADIUS - 1} fill="none" stroke="rgba(20,30,60,0.45)" strokeWidth={2} />
            <path d={`M0 0 H${CARD_W * 0.55} L0 ${CARD_H * 0.42} Z`} fill="url(#gloss)" />
            <path d={`M${CARD_W} ${CARD_H} H${CARD_W * 0.72} L${CARD_W} ${CARD_H * 0.8} Z`} fill="url(#gloss)" opacity={0.6} />
          </svg>
        </div>
      </div>
    </AbsoluteFill>
  );
};
