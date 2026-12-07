import {boomVisibleFrom} from '../card/flip';
import React from 'react';
import {AbsoluteFill, Easing, Img, interpolate, staticFile} from 'remotion';
import type {SkyConfig} from '../../config';
import {prog, easeOut} from '../../anim';
import {COMIC_FONT} from '../../fonts';
import {CARD_H, CARD_W, CardMode, useCardRect} from '../card/geometry';
import {boomFlipX} from '../card/flip';
import {useMetrics} from '../card/metrics';
import {ComicText, starPath} from './comic';

export const BOOM_RADIUS = 46;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** Punchy pop: 0.6 -> 1.15 -> 1.0, `s` seconds after `hit`. */
export const pop = (t: number, hit: number, k0 = 0.6, k1 = 1.12) =>
  interpolate(t - hit, [0, 0.11, 0.24, 0.42], [k0, k1, 0.97, 1], {...clamp, easing: Easing.out(Easing.cubic)});

/** Everything BEHIND the player: prism foil, comic burst, BOOM! lettering, comic frame. */
export const BoomBack: React.FC<{config: SkyConfig; t: number; mode?: CardMode}> = ({config: cfg, t, mode = 'video'}) => {
  const r = useCardRect(mode);
  const {timing, colors, boom} = cfg;
  const m = useMetrics([{key: 'boom', text: boom.word, family: COMIC_FONT, weight: 400}]);
  const sx = boomFlipX(t, timing);
  if (!m || t < boomVisibleFrom(timing) - 0.01) return null;

  const hit = timing.boomHit;
  const p = pop(t, hit);
  const visible = t >= hit ? 1 : 0;
  const burstP = pop(t, hit - 0.02, 0.5, 1.1);
  const pulse = 1 + 0.025 * Math.sin((t - hit) * 5);
  const rotP = prog(t, hit, 0.3, easeOut);
  const rot = boom.tilt - 7 * (1 - rotP);
  const bgPunch = 1 + 0.05 * (1 - prog(t, hit, 0.5, easeOut)); // foil jolts on impact
  const drift = (t * 22) % 1000;
  const fs = boom.width / m.boom.w;
  const capH = m.boom.cap * fs;
  const cx = 500;
  const base = boom.baselineY + capH / 2;
  const foil = mode === 'poster' ? 'boom_foil.jpg' : 'boom_foil_1024.jpg';
  const sheenX = ((t * 0.28) % 1) * 2600 - 800;

  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: r.x + (r.w * (1 - sx)) / 2, top: r.y, width: CARD_W, height: CARD_H, transform: `scale(${r.k * sx}, ${r.k})`, transformOrigin: '0 0'}}>
        <div style={{position: 'absolute', inset: 0, borderRadius: BOOM_RADIUS, overflow: 'hidden', background: '#fff', boxShadow: '0 0 70px 18px rgba(255,255,255,0.85), 0 24px 70px rgba(70,90,150,0.35)'}}>
          <Img src={staticFile(foil)} style={{position: 'absolute', left: 0, top: 0, width: CARD_W, height: CARD_H, transform: `scale(${bgPunch})`, transformOrigin: '50% 45%'}} />
          {/* slow prism shimmer: sliding rainbow, no blur */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: 'linear-gradient(115deg, #ff5ea8, #ffd23f, #5af0b2, #4cc3ff, #a678ff, #ff5ea8)',
              backgroundSize: '200% 200%',
              backgroundPosition: `${drift / 5}% ${drift / 8}%`,
              mixBlendMode: 'soft-light',
              opacity: 0.5,
            }}
          />
          {/* moving sheen band */}
          <div style={{position: 'absolute', left: sheenX, top: -300, width: 220, height: 2000, transform: 'rotate(24deg)', background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.35), rgba(255,255,255,0))'}} />

          <svg width={CARD_W} height={CARD_H} style={{position: 'absolute', left: 0, top: 0}}>
            <defs>
              <radialGradient id="burstFill" cx="50%" cy="50%" r="55%">
                <stop offset="0" stopColor="#fff" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="burstRainbow" x1="0" y1="0" x2="1" y2="1">
                {['#ff4fa3', '#ffb12b', '#fff04a', '#4cf0a0', '#3cc4ff', '#9a6bff', '#ff4fa3'].map((c, i) => (
                  <stop key={c + i} offset={i / 6} stopColor={c} />
                ))}
              </linearGradient>
            </defs>
            {/* comic burst behind the word */}
            {visible > 0 && (
              <g transform={`translate(${cx} ${boom.baselineY}) scale(${burstP * pulse}) rotate(${(t - hit) * 2}) translate(${-cx} ${-boom.baselineY})`}>
                <path d={starPath(cx, boom.baselineY, boom.burstRadius, 15, 0.66)} fill="#fff" stroke="#fff" strokeWidth={46} strokeLinejoin="round" />
                <path d={starPath(cx, boom.baselineY, boom.burstRadius, 15, 0.66)} fill="url(#burstRainbow)" stroke="#14141c" strokeWidth={14} strokeLinejoin="round" />
                <path d={starPath(cx, boom.baselineY, boom.burstRadius, 15, 0.66)} fill="url(#burstFill)" opacity={0.55} />
                <path d={starPath(cx, boom.baselineY, boom.burstRadius * 0.8, 15, 0.66, 0.1)} fill="none" stroke="#fff" strokeWidth={5} strokeLinejoin="round" opacity={0.7} />
              </g>
            )}
            {/* BOOM! */}
            {visible > 0 && (
              <g transform={`translate(${cx} ${boom.baselineY}) rotate(${rot}) scale(${p}) translate(${-cx} ${-boom.baselineY})`}>
                <ComicText id="boomFill" text={boom.word} family={COMIC_FONT} fs={fs} x={cx} y={base} capTop={base - capH} white={56} black={32} shadow={16} />
              </g>
            )}
            {/* comic frame: black / white / black */}
            <rect x={14} y={14} width={CARD_W - 28} height={CARD_H - 28} rx={BOOM_RADIUS - 10} fill="none" stroke="#14141c" strokeWidth={9} />
            <rect x={26} y={26} width={CARD_W - 52} height={CARD_H - 52} rx={BOOM_RADIUS - 20} fill="none" stroke="#fff" strokeWidth={16} />
            <rect x={38} y={38} width={CARD_W - 76} height={CARD_H - 76} rx={BOOM_RADIUS - 30} fill="none" stroke="#14141c" strokeWidth={6} />
          </svg>
        </div>
      </div>
    </AbsoluteFill>
  );
};
