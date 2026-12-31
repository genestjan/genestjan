/** Engine answers shared by Today and Progress. */
import type { CheckIn, Day, Item, Suggestion, Summary } from '../../contract.ts'
import { NODES, exercise, node, nameOf } from '../../content.ts'
import { ask, cached, state } from '../../state.ts'
import { adjustDay, openSteps } from './plan.ts'

export const summaryFor = (today: string): Summary => cached(`summary:${today}`, () => ask('progress.summary', { nodes: NODES, logs: state.sets, today }))
export const checkInFor = (today: string): CheckIn | null => state.checkins.find(c => c.day === today) ?? null
export const suggestionFor = (exerciseId: string, today: string): Suggestion => cached(`suggest:${today}:${exerciseId}`, () => {
  const s = ask('progress.suggest', { nodes: NODES, logs: state.sets, overrides: state.overrides, exerciseId, checkIn: checkInFor(today), today })
  // An exercise written without a tempo is never given slow reps.
  return exercise(s.exerciseId)?.tempo ? s : { ...s, tempo: null }
})
/**
 * The app's own programs are first opened up: locked exercises are swapped. After that, only exercises
 * with logged sets are adjusted. `plain` is the day as written.
 */
export function fitted(written: Day, today: string, ours: boolean) {
  const opened = ours ? openSteps(written, i => node(i.exerciseId) ? suggestionFor(i.exerciseId, today) : null, nameOf, exercise) : { day: written, changes: [] }
  const suggest = (item: Item) => node(item.exerciseId) && state.sets.some(s => s.exerciseId === item.exerciseId) ? suggestionFor(item.exerciseId, today) : null
  const fit = adjustDay(opened.day, suggest, nameOf, id => !!exercise(id)?.tempo?.upFirst)
  return { ...fit, changes: [...opened.changes, ...fit.changes], plain: { day: written, notes: fit.notes } }
}
export const minutes = (day: Day) => cached(`minutes:${JSON.stringify(day)}`, () => Math.max(1, Math.round(ask('session.plan', { day }).estimateSec / 60)))
export const hasItems = (day: Day) => day.blocks.some(b => b.items.length > 0)
