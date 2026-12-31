import test from 'node:test'
import assert from 'node:assert/strict'
import { newEngine, set, history, backup } from './kit.mjs'
import { EngineError } from '../../src/engine/client.ts'

const engine = await newEngine()
const check = file => engine.call('backup.check', { text: typeof file === 'string' ? file : JSON.stringify(file) })
const refused = (file, code, path) => assert.throws(() => check(file), e => e instanceof EngineError && e.problem.code === code && e.problem.path === path, `${code} ${path}`)

test('a backup comes back as it went in, accents and emoji included', () => {
  const file = backup([set({ note: 'Zoë señal 💪 "quoted"\n=1' })], { favourites: [{ id: 'push-up', atMs: 5 }] })
  const r = check(file)
  assert.equal(r.fromVersion, 1)
  assert.deepEqual(r.backup.data, file.data)
  assert.deepEqual(r.counts, { settings: 0, sets: 1, sessions: 0, routines: 0, favourites: 1, overrides: 0, checkins: 0, breaths: 0 })
})

test('the test-only version 0 is moved forward', () => {
  const r = check({ app: 'calisthenics', schemaVersion: 0, exportedAt: 9, data: { sets: [{ id: 'a', ex: 'push-up', reps: 7, date: '2026-03-02', ts: 11 }] } })
  assert.equal(r.fromVersion, 0)
  assert.equal(r.backup.schemaVersion, 1)
  assert.deepEqual(r.backup.data.sets[0], set({ id: 'a', sessionId: 'v0-2026-03-02', atMs: 11, value: 7 }))
})

test('corrupt backups are refused with a code and a path', () => {
  const good = JSON.stringify(backup([set()]))
  refused(good.slice(0, -10), 'not_json', '')
  refused('PK\u0003\u0004', 'not_json', '')
  refused(good.replace('calisthenics', 'other'), 'wrong_app', 'app')
  refused(good.replace('"schemaVersion":1', '"schemaVersion":2'), 'newer_version', 'schemaVersion')
  refused(good.replace('"schemaVersion":1,', ''), 'no_version', 'schemaVersion')
  refused(backup([set({ value: 3601, measure: 'Seconds' })]), 'bad_value', 'data.sets[0].value')
  refused(backup([set(), set()]), 'duplicate_id', 'data.sets[1].id')
  refused(backup([set({ day: '2025-02-29' })]), 'bad_day', 'data.sets[0].day')
  refused(backup([set({ value: 1e308 })]), 'bad_row', 'data.sets[0].value')
  refused('['.repeat(100_000), 'not_json', '')
  assert.equal(engine.restarts(), 0)
})

test('a backup with 20,000 sets is accepted', async () => {
  const file = backup(history(20_000))
  const fresh = await newEngine()
  const text = JSON.stringify(file)
  const from = performance.now()
  const r = fresh.call('backup.check', { text })
  console.log(`backup.check, 20,000 sets (${(text.length / 1e6).toFixed(1)} MB): ${Math.round(performance.now() - from)} ms`)
  assert.equal(r.counts.sets, 20_000)
  assert.deepEqual(r.backup.data, file.data)
  assert.equal(fresh.restarts(), 0)
})
