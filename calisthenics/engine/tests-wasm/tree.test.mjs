import test from 'node:test'
import assert from 'node:assert/strict'
import { newEngine, nodes, three, stateOf } from './kit.mjs'

const engine = await newEngine()

test('tree.states marks a logged pull-up and everything below it', () => {
  const { states } = engine.call('tree.states', { nodes, logs: three({ exerciseId: 'pull-up', value: 8 }), overrides: [], equipment: ['pull-up-bar'] })
  assert.equal(states.length, nodes.length)
  assert.deepEqual(stateOf(states, 'pull-up'), { id: 'pull-up', state: 'Mastered', via: 'Logs', available: true, early: false, percent: 100, missing: [] })
  for (const id of ['chin-up', 'negative-pull-up', 'scapular-pull', 'dead-hang', 'inverted-row']) assert.equal(stateOf(states, id).via, 'Implied', id)
})

test('tree.states shows what is missing and honours train anyway', () => {
  const overrides = [{ exerciseId: 'push-up', state: 'Training', atMs: 1, reason: 'User' }]
  const { states } = engine.call('tree.states', { nodes, logs: [], overrides, equipment: [] })
  assert.deepEqual(stateOf(states, 'push-up'), { id: 'push-up', state: 'Training', via: 'None', available: true, early: true, percent: 0, missing: [] })
  assert.deepEqual(stateOf(states, 'knee-push-up').missing, ['wall-push-up'])
})

test('place picks a start on every path', () => {
  const r = engine.call('place', { nodes, equipment: ['pull-up-bar', 'bench'], pushUps: 6, pullUps: 0, hangSec: 40, plankSec: 25, squats: 40 })
  assert.deepEqual(r.starts, [
    { category: 'push', exerciseId: 'push-up' }, { category: 'pull', exerciseId: 'scapular-pull' },
    { category: 'core', exerciseId: 'plank' }, { category: 'legs', exerciseId: 'bulgarian-split-squat' },
  ])
  assert.deepEqual(r.mastered, ['knee-push-up', 'dead-hang', 'dead-bug', 'split-squat'])
})

test('content.check passes the shipped exercises and reports faults', () => {
  assert.deepEqual(engine.call('content.check', { exercises: nodes, programs: [] }).problems, [])
  const loop = nodes.slice(0, 2).map((n, i) => ({ ...n, requires: [nodes[1 - i].id] }))
  const programs = [{ id: 'p', name: 'P', goal: '', level: 1, daysPerWeek: 3, equipment: [], days: [{ name: 'd', blocks: [{ kind: 'Straight', rounds: 0, durationSec: 0, workSec: 0, restSec: 0, items: [{ exerciseId: 'nope', measure: 'Reps', target: 5, perSide: false, tempo: null, restSec: 0 }] }] }] }]
  const { problems } = engine.call('content.check', { exercises: loop, programs })
  assert.deepEqual(problems.map(p => p.code), ['cycle', 'unknown_exercise', 'bad_rounds'])
  assert.equal(problems.at(-1).path, 'programs[0].days[0].blocks[0].rounds')
  assert.equal(engine.restarts(), 0)
})

test('place never starts anyone on a locked exercise or one they cannot do', () => {
  const gear = [...new Set(nodes.flatMap(n => n.equipment))].filter(e => e !== 'floor' && e !== 'wall')
  const kits = [[], gear, ...gear.map(g => [g]), ['pull-up-bar', 'dip-bars'], ['low-bar', 'bench']]
  for (const equipment of kits) for (const pushUps of [0, 1, 5, 12]) for (const [pullUps, hangSec] of [[0, 0], [0, 30], [1, 0], [5, 0], [8, 0]]) for (const [plankSec, squats] of [[0, 0], [20, 15], [45, 30]]) {
    const r = engine.call('place', { nodes, equipment, pushUps, pullUps, hangSec, plankSec, squats })
    const { states } = engine.call('tree.states', { nodes, logs: [], equipment, overrides: r.mastered.map(exerciseId => ({ exerciseId, state: 'Mastered', atMs: 1, reason: 'Baseline' })) })
    for (const s of r.starts) { const n = stateOf(states, s.exerciseId); assert.ok(n.state === 'Training' && n.available, JSON.stringify({ equipment, pushUps, pullUps, hangSec, plankSec, squats, n })) }
  }
})
