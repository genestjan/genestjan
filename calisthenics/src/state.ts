import { useEffect, useReducer } from 'preact/hooks'
import type { BackupData, Breath, CheckIn, Day, Effect, NodeState, Op, Ops, Override, Program, SessionEvent, SetLog, Settings, Story } from './contract.ts'
import { createEngine, type Engine } from './engine/client.ts'
import { NODES } from './content.ts'
import * as db from './storage/db.ts'
import { go } from './router.ts'
import { forgetAll } from './screens/builder/keep.ts'
import { cleanLook } from './look.ts'

export const defaults: Settings = { id: 'main', theme: 'dark', units: 'kg', sound: true, haptics: true, autoRest: true, restSec: 90, onboardedAt: 0, safetyAcceptedAt: 0, lastBackupAt: 0, programId: '', programAt: 0, chestsOpened: 0, scenesRead: 0, skin: '', frame: '', spark: '', music: 60, effects: 80, look: null, relic: '', freed: [] }
interface State extends Omit<BackupData, 'settings'> { settings: Settings; live: db.Live | null; problem: string | null; loads: number }
export const state: State = { settings: defaults, sets: [], sessions: [], routines: [], favourites: [], overrides: [], checkins: [], breaths: [], live: null, problem: null, loads: 0 }

let engine: Engine
export const ask = <O extends Op>(op: O, data: Ops[O][0]): Ops[O][1] => engine.call(op, data)

const listeners = new Set<() => void>()
let version = 0, memo = new Map<string, unknown>()
const changed = () => { version++; memo = new Map(); listeners.forEach(f => f()) }
/** Re-renders the component whenever saved data changes. */
export function useApp(): State { const [, tick] = useReducer((n: number) => n + 1, 0); useEffect(() => { const f = () => tick(0); listeners.add(f); return () => { listeners.delete(f) } }, []); return state }
/** Keeps an engine answer until saved data changes. */
export function cached<T>(key: string, make: () => T): T { if (!memo.has(key)) memo.set(key, make()); return memo.get(key) as T }

// ---------- other tabs ----------
/** Every tab signs what it writes to the workout in progress, so a tab that has fallen behind can tell. */
const TAB = crypto.randomUUID()
/** The signature on the workout as this tab last read it, and whether it has seen stored settings. */
let base: Pick<db.Live, 'by' | 'rev'> = {}, hadSettings = false
const others = typeof BroadcastChannel === 'function' ? new BroadcastChannel('calisthenics') : null
const tell = (what: 'changed' | 'replaced') => others?.postMessage(what)
/** Everything was erased or restored elsewhere: nothing this tab holds may be written back. */
const startOver = () => { forgetAll(); location.reload() }
if (others) others.onmessage = e => { if (e.data === 'replaced') startOver(); else void load() }

const tidy = (s?: Settings): Settings => ({ ...defaults, ...s, look: cleanLook(s?.look) })
async function load(): Promise<void> {
  const before = version
  const [data, live] = await Promise.all([db.readAll(), db.all('live')])
  // this tab changed something while reading: what was read may be older than what is on screen
  if (version !== before) return load()
  const row = live[0] ?? null
  hadSettings = !!data.settings[0]; base = { by: row?.by, rev: row?.rev }
  Object.assign(state, data, { settings: tidy(data.settings[0]), live: row, loads: state.loads + 1 }); changed()
}
export async function boot(): Promise<void> {
  const [e] = await Promise.all([createEngine(fetch(`${import.meta.env.BASE_URL}engine.wasm`)), load()])
  engine = e; changed()
}
/** Saves first, then updates the screen, so a failed save never looks saved. Work that answers false wrote nothing. */
async function save(work: Promise<unknown>, apply: () => void): Promise<boolean> {
  try { if (await work === false) return false; apply(); state.problem = null; changed(); return true } catch (e) { state.problem = `Not saved. ${e instanceof Error ? e.message : 'Your phone may be out of space.'}`; changed(); return false }
}
const upsert = <T>(list: T[], row: T, key: keyof T) => { const i = list.findIndex(x => x[key] === row[key]); return i < 0 ? [...list, row] : list.with(i, row) }

/** Local calendar day, never UTC. */
export const dayOf = (ms = Date.now()) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
/** The screen changes at once, so two quick changes both count; the save merges over what is stored. */
export function setSettings(p: Partial<Settings>): Promise<boolean> {
  const before = state.settings, had = hadSettings
  state.settings = { ...before, ...p }; changed()
  const work = db.mergeSettings(had, defaults, p).then(ok => { if (ok) { hadSettings = true; tell('changed') } else startOver(); return ok }, (e: unknown) => {
    // put back what did not save, so it never looks saved
    state.settings = { ...state.settings, ...Object.fromEntries(Object.keys(p).map(k => [k, before[k as keyof Settings]])) }
    throw e
  })
  return save(work, () => {})
}
const within = (n: number, max: number) => Math.min(max, Math.max(0, Number.isFinite(n) ? n : 0))
/** Values are kept inside the engine's limits, because it refuses a whole history over one impossible row. */
export type NewSet = Omit<SetLog, 'id' | 'atMs' | 'day'> & Partial<Pick<SetLog, 'id' | 'atMs' | 'day'>>
const whole = (s: NewSet): SetLog => {
  const atMs = s.atMs ?? Date.now()
  return { id: crypto.randomUUID(), atMs, day: dayOf(atMs), ...s, value: Math.round(within(s.value, s.measure === 'Reps' ? 1000 : 3600)), rpe: within(s.rpe, 10), load: { kind: s.load.kind, amount: within(s.load.amount, 500) }, note: [...s.note].slice(0, 500).join('') }
}
/** All the sets are saved, or none. */
export function logSets(list: NewSet[]): Promise<boolean> {
  const rows = list.map(whole)
  if (!rows.length) return Promise.resolve(true)
  const put = (s: (n: db.Store) => IDBObjectStore) => rows.forEach(r => s('sets').put(r))
  return save(rows[0]!.sessionId === state.live?.sessionId ? writeWorkout(put) : db.put('sets', ...rows), () => { for (const r of rows) state.sets = upsert(state.sets, r, 'id') })
}
export const logSet = (s: NewSet) => logSets([s])
export const deleteSet = (id: string) => save(state.live && state.sets.find(s => s.id === id)?.sessionId === state.live.sessionId ? writeWorkout(s => s('sets').delete(id)) : db.remove('sets', id), () => { state.sets = state.sets.filter(s => s.id !== id) })
export const toggleFavourite = (id: string) => state.favourites.some(f => f.id === id)
  ? save(db.remove('favourites', id), () => { state.favourites = state.favourites.filter(f => f.id !== id) })
  : (row => save(db.put('favourites', row), () => { state.favourites = [...state.favourites, row] }))({ id, atMs: Date.now() })
export const setOverrides = (rows: Override[]) => save(db.put('overrides', ...rows), () => { for (const r of rows) state.overrides = upsert(state.overrides, r, 'exerciseId') })
export const removeOverride = (id: string) => save(db.remove('overrides', id), () => { state.overrides = state.overrides.filter(o => o.exerciseId !== id) })
export const saveCheckIn = (row: CheckIn) => save(db.put('checkins', { ill: false, ...row }), () => { state.checkins = upsert(state.checkins, { ill: false, ...row }, 'day') })
export const saveBreath = (row: Breath) => save(db.put('breaths', row), () => { state.breaths = upsert(state.breaths, row, 'id') })
export const saveRoutine = (row: Program) => save(db.put('routines', row), () => { state.routines = upsert(state.routines, row, 'id') })
export const deleteRoutine = (id: string) => save(db.remove('routines', id), () => { state.routines = state.routines.filter(r => r.id !== id) })
/** False, with nothing changed, if the save fails or a workout is running, here or in another tab. */
export async function restore(d: BackupData): Promise<boolean> {
  const work = db.replaceAll(d).then(async ok => { if (!ok) await load(); return ok })
  const done = await save(work, () => { hadSettings = !!d.settings[0]; Object.assign(state, d, { settings: tidy(d.settings[0]), live: null }) })
  if (done) tell('replaced')
  return done
}
export async function eraseAll(): Promise<boolean> {
  const done = await save(db.wipe(), () => { hadSettings = false; Object.assign(state, { settings: defaults, sets: [], sessions: [], routines: [], favourites: [], overrides: [], checkins: [], breaths: [], live: null }) })
  if (done) tell('replaced')
  return done
}

/** Where the season stands. A Keeper that has fallen is kept, with its day, the moment it is seen to fall. */
export function storyNow(today = dayOf()): Story {
  return cached(`story ${today}`, () => ask('story.board', { nodes: NODES, logs: state.sets, checkins: state.checkins, breaths: state.breaths, freed: state.settings.freed, read: state.settings.scenesRead, today }))
}
/** Called when a workout ends, before anything about the Keeper is shown. */
export function keepFreed(): Promise<boolean> {
  const freed = storyNow().freed.map(f => f.day)
  return freed.length > state.settings.freed.length ? setSettings({ freed }) : Promise.resolve(true)
}

export const treeStates = (): Map<string, NodeState> => cached('tree', () => new Map(ask('tree.states', { nodes: NODES, logs: state.sets, overrides: state.overrides }).states.map(s => [s.id, s])))

// ---------- live session ----------
/** True for the stored workout `id` if nobody else has written to it since this tab read it. */
function unchanged(id: string) {
  const { by, rev } = base
  return (s: db.Live | undefined) => s?.sessionId === id && (s.by === TAB || (s.by === by && s.rev === rev))
}
/** A refused write means another tab is ahead: nothing is written and this tab reads what is there. */
async function commit(may: (stored: db.Live | undefined) => boolean, work: (s: (n: db.Store) => IDBObjectStore) => void): Promise<boolean> {
  const ok = await db.writeLive(may, work)
  if (ok) tell('changed'); else await load()
  return ok
}
/** Every write of a running workout signs it afresh, saved sets included, so no stale tab can write over them. */
function writeWorkout(work: (s: (n: db.Store) => IDBObjectStore) => void, patch: Partial<db.Live> = {}): Promise<boolean> {
  const may = unchanged(state.live!.sessionId), live = { ...state.live!, ...patch, by: TAB, rev: (state.live!.rev ?? 0) + 1 }
  state.live = live
  return commit(may, s => { work(s); s('live').put(live) })
}
/** A workout already running is ended first, so what was logged in it stays in the history. Screens ask before they do this. */
export async function startSession(day: Day, programId = '', dayIndex = 0): Promise<boolean> {
  const old = state.live
  if (old && !await endSession(old.session.status === 'Finished' ? 'Done' : 'Stopped', old.note?.trim())) return false
  const planned = ask('session.plan', { day }).session
  const { session } = ask('session.step', { session: planned, event: 'Start', nowMs: Date.now() })
  const live: db.Live = { id: 'main', sessionId: crypto.randomUUID(), programId, dayIndex, title: day.name, session, by: TAB, rev: 1 }
  // only where no workout is stored: another tab may have started one
  const ok = await save(commit(s => !s, s => s('live').put(live)), () => { state.live = live }); if (ok) go('session'); return ok
}
/** Events run one after another, so a tap and a timer can never overwrite each other. The screen updates at once; the save follows. */
export function sendEvent(event: SessionEvent, now = Date.now()): Effect[] {
  if (!state.live) return []
  const { session, effects } = ask('session.step', { session: state.live.session, event, nowMs: now })
  setLive({ session }); return effects
}
function setLive(patch: Partial<db.Live>) {
  if (!state.live) return
  const work = writeWorkout(() => {}, patch); changed()
  work.catch(() => { state.problem = 'This workout is not being saved. Your phone may be out of space.'; changed() })
}
/** Keeps the note being typed about a finished workout. */
export const keepNote = (note: string) => setLive({ note })
/** When something last happened in a workout. Its length ends here, so a phone left lying about does not make it longer. */
export const lastActive = (l: db.Live, sets: SetLog[]) => Math.max(l.session.startedAtMs, l.session.stepStartedAtMs, ...sets.filter(s => s.sessionId === l.sessionId).map(s => s.atMs))
/** The note written on the last page of a workout that is already saved. */
export const noteSession = (id: string, note: string) => { const old = state.sessions.find(s => s.id === id), row = old && { ...old, note }; return !row || old.note === note ? Promise.resolve(true) : save(db.put('sessions', row), () => { state.sessions = upsert(state.sessions, row, 'id') }) }
export async function endSession(status: 'Done' | 'Stopped', note = ''): Promise<boolean> {
  const l = state.live; if (!l) return false
  const logged = state.sets.some(s => s.sessionId === l.sessionId)
  const row = { id: l.sessionId, programId: l.programId, dayIndex: l.dayIndex, day: dayOf(l.session.startedAtMs), startedAtMs: l.session.startedAtMs, endedAtMs: lastActive(l, state.sets), status, note }
  return save(commit(unchanged(l.sessionId), s => { if (logged) s('sessions').put(row); s('live').delete('main') }), () => { if (logged) state.sessions = upsert(state.sessions, row, 'id'); state.live = null })
}
