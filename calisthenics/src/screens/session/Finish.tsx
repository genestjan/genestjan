import type { SetLog } from '../../contract.ts'
import { nameOf, node } from '../../content.ts'
import { clock } from '../../ui/kit.tsx'
import { totals } from './log.ts'

export function Finish({ sets, tookMs, note, onNote, onFinish, onEditLast }: { sets: SetLog[]; tookMs: number; note: string; onNote(note: string): void; onFinish(note: string): void; onEditLast(): void }) {
  const t = totals(sets, id => !!node(id)?.perSide)
  return <>
    <h1>Workout done</h1>
    <p>{sets.length === 1 ? '1 set saved.' : `${sets.length} sets saved.`}</p>
    <dl class="totals">
      <div><dt>Sets</dt><dd class="num">{t.sets}</dd></div>
      <div><dt>Reps</dt><dd class="num">{t.reps}</dd></div>
      <div><dt>Hold seconds</dt><dd class="num">{t.seconds}</dd></div>
      <div><dt>Time</dt><dd class="num">{clock(tookMs)}</dd></div>
    </dl>
    {t.per.length > 0 && <section class="panel"><h2>By exercise</h2><ul class="per">{t.per.map(([id, x]) => <li><b>{nameOf(id)}</b><span class="soft">{x.sets} {x.sets === 1 ? 'set' : 'sets'}{x.reps ? `, ${x.reps} ${x.reps === 1 ? 'rep' : 'reps'}` : ''}{x.seconds ? `, ${x.seconds} s held` : ''}</span></li>)}</ul></section>}
    {sets.length > 0 && <button class="btn" onClick={onEditLast}>Edit last set</button>}
    <label class="field">Note about this workout<textarea rows={3} maxLength={500} value={note} onInput={e => onNote(e.currentTarget.value)} /></label>
    <button class="btn main big" onClick={() => onFinish(note.trim())}>Finish</button>
  </>
}
