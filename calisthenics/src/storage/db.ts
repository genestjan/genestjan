import type { BackupData, Session, Settings } from '../contract.ts'

export const DB = 'calisthenics', VERSION = 2
/** The session in progress, saved after every event. */
export interface Live { id: 'main'; sessionId: string; programId: string; dayIndex: number; title: string; session: Session; note?: string; by?: string; rev?: number }
export interface Stores { settings: Settings; sets: BackupData['sets'][0]; sessions: BackupData['sessions'][0]; routines: BackupData['routines'][0]; favourites: BackupData['favourites'][0]; overrides: BackupData['overrides'][0]; checkins: BackupData['checkins'][0]; breaths: BackupData['breaths'][0]; live: Live }
export type Store = keyof Stores
export const KEYS: Record<Store, string> = { settings: 'id', sets: 'id', sessions: 'id', routines: 'id', favourites: 'id', overrides: 'exerciseId', checkins: 'day', breaths: 'id', live: 'id' }
const ALL = Object.keys(KEYS) as Store[]

let opening: Promise<IDBDatabase> | null = null
export function open(): Promise<IDBDatabase> {
  return (opening ??= new Promise<IDBDatabase>((ok, no) => {
    const q = indexedDB.open(DB, VERSION)
    q.onupgradeneeded = () => { for (const s of ALL) if (!q.result.objectStoreNames.contains(s)) q.result.createObjectStore(s, { keyPath: KEYS[s] }) }
    q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); opening = null }; q.result.onclose = () => { opening = null }; ok(q.result) }
    q.onerror = () => { opening = null; no(q.error) }
    q.onblocked = () => no(new Error('Close the other tabs of this app, then try again.'))
  }))
}
/** Runs writes in one transaction: all of them are saved, or none. */
async function write(stores: Store[], work: (s: (n: Store) => IDBObjectStore) => void): Promise<void> {
  const db = await open()
  return new Promise((ok, no) => {
    const t = db.transaction(stores, 'readwrite', { durability: 'strict' })
    t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error ?? new Error('Saving failed.'))
    try { work(n => t.objectStore(n)) } catch (e) { t.abort(); no(e) }
  })
}
/** Reads the `main` row of `look` first, in the same transaction as the writes. Resolves to false, having written nothing, when `may` says no. */
async function writeIf<S extends 'live' | 'settings'>(stores: Store[], look: S, may: (row: Stores[S] | undefined) => boolean, work: (s: (n: Store) => IDBObjectStore, row: Stores[S] | undefined) => void): Promise<boolean> {
  const db = await open()
  return new Promise((ok, no) => {
    const t = db.transaction(stores, 'readwrite', { durability: 'strict' }), q = t.objectStore(look).get('main')
    let yes = false
    t.oncomplete = () => ok(yes); t.onabort = t.onerror = () => no(t.error ?? new Error('Saving failed.'))
    q.onsuccess = () => { try { if ((yes = may(q.result))) work(n => t.objectStore(n), q.result) } catch (e) { t.abort(); no(e) } }
  })
}
/** Writes for the workout in progress, only if `may` accepts the one now stored. */
export const writeLive = (may: (stored: Live | undefined) => boolean, work: (s: (n: Store) => IDBObjectStore) => void) => writeIf(['live', 'sets', 'sessions'], 'live', may, work)
/** Puts a change over the stored settings. `had` says this tab has seen a stored row: if it is gone, the data was erased and nothing is written. */
export const mergeSettings = (had: boolean, base: Settings, patch: Partial<Settings>) => writeIf(['settings'], 'settings', row => !!row || !had, (s, row) => s('settings').put({ ...base, ...row, ...patch }))
export async function all<S extends Store>(store: S): Promise<Stores[S][]> {
  const db = await open()
  return new Promise((ok, no) => { const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) })
}
export const put = <S extends Store>(store: S, ...rows: Stores[S][]) => write([store], s => rows.forEach(r => s(store).put(r)))
export const remove = (store: Store, ...ids: string[]) => write([store], s => ids.forEach(i => s(store).delete(i)))
export async function readAll(): Promise<BackupData> {
  const [settings, sets, sessions, routines, favourites, overrides, checkins, breaths] = await Promise.all([all('settings'), all('sets'), all('sessions'), all('routines'), all('favourites'), all('overrides'), all('checkins'), all('breaths')])
  return { settings, sets, sessions, routines, favourites, overrides, checkins, breaths }
}
/** Restores a checked backup. The old data is only replaced if everything is written, and never under a running workout. */
export const replaceAll = (d: BackupData) => writeIf(ALL, 'live', live => !live, s => { for (const n of ALL) { s(n).clear(); if (n !== 'live') for (const r of d[n]) s(n).put(r) } })
export const wipe = () => write(ALL, s => ALL.forEach(n => s(n).clear()))
