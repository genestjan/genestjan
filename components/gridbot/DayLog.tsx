import { gridbot } from '@/lib/content';
import { dayNumber, fill, fmt, parse } from './dates';

const L = gridbot.logSection;

export default function DayLog() {
  return (
    <ol className="mt-10 divide-y divide-white/10 border-y border-white/10">
      {gridbot.log.map((e) => {
        const d = parse(e.date);
        const n = dayNumber(d);
        return (
          <li key={e.date} id={`day-${e.date}`} className="grid gap-2 py-5 md:grid-cols-[170px_1fr_170px] md:gap-8">
            <div className="flex items-start gap-3">
              <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${e.key ? 'bg-signal' : 'border border-muted/50'}`} />
              <div>
                <p className="font-display font-medium text-paper">{fmt(d)}</p>
                <p className="mono-label mt-1 text-muted">{n < 1 ? fill(L.before, { n: 1 - n }) : fill(L.dayLabel, { n })}</p>
                {e.key && <span className="sr-only">{L.keyDay}</span>}
              </div>
            </div>
            <ul className="space-y-2 text-sm leading-relaxed text-paper/90">
              {e.events.map((ev) => <li key={ev}>{ev}</li>)}
            </ul>
            <p className="font-mono text-xs text-muted md:text-right">
              {e.posts == null ? L.noChannel : fill(L.postsLine, { posts: e.posts, top: (e.top ?? 0).toLocaleString('en-GB') })}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
