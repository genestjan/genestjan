import { gridbot } from '@/lib/content';

const chip: Record<string, string> = {
  watch: 'border-signal text-signal',
  unc: 'border-paper text-paper',
  '': 'border-muted/50 text-muted',
};

export function Signs() {
  return (
    <ul className="mt-8 grid gap-3 md:grid-cols-2">
      {gridbot.signs.map((s) => (
        <li key={s.name} className="rounded-2xl border border-white/10 bg-ink-2/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-medium text-paper">{s.name}</h3>
            <span className={`mono-label rounded-full border px-2.5 py-0.5 ${chip[s.status]}`}>{s.label}</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">{s.text}</p>
        </li>
      ))}
    </ul>
  );
}

export function Routine() {
  const cols = gridbot.now.routineCols;
  return (
    <div className="mt-8 overflow-x-auto rounded-2xl border border-white/10">
      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
        <thead>
          <tr className="bg-ink-3/70">
            {cols.map((c) => <th key={c} scope="col" className="mono-label px-4 py-3 text-muted">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {gridbot.routine.map(([time, what, since]) => (
            <tr key={time + what} className="border-t border-white/10">
              <th scope="row" className="whitespace-nowrap px-4 py-3 font-medium text-paper">{time}</th>
              <td className="px-4 py-3 text-paper/90">{what}</td>
              <td className="px-4 py-3 text-muted">{since}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
