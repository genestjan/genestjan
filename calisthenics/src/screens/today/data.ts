/** Engine answers shared by Today and Progress. */
import type { CheckIn, Day, Item, Suggestion, Summary } from '../../contract.ts'
import { NODES, exercise, node, nameOf } from '../../content.ts'
import { ask, cached, state, treeStates } from '../../state.ts'
import { adjustDay, missingGear, openSteps } from './plan.ts'

export const summaryFor = (today: string): Summary => cached(`summary:${today}`, () => ask('progress.summary', { nodes: NODES, logs: state.sets, today }))
export const checkInFor = (today: string): CheckIn | null => state.checkins.find(c => c.day === today) ?? null
export const suggestionFor = (exerciseId: string, today: string): Suggestion => cached(`suggest:${today}:${exerciseId}`, () => {
  const s = ask('progress.suggest', { nodes: NODES, logs: state.sets, overrides: state.overrides, equipment: state.settings.equipment, exerciseId, checkIn: checkInFor(today), today })
  // An exercise written without a tempo is never given slow reps.
  return exercise(s.exerciseId)?.tempo ? s : { ...s, tempo: null }
})
/**
 * The app's own programs are first opened up: locked exercises and missing equipment. After that, only exercises
 * with logged sets are adjusted. `plain` is the day with only what the equipment forces.
 */
export function fitted(written: Day, today: string, ours: boolean) {
  const open = (swapLocked: boolean) => ours ? openSteps(written, i => node(i.exerciseId) ? suggestionFor(i.exerciseId, today) : null, nameOf, exercise,
    id => treeStates().get(id)?.available === false ? missingGear(exercise(id)!, state.settings.equipment) : [], swapLocked)
    : { day: written, changes: [], gear: [], blocked: null }
  const opened = open(true), plain = open(false)
  const suggest = (item: Item) => node(item.exerciseId) && state.sets.some(s => s.exerciseId === item.exerciseId) ? suggestionFor(item.exerciseId, today) : null
  const fit = adjustDay(opened.day, suggest, nameOf, id => !!exercise(id)?.tempo?.upFirst)
  return { ...fit, changes: [...opened.changes, ...fit.changes], notes: [...opened.gear, ...fit.notes], blocked: opened.blocked, plain: { day: plain.day, notes: [...plain.gear, ...fit.notes], blocked: plain.blocked } }
}
export const minutes = (day: Day) => cached(`minutes:${JSON.stringify(day)}`, () => Math.max(1, Math.round(ask('session.plan', { day }).estimateSec / 60)))
export const hasItems = (day: Day) => day.blocks.some(b => b.items.length > 0)
