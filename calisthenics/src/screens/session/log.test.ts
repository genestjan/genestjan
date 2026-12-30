import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SetLog, Session, Step } from '../../contract.ts'
import { doneValue, endedAt, phases, setId, shownWeight, startTarget, storedWeight, totals } from './log.ts'

const step = (more: Partial<Step>): Step => ({ kind: 'Work', block: 'Straight', blockIndex: 0, itemIndex: 0, round: 0, rounds: 1, exerciseId: 'x', measure: 'Seconds', target: 30, side: 'Both', tempo: null, uid: 0, durationMs: 30_000, repMs: 0, cues: [], items: [], ...more })
const session = (steps: Step[]): Session => ({ steps, index: 0, status: 'Running', startedAtMs: 0, stepStartedAtMs: 0, endsAtMs: 100_000, leftMs: 0, done: false, roundsDone: 0 })

test('each passed step keeps its own end time', () => {
  const s = session([step({}), step({ durationMs: 90_000 }), step({})])
  assert.equal(endedAt(s, 0), 100_000); assert.equal(endedAt(s, 2), 220_000)
})
test('a hold ended early logs the seconds held, an EMOM logs the chosen number', () => {
  const s = session([step({})])
  assert.equal(doneValue(s, s.steps[0]!, 82_000, null), 12)
  assert.equal(doneValue(s, s.steps[0]!, null, null), 30)
  assert.equal(doneValue(s, s.steps[0]!, 70_000, null), 1)
  assert.equal(doneValue({ ...s, status: 'Paused', endsAtMs: 0, leftMs: 10_000 }, s.steps[0]!, 3_600_000, null), 20)
  assert.equal(doneValue(s, step({ block: 'Amrap', measure: 'Reps', target: 8, durationMs: 600_000 }), 82_000, null), 8)
  assert.equal(doneValue(s, step({ block: 'Emom', target: 20, durationMs: 60_000 }), 82_000, null), 20)
  assert.equal(doneValue(s, step({ block: 'Tabata', measure: 'Reps', durationMs: 20_000, target: 8 }), null, 6), 6)
})
test('pounds are stored exactly and shown to the nearest half', () => {
  assert.equal(storedWeight(25, 'lb'), 25 * 0.45359237)
  assert.equal(shownWeight(storedWeight(25, 'lb'), 'lb'), 25)
  assert.equal(shownWeight(10, 'lb'), 22); assert.equal(shownWeight(storedWeight(22.5, 'kg'), 'kg'), 22.5)
  assert.equal(startTarget(12), 8); assert.equal(startTarget(30), 18); assert.equal(startTarget(1), 1)
})
test('the phase order comes from the cues, so a rep may start by going up', () => {
  const up = [{ atMs: 0, sound: 'Up' as const }, { atMs: 1000, sound: 'Top' as const }, { atMs: 2000, sound: 'Down' as const }]
  const got = phases(up, 5000, 8500)
  assert.deepEqual(got.list.map(p => `${p.word} ${p.sec}`), ['Up 1', 'Top 1', 'Down 3'])
  assert.equal(got.now?.word, 'Down'); assert.equal(got.now?.count, 2)
})

const logged = (id: string, more: Partial<SetLog> = {}): SetLog => ({ id, sessionId: 's', exerciseId: 'x', day: '2026-12-30', atMs: 0, measure: 'Reps', value: 8, side: 'Both', tempo: null, load: { kind: 'None', amount: 0 }, rpe: 0, form: 'Clean', note: '', ...more })
test('a set id names the exercise, and an older id is still used for its own exercise', () => {
  assert.equal(setId([], 's', { uid: 3, exerciseId: 'x' }), 's:3:x')
  assert.equal(setId([logged('s:3')], 's', { uid: 3, exerciseId: 'x' }), 's:3')
  assert.equal(setId([logged('s:3')], 's', { uid: 3, exerciseId: 'y' }), 's:3:y')
})
test('a Both set of a one-sided exercise counts for each side', () => {
  const t = totals([logged('a'), logged('b', { side: 'Left' }), logged('c', { exerciseId: 'y' })], id => id === 'x')
  assert.equal(t.sets, 3); assert.equal(t.reps, 32)
})
