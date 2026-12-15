import { gridbot } from '@/lib/content';

export default function Stages() {
  return (
    <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {gridbot.stages.map(([name, text, now], i) => (
        <li key={name} className={`rounded-2xl border p-4 ${now ? 'border-signal bg-signal/5' : 'border-white/10 bg-ink-2/70'}`}>
          <div className="flex items-center justify-between">
            <span className="mono-label text-muted">{i + 1}</span>
            {now && <span className="mono-label rounded-full border border-signal px-2 py-0.5 text-signal">{gridbot.now.nowChip}</span>}
          </div>
          <h3 className="mt-3 font-display font-medium text-paper">{name}</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
        </li>
      ))}
    </ol>
  );
}
