import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { newEngine, nodes } from './kit.mjs'
import { missingGear, openSteps } from '../../src/screens/today/plan.ts'

const engine = await newEngine()
const programmes = JSON.parse(await readFile(new URL('../../content/programs.json', import.meta.url), 'utf8'))
const byId = new Map(nodes.map(n => [n.id, n]))
const everything = [...new Set(nodes.flatMap(n => n.equipment))]

test('every ready-made day fits the equipment, repeats nothing new and can be planned', () => {
  const beginner = [], strong = nodes.map(n => ({ exerciseId: n.id, state: 'Mastered', atMs: 1, reason: 'User' }))
  let blocked = 0
  for (const owned of [[], ['low-bar'], ['pull-up-bar'], ['pull-up-bar', 'dip-bars'], everything]) for (const overrides of [beginner, strong]) {
    const suggest = i => engine.call('progress.suggest', { nodes, logs: [], overrides, equipment: owned, exerciseId: i.exerciseId, checkIn: null, today: '2026-03-02' })
    const states = new Map(engine.call('tree.states', { nodes, logs: [], overrides, equipment: owned }).states.map(s => [s.id, s]))
    const lacks = id => (states.get(id).available ? [] : missingGear(byId.get(id), owned))
    for (const p of programmes) for (const written of p.days) for (const swapLocked of [true, false]) {
      const where = `${p.id}, ${written.name}, with ${owned}`
      const o = openSteps(written, suggest, id => id, id => byId.get(id) && { perSide: byId.get(id).perSide, tempo: null }, lacks, swapLocked)
      const ids = o.day.blocks.flatMap(b => b.items.map(i => i.exerciseId)), was = written.blocks.flatMap(b => b.items.map(i => i.exerciseId))
      const times = (list, id) => list.filter(x => x === id).length
      for (const id of ids) {
        assert.ok(states.get(id).available, `${where}: ${id} needs equipment`)
        assert.ok(times(ids, id) <= Math.max(1, times(was, id)), `${where}: ${id} twice`)
      }
      assert.ok(o.day.blocks.every(b => b.items.length), `${where}: empty block`)
      if (o.blocked) { blocked++; assert.ok(o.blocked.length, where); continue }
      assert.ok(new Set(ids).size >= 2, `${where}: ${ids}`)
      engine.call('session.plan', { day: o.day })
    }
  }
  console.log('blocked days', blocked)
})
