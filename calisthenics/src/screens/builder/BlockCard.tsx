import { useState } from 'preact/hooks'
import type { Tempo } from '../../contract.ts'
import { exercise, nameOf } from '../../content.ts'
import { Icon } from '../../ui/kit.tsx'
import { Num, RowTools } from './fields.tsx'
import { KINDS, PRESETS, byRounds, hasBlockRest, hasItemRest, key, kindName, moved, tempoFor, type DBlock, type DItem } from './model.ts'

export interface Fault { item: number | null; message: string }
export interface Edit { set(next: DBlock): void; move(by: -1 | 1): void; copy(): void; remove(): void; add(): void; removed(next: DBlock, what: string): void; said(text: string): void; focus(id: string): void }

const same = (a: Tempo, b: Tempo) => a.down === b.down && a.pause === b.pause && a.up === b.up && a.top === b.top
const PARTS = [['down', 'Down'], ['pause', 'Pause'], ['up', 'Up'], ['top', 'Top']] as const

function TempoPick({ item, onChange }: { item: DItem; onChange(t: Tempo | null): void }) {
  const t = item.tempo, own = exercise(item.exerciseId)?.tempo, name = nameOf(item.exerciseId)
  const choices: [string, Tempo][] = [...(own ? [[`Usual for this exercise ${own.down}-${own.pause}-${own.up}-${own.top}`, own] as [string, Tempo]] : []), ...PRESETS]
  const at = t ? choices.findIndex(c => same(c[1], t)) : -1
  const [mine, setMine] = useState(false)
  // for a rep that starts by going up, the fields read in the order they are done
  const order = t?.upFirst ? [PARTS[2], PARTS[3], PARTS[0], PARTS[1]] : PARTS
  return <>
    <label class="field">Tempo
      <select aria-label={`Tempo for ${name}`} value={!t ? 'off' : mine || at < 0 ? 'own' : String(at)} onChange={e => {
        const v = e.currentTarget.value
        setMine(v === 'own')
        onChange(v === 'off' ? null : tempoFor(item.exerciseId, v === 'own' ? t ?? { down: 2, pause: 0, up: 2, top: 0 } : choices[Number(v)]![1]))
      }}>
        <option value="off">Off</option>
        {choices.map((c, i) => <option value={String(i)}>{c[0]}</option>)}
        <option value="own">My own numbers</option>
      </select>
    </label>
    {t && <div class="fields four">{order.map(([k, label]) => <Num key={k} label={label} name={`${name} ${label.toLowerCase()}`} unit="s" value={t[k]} onChange={v => onChange(tempoFor(item.exerciseId, { ...t, [k]: v }))} />)}</div>}
  </>
}

export function BlockCard({ block: b, index, count, fault, edit }: { block: DBlock; index: number; count: number; fault: Fault | undefined; edit: Edit }) {
  const title = `block ${index + 1}`, set = (p: Partial<DBlock>) => edit.set({ ...b, ...p })
  const setItem = (i: number, p: Partial<DItem>) => set({ items: b.items.with(i, { ...b.items[i]!, ...p }) })
  const about = KINDS.find(k => k[0] === b.kind)![2], wrong = fault?.item == null ? undefined : b.items[fault.item]
  return <li class="panel block" aria-label={`Block ${index + 1}: ${kindName(b.kind)}`}>
    <div class="block-head"><h2>{index + 1}. {kindName(b.kind)}</h2><RowTools name={title} id={b.key} first={index === 0} last={index === count - 1} onMove={edit.move} onCopy={edit.copy} onDelete={edit.remove} /></div>
    <p class="soft small">{about}</p>
    {fault && <p class="fault" role="alert">{wrong ? `${nameOf(wrong.exerciseId)}: ` : ''}{fault.message}</p>}
    <div class="fields">
      {byRounds(b.kind) && <Num label={b.kind === 'Straight' ? 'Sets' : 'Rounds'} value={b.rounds} onChange={rounds => set({ rounds })} />}
      {!byRounds(b.kind) && <Num label="Length" unit="min" value={Math.round(b.durationSec / 60)} onChange={m => set({ durationSec: m * 60 })} />}
      {b.kind === 'Tabata' && <Num label="Work" unit="s" step={5} value={b.workSec} onChange={workSec => set({ workSec })} />}
      {hasBlockRest(b.kind) && <Num label={b.kind === 'Tabata' ? 'Rest' : 'Rest after a round'} unit="s" step={5} value={b.restSec} onChange={restSec => set({ restSec })} />}
    </div>
    {b.items.length > 0 && <ol class="items">{b.items.map((it, i) => {
      const name = nameOf(it.exerciseId), last = i === b.items.length - 1, reps = it.measure === 'Reps'
      return <li key={it.key} aria-label={name}>
        <div class="block-head"><h3>{name}{it.perSide ? <span class="soft small"> each side</span> : null}</h3>
          <RowTools name={name} id={it.key} first={i === 0} last={last}
            onMove={by => { set({ items: moved(b.items, i, by) }); edit.focus(`${it.key}:${by}`); edit.said(`${name} moved to place ${i + by + 1} of ${b.items.length}.`) }}
            onCopy={() => set({ items: b.items.toSpliced(i + 1, 0, { ...it, key: key() }) })}
            onDelete={() => edit.removed({ ...b, items: b.items.toSpliced(i, 1) }, name)} /></div>
        <div class="fields">
          {!(b.kind === 'Tabata' && !reps) && <Num label={reps ? 'Reps' : 'Hold'} name={`${name} ${reps ? 'reps' : 'hold'}`} unit={reps ? undefined : 's'} step={reps ? 1 : 5} value={it.target} onChange={target => setItem(i, { target })} />}
          {hasItemRest(b.kind) && !(b.kind !== 'Straight' && last) && <Num label={b.kind === 'Straight' ? 'Rest after a set' : 'Rest before next'} name={`${name} rest`} unit="s" step={5} value={it.restSec} onChange={restSec => setItem(i, { restSec })} />}
        </div>
        {reps && <TempoPick item={it} onChange={tempo => setItem(i, { tempo })} />}
      </li>
    })}</ol>}
    <button type="button" class="btn" aria-label={`Add exercise to ${title}`} disabled={b.items.length >= 30} onClick={edit.add}><Icon name="plus" />Add exercise</button>
  </li>
}
