/** What to show next. The training rules stay in the engine; this only arranges its answers. */
import type { Day, Exercise, Item, Measure, Program, SessionLog, SetLog, Suggestion } from '../../contract.ts'

/** A first program to try, from what is already mastered, with a plain reason. */
export function suggestProgram(programs: Program[], mastered: ReadonlySet<string>): { program: Program; reason: string } | null {
  const strong = ['push-up', 'plank', 'squat'].every(id => mastered.has(id))
  const wanted = programs.find(p => p.id === (strong ? 'push-pull-legs' : 'beginner-full-body'))
  if (!wanted) return programs[0] ? { program: programs[0], reason: 'It is a good place to start.' } : null
  return { program: wanted, reason: strong ? 'You can already do full push-ups, hold a long plank and squat well.' : 'It teaches the basic movements.' }
}

/**
 * The day to train next: the one after the last workout from a program that still exists.
 * A workout that was stopped early is offered again. Rows without any set are ignored.
 */
export function nextDay(programs: Program[], sessions: SessionLog[], sets: SetLog[]): { program: Program; dayIndex: number } | null {
  const used = new Set(sets.map(s => s.sessionId))
  for (const row of sessions.filter(s => used.has(s.id)).sort((a, b) => b.startedAtMs - a.startedAtMs)) {
    const program = programs.find(p => p.id === row.programId)
    if (program?.days.length) return { program, dayIndex: (row.dayIndex + (row.status === 'Done' ? 1 : 0)) % program.days.length }
  }
  return null
}

export const target = (value: number, measure: Measure) => measure === 'Reps' ? `${value} ${value === 1 ? 'rep' : 'reps'}` : `${value} s`

type About = (id: string) => Pick<Exercise, 'perSide' | 'tempo'> | undefined
/**
 * Puts the engine's open step in place of an exercise that is locked, and leaves out what would repeat a movement.
 * The app's own programs only: a routine is the person's choice. Ask again with `swapLocked` off to undo it.
 */
export function openSteps(day: Day, suggest: (item: Item) => Suggestion | null, nameOf: (id: string) => string, about: About, swapLocked = true): { day: Day; changes: string[] } {
  const changes = new Set<string>()
  const plans = day.blocks.map(block => ({ block, rows: block.items.map(item => {
    const s = swapLocked ? suggest(item) : null
    const e = s?.action === 'EasierFirst' ? about(s.exerciseId) : undefined
    return { item, s: e ? s : null, e }
  }) }))
  const used = new Set(plans.flatMap(p => p.rows.filter(r => !r.s).map(r => r.item.exerciseId)))
  const blocks = plans.map(({ block, rows }) => ({ ...block, items: rows.flatMap(({ item, s, e }) => {
    if (!s || !e) return [item]
    const from = nameOf(item.exerciseId)
    if (used.has(s.exerciseId)) {
      changes.add(`${from} is left out, as ${nameOf(s.exerciseId)} is already in this workout.`)
      return []
    }
    used.add(s.exerciseId)
    changes.add(`${nameOf(s.exerciseId)} in place of ${from}, which you have not unlocked yet.`)
    const target = block.kind !== 'Straight' && s.measure === item.measure ? Math.min(item.target, s.target) : s.target
    return [{ ...item, exerciseId: s.exerciseId, measure: s.measure, target, perSide: e.perSide, tempo: s.measure === 'Reps' ? e.tempo : null }]
  }) })).filter(b => b.items.length)
  return { day: { ...day, blocks }, changes: [...changes] }
}

/**
 * Fits a program day to earlier sessions. Only Straight blocks change. Sets change only when every
 * exercise of the block agrees. A different exercise is mentioned, never swapped in.
 */
export function adjustDay(day: Day, suggest: (item: Item) => Suggestion | null, nameOf: (id: string) => string, upFirst: (id: string) => boolean = () => false): { day: Day; changes: string[]; notes: string[] } {
  const changes: string[] = [], notes: string[] = []
  const blocks = day.blocks.map(block => {
    if (block.kind !== 'Straight') return block
    const answers = block.items.map(item => suggest(item))
    const same = answers.map((s, i) => s && s.action !== 'Start' && s.action !== 'EasierFirst' && s.exerciseId === block.items[i]!.exerciseId && s.measure === block.items[i]!.measure ? s : null)
    answers.forEach((s, i) => { if (s?.action === 'NextExercise' && s.exerciseId !== block.items[i]!.exerciseId) notes.push(`You are ready for ${nameOf(s.exerciseId)} in place of ${nameOf(block.items[i]!.exerciseId)}.`) })
    const sets = same.every(s => s && s.sets === same[0]!.sets) && same[0]!.sets > 0 ? same[0]!.sets : block.rounds
    const items = block.items.map((item, i) => {
      const s = same[i]; if (!s) return item
      // A hold has no tempo, and a pull-up still starts by going up.
      const slow = s.action === 'AddTempo' && item.measure === 'Reps' && s.tempo
      const next = { ...item, target: s.target, tempo: slow ? { ...slow, upFirst: item.tempo?.upFirst ?? upFirst(item.exerciseId) } : item.tempo }
      const what: string[] = []
      if (sets !== block.rounds) what.push(`${block.rounds} to ${sets} sets`)
      if (next.target !== item.target) what.push(`${target(item.target, item.measure)} to ${target(next.target, item.measure)}`)
      if (next.tempo !== item.tempo && next.tempo) what.push(`slower reps, ${next.tempo.down} down, ${next.tempo.pause} pause, ${next.tempo.up} up`)
      if (what.length) changes.push(`${nameOf(item.exerciseId)}: ${what.join(', ')}.`)
      return next
    })
    return { ...block, rounds: sets, items }
  })
  return { day: { ...day, blocks }, changes, notes }
}

/** One sentence: what to do and why. */
export function advice(s: Suggestion, name: string): string {
  const work = s.measure === 'Reps' ? `${s.sets} sets of ${target(s.target, s.measure)}` : `${s.sets} holds of ${s.target} s`
  const why: Record<Suggestion['reason'], string> = {
    Locked: `This one is locked, so start with ${name}, ${work}.`,
    CheckIn: `Your check-in says you are worn out, so take it lighter with ${work}.`,
    NoHistory: `You have no sets yet, so start with ${work}.`,
    Falling: `Your last sessions went down, so ease back to ${work}.`,
    SixWeeks: `You have trained six weeks in a row, so have a light week with ${work}.`,
    Mastered: `You have mastered the step before, so try ${name} with ${work}.`,
    MasteredTop: s.tempo ? `You have mastered this, so make it harder with slow reps, ${work}.` : `You have mastered this, so keep it up with ${work}.`,
    FormOrEffort: `Last time form broke down or it felt very hard, so repeat ${work}.`,
    Sore: `You are sore today, so stay at ${work}.`,
    FewSets: `Last time you did not finish every set, so aim for ${work}.`,
    AllSetsMet: `You finished every set last time, so go for ${work}.`,
  }
  return why[s.reason]
}
