import { useMemo, useState } from 'preact/hooks'
import type { Category, NodeState } from '../contract.ts'
import { EXERCISES, NODES, exercise, node, offlineClip } from '../content.ts'
import { search } from '../search.ts'
import { treeStates } from '../state.ts'
import { Badge } from './Brand.tsx'
import { Icon, Sheet, type IconName } from './kit.tsx'

export const CATEGORIES: [Category, string][] = [['push', 'Push'], ['pull', 'Pull'], ['core', 'Core'], ['legs', 'Legs'], ['skill', 'Skills'], ['mobility', 'Mobility']]
const LOOK: Record<NodeState['state'], [IconName, string]> = { Locked: ['lock', 'Locked'], Training: ['play', 'Training'], Mastered: ['check', 'Mastered'] }

/** A word and an icon, so colour is never the only sign. */
export function StateTag({ id }: { id: string }) { const s = treeStates().get(id); if (!s) return null; const [icon, word] = LOOK[s.state]; return <span class={`tag state-${s.state}`}><Icon name={icon} />{word}</span> }

/** Still picture for cards. Falls back to the logo when there is no open picture. */
export function Thumb({ id }: { id: string }) {
  const m = offlineClip(id), src = m?.poster ?? (m?.type === 'drawing' ? m.source : null)
  return <span class="thumb">{src ? <img src={`${import.meta.env.BASE_URL}${src}`} alt="" class="art" loading="lazy" decoding="async" /> : <Badge size={40} />}</span>
}
/** Choose one exercise. Used by the builder and by swap. */
export function ExercisePicker({ title = 'Choose an exercise', onPick, onClose }: { title?: string; onPick(id: string): void; onClose(): void }) {
  const [q, setQ] = useState(''), [cat, setCat] = useState<Category | null>(null)
  const rows = useMemo(() => search(NODES.map(n => exercise(n.id) ?? n), q).filter(n => !cat || n.category === cat), [q, cat])
  return <Sheet title={title} onClose={onClose}>
    <label class="field">Search<input type="search" value={q} onInput={e => setQ(e.currentTarget.value)} autocomplete="off" /></label>
    <div class="chips" role="group" aria-label="Category">{CATEGORIES.map(([c, label]) => <button class="chip" aria-pressed={cat === c} onClick={() => setCat(cat === c ? null : c)}>{label}</button>)}</div>
    <p class="soft small" role="status">{rows.length} found</p>
    <div class="picks">{rows.map(n => <button class="pick" key={n.id} onClick={() => onPick(n.id)}><Thumb id={n.id} /><span><b>{n.name}</b><small class="soft">Level {n.level}</small></span><StateTag id={n.id} /></button>)}</div>
  </Sheet>
}
/** Primary muscles in the order they first appear, for filters. */
export const MUSCLES = [...new Set(EXERCISES.flatMap(e => e.muscles.primary))]
export const EQUIPMENT = [...new Set(NODES.flatMap(n => n.equipment))].filter(e => e !== 'floor' && e !== 'wall')
export const equipmentName = (e: string) => { const s = e.replaceAll('-', ' '); return s[0]!.toUpperCase() + s.slice(1) }
export const levelOf = (id: string) => node(id)?.level ?? 0
