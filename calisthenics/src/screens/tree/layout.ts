/** Where each exercise sits in the constellation, worked out from `requires` alone. Pure, so it can be tested. */
export interface Item { id: string; category: string; requires: string[] }
export interface Lane { key: string; x: number; width: number }
export interface Layout { at: Map<string, { x: number; y: number }>; lanes: Lane[]; width: number; height: number }

/**
 * One lane per category, side by side. Rows go by depth: what you need always sits above what it opens.
 * Every node gets a grid cell of its own, so nodes and labels cannot overlap. All lanes share the rows and nodes sit
 * in whole columns, so the lines between cells stay empty for links to run along.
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
  const put = (id: string, l: number, col: number, row: number) => { taken[l]!.add(`${col},${row}`); at.set(id, { x: out[l]!.x + col * cellW + cellW / 2, y: row * cellH + cellH / 2 }) }
  const under = (i: Item) => { const xs = parents(i).map(p => at.get(p)?.x).filter(x => x !== undefined); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0 }
  for (const d of levels) for (const [l, list] of inLane.entries()) {
    const w = widths[l]!, here = cell(list, d).sort((a, b) => under(a) - under(b) || index.get(a.id)! - index.get(b.id)!)
    here.forEach((i, n) => { const row = Math.floor(n / w), inRow = Math.min(w, here.length - row * w); const k = n % w, col = inRow === w ? k : inRow === 1 ? Math.floor((w - 1) / 2) : k * (w - 1); put(i.id, l, col, top[d]! + row) })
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

export interface Point { x: number; y: number }
/** One cubic curve: start, two controls, end. A straight piece has its controls on the line. */
export type Curve = [Point, Point, Point, Point]
export interface Cell { w: number; h: number; /** ring centre below the top of the cell */ ring: number; /** ring radius */ r: number }

const line = (a: Point, b: Point): Curve => [a, a, b, b]
/** A path through the corners, with each one rounded off. */
function rounded(points: Point[], radius: number): Curve[] {
  const p = points.filter((q, i) => !i || q.x !== points[i - 1]!.x || q.y !== points[i - 1]!.y)
  const near = (from: Point, to: Point) => { const d = Math.hypot(to.x - from.x, to.y - from.y), t = Math.min(radius, d / 2) / d; return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t } }
  const out: Curve[] = []
  let at = p[0]!
  for (let i = 1; i < p.length - 1; i++) { const a = near(p[i]!, p[i - 1]!), b = near(p[i]!, p[i + 1]!); out.push(line(at, a), [a, p[i]!, p[i]!, b]); at = b }
  out.push(line(at, p.at(-1)!))
  return out
}

/**
 * The way from a ring down to a ring it opens, never through anyone else's. `a` and `b` are ring centres.
 * A step to the next row nearby is one curve. A longer one runs along the empty lines between cells: under its
 * own name, down a gutter, then across just above the child. `n` nudges it so two parents do not draw one line.
 */
export function route(a: Point, b: Point, cell: Cell, n = 0): Curve[] {
  const end = { x: b.x, y: b.y - cell.r }, above = b.y - cell.ring, under = a.y - cell.ring + cell.h
  if (above - under < 1 && Math.abs(a.x - b.x) <= cell.w) return [[a, { x: a.x, y: above }, { x: b.x, y: above }, end]]
  const dx = (n % 5 - 2) * 4, dy = (n % 3 - 1) * 3
  const gutter = b.x + (a.x < b.x ? -cell.w / 2 : cell.w / 2) + dx
  const corners = above - under < 1
    ? [a, { x: a.x, y: under + dy }, { x: b.x, y: under + dy }, end]
    : [a, { x: a.x, y: under + dy }, { x: gutter, y: under + dy }, { x: gutter, y: above + dy }, { x: b.x, y: above + dy }, end]
  return rounded(corners, 10)
}
export const toPath = (curves: Curve[]) => curves.map(([a, b, c, d], i) => `${i ? '' : `M${a.x} ${a.y}`}C${b.x} ${b.y} ${c.x} ${c.y} ${d.x} ${d.y}`).join('')
