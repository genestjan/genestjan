import type { Category, Exercise, NodeState } from '../../contract.ts'
import { search } from '../../search.ts'

export interface Filters { category: Category[]; muscle: string[]; equipment: string[]; min: number; max: number; goal: string; fav: boolean; ready: boolean }
export const NONE: Filters = { category: [], muscle: [], equipment: [], min: 0, max: 0, goal: '', fav: false, ready: false }

/** The goal and every step that leads to it, following `requires`. */
export function pathTo(rows: readonly Exercise[], goal: string): Set<string> {
  const by = new Map(rows.map(r => [r.id, r])), seen = new Set<string>()
  const walk = (id: string) => { const r = by.get(id); if (!r || seen.has(id)) return; seen.add(id); r.requires.forEach(walk) }
  walk(goal); return seen
}

/** Search first, so the best name match stays on top, then every chosen filter. Within one filter any choice matches. */
export function pick(rows: readonly Exercise[], query: string, f: Filters, favourites: ReadonlySet<string>, states: ReadonlyMap<string, NodeState>): Exercise[] {
  const path = f.goal ? pathTo(rows, f.goal) : null
  return search(rows, query).filter(e => {
    const s = states.get(e.id)
    return (!f.category.length || f.category.includes(e.category))
      && (!f.muscle.length || e.muscles.primary.some(m => f.muscle.includes(m)))
      && (!f.equipment.length || e.equipment.some(q => f.equipment.includes(q)))
      && (!f.min || e.level >= f.min) && (!f.max || e.level <= f.max)
      && (!path || path.has(e.id))
      && (!f.fav || favourites.has(e.id))
      && (!f.ready || (s?.state === 'Training' && s.available))
  })
}
