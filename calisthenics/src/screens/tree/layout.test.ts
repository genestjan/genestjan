import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { layout, route, type Curve, type Item } from './layout.ts'

const nodes = (JSON.parse(readFileSync(new URL('../../../content/progressions.json', import.meta.url), 'utf8')) as { exercises: Item[] }).exercises
const LANES = ['push', 'pull', 'core', 'legs', 'skill', 'mobility', 'fight'], W = 112, H = 116

function check(items: Item[], lanes: string[]) {
  const { at, width, height } = layout(items, lanes, 3, W, H, 16)
  assert.equal(at.size, items.length, 'every exercise is placed')
  const all = [...at]
  for (const [i, [a, p]] of all.entries()) {
    assert.ok(p.x >= W / 2 && p.x <= width - W / 2 && p.y >= H / 2 && p.y <= height - H / 2, `${a} is inside`)
    for (const [b, q] of all.slice(i + 1)) assert.ok(Math.abs(p.x - q.x) >= W || Math.abs(p.y - q.y) >= H, `${a} overlaps ${b}`)
  }
  for (const n of items) for (const r of n.requires) if (at.has(r)) assert.ok(at.get(r)!.y < at.get(n.id)!.y, `${r} is above ${n.id}`)
}

test('all exercises fit the full graph without overlapping', () => { assert.equal(nodes.length, 72); check(nodes, LANES) })
test('each single path fits a phone without overlapping', () => {
  for (const c of LANES) { const list = nodes.filter(n => n.category === c); check(list, [c]); assert.ok(layout(list, [c], 3, W, H).width <= 3 * W) }
})
test('the same input gives the same picture', () => assert.deepEqual(layout(nodes, LANES, 3, W, H), layout(nodes, LANES, 3, W, H)))

const CELL = { w: W, h: H, ring: 32, r: 26 }
const bez = ([a, b, c, d]: Curve, t: number) => { const u = 1 - t, f = (k: 'x' | 'y') => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]; return { x: f('x'), y: f('y') } }

/** A link through a stranger's ring would read as a requirement that does not exist. */
test('no link touches the ring of an exercise it does not join', () => {
  for (const [items, lanes, gap] of [[nodes, LANES, 24] as const, ...LANES.map(c => [nodes.filter(n => n.category === c), [c], 0] as const)]) {
    const { at } = layout(items, lanes, 3, W, H, gap)
    const ring = (id: string) => ({ x: at.get(id)!.x, y: at.get(id)!.y - H / 2 + CELL.ring })
    for (const n of items) for (const r of n.requires) {
      if (!at.has(r)) continue
      const curves = route(ring(r), ring(n.id), CELL, items.findIndex(x => x.id === r))
      for (const c of curves) for (let i = 0; i <= 200; i++) {
        const p = bez(c, i / 200)
        for (const other of items) if (other.id !== n.id && other.id !== r) assert.ok(Math.hypot(p.x - ring(other.id).x, p.y - ring(other.id).y) > CELL.r + 2, `${r} to ${n.id} passes through ${other.id}`)
      }
    }
  }
})
