import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { newEngine, nodes, set } from './kit.mjs'
import { adjustDay, openSteps } from '../../src/screens/today/plan.ts'

const engine = await newEngine()
const programmes = JSON.parse(await readFile(new URL('../../content/programs.json', import.meta.url), 'utf8'))
const byId = new Map(nodes.map(n => [n.id, n]))

test('every ready-made day opens up, repeats nothing new and can be planned', () => {
  const beginner = [], strong = nodes.map(n => ({ exerciseId: n.id, state: 'Mastered', atMs: 1, reason: 'User' }))
  for (const overrides of [beginner, strong]) {
    const suggest = i => engine.call('progress.suggest', { nodes, logs: [], overrides, exerciseId: i.exerciseId, checkIn: null, today: '2026-03-02' })
    const states = new Map(engine.call('tree.states', { nodes, logs: [], overrides }).states.map(s => [s.id, s]))
    for (const p of programmes) for (const written of p.days) {
      const where = `${p.id}, ${written.name}`
      const o = openSteps(written, suggest, id => id, id => byId.get(id) && { perSide: byId.get(id).perSide, tempo: null })
      const ids = o.day.blocks.flatMap(b => b.items.map(i => i.exerciseId)), was = written.blocks.flatMap(b => b.items.map(i => i.exerciseId))
      const times = (list, id) => list.filter(x => x === id).length
      for (const id of ids) {
        assert.equal(states.get(id).state === 'Locked', false, `${where}: ${id} is locked`)
        assert.ok(times(ids, id) <= Math.max(1, times(was, id)), `${where}: ${id} twice`)
      }
      assert.ok(o.day.blocks.every(b => b.items.length), `${where}: empty block`)
      assert.ok(new Set(ids).size >= 2, `${where}: ${ids}`)
      engine.call('session.plan', { day: o.day })
    }
  }
})

const dayAfter = n => new Date(Date.UTC(2026, 0, 5) + n * 86_400_000).toISOString().slice(0, 10)

/** 14 weeks of Monday, Wednesday and Friday. The weeks in which a deload was suggested. */
function deloadWeeks(programme, follow) {
  const logs = [], weeks = new Set()
  let turn = 0
  for (let week = 1; week <= 14; week++) for (const offset of [0, 2, 4]) {
    const today = dayAfter((week - 1) * 7 + offset), written = programme.days[turn++ % programme.days.length]
    const suggest = i => {
      const s = engine.call('progress.suggest', { nodes, logs, overrides: [], exerciseId: i.exerciseId, checkIn: null, today })
      if (s.action === 'Deload') weeks.add(week)
      return s
    }
    const opened = openSteps(written, suggest, id => id, id => byId.get(id)).day
    const fitted = adjustDay(opened, i => (logs.some(l => l.exerciseId === i.exerciseId) ? suggest(i) : null), id => id).day
    for (const step of engine.call('session.plan', { day: follow ? fitted : opened }).session.steps) {
      if (step.kind !== 'Work') continue
      // an AMRAP is one step holding all its exercises: one set of each
      for (const x of step.items.length ? step.items : [step]) logs.push(set({ id: `${logs.length}`, sessionId: today, day: today, atMs: Date.parse(today) + logs.length, exerciseId: x.exerciseId, measure: x.measure, value: x.target, side: step.side }))
    }
  }
  return [...weeks]
}

for (const follow of [true, false]) test(`no ready-made programme suggests a deload two weeks running, ${follow ? 'following' : 'ignoring'} the advice`, () => {
  assert.equal(programmes.length, 6)
  for (const p of programmes) assert.deepEqual(deloadWeeks(p, follow), [7, 14], p.id)
})
