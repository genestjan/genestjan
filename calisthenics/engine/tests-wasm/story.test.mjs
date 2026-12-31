import test from 'node:test'
import assert from 'node:assert/strict'
import { newEngine, nodes, set, history } from './kit.mjs'

const engine = await newEngine()
const today = '2026-03-02'
const story = (o = {}) => engine.call('story.board', { nodes, logs: [], checkins: [], breaths: [], freed: [], read: 0, today, ...o })
const one = (push = 'knee-push-up') => set({ id: 'one', sessionId: 'prologue', exerciseId: push, value: 1 })
/** The first fight as content/keepers.json plays it. */
const fight = (push = 'knee-push-up') => [0, 1, 2].flatMap(r => [['duck-under', 6], [push, 5], ['jab-cross', 10]].map(([exerciseId, value]) => set({ id: `${r}${exerciseId}`, sessionId: 'fight', exerciseId, value })))
const suggest = (exerciseId, logs, day = '2026-03-03') => engine.call('progress.suggest', { nodes, logs, overrides: [], exerciseId, checkIn: null, today: day })

test('the first fight frees the first Keeper whichever push-up was chosen', () => {
  for (const push of ['wall-push-up', 'knee-push-up', 'push-up']) {
    const s = story({ logs: [one(push), ...fight(push)] })
    assert.deepEqual(s.freed, [{ id: 'slab', day: today }], push)
    assert.equal(s.next, 'Tomorrow')
  }
})

test('every move a Keeper is weak to is in the library', () => {
  const ids = new Set(nodes.map(n => n.id)), days = Array.from({ length: 10 }, (_, i) => `2026-03-${10 + i}`)
  for (let k = 0; k < 10; k++) {
    const { keeper } = story({ freed: days.slice(0, k), today: '2026-04-20' })
    assert.ok(keeper.weak.length > 0)
    for (const id of keeper.weak) assert.ok(ids.has(id), `${keeper.id} ${id}`)
  }
})

test('the one rep of the prologue is a rep and a hit, but never the next target', () => {
  assert.equal(story({ logs: [one()] }).today.damage, 10)
  const alone = suggest('knee-push-up', [one()]), none = suggest('knee-push-up', [])
  assert.deepEqual([alone.sets, alone.target, alone.reason], [none.sets, none.target, none.reason])
  assert.deepEqual(suggest('knee-push-up', [one(), ...fight()]).lastValues, [5, 5, 5])
})

test('a season on three days a week, twelve sets a day, takes two to four months', () => {
  const logs = [], start = Date.UTC(2026, 0, 5), at = i => new Date(start + i * 86_400_000).toISOString().slice(0, 10)
  let day = 0
  for (; day < 200; day++) {
    if (![0, 2, 4].includes(day % 7)) continue
    for (let k = 0; k < 12; k++) logs.push(set({ id: `${day}-${k}`, sessionId: `d${day}`, exerciseId: k % 2 ? 'squat' : 'push-up', day: at(day), value: 8 }))
    if (story({ logs, today: at(day) }).keeper === null) break
  }
  assert.ok(day >= 60 && day <= 120, `${day} days`)
})

test('a long history is answered in under a second, and every episode opens on its own day', async () => {
  const logs = history(20_000), t = performance.now()
  story({ logs, today: '2026-02-04' })
  assert.ok(performance.now() - t < 1000)
  let last = 2
  for (let i = 0; i < 90; i++) {
    const day = new Date(Date.UTC(2025, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)
    const { episodes } = story({ logs: logs.filter(l => l.day <= day), today: day })
    assert.ok(episodes - last <= 1 && episodes >= last, `${day}: ${last} to ${episodes}`); last = episodes
  }
})
