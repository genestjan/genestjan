'use client';
import { useId, useMemo } from 'react';
import { gridbot } from '@/lib/content';
import { useToday } from './useToday';
import { useWidth } from './useWidth';
import { addDays, cumulative, daily, diffDays, fill, fmtShort, fmtWd, parse, FORECAST_START, START } from './dates';

const CHART_START = parse('2026-11-18');
const CHART_END = parse('2027-03-31');
const SPAN = diffDays(CHART_START, CHART_END) + 1; // 134 days
const LEFT_MAX = 1.5;
const HOT = 1.2;
const T = gridbot.chart;

const halo = { paintOrder: 'stroke' as const, strokeLinejoin: 'round' as const };

export default function ForecastChart() {
  const { ref, width } = useWidth<HTMLDivElement>();
  const today = useToday();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const narrow = width < 560;

  const g = useMemo(() => {
    const W = width;
    const left = narrow ? 34 : 46;
    const right = narrow ? 36 : 50;
    const top = narrow ? 100 : 76;
    const bottom = 60;
    const H = Math.min(480, Math.max(360, Math.round(W * 0.5)));
    const pw = W - left - right;
    const ph = H - top - bottom;
    const x = (idx: number) => left + (idx * pw) / SPAN;
    const yL = (v: number) => top + ph - (v / LEFT_MAX) * ph;
    const yR = (v: number) => top + ph - (v / 100) * ph;
    return { W, H, left, right, top, bottom, pw, ph, x, yL, yR };
  }, [width, narrow]);

  const { W, H, left, top, ph, pw, x, yL, yR } = g;
  const fIdx = diffDays(CHART_START, FORECAST_START); // chart index of 16 Dec
  const idxOf = (s: string) => diffDays(CHART_START, parse(s));
  const bw = Math.max(1.2, (pw / SPAN) * 0.72);

  const hot = daily.map((v, i) => (v >= HOT ? i : -1)).filter((i) => i >= 0);
  const hotFirst = hot[0];
  const hotLast = hot[hot.length - 1];
  const hotPct = Math.round(cumulative[hotLast] - (hotFirst > 0 ? cumulative[hotFirst - 1] : 0));
  const hotText = fill(narrow ? T.stretchShort : T.stretch, {
    first: fmtShort(addDays(FORECAST_START, hotFirst)),
    last: fmtShort(addDays(FORECAST_START, hotLast)),
    pct: hotPct,
    days: hotLast - hotFirst + 1,
  });
  const hotX1 = x(fIdx + hotFirst);
  const hotX2 = x(fIdx + hotLast + 1);

  const linePts = [`${x(fIdx).toFixed(1)},${yR(0).toFixed(1)}`, ...cumulative.map((c, i) => `${x(fIdx + i + 1).toFixed(1)},${yR(c).toFixed(1)}`)];

  const todayIdx = Math.min(SPAN - 1, Math.max(0, diffDays(CHART_START, today)));
  const todayX = x(todayIdx + 0.5);

  const runX1 = x(idxOf(gridbot.start));
  const runX2 = x(idxOf(gridbot.asOf) + 1);
  const simStart = diffDays(CHART_START, addDays(START, gridbot.simWindowDays[0]));
  const simEnd = diffDays(CHART_START, addDays(START, gridbot.simWindowDays[1]));
  const sx1 = x(simStart);
  const sx2 = x(simEnd + 1);

  const ticks = [
    { s: '2026-12-01', t: 'Dec' }, { s: '2027-01-01', t: 'Jan 2027' }, { s: '2027-02-01', t: 'Feb' }, { s: '2027-03-01', t: 'Mar' },
  ];
  const fs = narrow ? 10 : 11.5;
  const domainY = H - 22;
  const domainCounts: Record<string, number> = {};

  return (
    <div ref={ref} className="w-full">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={gridbot.hero.chartLabel} className="block max-w-full select-none" style={{ fontSize: fs }}>
        <defs>
          <pattern id={`hatch${uid}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="7" height="7" className="fill-current/5" />
            <line x1="0" y1="0" x2="0" y2="7" className="stroke-current" strokeOpacity="0.55" strokeWidth="2" />
          </pattern>
        </defs>

        {/* running band */}
        <rect x={runX1} y={top} width={runX2 - runX1} height={ph} className="fill-blueprint" fillOpacity="0.4" />
        {narrow ? (
          <text transform={`translate(${(runX1 + runX2) / 2 + 3},${top + ph - 8}) rotate(-90)`} className="fill-muted" fontSize={fs - 1}>{T.running}</text>
        ) : (
          <text x={(runX1 + runX2) / 2} y={top + ph - 8} textAnchor="middle" className="fill-muted">{T.running}</text>
        )}

        {/* similar-apps window */}
        <rect x={sx1} y={top} width={sx2 - sx1} height={ph} fill={`url(#hatch${uid})`} />
        <rect x={sx1} y={top} width={sx2 - sx1} height={ph} fill="none" className="stroke-current" strokeOpacity="0.35" strokeDasharray="2 3" />

        {/* gridlines and left axis */}
        {[0, 0.5, 1, 1.5].map((v) => (
          <g key={v}>
            <line x1={left} x2={left + pw} y1={yL(v)} y2={yL(v)} className="stroke-paper" strokeOpacity={v === 0 ? 0.35 : 0.1} />
            <text x={left - 6} y={yL(v) + 4} textAnchor="end" className="fill-muted">{v}%</text>
          </g>
        ))}
        {/* right axis */}
        {[0, 25, 50, 75, 100].map((v) => (
          <text key={v} x={left + pw + 6} y={yR(v) + 4} className="fill-muted">{v}%</text>
        ))}

        {/* month ticks */}
        {ticks.map((t) => (
          <g key={t.s}>
            <line x1={x(idxOf(t.s))} x2={x(idxOf(t.s))} y1={yL(0)} y2={yL(0) + 5} className="stroke-muted" />
            <text x={x(idxOf(t.s)) + 3} y={yL(0) + 18} className="fill-muted">{t.t}</text>
          </g>
        ))}

        {/* bars */}
        {daily.map((v, i) => {
          const d = addDays(FORECAST_START, i);
          const bx = x(fIdx + i) + ((pw / SPAN) - bw) / 2;
          const hotBar = v >= HOT;
          return (
            <g key={i}>
              <title>{fill(T.tip, { date: fmtWd(d), daily: v.toFixed(2), cum: Math.round(cumulative[i]) })}</title>
              <rect x={x(fIdx + i)} y={top} width={pw / SPAN} height={ph} fill="transparent" />
              <rect x={bx} y={yL(v)} width={bw} height={yL(0) - yL(v)} className={hotBar ? 'fill-signal' : 'fill-muted'} fillOpacity={hotBar ? 1 : 0.7} />
            </g>
          );
        })}

        {/* most likely stretch */}
        <path d={`M${hotX1},${top - 3} v-5 H${hotX2} v5`} fill="none" className="stroke-signal" strokeWidth="1.5" />
        <text x={Math.min(Math.max((hotX1 + hotX2) / 2, left + 80), W - 80)} y={top - 14} textAnchor="middle" className="fill-signal" fontWeight="600">{hotText}</text>

        {/* markers */}
        {T.markers.map((m, i) => {
          const mx = x(idxOf(m.date) + 0.5);
          return (
            <g key={m.date}>
              <line x1={mx} x2={mx} y1={top} y2={yL(0)} className="stroke-paper" strokeOpacity="0.7" strokeDasharray="4 4" />
              {narrow ? (
                <text x={i === 0 ? mx - 4 : mx + 4} y={top - 34} textAnchor={i === 0 ? 'end' : 'start'} className="fill-paper">{m.short}</text>
              ) : (
                <text x={mx + 4} y={top + 14 + i * 15} className="fill-paper stroke-ink" strokeWidth="3" style={halo}>{m.label}</text>
              )}
            </g>
          );
        })}

        {/* similar apps label */}
        {narrow ? (
          <text x={left + pw} y={top - 54} textAnchor="end" className="fill-current">{T.similarShort.join(' ')}</text>
        ) : (
          <text x={(sx1 + sx2) / 2} y={top + 14} textAnchor="middle" className="fill-current stroke-ink" strokeWidth="3" style={halo}>{T.similar}</text>
        )}

        {/* running total */}
        <polyline points={linePts.join(' ')} fill="none" className="stroke-current" strokeWidth="2" strokeLinejoin="round" />
        {T.points.map((p, i) => {
          const di = diffDays(FORECAST_START, parse(p.date));
          const c = cumulative[di];
          const px = x(fIdx + di + 1);
          const py = yR(c);
          return (
            <g key={p.date}>
              <circle cx={px} cy={py} r="4.5" className="fill-ink stroke-current" strokeWidth="2" />
              {!(narrow && i === 1) && (
                <text x={px - 9} y={py - 9} textAnchor="end" className="fill-paper stroke-ink" strokeWidth="3.5" style={halo} fontWeight="600">{p.label}</text>
              )}
              {i === 2 && !narrow && (
                <text x={px - 9} y={py + (narrow ? 16 : 20)} textAnchor="end" className="fill-muted stroke-ink" strokeWidth="3.5" style={halo}>{fill(T.aprilOrLater, { n: gridbot.aprilOrLater })}</text>
              )}
            </g>
          );
        })}

        {/* today */}
        <line x1={todayX} x2={todayX} y1={top} y2={yL(0)} className="stroke-signal" strokeWidth="2" />
        <text x={todayX - 4} y={top + 14} textAnchor="end" className="fill-signal stroke-ink" strokeWidth="3" style={halo} fontWeight="600">{T.today}</text>

        {/* domain dots */}
        {gridbot.domains.map((dm) => {
          const n = (domainCounts[dm.date] = (domainCounts[dm.date] ?? 0) + 1);
          return <circle key={dm.name} cx={x(idxOf(dm.date) + 0.5)} cy={domainY - (n - 1) * 9} r="3.5" className="fill-current" />;
        })}
        <text x={x(idxOf('2026-12-11') + 1) + 10} y={domainY + 4} className="fill-muted">{narrow ? T.domainsShort : T.domains}</text>
      </svg>
    </div>
  );
}
