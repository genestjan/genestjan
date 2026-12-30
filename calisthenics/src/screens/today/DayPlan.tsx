import { useState } from 'preact/hooks'
import type { Block, Program } from '../../contract.ts'
import { PROGRAMS, nameOf } from '../../content.ts'
import { unlockSound } from '../../device/index.ts'
import { startSession, state } from '../../state.ts'
import { gearList } from './words.ts'
import { fitted, hasItems, minutes } from './data.ts'
import { missingGear, target } from './plan.ts'

const KIND: Record<Block['kind'], string> = { Straight: 'Sets', Superset: 'Superset', Circuit: 'Circuit', Emom: 'Every minute', Amrap: 'As many rounds as you can', Tabata: 'Short intervals' }
const heading = (b: Block) => b.kind === 'Amrap' ? `${KIND[b.kind]}, ${Math.round(b.durationSec / 60)} min` : b.kind === 'Emom' ? `${KIND[b.kind]} for ${Math.round(b.durationSec / 60)} min`
  : b.kind === 'Tabata' ? `${KIND[b.kind]}, ${b.rounds} x ${b.workSec} s` : `${KIND[b.kind]}, ${b.rounds} ${b.rounds === 1 ? 'round' : 'rounds'}`

/** One day: what is in it, what was adjusted and why, and a way back to the original. */
export function useDayPlan(program: Program, dayIndex: number, today: string) {
  const [original, setOriginal] = useState(false)
  const fit = fitted(program.days[dayIndex]!, today, PROGRAMS.includes(program)), { day, notes, blocked } = original ? fit.plain : fit
  const start = () => { unlockSound(); return startSession(day, program.id, dayIndex) }
  return { day, notes, blocked, fit, original, setOriginal, start, can: !state.live && !blocked && hasItems(day) }
}

export function DayPlan({ program, plan }: { program: Program; plan: ReturnType<typeof useDayPlan> }) {
  const { day, notes, blocked, fit, original, setOriginal } = plan, missing = missingGear(program, state.settings.equipment)
  if (blocked) return <><p class="warn">You cannot start this one, as it needs: {gearList(blocked)}.</p>{notes.map(n => <p>{n}</p>)}</>
  if (!hasItems(day)) return <p class="soft">This workout has no exercises yet.</p>
  return <>
    <p class="soft">About <span class="num">{minutes(day)}</span> min</p>
    {missing.length > 0 && <p class="warn">You still need: {gearList(missing)}.</p>}
    {day.blocks.map(b => <div class="block"><h3>{heading(b)}</h3><ul>{b.items.map(i => <li><span>{nameOf(i.exerciseId)}</span><span class="soft num">{b.kind === 'Tabata' ? '' : `${target(i.target, i.measure)}${i.perSide ? ' each side' : ''}`}</span></li>)}</ul></div>)}
    {(fit.changes.length > 0 || notes.length > 0) && <div class="adjusted">
      {fit.changes.length > 0 && <>
        <p><b>{original ? 'Using the original numbers' : 'Adjusted for you'}</b></p>
        <ul class={original ? 'off' : undefined}>{fit.changes.map(c => <li>{c}</li>)}</ul>
        <label class="tickbox"><input type="checkbox" checked={original} onChange={e => setOriginal(e.currentTarget.checked)} /><span>Use the original plan</span></label>
      </>}
      {notes.map(n => <p>{n}</p>)}
    </div>}
  </>
}
