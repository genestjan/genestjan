import test from 'node:test'
import assert from 'node:assert/strict'
import { newEngine, nodes, set, three, backup } from './kit.mjs'
import { EngineError } from '../../src/engine/client.ts'

const engine = await newEngine()
// seeded, so a failure repeats
let seed = 0x2026
const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 2 ** 32 * n) }
const pick = list => list[random(list.length)]
const odd = () => pick([0, -1, 1, 3601, 2 ** 31, 2 ** 53, 2 ** 53 - 1, 2 ** 63, 18446744073709551615, 1e308, -1e308, 2.5, '', 'x', '2026-02-29', '9999-12-31', '0000-00-00', '=1', '💪', null, true, [], {}, 'push-up', 'pull-up'])

/** Every place in the value that can be changed. */
function places(value, out = []) {
  if (value && typeof value === 'object') for (const key of Object.keys(value)) { out.push([value, key]); places(value[key], out) }
  return out
}
function mutate(data) {
  const copy = structuredClone(data)
  for (let i = 1 + random(3); i > 0; i--) {
    const all = places(copy)
    if (!all.length) break
    const [at, key] = pick(all)
    const how = random(7)
    if (how === 0) delete at[key]
    else if (how === 1 && Array.isArray(at)) at.push(structuredClone(at[key]))
    else if (how === 2 && typeof at[key] === 'number') at[key] = pick([0, 1, 9007199254740991, 2 ** 63, at[key] * 1000, -at[key]])
    else if (how === 3 && Array.isArray(at[key])) at[key] = []
    else at[key] = odd()
  }
  return copy
}

const few = nodes.slice(0, 16)
const item = { exerciseId: 'push-up', measure: 'Reps', target: 5, perSide: true, tempo: { down: 3, pause: 1, up: 1, top: 0, upFirst: true }, restSec: 30 }
const dayPlan = { name: 'd', blocks: ['Straight', 'Emom', 'Amrap', 'Tabata'].map(kind => ({ kind, rounds: 2, durationSec: 120, workSec: 20, restSec: 10, items: [item] })) }
const logs = [...three(), set({ id: 'h', exerciseId: 'dead-hang', measure: 'Seconds', value: 30 })]
const overrides = [{ exerciseId: 'pull-up', state: 'Mastered', atMs: 1, reason: 'Baseline' }]
const programs = [{ id: 'p', name: 'P', goal: '', level: 1, daysPerWeek: 3, equipment: [], days: [dayPlan] }]
const file = backup([set()], { routines: programs, checkins: [{ day: '2026-03-02', sleep: 3, soreness: 2, energy: 4 }], overrides })
const { session } = engine.call('session.plan', { day: dayPlan })
const running = engine.call('session.step', { session, event: 'Start', nowMs: 1000 }).session
const valid = {
  'session.plan': [{ day: dayPlan }],
  'session.step': [{ session, event: 'Start', nowMs: 1000 }, { session: running, event: 'Tick', nowMs: 90_000 }, { session: running, event: { AddRest: { sec: 15 } }, nowMs: 2000 }, { session: running, event: { Swap: { exerciseId: 'dip', measure: 'Seconds', target: 20, perSide: false, tempo: null } }, nowMs: 2000 }],
  'tree.states': [{ nodes: few, logs, overrides, equipment: ['bench'] }],
  'place': [{ nodes: few, equipment: [], pushUps: 3, pullUps: 0, hangSec: 10, plankSec: 30, squats: 20 }],
  'progress.summary': [{ nodes: few, logs, today: '2026-03-04' }],
  'progress.suggest': [{ nodes: few, logs, overrides, equipment: [], exerciseId: 'push-up', checkIn: { day: '2026-03-04', sleep: 3, soreness: 3, energy: 3 }, today: '2026-03-04' }],
  'content.check': [{ exercises: few, programs }],
  'backup.check': [{ text: JSON.stringify(file) }],
  'export.csv': [{ nodes: few, logs }],
}

function survives(op, data, label) {
  try { engine.call(op, data) } catch (e) { assert.ok(e instanceof EngineError, `${label}: ${e}`) }
  assert.equal(engine.restarts(), 0, `${label}: ${JSON.stringify(data).slice(0, 2000)}`)
}

test('every valid request is accepted', () => {
  for (const [op, list] of Object.entries(valid)) for (const data of list) engine.call(op, data)
})

for (const [op, list] of Object.entries(valid)) {
  test(`${op} never crashes on mutated requests`, () => {
    for (let i = 0; i < 1000; i++) survives(op, mutate(pick(list)), `${op} #${i}`)
  })
}

test('mutated backup files and raw damage', () => {
  for (let i = 0; i < 400; i++) survives('backup.check', { text: JSON.stringify(mutate(file)) }, `file #${i}`)
  const text = JSON.stringify(file)
  for (let i = 0; i < 400; i++) {
    const at = random(text.length)
    survives('backup.check', { text: text.slice(0, at) + pick(['', '"', '{', ']', ',', '\\u0000', 'é', '1e999']) + text.slice(at + random(4)) }, `damage #${i}`)
  }
})

test('sessions that once crashed are refused as data', () => {
  const huge = structuredClone(session)
  huge.steps.find(s => s.tempo).tempo.down = 2 ** 63
  const empty = { ...running, steps: [], index: 0 }
  for (const [data, code] of [[{ session: huge, event: { Swap: { exerciseId: 'dip', measure: 'Reps', target: 3, perSide: false, tempo: null } }, nowMs: 1 }, 'bad_tempo'], [{ session: empty, event: 'Done', nowMs: 1 }, 'bad_index'], [{ session: { ...empty, status: 'Paused' }, event: 'Resume', nowMs: 1 }, 'bad_index']]) {
    assert.throws(() => engine.call('session.step', data), e => e.problem?.code === code)
  }
  assert.equal(engine.restarts(), 0)
})
