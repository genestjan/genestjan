'use client';
import { gridbot } from '@/lib/content';
import { useWidth } from './useWidth';
import { MONTHS, parse } from './dates';

const A = gridbot.audience;
const rows = gridbot.proofViews.map(([s, v]) => ({ d: parse(s), v }));
const MAX = 120000;

export default function AudienceChart() {
  const { ref, width } = useWidth<HTMLDivElement>(600);
  const narrow = width < 560;
  const left = 8, right = 8, top = 22, bottom = 26;
  const H = narrow ? 200 : 220;
  const pw = width - left - right;
  const ph = H - top - bottom;
  const slot = pw / rows.length;
  const bw = slot * 0.66;
  const peak = Math.max(...rows.map((r) => r.v));
  const step = slot < 30 ? 2 : 1;

  return (
    <figure className="mt-8">
      <div ref={ref} className="w-full">
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={A.label} className="block max-w-full" style={{ fontSize: narrow ? 9.5 : 11 }}>
          <line x1={left} x2={left + pw} y1={top + ph} y2={top + ph} className="stroke-paper" strokeOpacity="0.3" />
          {rows.map((r, i) => {
            const h = Math.max(1, (r.v / MAX) * ph);
            const x = left + i * slot + (slot - bw) / 2;
            const cx = x + bw / 2;
            const showVal = step === 1 || i % 2 === 0;
            const label = `${Math.round(r.v / 1000)}k`;
            const showDate = i % step === 0;
            const dayLabel = r.d.getDate() === 1 || i === 0 ? `${r.d.getDate()} ${MONTHS[r.d.getMonth()]}` : String(r.d.getDate());
            return (
              <g key={i}>
                <title>{`${r.d.getDate()} ${MONTHS[r.d.getMonth()]}: ${r.v.toLocaleString('en-GB')} views`}</title>
                <rect x={x} y={top + ph - h} width={bw} height={h} rx="2" className="fill-current" fillOpacity={r.v === peak ? 0.95 : 0.6} />
                {(showVal || r.v === peak) && <text x={cx} y={top + ph - h - 5} textAnchor="middle" className="fill-paper">{label}</text>}
                {showDate && <text x={cx} y={top + ph + 15} textAnchor="middle" className="fill-muted">{dayLabel}</text>}
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className="mt-3 max-w-prose text-sm text-muted">{A.caption}</figcaption>
    </figure>
  );
}
