import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createEngine, EngineError } from '../../src/engine/client.ts'

const bytes = await readFile(new URL('../../public/engine.wasm', import.meta.url))
const engine = await createEngine(bytes)
const item = (o = {}) => ({ exerciseId: 'push-up', measure: 'Reps', target: 10, perSide: false, tempo: null, restSec: 60, ...o })
const block = (o = {}) => ({ kind: 'Straight', rounds: 3, durationSec: 0, workSec: 0, restSec: 0, items: [item()], ...o })

test('needs nothing from the page', () => assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(bytes)), []))

test('plans and runs a session through the built file', () => {
  let { session, workSets } = engine.call('session.plan', { day: { name: 'Push', blocks: [block()] } })
  assert.equal(workSets, 3)
  const send = (event, nowMs) => { const r = engine.call('session.step', { session, event, nowMs }); session = r.session; return r.effects }
  assert.deepEqual(send('Start', 1_800_000_000_000), ['StepChanged'])
  assert.deepEqual(send('Done', 1_800_000_030_000), [{ WorkEnded: { index: 0 } }, 'StepChanged'])
  assert.equal(session.endsAtMs, 1_800_000_090_000)
  send({ AddRest: { sec: -15 } }, 1_800_000_040_000)
  assert.equal(session.endsAtMs, 1_800_000_075_000)
  send('Tick', 1_800_000_075_000)
  assert.equal(session.steps[session.index].kind, 'Work')
})

test('names with accents and emoji survive', () => {
  const { session } = engine.call('session.plan', { day: { name: 'Zoë 💪', blocks: [block({ items: [item({ exerciseId: 'señal-💪' })] })] } })
  assert.equal(session.steps[0].exerciseId, 'señal-💪')
})

test('refuses bad input as data and keeps working', () => {
  assert.throws(() => engine.call('session.plan', { day: { name: 'x', blocks: [block({ rounds: 0 })] } }), e => e instanceof EngineError && e.problem.path === 'day.blocks[0].rounds')
  assert.throws(() => engine.call('session.plan', { day: 5 }), e => e.problem.code === 'bad_json')
  for (const junk of ['', '[]', 'null', '{"v":1}', '\u0000']) assert.equal(JSON.parse(engine.raw(new TextEncoder().encode(junk))).ok, false)
  assert.equal(engine.restarts(), 0)
})

test('a large session grows the reply buffer and does not leak', () => {
  const day = { name: 'big', blocks: Array.from({ length: 20 }, () => block({ rounds: 50, items: Array.from({ length: 5 }, () => item()) })) }
  for (let i = 0; i < 3; i++) assert.equal(engine.call('session.plan', { day }).workSets, 5000)
})
