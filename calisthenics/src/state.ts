import { useEffect, useReducer } from 'preact/hooks'
import type { BackupData, CheckIn, Day, Effect, NodeState, Op, Ops, Override, Program, Session, SessionEvent, SetLog, Settings } from './contract.ts'
import { createEngine, type Engine } from './engine/client.ts'
import { NODES } from './content.ts'
import * as db from './storage/db.ts'
import { go } from './router.ts'

export const defaults: Settings = { id: 'main', theme: 'dark', units: 'kg', sound: true, haptics: true, autoRest: true, restSec: 90, equipment: ['floor', 'wall'], onboardedAt: 0, safetyAcceptedAt: 0, lastBackupAt: 0, programId: '', programAt: 0, chestsOpened: 0, scenesRead: 0, skin: '', frame: '', spark: '' }
interface State extends Omit<BackupData, 'settings'> { settings: Settings; live: db.Live | null; problem: string | null }
export const state: State = { settings: defaults, sets: [], sessions: [], routines: [], favourites: [], overrides: [], checkins: [], live: null, problem: null }

let engine: Engine
export const ask = <O extends Op>(op: O, data: Ops[O][0]): Ops[O][1] => engine.call(op, data)

const listeners = new Set<() => void>()
let version = 0, memo = new Map<string, unknown>()
const changed = () => { version++; memo = new Map(); listeners.forEach(f => f()) }
/** Re-renders the component whenever saved data changes. */
export function useApp(): State { const [, tick] = useReducer((n: number) => n + 1, 0); useEffect(() => { const f = () => tick(0); listeners.add(f); return () => { listeners.delete(f) } }, []); return state }
/** Keeps an engine answer until saved data changes. */
export function cached<T>(key: string, make: () => T): T { if (!memo.has(key)) memo.set(key, make()); return memo.get(key) as T }

export async function boot(): Promise<void> {
  const [e, data, live] = await Promise.all([createEngine(fetch(`${import.meta.env.BASE_URL}engine.wasm`)), db.readAll(), db.all('live')])
  engine = e; Object.assign(state, data, { settings: { ...defaults, ...data.settings[0] }, live: live[0] ?? null }); changed()
}
/** Saves first, then updates the screen, so a failed save never looks saved. */
async function save(work: Promise<unknown>, apply: () => void): Promise<boolean> {
  try { await work; apply(); state.problem = null; changed(); return true } catch (e) { state.problem = `Not saved. ${e instanceof Error ? e.message : 'Your phone may be out of space.'}`; changed(); return false }
}
const upsert = <T>(list: T[], row: T, key: keyof T) => { const i = list.findIndex(x => x[key] === row[key]); return i < 0 ? [...list, row] : list.with(i, row) }

/** Local calendar day, never UTC. */
export const dayOf = (ms = Date.now()) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const setSettings = (p: Partial<Settings>) => { const row = { ...state.settings, ...p }; return save(db.put('settings', row), () => { state.settings = row }) }
const within = (n: number, max: number) => Math.min(max, Math.max(0, Number.isFinite(n) ? n : 0))
/** Values are kept inside the engine's limits, because it refuses a whole history over one impossible row. */
export const logSet = (s: Omit<SetLog, 'id' | 'atMs' | 'day'> & Partial<Pick<SetLog, 'id' | 'atMs' | 'day'>>) => {
  const atMs = s.atMs ?? Date.now()
  const row: SetLog = { id: crypto.randomUUID(), atMs, day: dayOf(atMs), ...s, value: Math.round(within(s.value, s.measure === 'Reps' ? 1000 : 3600)), rpe: within(s.rpe, 10), load: { kind: s.load.kind, amount: within(s.load.amount, 500) }, note: [...s.note].slice(0, 500).join('') }
  return save(db.put('sets', row), () => { state.sets = upsert(state.sets, row, 'id') })
}
export const deleteSet = (id: string) => save(db.remove('sets', id), () => { state.sets = state.sets.filter(s => s.id !== id) })
export const toggleFavourite = (id: string) => state.favourites.some(f => f.id === id)
  ? save(db.remove('favourites', id), () => { state.favourites = state.favourites.filter(f => f.id !== id) })
  : (row => save(db.put('favourites', row), () => { state.favourites = [...state.favourites, row] }))({ id, atMs: Date.now() })
export const setOverrides = (rows: Override[]) => save(db.put('overrides', ...rows), () => { for (const r of rows) state.overrides = upsert(state.overrides, r, 'exerciseId') })
export const removeOverride = (id: string) => save(db.remove('overrides', id), () => { state.overrides = state.overrides.filter(o => o.exerciseId !== id) })
export const saveCheckIn = (row: CheckIn) => save(db.put('checkins', { ill: false, ...row }), () => { state.checkins = upsert(state.checkins, { ill: false, ...row }, 'day') })
export const saveRoutine = (row: Program) => save(db.put('routines', row), () => { state.routines = upsert(state.routines, row, 'id') })
export const deleteRoutine = (id: string) => save(db.remove('routines', id), () => { state.routines = state.routines.filter(r => r.id !== id) })
export const restore = (d: BackupData) => save(db.replaceAll(d), () => { Object.assign(state, d, { settings: { ...defaults, ...d.settings[0] }, live: null }) })
export const eraseAll = () => save(db.wipe(), () => { Object.assign(state, { settings: defaults, sets: [], sessions: [], routines: [], favourites: [], overrides: [], checkins: [], live: null }) })

export const treeStates = (): Map<string, NodeState> => cached('tree', () => new Map(ask('tree.states', { nodes: NODES, logs: state.sets, overrides: state.overrides, equipment: state.settings.equipment }).states.map(s => [s.id, s])))

// ---------- live session ----------
/** A workout already running is ended first, so what was logged in it stays in the history. Screens ask before they do this. */
export async function startSession(day: Day, programId = '', dayIndex = 0): Promise<boolean> {
  if (state.live && !await endSession('Stopped')) return false
  const planned = ask('session.plan', { day }).session
  const { session } = ask('session.step', { session: planned, event: 'Start', nowMs: Date.now() })
  const live: db.Live = { id: 'main', sessionId: crypto.randomUUID(), programId, dayIndex, title: day.name, session }
  const ok = await save(db.put('live', live), () => { state.live = live }); if (ok) go('session'); return ok
}
/** Events run one after another, so a tap and a timer can never overwrite each other. The screen updates at once; the save follows. */
export function sendEvent(event: SessionEvent, now = Date.now()): Effect[] {
  if (!state.live) return []
  const { session, effects } = ask('session.step', { session: state.live.session, event, nowMs: now })
  setLive(session); return effects
}
function setLive(session: Session) {
  const live = { ...state.live!, session }; state.live = live; changed()
  db.put('live', live).catch(() => { state.problem = 'This workout is not being saved. Your phone may be out of space.'; changed() })
}
/** When something last happened in a workout. Its length ends here, so a phone left lying about does not make it longer. */
export const lastActive = (l: db.Live, sets: SetLog[]) => Math.max(l.session.startedAtMs, l.session.stepStartedAtMs, ...sets.filter(s => s.sessionId === l.sessionId).map(s => s.atMs))
export async function endSession(status: 'Done' | 'Stopped', note = ''): Promise<boolean> {
  const l = state.live; if (!l) return false
  const logged = state.sets.some(s => s.sessionId === l.sessionId)
  const row = { id: l.sessionId, programId: l.programId, dayIndex: l.dayIndex, day: dayOf(l.session.startedAtMs), startedAtMs: l.session.startedAtMs, endedAtMs: lastActive(l, state.sets), status, note }
  return save((async () => { if (logged) await db.put('sessions', row); await db.remove('live', 'main') })(), () => { if (logged) state.sessions = upsert(state.sessions, row, 'id'); state.live = null })
}
