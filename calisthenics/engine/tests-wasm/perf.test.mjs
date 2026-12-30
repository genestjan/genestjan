import test from 'node:test'
import assert from 'node:assert/strict'
import { newEngine, nodes, history } from './kit.mjs'

const logs = history(20_000)
const equipment = ['pull-up-bar', 'bench', 'low-bar', 'dip-bars', 'rings', 'parallettes']

async function timed(op, data) {
  const engine = await newEngine() // the first call also pays for growing the reply buffer
  const from = process.cpuUsage() // processor time, so other work on the machine does not count
  const reply = engine.call(op, data)
  const used = process.cpuUsage(from), ms = (used.user + used.system) / 1000
  console.log(`${op}, ${nodes.length} exercises and ${logs.length} sets: ${Math.round(ms)} ms`)
  assert.ok(ms < 1000, `${op} took ${ms} ms`)
  assert.equal(engine.restarts(), 0)
  return reply
}

test('60 exercises', () => assert.equal(nodes.length, 60))
test('tree.states is under a second', async () => assert.equal((await timed('tree.states', { nodes, logs, overrides: [], equipment })).states.length, 60))
test('progress.summary is under a second', async () => assert.equal((await timed('progress.summary', { nodes, logs, today: '2026-02-04' })).days.length, 400))
test('progress.suggest is under a second', async () => { await timed('progress.suggest', { nodes, logs, overrides: [], equipment, exerciseId: 'push-up', checkIn: null, today: '2026-02-04' }) })
test('export.csv is under a second', async () => assert.equal((await timed('export.csv', { nodes, logs })).csv.split('\r\n').length, 20_002))
