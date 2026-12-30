import { Icon } from '../../ui/kit.tsx'

const whole = (v: number) => Math.min(100_000, Math.max(0, Math.trunc(v) || 0))

/** A small whole-number field with less and more buttons. The engine says what is too big or too small. */
export function Num({ label, name = label, value, onChange, step = 1, unit }: { label: string; name?: string; value: number; onChange(v: number): void; step?: number; unit?: string }) {
  return <div class="numf">
    <span aria-hidden="true">{label}{unit ? ` (${unit})` : ''}</span>
    <div><button type="button" class="btn" aria-label={`${name}: less`} onClick={() => onChange(whole(value - step))}><Icon name="minus" /></button>
      <input type="number" inputMode="numeric" min={0} aria-label={unit ? `${name} (${unit})` : name} value={value} onChange={e => { const v = whole(Number(e.currentTarget.value)); e.currentTarget.value = String(v); onChange(v) }} />
      <button type="button" class="btn" aria-label={`${name}: more`} onClick={() => onChange(whole(value + step))}><Icon name="plus" /></button></div>
  </div>
}
/** Up, down, copy and delete for one row. At either end a button stays focusable but does nothing. */
export function RowTools({ name, id, first, last, onMove, onCopy, onDelete }: { name: string; id: string; first: boolean; last: boolean; onMove(by: -1 | 1): void; onCopy(): void; onDelete(): void }) {
  return <div class="tools">
    <button type="button" class="btn" data-f={`${id}:-1`} aria-label={`Move ${name} up`} aria-disabled={first} onClick={() => { if (!first) onMove(-1) }}><Icon name="up" /></button>
    <button type="button" class="btn" data-f={`${id}:1`} aria-label={`Move ${name} down`} aria-disabled={last} onClick={() => { if (!last) onMove(1) }}><Icon name="down" /></button>
    <button type="button" class="btn" aria-label={`Copy ${name}`} onClick={onCopy}>Copy</button>
    <button type="button" class="btn" aria-label={`Delete ${name}`} onClick={onDelete}><Icon name="bin" /></button>
  </div>
}
