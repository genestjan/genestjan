import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { layout, type Item } from './layout.ts'

const nodes = (JSON.parse(readFileSync(new URL('../../../content/progressions.json', import.meta.url), 'utf8')) as { exercises: Item[] }).exercises
const LANES = ['push', 'pull', 'core', 'legs', 'skill', 'mobility'], W = 112, H = 116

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

test('all exercises fit the full graph without overlapping', () => { assert.equal(nodes.length, 60); check(nodes, LANES) })
test('each single path fits a phone without overlapping', () => {
  for (const c of LANES) { const list = nodes.filter(n => n.category === c); check(list, [c]); assert.ok(layout(list, [c], 3, W, H).width <= 3 * W) }
})
test('the same input gives the same picture', () => assert.deepEqual(layout(nodes, LANES, 3, W, H), layout(nodes, LANES, 3, W, H)))
