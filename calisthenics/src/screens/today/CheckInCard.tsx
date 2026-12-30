import { useState } from 'preact/hooks'
import type { CheckIn } from '../../contract.ts'
import { saveCheckIn } from '../../state.ts'

export const SCALES = [
  ['sleep', 'Sleep', ['Very poor', 'Poor', 'Fair', 'Good', 'Great']],
  ['soreness', 'Soreness', ['None', 'A little', 'Some', 'Sore', 'Very sore']],
  ['energy', 'Energy', ['Empty', 'Low', 'Fair', 'Good', 'Full']],
] as const

/** Once a day, and it can be changed. */
export function CheckInCard({ today, saved }: { today: string; saved: CheckIn | null }) {
  const [editing, setEditing] = useState(false), [draft, setDraft] = useState<Partial<CheckIn>>({})
  if (saved && !editing) return <section class="panel" aria-label="Check-in">
    <div class="row between"><h2>Today's check-in</h2><button class="btn" onClick={() => { setDraft(saved); setEditing(true) }}>Change</button></div>
    <p>{SCALES.map(([k, name, words]) => `${name}: ${words[saved[k] - 1]!.toLowerCase()}`).join(' · ')}</p>
  </section>
  const full = SCALES.every(([k]) => draft[k])
  return <section class="panel" aria-label="Check-in">
    <h2>How are you today?</h2>
    {SCALES.map(([k, name, words]) => <fieldset class="scale"><legend>{name}</legend><div>{words.map((w, i) => <button type="button" class="btn" aria-label={`${name} ${i + 1} of 5, ${w.toLowerCase()}`} aria-pressed={draft[k] === i + 1} onClick={() => setDraft({ ...draft, [k]: i + 1 })}><b class="num">{i + 1}</b><small>{w}</small></button>)}</div></fieldset>)}
    <button class="btn" disabled={!full} onClick={() => void saveCheckIn({ day: today, sleep: draft.sleep!, soreness: draft.soreness!, energy: draft.energy! }).then(ok => { if (ok) setEditing(false) })}>{full ? 'Save check-in' : 'Pick one in each row'}</button>
  </section>
}
