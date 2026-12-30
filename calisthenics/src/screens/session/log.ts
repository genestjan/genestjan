/** The parts of the live screen that need no page: what to save, when, and how to show it. */
import type { Cue, Load, SetLog, Session, Step, Tempo } from '../../contract.ts'

export const KG_PER_LB = 0.45359237
export const stepId = (sessionId: string, { uid }: Pick<Step, 'uid'>) => `${sessionId}:${uid}`
/**
 * One step writes one set id for each exercise, so a replay, a reload or Back then Done replaces the set instead of
 * adding one, and a swapped exercise never writes over what was done. A set saved before ids named the exercise keeps its id.
 */
export function setId(sets: SetLog[], sessionId: string, p: Pick<Step, 'uid' | 'exerciseId'>): string {
  const old = stepId(sessionId, p)
  return sets.some(x => x.id === old && x.exerciseId === p.exerciseId) ? old : `${old}:${p.exerciseId}`
}

/** When step `index` ended, if the clock ran on from the step the session was on. */
export const endedAt = (s: Session, index: number) => s.steps.slice(s.index + 1, index + 1).reduce((ms, p) => ms + p.durationMs, s.endsAtMs)

/** A timed hold in a plain block: the clock is the hold, so what was held can be read from it. */
export const isHold = (p: Step) => p.measure === 'Seconds' && p.block !== 'Emom' && p.block !== 'Amrap' && p.durationMs > 0

/**
 * What to save for a finished work step. `early` is the time of a Done tap, or null when the clock ran out.
 * `chosen` is the number on screen, used for reps and for an EMOM.
 */
export function doneValue(s: Session, p: Step, early: number | null, chosen: number | null): number {
  if (isHold(p)) {
    // time held is the step's length less what is left, so a pause never counts
    const full = Math.round(p.durationMs / 1000), left = s.status === 'Paused' ? s.leftMs : s.endsAtMs - (early ?? s.endsAtMs)
    return early == null ? full : Math.min(full, Math.max(1, Math.round((p.durationMs - left) / 1000)))
  }
  return chosen ?? p.target
}

/** Weight as shown: the user's units, to the nearest half. Stored weight is always kg and not rounded. */
export const shownWeight = (kg: number, units: 'kg' | 'lb') => Math.round((units === 'lb' ? kg / KG_PER_LB : kg) * 2) / 2
export const storedWeight = (typed: number, units: 'kg' | 'lb') => Math.min(500, Math.max(0, units === 'lb' ? typed * KG_PER_LB : typed))
export const loadText = (l: Load, units: 'kg' | 'lb') => (l.kind === 'None' ? '' : `${shownWeight(l.amount, units)} ${units} ${l.kind === 'Band' ? 'band help' : 'added weight'}`)

const PHASE: Partial<Record<Cue['sound'], string>> = { Down: 'Down', Pause: 'Pause', Up: 'Up', Top: 'Top' }
export interface Phase { word: string; count: number; of: number; startMs: number }
/** The phases of one rep, in the order the engine's cues give them, and which one `intoMs` falls in. */
export function phases(cues: Cue[], repMs: number, intoMs: number): { list: { word: string; sec: number }[]; now: Phase | null; at: number } {
  const marks = cues.filter(c => PHASE[c.sound] && c.atMs < repMs)
  const list = marks.map((c, i) => ({ word: PHASE[c.sound]!, sec: ((marks[i + 1]?.atMs ?? repMs) - c.atMs) / 1000 }))
  if (!repMs || !marks.length) return { list, now: null, at: -1 }
  const t = ((intoMs % repMs) + repMs) % repMs, at = marks.findLastIndex(c => c.atMs <= t)
  if (at < 0) return { list, now: null, at }
  return { list, at, now: { word: list[at]!.word, count: Math.floor((t - marks[at]!.atMs) / 1000) + 1, of: list[at]!.sec, startMs: marks[at]!.atMs } }
}

/** The work step being done, or the one coming up. */
export const workFrom = (s: Session, index: number): Step | undefined => s.steps.slice(index).find(p => p.kind === 'Work')

/** A new exercise starts at 60% of its mastery target. */
export const startTarget = (mastery: number) => Math.max(1, Math.ceil(mastery * 6 / 10))

/** A `Both` set of a one-sided exercise was done on each side, so it counts twice, as it does in Progress. */
export function totals(sets: SetLog[], perSide: (exerciseId: string) => boolean = () => false) {
  const per = new Map<string, { sets: number; reps: number; seconds: number }>()
  let reps = 0, seconds = 0
  for (const x of sets) {
    const row = per.get(x.exerciseId) ?? { sets: 0, reps: 0, seconds: 0 }
    const value = x.side === 'Both' && perSide(x.exerciseId) ? x.value * 2 : x.value
    row.sets++
    if (x.measure === 'Reps') { row.reps += value; reps += value } else { row.seconds += value; seconds += value }
    per.set(x.exerciseId, row)
  }
  return { sets: sets.length, reps, seconds, per: [...per] }
}

/** The next AMRAP round to save: never one already saved for this step, even after Back reset the engine's count. */
export const nextRound = (sets: SetLog[], stepId: string, roundsDone: number) => sets.reduce((n, x) => (x.id.startsWith(`${stepId}:`) ? Math.max(n, Number(x.id.slice(stepId.length + 1).split(':')[0]) + 1) : n), roundsDone)

/** The newest set, by time and then by the step that made it. */
export const lastOf = (sets: SetLog[]): SetLog | undefined => sets.reduce<SetLog | undefined>((a, b) => (!a || b.atMs > a.atMs || (b.atMs === a.atMs && b.id.localeCompare(a.id, 'en', { numeric: true }) > 0) ? b : a), undefined)

export const noTempo = (t: Tempo) => !t.down && !t.pause && !t.up && !t.top
