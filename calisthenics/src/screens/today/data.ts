/** Engine answers shared by Today and Progress. */
import type { CheckIn, Day, Item, Suggestion, Summary } from '../../contract.ts'
import { NODES, exercise, node, nameOf } from '../../content.ts'
import { ask, cached, state } from '../../state.ts'
import { adjustDay } from './plan.ts'

export const summaryFor = (today: string): Summary => cached(`summary:${today}`, () => ask('progress.summary', { nodes: NODES, logs: state.sets, today }))
export const checkInFor = (today: string): CheckIn | null => state.checkins.find(c => c.day === today) ?? null
export const suggestionFor = (exerciseId: string, today: string): Suggestion => cached(`suggest:${today}:${exerciseId}`, () =>
  ask('progress.suggest', { nodes: NODES, logs: state.sets, overrides: state.overrides, equipment: state.settings.equipment, exerciseId, checkIn: checkInFor(today), today }))
/** Only exercises with logged sets are adjusted. */
export function fitted(day: Day, today: string) {
  const suggest = (item: Item) => node(item.exerciseId) && state.sets.some(s => s.exerciseId === item.exerciseId) ? suggestionFor(item.exerciseId, today) : null
  return adjustDay(day, suggest, nameOf, id => !!exercise(id)?.tempo?.upFirst)
}
export const minutes = (day: Day) => cached(`minutes:${JSON.stringify(day)}`, () => Math.max(1, Math.round(ask('session.plan', { day }).estimateSec / 60)))
export const hasItems = (day: Day) => day.blocks.some(b => b.items.length > 0)
