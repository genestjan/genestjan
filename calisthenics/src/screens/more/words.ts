/** Plain words for backup refusals, sizes and the reminder. */
import type { Problem, SetLog } from '../../contract.ts'

export const MAX_BACKUP_BYTES = 25 * 1024 * 1024
const ROWS: Record<string, string> = { sets: 'set', sessions: 'workout', routines: 'routine', favourites: 'favourite', overrides: 'skill mark', checkins: 'check-in', breaths: 'breathing exercise', settings: 'settings row' }

/** The engine's message, with the row it is about counted the way a person counts. */
export function refusal(p: Problem): string {
  const at = /^data\.(\w+)(?:\[(\d+)\])?(?:\.(.+))?$/.exec(p.path)
  if (!at) return p.message
  const [, list, index, field] = at, name = ROWS[list!] ?? list!
  if (index === undefined) return `${p.message} It is in the list of ${name}s.`
  return `${p.message} It is ${name} number ${Number(index) + 1}${field ? `, at “${field}”` : ''}.`
}
export const size = (bytes: number) => bytes < 1024 ? `${bytes} bytes` : bytes < 1024 ** 2 ? `${Math.round(bytes / 1024)} KB` : bytes < 1024 ** 3 ? `${(bytes / 1024 ** 2).toFixed(1)} MB` : `${(bytes / 1024 ** 3).toFixed(1)} GB`
/** Over 30 days since the last backup, with at least 10 sets logged since. */
export const needsBackup = (lastBackupAt: number, sets: SetLog[], now: number) => now - lastBackupAt > 30 * 86_400_000 && sets.filter(s => s.atMs > lastBackupAt).length >= 10
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
