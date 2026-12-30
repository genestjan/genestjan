/** Plain sentences for what the engine and the content say. No rules here. */
import type { Measure, SetLog, Suggestion, Tempo } from '../../contract.ts'
import { nameOf } from '../../content.ts'
import { amount } from '../../ui/kit.tsx'

/** The phases in the order they happen: a pull-up or a bridge starts with the way up. */
export function tempoWords(t: Tempo): string {
  const say = (sec: number, what: string) => (sec > 0 ? `${sec} s ${what}` : '')
  const down = [say(t.down, 'down'), say(t.pause, 'hold at the bottom')], up = [say(t.up, 'up'), say(t.top, 'hold at the top')]
  return (t.upFirst ? [...up, ...down] : [...down, ...up]).filter(Boolean).join(', then ')
}

export function reasonSentence(s: Suggestion, goal: number, setsNeeded: number, slow: Tempo | null): string {
  const each = amount(s.target, s.measure), plan = `${s.sets} sets of ${each}`
  switch (s.reason) {
    case 'Locked': return `This one is locked or needs equipment you do not have, so start with ${nameOf(s.exerciseId)}, ${plan}.`
    case 'CheckIn': return `Your check-in says you are worn out, so take it easy today with ${plan}.`
    case 'NoHistory': return `You have not logged this one yet, so it is fine to stop at ${each} a set and work up to ${amount(goal, s.measure)}.`
    case 'Falling': return `Your total fell twice in a row over your last three full sessions, so go lighter today with ${plan}.`
    case 'SixWeeks': return `You have trained for six weeks without an easy one, so go lighter today with ${plan}.`
    case 'Mastered': return `You have mastered this one, so move on to ${nameOf(s.exerciseId)} with ${plan}.`
    case 'MasteredTop': return slow ? `You have mastered this and nothing harder is open yet, so slow it down: ${plan}, ${tempoWords(slow)}.` : `You have mastered this and nothing harder is open yet, so keep it at ${plan}.`
    case 'FormOrEffort': return `Stay at ${each} a set, because last time your form broke down or it felt very hard.`
    case 'Sore': return `Stay at ${each} a set today, because you are sore.`
    case 'FewSets': return `Your last session was short of sets, so do all ${setsNeeded} at ${each} before adding more.`
    case 'AllSetsMet': return `You finished every set last time, so aim for ${each} a set.`
  }
}

export interface Past { id: string; day: string; atMs: number; total: number; measure: Measure; sets: SetLog[] }
/** What was logged for one exercise, newest session first. */
export function sessionsOf(logs: readonly SetLog[], exerciseId: string): Past[] {
  const by = new Map<string, SetLog[]>()
  for (const s of logs) if (s.exerciseId === exerciseId) by.set(s.sessionId, [...(by.get(s.sessionId) ?? []), s])
  return [...by].map(([id, list]) => {
    const sets = list.sort((a, b) => a.atMs - b.atMs)
    return { id, day: sets[0]!.day, atMs: sets[0]!.atMs, measure: sets[0]!.measure, total: sets.reduce((n, s) => n + s.value, 0), sets }
  }).sort((a, b) => b.atMs - a.atMs)
}
export const setWords = (s: SetLog) => `${s.side === 'Both' ? '' : `${s.side} `}${amount(s.value, s.measure)}${s.form === 'BrokeDown' ? ' (form broke down)' : ''}`
export const dayWords = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
