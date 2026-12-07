import React from 'react';

/** Spiky comic starburst path (deterministic jitter so it never flickers). */
export const starPath = (cx: number, cy: number, R: number, n: number, inner = 0.62, rot = 0) => {
  const pts: string[] = [];
  for (let k = 0; k < 2 * n; k++) {
    const a = rot + (Math.PI * k) / n;
    const j = 1 + 0.09 * Math.sin(k * 12.9898 + 1.7); // fixed pseudo-jitter
    const rr = R * (k % 2 === 0 ? 1 : inner) * j;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
};

export const FIERY = [
  {o: 0, c: '#FFF04A'},
  {o: 0.42, c: '#FFC21A'},
  {o: 0.68, c: '#FF7A12'},
  {o: 1, c: '#E0201B'},
];

type ComicTextProps = {
  id: string;
  text: string;
  family: string;
  fs: number;
  x: number;
  y: number; // baseline
  capTop: number; // for the gradient extent
  anchor?: 'start' | 'middle' | 'end';
  white?: number; // outer white stroke width
  black?: number; // black stroke width
  shadow?: number; // hard offset shadow distance
  letterSpacing?: number;
  fill?: string; // flat fill instead of the fiery gradient
};

/** Comic lettering: fiery gradient fill, heavy black stroke, white outer stroke, hard offset shadow. No blur. */
export const ComicText: React.FC<ComicTextProps> = ({id, text, family, fs, x, y, capTop, anchor = 'middle', white = 40, black = 24, shadow = 12, letterSpacing = 0, fill}) => {
  const common = {
    x,
    y,
    textAnchor: anchor,
    fontFamily: family,
    fontSize: fs,
    letterSpacing: letterSpacing * fs,
    strokeLinejoin: 'round' as const,
    strokeLinecap: 'round' as const,
  };
  return (
    <g>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1={capTop} x2="0" y2={y}>
          {FIERY.map((s) => (
            <stop key={s.o} offset={s.o} stopColor={s.c} />
          ))}
        </linearGradient>
      </defs>
      <text {...common} x={x + shadow} y={y + shadow} fill="#14141c" stroke="#14141c" strokeWidth={white + black * 0.4}>
        {text}
      </text>
      <text {...common} fill="#fff" stroke="#fff" strokeWidth={white}>
        {text}
      </text>
      <text {...common} fill="#14141c" stroke="#14141c" strokeWidth={black}>
        {text}
      </text>
      <text {...common} fill={fill ?? `url(#${id})`}>
        {text}
      </text>
    </g>
  );
};
