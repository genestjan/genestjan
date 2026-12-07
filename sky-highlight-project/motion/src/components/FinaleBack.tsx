import React, {useEffect, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender} from 'remotion';
import type {OverlayProps} from '../config';
import {easeOut, prog, shade, useT} from '../anim';
import {useLayout} from '../layout';
import {barlow, LABEL_FONT} from '../fonts';

const TRACK = -0.005; // em, tight tracking

/** Measures the title glyph box (width ratio + cap height ratio) once Anton is loaded. */
const useTitleMetrics = (str: string) => {
  const [handle] = useState(() => delayRender('measure title'));
  const [m, setM] = useState<{wr: number; cap: number} | null>(null);
  useEffect(() => {
    barlow.waitUntilDone().then(() => {
      const c = document.createElement('canvas').getContext('2d')!;
      c.font = `800 200px ${LABEL_FONT}`;
      const mt = c.measureText(str);
      setM({wr: (mt.actualBoundingBoxLeft + mt.actualBoundingBoxRight) / 200 + TRACK * (str.length - 1), cap: mt.actualBoundingBoxAscent / 200});
      continueRender(handle);
    });
  }, [handle, str]);
  return m;
};

export const FinaleBack: React.FC<OverlayProps> = ({config: cfg}) => {
  const {t} = useT();
  const {w, h, key} = useLayout(cfg);
  const {colors, text, timing, finale} = cfg;
  const m = useTitleMetrics(text.athlete);
  if (!m || t < timing.titleIn - 0.01) return null;

  const fs = (w * finale.titleWidth[key]) / m.wr;
  const capH = m.cap * fs;
  const cx = w / 2;
  const cy = h * finale.titleY[key];
  const top = cy - capH / 2;
  const base = cy + capH / 2;

  const reveal = prog(t, timing.titleIn, 0.75, easeOut); // mask wipe, bottom to top
  const settle = prog(t, timing.titleIn, 1.1, easeOut);
  const scale = 1.07 - 0.07 * settle;
  const clipTop = base + 20 - reveal * (capH + 40);

  return (
    <AbsoluteFill>
      <svg width={w} height={h} style={{position: 'absolute', left: 0, top: 0}}>
        <defs>
          <linearGradient id="skyFill" gradientUnits="userSpaceOnUse" x1="0" y1={top} x2="0" y2={base}>
            <stop offset="0" stopColor={shade(colors.primary, 0.3)} />
            <stop offset="0.55" stopColor={colors.primary} />
            <stop offset="1" stopColor={shade(colors.primary, -0.5)} />
          </linearGradient>
          <clipPath id="skyReveal">
            <rect x={0} y={clipTop} width={w} height={h} />
          </clipPath>
        </defs>
        <g clipPath="url(#skyReveal)">
          <g transform={`translate(${cx} ${cy}) scale(${scale}) translate(${-cx} ${-cy})`}>
            {/* offset accent outline echo for depth */}
            <text
              x={cx + 0.012 * fs}
              y={base + 0.012 * fs}
              textAnchor="middle"
              fontFamily={LABEL_FONT}
              fontWeight={800}
              fontSize={fs}
              letterSpacing={TRACK * fs}
              fill="none"
              stroke={colors.secondary}
              strokeWidth={Math.max(2, fs * 0.005)}
              opacity={settle}
            >
              {text.athlete}
            </text>
            <text
              x={cx}
              y={base}
              textAnchor="middle"
              fontFamily={LABEL_FONT}
              fontWeight={800}
              fontSize={fs}
              letterSpacing={TRACK * fs}
              fill="url(#skyFill)"
              stroke={colors.accent}
              strokeWidth={Math.max(2, fs * 0.006)}
              paintOrder="stroke"
            >
              {text.athlete}
            </text>
          </g>
        </g>
      </svg>
    </AbsoluteFill>
  );
};
