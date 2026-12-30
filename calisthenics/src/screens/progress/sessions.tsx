import type { SessionLog, SetLog, Settings } from '../../contract.ts'
import { PROGRAMS, nameOf } from '../../content.ts'
import { state } from '../../state.ts'
import { Icon, amount } from '../../ui/kit.tsx'

export interface Done { id: string; day: string; sets: SetLog[]; row: SessionLog | undefined }
/** Workouts as the logged sets show them, newest first. A saved row without sets is not a workout. */
export function sessionsOf(sets: SetLog[], rows: SessionLog[]): Done[] {
  const groups = new Map<string, SetLog[]>()
  for (const s of [...sets].sort((a, b) => a.atMs - b.atMs)) groups.set(s.sessionId, [...groups.get(s.sessionId) ?? [], s])
  return [...groups].map(([id, list]) => ({ id, day: list[0]!.day, sets: list, row: rows.find(r => r.id === id) })).sort((a, b) => b.sets[0]!.atMs - a.sets[0]!.atMs)
}
export function sessionName(s: Done): string {
  const p = [...PROGRAMS, ...state.routines].find(p => p.id === s.row?.programId), day = p?.days[s.row!.dayIndex]
  if (p) return day ? `${p.name}: ${day.name}` : p.name
  const names = [...new Set(s.sets.map(x => nameOf(x.exerciseId)))]
  return names.length > 2 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(' and ')
}
export const weightText = (kg: number, units: Settings['units']) => `${Math.round((units === 'lb' ? kg * 2.20462 : kg) * 10) / 10} ${units}`
export const setText = (s: SetLog, units: Settings['units']) => [
  amount(s.value, s.measure), s.side === 'Both' ? '' : `${s.side.toLowerCase()} side`, s.load.kind === 'Weight' ? `with ${weightText(s.load.amount, units)}` : s.load.kind === 'Band' ? 'with a band' : '',
  s.rpe ? `effort ${s.rpe}` : '', s.form === 'BrokeDown' ? 'form broke down' : '',
].filter(Boolean).join(', ')

export function SetList({ session, units, onDelete }: { session: Done; units: Settings['units']; onDelete(s: SetLog): void }) {
  return <ul class="sets">{session.sets.map(s => <li>
    <span><b>{nameOf(s.exerciseId)}</b><small class="soft">{setText(s, units)}</small>{s.note && <small class="note">{s.note}</small>}</span>
    <button class="btn plain" aria-label={`Delete set: ${nameOf(s.exerciseId)}, ${amount(s.value, s.measure)}`} onClick={() => onDelete(s)}><Icon name="bin" /></button>
  </li>)}</ul>
}
