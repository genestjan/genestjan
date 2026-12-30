import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Program, SessionLog, SetLog, Suggestion } from '../../contract.ts'
import { addDays, mondayOf } from './dates.ts'
import { adjustDay, advice, nextDay, openSteps, suggestProgram } from './plan.ts'

const programs = JSON.parse(readFileSync(new URL('../../../content/programs.json', import.meta.url), 'utf8')) as Program[]

test('days move across months, years and clock changes', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2026-03-08', 1), '2026-03-09')
  assert.equal(mondayOf('2027-01-03'), '2026-12-28')
})

test('the next day follows the last finished workout and ignores empty rows', () => {
  const row = (id: string, dayIndex: number, startedAtMs: number, status: SessionLog['status'] = 'Done') => ({ id, programId: 'push-pull-legs', dayIndex, startedAtMs, status }) as SessionLog
  const sets = [{ sessionId: 'a' }, { sessionId: 'b' }] as SetLog[]
  assert.equal(nextDay(programs, [row('b', 2, 2), row('a', 0, 1)], sets)!.dayIndex, 0)
  assert.equal(nextDay(programs, [row('b', 1, 2, 'Stopped'), row('a', 0, 1)], sets)!.dayIndex, 1)
  assert.equal(nextDay(programs, [row('empty', 2, 9), row('a', 0, 1)], sets)!.dayIndex, 1)
  assert.equal(nextDay(programs, [], sets), null)
})

test('the suggested program needs nothing the person lacks', () => {
  const pick = (gear: string[], done: string[] = []) => suggestProgram(programs, gear, new Set(done))!.program.id
  assert.equal(pick([]), 'minimalist-20')
  assert.equal(pick(['low-bar']), 'beginner-full-body')
  assert.equal(pick(['pull-up-bar', 'dip-bars'], ['push-up', 'pull-up']), 'push-pull-legs')
  assert.equal(pick(['low-bar'], ['push-up', 'pull-up']), 'minimalist-20')
})

test('only Straight blocks are adjusted, and another exercise is only mentioned', () => {
  const item = { exerciseId: 'push-up', measure: 'Reps' as const, target: 10, perSide: false, tempo: null, restSec: 60 }
  const block = { kind: 'Straight' as const, rounds: 3, durationSec: 0, workSec: 0, restSec: 0, items: [item] }
  const day = { name: 'A', blocks: [block, { ...block, kind: 'Circuit' as const }] }
  const answer = (more: Partial<Suggestion>): Suggestion => ({ action: 'EaseOff', reason: 'CheckIn', exerciseId: 'push-up', sets: 2, target: 8, measure: 'Reps', tempo: null, lastValues: [], ...more })
  const eased = adjustDay(day, () => answer({}), id => id)
  assert.deepEqual([eased.day.blocks[0]!.rounds, eased.day.blocks[0]!.items[0]!.target, eased.day.blocks[1]], [2, 8, day.blocks[1]])
  assert.deepEqual(eased.changes, ['push-up: 3 to 2 sets, 10 reps to 8 reps.'])
  const next = adjustDay(day, () => answer({ action: 'NextExercise', exerciseId: 'diamond-push-up' }), id => id)
  assert.deepEqual([next.day, next.notes.length], [day, 1])
})

test('slow reps never go on a hold, and a pull-up still starts by going up', () => {
  const tempo = { down: 3, pause: 1, up: 1, top: 0 }
  const item = (exerciseId: string, measure: 'Reps' | 'Seconds') => ({ exerciseId, measure, target: 8, perSide: false, tempo: null, restSec: 60 })
  const day = { name: 'A', blocks: [{ kind: 'Straight' as const, rounds: 3, durationSec: 0, workSec: 0, restSec: 0, items: [item('pull-up', 'Reps'), item('hang', 'Seconds')] }] }
  const fit = adjustDay(day, i => ({ action: 'AddTempo', reason: 'MasteredTop', exerciseId: i.exerciseId, sets: 3, target: 8, measure: i.measure, tempo, lastValues: [] }), id => id, id => id === 'pull-up')
  assert.deepEqual(fit.day.blocks[0]!.items.map(i => i.tempo), [{ ...tempo, upFirst: true }, null])
  assert.equal(fit.changes.length, 1)
  assert.equal(advice({ action: 'AddTempo', reason: 'MasteredTop', exerciseId: 'hang', sets: 3, target: 30, measure: 'Seconds', tempo: null, lastValues: [] }, 'Hang'), 'You have mastered this, so keep it up with 3 holds of 30 s.')
})

test('a locked exercise is swapped for the open step in every kind of block', () => {
  const item = (exerciseId: string, target = 10) => ({ exerciseId, measure: 'Reps' as const, target, perSide: false, tempo: null, restSec: 60 })
  const block = (kind: 'Straight' | 'Emom', target: number) => ({ kind, rounds: 3, durationSec: 0, workSec: 0, restSec: 0, items: [item('knee', target), item('squat')] })
  const open = (b: ReturnType<typeof block>) => openSteps({ name: 'A', blocks: [b] }, locked, id => id, () => ({ perSide: true, tempo }))
  const locked = (i: { exerciseId: string }): Suggestion | null => i.exerciseId === 'knee' ? { action: 'EasierFirst', reason: 'Locked', exerciseId: 'wall', sets: 3, target: 8, measure: 'Reps', tempo: null, lastValues: [] } : null
  const tempo = { down: 2, pause: 0, up: 1, top: 0 }
  const straight = open(block('Straight', 10)), emom = open(block('Emom', 5))
  const day = { blocks: [...straight.day.blocks, ...emom.day.blocks] }, changes = straight.changes
  assert.deepEqual(day.blocks.map(b => b.items.map(i => [i.exerciseId, i.target])), [[['wall', 8], ['squat', 10]], [['wall', 5], ['squat', 10]]])
  assert.deepEqual([day.blocks[0]!.items[0]!.perSide, day.blocks[0]!.items[0]!.tempo, day.blocks[0]!.items[0]!.restSec], [true, tempo, 60])
  assert.deepEqual(changes, ['wall in place of knee, which you have not unlocked yet.'])
})

test('a swap never repeats a movement, and a block left empty goes', () => {
  const item = (exerciseId: string) => ({ exerciseId, measure: 'Reps' as const, target: 10, perSide: false, tempo: null, restSec: 60 })
  const block = (...ids: string[]) => ({ kind: 'Straight' as const, rounds: 3, durationSec: 0, workSec: 0, restSec: 0, items: ids.map(item) })
  const step: Record<string, string> = { knee: 'wall', incline: 'wall', dip: 'wall' }
  const suggest = (i: { exerciseId: string }): Suggestion | null => step[i.exerciseId] ? { action: 'EasierFirst', reason: 'Locked', exerciseId: step[i.exerciseId]!, sets: 3, target: 8, measure: 'Reps', tempo: null, lastValues: [] } : null
  const about = () => ({ perSide: false, tempo: null }), lacks = (id: string) => (id === 'dip' || id === 'row' ? ['dip-bars'] : [])
  const ids = (r: ReturnType<typeof openSteps>) => r.day.blocks.map(b => b.items.map(i => i.exerciseId))
  // the written one later in the day wins over an earlier swap
  const twice = openSteps({ name: 'A', blocks: [block('knee'), block('wall', 'incline')] }, suggest, id => id, about)
  assert.deepEqual(ids(twice), [['wall']])
  assert.deepEqual(twice.changes, ['knee is left out, as wall is already in this workout.', 'incline is left out, as wall is already in this workout.'])
  assert.equal(twice.blocked, null)
  // no equipment: swapped or left out, whether or not locked ones are swapped, and too little left blocks the day
  for (const swapLocked of [true, false]) {
    const none = openSteps({ name: 'B', blocks: [block('dip', 'row')] }, suggest, id => id, about, lacks, swapLocked)
    assert.deepEqual(ids(none), [['wall']])
    assert.deepEqual(none.gear, ['wall in place of dip, as you do not have: dip bars.', 'row is left out, as you do not have: dip bars.'])
    assert.deepEqual(none.blocked, ['dip-bars'])
    assert.equal(openSteps({ name: 'C', blocks: [block('squat', 'dip')] }, suggest, id => id, about, lacks, swapLocked).blocked, null)
  }
})
