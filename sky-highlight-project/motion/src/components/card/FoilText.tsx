import React from 'react';
import {staticFile} from 'remotion';
import {easeInOut, prog} from '../../anim';
import type {GlyphMetrics} from './metrics';

type Props = {
  text: string;
  family: string;
  weight?: number;
  metrics: GlyphMetrics;
  /** font size in design units */
  fs: number;
  /** left edge (design units) or, with centred, the centre x */
  x: number;
  /** y of the baseline (design units) */
  baselineY: number;
  centred?: boolean;
  t: number; // seconds, drives the foil drift
  sweepAt: number; // seconds when the specular sweep starts
  letterSpacing?: number; // em
  ink: string; // edge / shadow colour
};

/** Iridescent foil lettering: foil.jpg clipped to text, drifting, plus a one-off specular sweep. */
export const FoilText: React.FC<Props> = ({text, family, weight = 400, metrics, fs, x, baselineY, centred, t, sweepAt, letterSpacing = 0, ink}) => {
  // empirical +0.058em: Chrome's used ascent differs slightly from canvas fontBoundingBox
  const top = baselineY - (metrics.base + 0.058) * fs;
  const sweep = prog(t, sweepAt, 0.9, easeInOut);
  const p = 20 + sweep * 60; // percent, see background-position maths for a 300%-wide band layer
  const common: React.CSSProperties = {
    fontFamily: family,
    fontWeight: weight,
    fontSize: fs,
    lineHeight: 1,
    letterSpacing: `${letterSpacing}em`,
    whiteSpace: 'nowrap',
    position: 'absolute',
    left: x,
    top,
    transform: centred ? 'translateX(-50%)' : undefined,
  };
  return (
    <>
      {/* hard edge + offset shadow, no blur */}
      <div style={{...common, color: 'transparent', WebkitTextStroke: `${fs * 0.026}px ${ink}`, left: x + fs * 0.012, top: top + fs * 0.016, opacity: 0.9}}>{text}</div>
      <div
        style={{
          ...common,
          color: 'transparent',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          backgroundImage: `linear-gradient(100deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0) 40%, rgba(255,255,255,0.95) 50%, rgba(255,255,255,0) 60%, rgba(255,255,255,0) 100%), url(${staticFile('foil.jpg')})`,
          backgroundSize: `300% 100%, 1100px 1100px`,
          backgroundPosition: `${p}% 0, ${-t * 70}px ${t * 40}px`,
          backgroundRepeat: 'no-repeat, repeat',
          WebkitTextStroke: `${fs * 0.011}px ${ink}`,
        }}
      >
        {text}
      </div>
    </>
  );
};
