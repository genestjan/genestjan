import { useId } from 'react';
import type { Forecast } from '@/domain/cashflow';
import { moneyShort } from '@/domain/util';
import { fmtDay } from './helpers';

const W = 640;
const H = 220;
const PAD = { l: 8, r: 8, t: 12, b: 22 };

/** Daily balance line. Green above the safety buffer, red below it. */
export function ForecastChart({ fc, buffer }: { fc: Forecast; buffer: number }) {
  const id = useId();
  const pts = fc.days;
  if (pts.length < 2) return null;
  const vals = pts.map((d) => d.balance);
  const max = Math.max(...vals, buffer, 0);
  const min = Math.min(...vals, buffer, 0);
  const span = max - min || 1;
  const x = (i: number) => PAD.l + (i / (pts.length - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + ((max - v) / span) * (H - PAD.t - PAD.b);
  const line = pts.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.balance).toFixed(1)}`).join(' ');
  const area = `${line} L${x(pts.length - 1).toFixed(1)},${y(0).toFixed(1)} L${x(0).toFixed(1)},${y(0).toFixed(1)} Z`;
  const yb = y(buffer);
  const y0 = y(0);
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[200px] w-full md:h-[240px]" role="img" aria-label={`Forecast of the money balance until ${fmtDay(last.date)}`}>
      <defs>
        <clipPath id={`${id}-low`}>
          <rect x="0" y={yb} width={W} height={Math.max(0, H - yb)} />
        </clipPath>
        <clipPath id={`${id}-high`}>
          <rect x="0" y="0" width={W} height={Math.max(0, yb)} />
        </clipPath>
      </defs>
      <g className="text-ok">
        <path d={area} fill="currentColor" opacity="0.1" clipPath={`url(#${id}-high)`} />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" clipPath={`url(#${id}-high)`} />
      </g>
      <g className="text-bad">
        <path d={area} fill="currentColor" opacity="0.14" clipPath={`url(#${id}-low)`} />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" clipPath={`url(#${id}-low)`} />
      </g>
      <g className="text-faint">
        <line x1={PAD.l} x2={W - PAD.r} y1={y0} y2={y0} stroke="currentColor" strokeWidth="1" />
        {buffer > 0 && <line x1={PAD.l} x2={W - PAD.r} y1={yb} y2={yb} stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 4" />}
        <text x={PAD.l} y={H - 6} fontSize="11" fill="currentColor">{fmtDay(pts[0].date)}</text>
        <text x={W - PAD.r} y={H - 6} fontSize="11" fill="currentColor" textAnchor="end">{fmtDay(last.date)}</text>
        {buffer > 0 && (
          <text x={W - PAD.r} y={yb - 4} fontSize="11" fill="currentColor" textAnchor="end">Safety buffer {moneyShort(buffer)}</text>
        )}
      </g>
    </svg>
  );
}
