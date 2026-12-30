import test from 'node:test'
import assert from 'node:assert/strict'
import { newEngine, nodes, set, three } from './kit.mjs'

const engine = await newEngine()

test('progress.summary adds up a day', () => {
  const logs = [...three(), set({ id: 'p', exerciseId: 'plank', measure: 'Seconds', value: 45, load: { kind: 'Weight', amount: 2.5 } })]
  const s = engine.call('progress.summary', { nodes, logs, today: '2026-03-02' })
  assert.deepEqual(s.days, [{ day: '2026-03-02', reps: 36, seconds: 45, sets: 4, sessions: 1 }])
  assert.deepEqual(s.weeks, [{ monday: '2026-03-02', reps: 36, seconds: 45, sets: 4, days: 1 }])
  assert.deepEqual(s.bests.find(b => b.exerciseId === 'plank'), { exerciseId: 'plank', measure: 'Seconds', value: 45, day: '2026-03-02', weight: 2.5 })
  assert.deepEqual([s.streak, s.bestStreak, s.streakAlive, s.sessions, s.xp, s.level, s.levelXp, s.nextLevelXp], [1, 1, true, 1, 160, 2, 100, 400])
  assert.deepEqual(s.today, { mobilitySets: 0, goal: 1 })
  assert.deepEqual(s.week, { trainingDays: 1, goal: 3 })
  assert.deepEqual(s.trophies[0], { id: 'first-session', earned: true, day: '2026-03-02' })
  assert.deepEqual(s.trophies.find(t => t.id === 'levitator'), { id: 'levitator', earned: false, day: null })
})

test('progress.suggest follows the table', () => {
  const early = [{ exerciseId: 'push-up', state: 'Training', atMs: 1, reason: 'User' }]
  const ask = (logs, checkIn = null, overrides = early) => engine.call('progress.suggest', { nodes, logs, overrides, equipment: [], exerciseId: 'push-up', checkIn, today: '2026-03-04' })
  assert.deepEqual(ask([], null, []), { action: 'EasierFirst', reason: 'Locked', exerciseId: 'wall-push-up', sets: 3, target: 9, measure: 'Reps', tempo: null, lastValues: [] })
  assert.deepEqual(ask([]), { action: 'Start', reason: 'NoHistory', exerciseId: 'push-up', sets: 3, target: 8, measure: 'Reps', tempo: null, lastValues: [] })
  assert.deepEqual(ask(three({ value: 9 })), { action: 'AddReps', reason: 'AllSetsMet', exerciseId: 'push-up', sets: 3, target: 10, measure: 'Reps', tempo: null, lastValues: [9, 9, 9] })
  assert.equal(ask([], { day: '2026-03-04', sleep: 3, soreness: 5, energy: 3 }).action, 'EaseOff')
  assert.equal(ask(three()).exerciseId, 'diamond-push-up')
})

test('a tempo that starts with the way up survives planning, stepping, swapping and a backup', () => {
  const tempo = { down: 3, pause: 1, up: 2, top: 0, upFirst: true }
  const item = { exerciseId: 'pull-up', measure: 'Reps', target: 5, perSide: false, tempo, restSec: 0 }
  const day = { name: 'Pull', blocks: [{ kind: 'Straight', rounds: 2, durationSec: 0, workSec: 0, restSec: 0, items: [item] }] }
  let { session } = engine.call('session.plan', { day })
  assert.deepEqual(session.steps[0].tempo, tempo)
  assert.equal(session.steps[0].repMs, 6000)
  assert.deepEqual(session.steps[0].cues, [{ atMs: 0, sound: 'Up' }, { atMs: 2000, sound: 'Down' }, { atMs: 5000, sound: 'Pause' }])
  for (const event of ['Start', { Swap: { exerciseId: 'chin-up', measure: 'Reps', target: 4, perSide: false, tempo } }]) session = engine.call('session.step', { session, event, nowMs: 1000 }).session
  assert.deepEqual(session.steps[0].tempo, tempo)
  assert.equal(session.steps[0].cues[0].sound, 'Up')

  // a session saved before the field existed
  for (const step of session.steps) delete step.tempo.upFirst
  const old = engine.call('session.step', { session, event: 'Done', nowMs: 2000 }).session
  assert.equal(old.steps[0].tempo.upFirst, false)

  const routine = { id: 'r', name: 'R', goal: '', level: 1, daysPerWeek: 1, equipment: [], days: [day] }
  const file = { app: 'calisthenics', schemaVersion: 1, exportedAt: 1, data: { settings: [], sets: [set({ tempo })], sessions: [], routines: [routine], favourites: [], overrides: [], checkins: [] } }
  const { backup } = engine.call('backup.check', { text: JSON.stringify(file) })
  assert.deepEqual(backup.data.sets[0].tempo, tempo)
  assert.deepEqual(backup.data.routines[0].days[0].blocks[0].items[0].tempo, tempo)

  const next = engine.call('progress.suggest', { nodes, logs: three({ exerciseId: 'diamond-push-up', tempo }), overrides: nodes.filter(n => n.requires.includes('diamond-push-up')).map(n => ({ exerciseId: n.id, state: 'Mastered', atMs: 1, reason: 'User' })), equipment: [], exerciseId: 'diamond-push-up', checkIn: null, today: '2026-03-04' })
  assert.deepEqual([next.action, next.tempo], ['AddTempo', { down: 3, pause: 1, up: 1, top: 0, upFirst: true }])
})

const dayAfter = n => new Date(Date.UTC(2026, 0, 5) + n * 86_400_000).toISOString().slice(0, 10)

test('following the advice for 14 weeks gives one deload, six normal weeks, then the next one', () => {
  const overrides = [{ exerciseId: 'push-up', state: 'Training', atMs: 1, reason: 'Baseline' }]
  const ask = (logs, exerciseId, today) => engine.call('progress.suggest', { nodes, logs, overrides, equipment: [], exerciseId, checkIn: null, today })
  const logs = [], deloads = []
  let current = 'push-up'
  for (let week = 1; week <= 14; week++) for (const offset of [0, 2, 4]) {
    const today = dayAfter((week - 1) * 7 + offset)
    let s = ask(logs, current, today)
    if (s.exerciseId !== current) { current = s.exerciseId; s = ask(logs, current, today) }
    if (s.action === 'Deload') deloads.push(`${week}.${offset} ${s.reason} ${s.sets}`)
    for (let i = 0; i < s.sets; i++) logs.push(set({ id: `${today}-${i}`, sessionId: today, exerciseId: current, day: today, atMs: Date.parse(`${today}T10:00:00Z`) + i, value: s.target, measure: s.measure }))
  }
  assert.deepEqual(deloads, [7, 14].flatMap(w => [0, 2, 4].map(d => `${w}.${d} SixWeeks 2`)))
})

test('the easier step is never one already mastered, whatever is mastered below a locked exercise', () => {
  const equipment = [...new Set(nodes.flatMap(n => n.equipment))]
  let asked = 0
  for (const x of nodes) for (let mask = 0; mask < 2 ** x.requires.length; mask++) for (const gear of [equipment, []]) {
    const overrides = x.requires.filter((_, i) => mask & (1 << i)).map(exerciseId => ({ exerciseId, state: 'Mastered', atMs: 1, reason: 'User' }))
    const s = engine.call('progress.suggest', { nodes, logs: [], overrides, equipment: gear, exerciseId: x.id, checkIn: null, today: '2026-03-02' })
    if (s.action !== 'EasierFirst') continue
    asked++
    const step = engine.call('tree.states', { nodes, logs: [], overrides, equipment: gear }).states.find(q => q.id === s.exerciseId)
    assert.deepEqual([step.state, step.available], ['Training', true], `${x.id} with ${overrides.map(o => o.exerciseId)} names ${s.exerciseId}`)
  }
  assert.ok(asked > 50)
})
