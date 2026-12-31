import { readFile } from 'node:fs/promises'
import { createEngine } from '../../src/engine/client.ts'

export const bytes = await readFile(new URL('../../public/engine.wasm', import.meta.url))
export const nodes = JSON.parse(await readFile(new URL('../../content/progressions.json', import.meta.url), 'utf8')).exercises
export const newEngine = () => createEngine(bytes)
export const set = (o = {}) => ({ id: 's1', sessionId: 'a', exerciseId: 'push-up', day: '2026-03-02', atMs: 1_772_438_400_000, measure: 'Reps', value: 12, side: 'Both', tempo: null, load: { kind: 'None', amount: 0 }, rpe: 0, form: 'Clean', note: '', ...o })
export const three = (o = {}) => [0, 1, 2].map(i => set({ ...o, id: `${o.sessionId ?? 'a'}-${o.exerciseId ?? 'push-up'}-${i}` }))
const day = i => new Date(Date.UTC(2025, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)
/** A long, varied history over all the shipped exercises. */
export const history = count => Array.from({ length: count }, (_, i) => {
  const n = nodes[i % nodes.length]
  return set({ id: `id-${i}`, sessionId: `session-${Math.floor(i / 25)}`, exerciseId: n.id, day: day(Math.floor(i / 50)), atMs: 1_735_689_600_000 + i * 60_000, measure: n.measure, value: 1 + (i % 30), side: n.perSide ? (i % 2 ? 'Left' : 'Right') : 'Both', rpe: i % 10, note: i % 100 ? '' : 'Zoë 💪' })
})
export const backup = (sets, extra = {}) => ({
  app: 'calisthenics', schemaVersion: 1, exportedAt: 1_800_000_000_000,
  data: { settings: [], sets, sessions: [], routines: [], favourites: [], overrides: [], checkins: [], breaths: [], ...extra },
})
export const stateOf = (states, id) => states.find(s => s.id === id)
