'use client';
import { gridbot } from '@/lib/content';
import { useToday } from './useToday';
import { dayNumber, fill } from './dates';

const C = gridbot.compare;
const SCALE = C.scale;
const pct = (n: number) => `${(Math.min(n, SCALE) / SCALE) * 100}%`;
const HATCH = 'repeating-linear-gradient(45deg, rgba(79,209,224,0.55) 0 2px, transparent 2px 6px)';

export default function Comparison() {
  const today = useToday();
  const so = Math.min(SCALE, Math.max(1, dayNumber(today)));
  const [a, b] = gridbot.simWindowDays;
  return (
    <div className="mt-8">
      <div className="relative mb-2 ml-0 h-4 text-[11px] text-muted sm:ml-[190px]" aria-hidden>
        {[0, 25, 50, 75, 100, 125].map((t) => (
          <span key={t} className="absolute -translate-x-1/2" style={{ left: pct(t) }}>{t}</span>
        ))}
      </div>
      <ul className="space-y-5">
        {gridbot.comparison.map((r) => (
          <li key={r.name} className="sm:grid sm:grid-cols-[190px_1fr] sm:items-center sm:gap-0">
            <div className="mb-1.5 sm:mb-0 sm:pr-4">
              <p className="font-display font-medium text-paper">{r.name}</p>
              <p className="text-xs text-muted">{r.sub}</p>
            </div>
            <div>
              <div className="relative h-5 rounded bg-ink-2 ring-1 ring-white/10">
                <div className="absolute inset-y-0 left-0 rounded-l bg-current/60" style={{ width: pct(r.endDay) }} />
                <div className="absolute inset-y-[-3px] w-0.5 bg-paper" style={{ left: pct(r.failedDay) }} aria-hidden />
              </div>
              <p className="mt-1.5 text-xs text-muted">
                {fill(C.caption, { n: r.endDay, m: r.failedDay })}{r.endDay === r.failedDay ? C.sameDay : ''}
              </p>
            </div>
          </li>
        ))}
        <li className="sm:grid sm:grid-cols-[190px_1fr] sm:items-center">
          <div className="mb-1.5 sm:mb-0 sm:pr-4">
            <p className="font-display font-medium text-signal">{C.gridbot}</p>
            <p className="text-xs text-muted">{C.gridbotSub}</p>
          </div>
          <div>
            <div className="relative h-5 rounded bg-ink-2 ring-1 ring-white/10">
              <div className="absolute inset-y-0 rounded border border-current/40" style={{ left: pct(a), width: `calc(${pct(b)} - ${pct(a)})`, backgroundImage: HATCH }} />
              <div className="absolute inset-y-0 left-0 rounded-l bg-signal" style={{ width: pct(so) }} />
            </div>
            <p className="mt-1.5 text-xs text-muted">{fill(C.gridbotCaption, { n: so })}</p>
          </div>
        </li>
      </ul>
    </div>
  );
}
