import test from 'node:test'
import assert from 'node:assert/strict'
import { newEngine, nodes, set, three, stateOf } from './kit.mjs'

const engine = await newEngine()

test('tree.states marks a logged full bridge and everything below it', () => {
  const { states } = engine.call('tree.states', { nodes, logs: three({ exerciseId: 'full-bridge', measure: 'Seconds', value: 15 }), overrides: [] })
  assert.equal(states.length, nodes.length)
  assert.deepEqual(stateOf(states, 'full-bridge'), { id: 'full-bridge', state: 'Mastered', via: 'Logs', early: false, percent: 100, missing: [] })
  for (const id of ['reverse-plank', 'reverse-tabletop', 'wall-angel']) assert.equal(stateOf(states, id).via, 'Implied', id)
})

test('tree.states shows what is missing and honours train anyway', () => {
  const overrides = [{ exerciseId: 'push-up', state: 'Training', atMs: 1, reason: 'User' }]
  const { states } = engine.call('tree.states', { nodes, logs: [], overrides })
  assert.deepEqual(stateOf(states, 'push-up'), { id: 'push-up', state: 'Training', via: 'None', early: true, percent: 0, missing: [] })
  assert.deepEqual(stateOf(states, 'knee-push-up').missing, ['wall-push-up'])
})

test('place picks a start in all seven categories', () => {
  const r = engine.call('place', { nodes, pushUps: 6, plankSec: 25, squats: 40 })
  assert.deepEqual(r.starts.map(s => `${s.category} ${s.exerciseId}`), ['push push-up', 'pull superman-hold', 'core plank', 'legs shrimp-squat', 'skill wrist-prep', 'mobility cat-cow', 'fight jab-cross'])
  assert.deepEqual(r.mastered, ['knee-push-up', 'dead-bug', 'split-squat'])
})

test('content.check passes the shipped exercises and reports faults', () => {
  assert.deepEqual(engine.call('content.check', { exercises: nodes, programs: [] }).problems, [])
  const two = ['dead-bug', 'squat'].map(id => nodes.find(n => n.id === id))
  const loop = two.map((n, i) => ({ ...n, requires: [two[1 - i].id] }))
  const programs = [{ id: 'p', name: 'P', goal: '', level: 1, daysPerWeek: 3, days: [{ name: 'd', blocks: [{ kind: 'Straight', rounds: 0, durationSec: 0, workSec: 0, restSec: 0, items: [{ exerciseId: 'nope', measure: 'Reps', target: 5, perSide: false, tempo: null, restSec: 0 }] }] }] }]
  const { problems } = engine.call('content.check', { exercises: loop, programs })
  assert.deepEqual(problems.map(p => p.code), ['cycle', 'unknown_exercise', 'bad_rounds'])
  assert.equal(problems.at(-1).path, 'programs[0].days[0].blocks[0].rounds')
  assert.equal(engine.restarts(), 0)
})

test('place never starts anyone on a locked exercise', () => {
  for (const pushUps of [0, 1, 5, 12]) for (const plankSec of [0, 20, 45]) for (const squats of [0, 15, 30]) {
    const r = engine.call('place', { nodes, pushUps, plankSec, squats })
    assert.equal(r.starts.length, 7)
    const { states } = engine.call('tree.states', { nodes, logs: [], overrides: r.mastered.map(exerciseId => ({ exerciseId, state: 'Mastered', atMs: 1, reason: 'Baseline' })) })
    for (const s of r.starts) assert.equal(stateOf(states, s.exerciseId).state, 'Training', JSON.stringify({ pushUps, plankSec, squats, s }))
  }
})

/** A medal or trophy that names an exercise the content lost could never be earned. */
test('every medal and trophy for an exercise can be earned with the shipped exercises', () => {
  const logs = nodes.flatMap(n => [0, 1, 2].map(i => set({ id: `${n.id}-${i}`, sessionId: n.id, exerciseId: n.id, measure: n.measure, value: n.mastery.target, side: 'Both' })))
  const board = engine.call('rewards.board', { nodes, logs, overrides: [], checkins: [], today: '2026-03-02' })
  for (const id of ['first-bridge', 'first-dive-bomber', 'first-planche', 'one-arm', 'iron-table', 'levitator', 'upside-down', 'pistol', 'dragon', 'steel-lever', 'iron-arm', 'sky-press']) assert.equal(board.medals.find(m => m.id === id).days.length, 1, id)
  const { trophies } = engine.call('progress.summary', { nodes, logs, today: '2026-03-02' })
  for (const id of ['iron-table', 'first-bridge', 'levitator', 'upside-down']) assert.equal(trophies.find(t => t.id === id).earned, true, id)
})
