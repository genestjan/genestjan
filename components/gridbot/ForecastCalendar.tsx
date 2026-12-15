'use client';
import { useEffect, useMemo, useState } from 'react';
import { gridbot } from '@/lib/content';
import { useToday } from './useToday';
import {
  AS_OF, MONTHS_LONG, START, daily, dayNumber, diffDays,
  fill, fmt, fmtShort, forecastIndex, key, parse, runningTotal,
} from './dates';

const C = gridbot.calendar;
const notes = gridbot.notes as Record<string, string>;
const holidays = gridbot.holidays as Record<string, string>;
const MAX_FOR_TINT = 1.3;
const [SIM_A, SIM_B] = gridbot.simWindowDays;

type LogEntry = { date: string; posts: number | null; top: number | null; key: boolean; events: readonly string[] };
const logByDate = new Map<string, LogEntry>(gridbot.log.map((l) => [l.date, l as LogEntry]));

const months = [
  [2026, 10], [2026, 11], [2027, 0], [2027, 1], [2027, 2],
] as const;

function tint(v: number) {
  const a = 0.06 + 0.39 * Math.min(1, v / MAX_FOR_TINT);
  const c = `rgba(255,176,58,${a.toFixed(3)})`;
  return `linear-gradient(${c},${c})`;
}
const HATCH = 'repeating-linear-gradient(45deg, rgba(79,209,224,0.35) 0 1.5px, transparent 1.5px 5px)';

function monthLine(y: number, m: number) {
  const first = new Date(y, m, 1);
  const last = new Date(y, m + 1, 0);
  const lastLabel = fmtShort(last);
  if (last <= AS_OF) {
    return fill(C.monthLines.past, { a: Math.max(1, dayNumber(first)), b: dayNumber(last) });
  }
  if (first <= AS_OF) {
    return fill(C.monthLines.partial, { a: dayNumber(first), b: dayNumber(AS_OF), last: lastLabel, pct: Math.round(runningTotal(last)) });
  }
  return fill(C.monthLines.future, { last: lastLabel, pct: Math.round(runningTotal(last)) });
}

export default function ForecastCalendar() {
  const today = useToday();
  const [selected, setSelected] = useState<string>(gridbot.asOf);
  const todayKey = key(today);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1000px)');
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const sel = useMemo(() => parse(selected), [selected]);

  return (
    <div>
      <ul className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted" aria-label="Legend">
        <li className="flex items-center gap-2">
          <span aria-hidden className="h-4 w-20 rounded border border-white/10" style={{ background: 'linear-gradient(90deg, rgba(255,176,58,0.06), rgba(255,176,58,0.45))' }} />
          {C.legend.lower} to {C.legend.higher.toLowerCase()}
        </li>
        <li className="flex items-center gap-2"><span aria-hidden className="h-4 w-4 rounded border border-white/10 bg-ink-3" />{C.legend.past}</li>
        <li className="flex items-center gap-2"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />{C.legend.note}</li>
        <li className="flex items-center gap-2"><span aria-hidden className="h-4 w-4 rounded outline outline-2 -outline-offset-2 outline-signal" />{C.legend.today}</li>
        <li className="flex items-center gap-2"><span aria-hidden className="h-4 w-4 rounded border border-white/10" style={{ backgroundImage: HATCH }} />{C.legend.similar}</li>
      </ul>

      <div className="min-[1000px]:grid min-[1000px]:grid-cols-[minmax(0,1fr)_340px] min-[1000px]:items-start min-[1000px]:gap-6">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-5 min-[1000px]:grid-cols-2">
        {months.map(([y, m]) => {
          const first = new Date(y, m, 1);
          const nDays = new Date(y, m + 1, 0).getDate();
          const offset = (first.getDay() + 6) % 7; // Monday first
          const name = `${MONTHS_LONG[m]} ${y}`;
          return (
            <div key={name} className="rounded-2xl border border-white/10 bg-ink-2/70 p-4">
              <h3 className="font-display text-lg font-bold text-paper">{name}</h3>
              <p className="mt-1 text-xs text-muted">{monthLine(y, m)}</p>
              <div role="group" aria-label={fill(C.calLabel, { month: name })} className="mt-3 grid grid-cols-7 gap-1">
                {C.weekdays.map((w) => <div key={w} className="pb-1 text-center text-[10px] uppercase tracking-wider text-muted" aria-hidden>{w}</div>)}
                {Array.from({ length: offset }, (_, i) => <div key={`o${i}`} aria-hidden />)}
                {Array.from({ length: nDays }, (_, i) => {
                  const d = new Date(y, m, i + 1);
                  const k = key(d);
                  const isToday = k === todayKey;
                  const isSel = k === selected;
                  const ring = `${isToday ? 'outline outline-2 -outline-offset-2 outline-signal ' : ''}${isSel ? 'ring-2 ring-paper ' : ''}`;
                  const dn = dayNumber(d);
                  const fi = forecastIndex(d);
                  const hasNote = Boolean(notes[k] || holidays[k]);
                  const entry = logByDate.get(k);

                  if (fi < 0 && !entry) {
                    const faded = d < START;
                    return (
                      <div key={k} className={`flex min-h-[46px] items-start justify-start rounded-md p-1 text-[11px] ${faded ? 'text-muted/40' : 'text-muted'}`}>{i + 1}</div>
                    );
                  }
                  if (fi < 0) {
                    const isBefore = d < START;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setSelected(k)}
                        aria-pressed={isSel}
                        aria-label={`${fmt(d)}, ${isBefore ? fill(gridbot.logSection.before, { n: -dn + 1 }) : fill(C.dayLabel, { n: dn })}${entry?.key ? ', key day' : ''}`}
                        className={`relative flex min-h-[46px] flex-col items-start justify-between rounded-md p-1 text-left text-[11px] text-paper transition-colors hover:bg-ink-3 ${isBefore ? 'bg-ink-2 text-muted' : 'bg-ink-3'} ${ring}`}
                      >
                        <span>{i + 1}</span>
                        <span className="text-[9px] leading-none text-muted">{isBefore ? '' : `Day ${dn}`}</span>
                        {entry?.key && <span aria-hidden className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-signal" />}
                      </button>
                    );
                  }
                  const v = daily[fi];
                  const sd = diffDays(START, d);
                  const inSim = sd >= SIM_A && sd <= SIM_B;
                  const bg = inSim ? `${HATCH}, ${tint(v)}` : tint(v);
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setSelected(k)}
                      aria-pressed={isSel}
                      aria-label={`${fmt(d)}, ${fill(C.dayLabel, { n: dn })}, ${v.toFixed(1)}% chance it stops this day${holidays[k] ? `, ${holidays[k]}` : ''}`}
                      className={`relative flex min-h-[46px] flex-col items-start justify-between rounded-md bg-ink-2 p-1 text-left text-[11px] text-paper transition-transform hover:brightness-125 ${ring}`}
                      style={{ backgroundImage: bg }}
                    >
                      <span>{i + 1}</span>
                      <span className="text-[10px] font-medium leading-none text-paper">{v.toFixed(1)}%</span>
                      {hasNote && <span aria-hidden className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-current" />}
                    </button>
                  );
                })}
              </div>
              {!wide && sel.getFullYear() === y && sel.getMonth() === m && <DetailPanel date={sel} wide={false} />}
            </div>
          );
        })}
      </div>
      {wide && <div className="sticky top-4 self-start"><DetailPanel date={sel} wide /></div>}
      </div>
    </div>
  );
}

function DetailPanel({ date, wide }: { date: Date; wide: boolean }) {
  const k = key(date);
  const dn = dayNumber(date);
  const entry = logByDate.get(k);
  const fi = forecastIndex(date);
  return (
    <div aria-live="polite" className={`glass !rounded-2xl p-4 sm:p-6 ${wide ? 'max-h-[calc(100vh-2rem)] overflow-auto' : 'mt-4'}`}>
      <p className="mono-label text-current">{fmt(date)}</p>
      <p className="mt-1 font-display text-lg font-bold text-paper">
        {dn < 1 ? fill(gridbot.logSection.before, { n: 1 - dn }) : fill(C.dayLabel, { n: dn })}
      </p>
      {fi >= 0 ? (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="font-display text-3xl font-bold text-signal sm:text-h3">{daily[fi].toFixed(2)}%</p>
              <p className="mt-1 text-sm text-muted">{C.chanceDay}</p>
            </div>
            <div>
              <p className="font-display text-3xl font-bold text-paper sm:text-h3">{Math.round(runningTotal(date))}%</p>
              <p className="mt-1 text-sm text-muted">{C.chanceBy}</p>
            </div>
          </div>
          {!notes[k] && (() => { const sd = diffDays(START, date); return sd >= SIM_A && sd <= SIM_B; })() && (
            <p className="mt-4 text-sm leading-relaxed text-muted">{C.legend.inside}</p>
          )}
          {notes[k] && <p className="mt-4 text-sm leading-relaxed text-paper">{notes[k]}</p>}
          {holidays[k] && (
            <p className="mt-3 text-sm leading-relaxed text-muted">
              <span className="font-medium text-paper">{holidays[k]}.</span> {gridbot.holidayNote}
            </p>
          )}
        </>
      ) : entry ? (
        <>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-paper marker:text-muted">
            {entry.events.map((e) => <li key={e}>{e}</li>)}
          </ul>
          <p className="mt-3 font-mono text-xs text-muted">
            {entry.posts == null ? C.nochannel : fill(C.telegram, { posts: entry.posts, top: (entry.top ?? 0).toLocaleString('en-GB') })}
          </p>
        </>
      ) : null}
    </div>
  );
}
