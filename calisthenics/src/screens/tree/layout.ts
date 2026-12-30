/** Where each exercise sits in the constellation, worked out from `requires` alone. Pure, so it can be tested. */
export interface Item { id: string; category: string; requires: string[] }
export interface Lane { key: string; x: number; width: number }
export interface Layout { at: Map<string, { x: number; y: number }>; lanes: Lane[]; width: number; height: number }

/**
 * One lane per category, side by side. Rows go by depth: what you need always sits above what it opens.
 * Every node gets a grid cell of its own, so nodes and labels cannot overlap.
 */
export function layout(items: readonly Item[], lanes: readonly string[], cols: number, cellW: number, cellH: number, gap = 0): Layout {
  const by = new Map(items.map(i => [i.id, i])), index = new Map(items.map((i, n) => [i.id, n]))
  const parents = (i: Item) => i.requires.filter(r => by.has(r))
  const depths = new Map<string, number>()
  const depth = (id: string): number => {
    let d = depths.get(id)
    if (d === undefined) { depths.set(id, 0); d = Math.max(-1, ...parents(by.get(id)!).map(depth)) + 1; depths.set(id, d) }
    return d
  }
  const needed = new Set(items.flatMap(parents))
  const linked = (i: Item) => needed.has(i.id) || parents(i).length > 0
  const inLane = lanes.map(key => items.filter(i => i.category === key))
  const cell = (list: Item[], d: number) => list.filter(i => linked(i) && depth(i.id) === d)
  const deepest = Math.max(0, ...items.map(i => depth(i.id)))
  const levels = Array.from({ length: deepest + 1 }, (_, d) => d)
  const widths = inLane.map(list => Math.max(1, Math.min(cols, Math.max(...levels.map(d => cell(list, d).length), list.filter(i => !linked(i)).length))))
  const top: number[] = []
  let rows = 0
  for (const d of levels) { top[d] = rows; rows += Math.max(1, ...inLane.map((list, l) => Math.ceil(cell(list, d).length / widths[l]!))) }

  const at = new Map<string, { x: number; y: number }>(), out: Lane[] = []
  let left = 0
  for (const [l, key] of lanes.entries()) { out.push({ key, x: left, width: widths[l]! * cellW }); left += widths[l]! * cellW + gap }
  const taken = lanes.map(() => new Set<string>())
  const put = (id: string, l: number, col: number, row: number) => { taken[l]!.add(`${Math.floor(col)},${row}`); taken[l]!.add(`${Math.ceil(col)},${row}`); at.set(id, { x: out[l]!.x + col * cellW + cellW / 2, y: row * cellH + cellH / 2 }) }
  const under = (i: Item) => { const xs = parents(i).map(p => at.get(p)?.x).filter(x => x !== undefined); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0 }
  for (const d of levels) for (const [l, list] of inLane.entries()) {
    const w = widths[l]!, here = cell(list, d).sort((a, b) => under(a) - under(b) || index.get(a.id)! - index.get(b.id)!)
    here.forEach((i, n) => { const row = Math.floor(n / w), inRow = Math.min(w, here.length - row * w); put(i.id, l, (w - inRow) / 2 + (n % w), top[d]! + row) })
  }
  // Exercises with no links take the free cells of their lane, from the top.
  for (const [l, list] of inLane.entries()) {
    let slot = 0
    for (const i of list.filter(i => !linked(i))) {
      const w = widths[l]!
      while (taken[l]!.has(`${slot % w},${Math.floor(slot / w)}`)) slot++
      put(i.id, l, slot % w, Math.floor(slot / w))
    }
  }
  const height = Math.max(cellH, ...[...at.values()].map(p => p.y + cellH / 2))
  return { at, lanes: out, width: Math.max(cellW, left - gap), height }
}
