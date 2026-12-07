import {useEffect, useState} from 'react';
import {continueRender, delayRender} from 'remotion';
import {anton, bangers, barlow, vibes} from '../../fonts';

export type GlyphMetrics = {w: number; cap: number; base: number}; // in em; base = baseline from top at line-height 1

const measure = (text: string, family: string, weight: number): GlyphMetrics => {
  const c = document.createElement('canvas').getContext('2d')!;
  c.font = `${weight} 200px ${family}`;
  const m = c.measureText(text);
  const fa = m.fontBoundingBoxAscent / 200;
  const fd = m.fontBoundingBoxDescent / 200;
  return {
    w: (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / 200,
    cap: m.actualBoundingBoxAscent / 200,
    base: (1 - (fa + fd)) / 2 + fa,
  };
};

/** Measures strings once the fonts are loaded (holds the render until then). */
export const useMetrics = (specs: {key: string; text: string; family: string; weight: number}[]) => {
  const [handle] = useState(() => delayRender('measure glyphs'));
  const [res, setRes] = useState<Record<string, GlyphMetrics> | null>(null);
  const sig = JSON.stringify(specs);
  useEffect(() => {
    Promise.all([anton.waitUntilDone(), barlow.waitUntilDone(), vibes.waitUntilDone(), bangers.waitUntilDone()]).then(() => {
      const out: Record<string, GlyphMetrics> = {};
      for (const s of specs) out[s.key] = measure(s.text, s.family, s.weight);
      setRes(out);
      continueRender(handle);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, handle]);
  return res;
};
