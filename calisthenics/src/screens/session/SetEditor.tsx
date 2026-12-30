import { useState } from 'preact/hooks'
import type { Form, Load, SetLog, Tempo } from '../../contract.ts'
import { exercise, nameOf } from '../../content.ts'
import { tempoFor } from '../builder/model.ts'
import { noTempo, shownWeight, storedWeight } from './log.ts'
import { Stepper } from '../../ui/kit.tsx'

const FORMS: [Form, string][] = [['Clean', 'Clean'], ['Ok', 'OK'], ['BrokeDown', 'Broke down']]
const KINDS: [Load['kind'], string][] = [['None', 'None'], ['Weight', 'Weight'], ['Band', 'Band help']]
const PARTS = [['down', 'Down'], ['pause', 'Pause'], ['up', 'Up'], ['top', 'Top']] as const

interface Props { set: SetLog; units: 'kg' | 'lb'; onEdit(patch: Partial<SetLog>): void; onDelete?(): void }

const Effort = ({ set, onEdit, from }: Props & { from: number }) => <div class={from > 1 ? 'rpe' : 'rpe all'} role="group" aria-label={`Effort from ${from} to 10`}>
  {Array.from({ length: 11 - from }, (_, i) => from + i).map(n => <button class="btn" aria-pressed={set.rpe === n} onClick={() => onEdit({ rpe: set.rpe === n ? 0 : n })}>{n}</button>)}
</div>
const FormPick = ({ set, onEdit }: Props) => <div class="row fill" role="group" aria-label="Form">{FORMS.map(([f, label]) => <button class="btn" aria-pressed={set.form === f} onClick={() => onEdit({ form: f })}>{label}</button>)}</div>
const Amount = ({ set, onEdit }: Props) => <Stepper label={set.measure === 'Reps' ? 'Reps saved' : 'Seconds saved'} unit={set.measure === 'Reps' ? 'reps' : 's'} value={set.value} min={0} max={set.measure === 'Reps' ? 1000 : 3600} onChange={value => onEdit({ value })} />

/** The short form shown while resting. */
export const QuickLog = (p: Props) => <section class="panel log">
  <h2>How hard was that?</h2>
  <Effort {...p} from={5} />
  <Amount {...p} />
  <FormPick {...p} />
  <p class="soft small">{nameOf(p.set.exerciseId)}. 5 is easy, 10 means not one more.</p>
</section>

function Weight({ set, units, onEdit }: Props) {
  // keeps what is being typed; only a change by the user is ever written back
  const [text, setText] = useState(set.load.amount ? String(shownWeight(set.load.amount, units)) : '')
  return <label class="field">{set.load.kind === 'Band' ? 'Band help' : 'Added weight'} in {units}
    <input type="number" inputMode="decimal" min={0} step={0.5} value={text} onInput={e => { setText(e.currentTarget.value); const n = Number(e.currentTarget.value); if (Number.isFinite(n)) onEdit({ load: { kind: set.load.kind, amount: storedWeight(n, units) } }) }} />
  </label>
}

/** Everything about one set. */
export function FullLog(p: Props) {
  const { set, onEdit, onDelete } = p
  const tempo: Tempo = set.tempo ?? { down: 0, pause: 0, up: 0, top: 0 }
  const part = (key: (typeof PARTS)[number][0], raw: string) => { const next = tempoFor(set.exerciseId, { ...tempo, [key]: Math.min(60, Math.max(0, Math.trunc(Number(raw)) || 0)) }); onEdit({ tempo: noTempo(next) ? null : next }) }
  const order = tempo.upFirst ?? exercise(set.exerciseId)?.tempo?.upFirst ? [PARTS[2], PARTS[3], PARTS[0], PARTS[1]] : PARTS
  return <div class="full-log">
    <Amount {...p} />
    <h3>Effort</h3>
    <Effort {...p} from={1} />
    <h3>Form</h3>
    <FormPick {...p} />
    <h3>Weight or band</h3>
    <div class="row fill" role="group" aria-label="Weight or band">{KINDS.map(([kind, label]) => <button class="btn" aria-pressed={set.load.kind === kind} onClick={() => onEdit({ load: { kind, amount: kind === 'None' ? 0 : set.load.amount } })}>{label}</button>)}</div>
    {set.load.kind !== 'None' && <Weight {...p} />}
    {set.measure === 'Reps' && <fieldset class="tempo-fields"><legend>Tempo in seconds</legend>{order.map(([key, label]) => <label class="field" key={key}>{label}<input type="number" inputMode="numeric" min={0} max={60} value={tempo[key]} onInput={e => part(key, e.currentTarget.value)} /></label>)}</fieldset>}
    <label class="field">Note<textarea rows={3} maxLength={500} value={set.note} onInput={e => onEdit({ note: e.currentTarget.value })} /></label>
    {onDelete && <button class="btn" onClick={onDelete}>Delete set</button>}
  </div>
}
