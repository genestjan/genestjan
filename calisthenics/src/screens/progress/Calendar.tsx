import type { DayVolume } from '../../contract.ts'
import { Icon } from '../../ui/kit.tsx'
import { addDays, mondayOf, showDay, dayText, parseDay } from '../today/dates.ts'

const moveMonth = (month: string, n: number) => { const d = parseDay(`${month}-01`); d.setMonth(d.getMonth() + n); return dayText(d).slice(0, 7) }

/** A month, Monday first. Trained days are filled and carry their number of sets. */
export function Calendar({ month, days, today, selected, onMonth, onSelect }: { month: string; days: DayVolume[]; today: string; selected: string; onMonth(m: string): void; onSelect(d: string): void }) {
  const by = new Map(days.map(d => [d.day, d])), first = `${month}-01`, cells: string[] = []
  for (let day = mondayOf(first); day.slice(0, 7) <= month; day = addDays(day, 7)) for (let i = 0; i < 7; i++) cells.push(addDays(day, i))
  const title = showDay(first, { month: 'long', year: 'numeric' })
  return <section class="panel calendar" aria-label="Calendar">
    <div class="month"><button class="btn plain" aria-label="Previous month" onClick={() => onMonth(moveMonth(month, -1))}><Icon name="back" /></button><h2 aria-live="polite">{title}</h2><button class="btn plain" aria-label="Next month" onClick={() => onMonth(moveMonth(month, 1))}><Icon name="next" /></button></div>
    <div class="grid-days" aria-hidden="true">{['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => <span>{d}</span>)}</div>
    <div class="grid-days">{cells.map(day => {
      if (day.slice(0, 7) !== month) return <span />
      const did = by.get(day)
      const label = `${showDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}${day === today ? ', today' : ''}, ${did ? `${did.sessions} ${did.sessions === 1 ? 'session' : 'sessions'}, ${did.sets} ${did.sets === 1 ? 'set' : 'sets'}` : 'no training'}`
      return <button class={`day ${did ? 'did' : ''} ${day === today ? 'is' : ''}`} aria-label={label} aria-pressed={day === selected} onClick={() => onSelect(day)}><span class="num">{Number(day.slice(8))}</span>{did && <small>{did.sets}</small>}</button>
    })}</div>
    <p class="soft small">A filled day is a training day. The small number is how many sets.</p>
  </section>
}
