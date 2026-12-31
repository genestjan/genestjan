/**
 * Punches and kicks taken from recordings of a trained fighter (art/moves/strikes.py; ACCAD, CC BY 3.0, see docs/LICENSES_AND_ATTRIBUTIONS.md).
 * How the body moves comes from him. How long each drawing stands comes from here.
 */
import { HANDS, mixBones, swapBones, type Bones } from './bones.ts'
import type { Pose } from './pose.ts'
import data from './strikes.json' with { type: 'json' }

export type Strike = keyof typeof data
interface Key { name: string; bones: Bones }
const cache = new Map<string, Key[]>()
/** Every pose of one move, in order. `other` does it with the other side in front. */
export function keysOf(id: Strike, other = false): Key[] {
  const k = `${id}${other}`, had = cache.get(k); if (had) return had
  const list = data[id].keys.map(({ name, bones: b }) => { const o = { ...b, arms: b.arms.map(a => ({ ...a, hand: HANDS[a.hand as keyof typeof HANDS] })) } as unknown as Bones; return { name, bones: other ? swapBones(o) : o } })
  cache.set(k, list); return list
}
export const pose = (id: Strike, name: string, other = false): Pose => { const k = keysOf(id, other).find(x => x.name === name); if (!k) throw new Error(`${id} has no pose "${name}"`); return { bones: k.bones } }
/** The bone that lands the blow; the head for a dodge. */
export const limb = (id: Strike, other = false) => { const l = data[id].limb; return other && l !== 'head' ? l.slice(0, -1) + (l.endsWith('L') ? 'R' : 'L') : l }

/** [seconds the drawing stands, pose, how far on towards the next pose]. A list of drawings, as an animator's timing sheet has it: nothing in between is ever made up by the clock. */
export type Sheet = [number, string, number?][]
/** Taught speed. The way out takes as long as it took the fighter; the finished pose stays, because that is the one people read and copy. */
export const SHEETS: Record<Strike, Sheet> = {
  jab: [[.10, 'load'], [.067, 'launch'], [.033, 'go'], [.033, 'near'], [.30, 'contact'], [.067, 'contact', .5], [.10, 'back'], [.10, 'home2'], [.10, 'home']],
  cross: [[.10, 'step'], [.10, 'load'], [.133, 'launch'], [.033, 'go'], [.033, 'near'], [.34, 'contact'], [.10, 'contact', .5], [.133, 'back'], [.10, 'after'], [.10, 'home1'], [.10, 'home2'], [.10, 'home']],
  round: [[.10, 'step'], [.10, 'push'], [.067, 'lift'], [.167, 'knee'], [.033, 'turn'], [.32, 'contact'], [.10, 'sink'], [.133, 'fold'], [.10, 'down'], [.10, 'land'], [.10, 'home1'], [.10, 'home2'], [.10, 'home']],
  front: [[.10, 'step'], [.133, 'push'], [.20, 'knee'], [.033, 'out'], [.32, 'contact'], [.10, 'sink'], [.133, 'fold'], [.10, 'down'], [.10, 'land'], [.133, 'home1'], [.10, 'home2'], [.10, 'home']],
  hook: [[.10, 'load'], [.10, 'launch'], [.033, 'go'], [.033, 'near'], [.32, 'contact'], [.067, 'through'], [.10, 'back'], [.10, 'after'], [.10, 'home2'], [.10, 'home']],
  rear_hook: [[.133, 'load'], [.10, 'launch'], [.033, 'go'], [.033, 'near'], [.34, 'contact'], [.10, 'contact', .5], [.10, 'back'], [.067, 'return'], [.10, 'after'], [.10, 'home1'], [.10, 'home2'], [.10, 'home']],
  upper: [[.133, 'load'], [.067, 'launch'], [.033, 'go'], [.033, 'near'], [.32, 'contact'], [.10, 'contact', .5], [.10, 'back'], [.10, 'after'], [.10, 'home2'], [.10, 'home']],
  rear_upper: [[.133, 'load'], [.067, 'launch'], [.033, 'go'], [.033, 'near'], [.34, 'contact'], [.10, 'contact', .5], [.10, 'back'], [.10, 'after'], [.10, 'home1'], [.10, 'home2'], [.10, 'home']],
  body_jab: [[.10, 'load'], [.067, 'launch'], [.033, 'go'], [.033, 'near'], [.30, 'contact'], [.067, 'contact', .5], [.10, 'back'], [.10, 'after'], [.10, 'home1'], [.10, 'home2'], [.10, 'home']],
  body_cross: [[.10, 'load'], [.10, 'launch'], [.033, 'go'], [.067, 'near'], [.34, 'contact'], [.10, 'contact', .5], [.133, 'back'], [.10, 'after'], [.10, 'home1'], [.10, 'home2'], [.10, 'home']],
  slip: [[.067, 'start'], [.067, 'down'], [.30, 'deep'], [.10, 'up'], [.10, 'home2'], [.10, 'home']],
  slip_back: [[.067, 'start'], [.067, 'down'], [.30, 'deep'], [.10, 'up'], [.10, 'home2'], [.10, 'home']],
  duck: [[.067, 'start'], [.10, 'down'], [.30, 'deep'], [.133, 'up'], [.10, 'home2'], [.10, 'home']],
  /** the finishing blow: for the screen, not for copying */ heavy: [[.45, 'coil'], [.067, 'go'], [.40, 'contact'], [.50, 'deep'], [.133, 'back'], [.10, 'home1'], [.10, 'home2'], [.10, 'home']],
  duck_back: [[.067, 'start'], [.10, 'down'], [.30, 'deep'], [.133, 'up'], [.10, 'home2'], [.10, 'home']],
}
export const lasts = (s: Sheet) => s.reduce((a, [d]) => a + d, 0)
/** The jab runs straight into the cross: the front hand comes home while the back hand loads. */
export const COMBO: [number, Strike, string, number?][] = [[.067, 'jab', 'guard'], [.067, 'jab', 'load'], [.067, 'jab', 'launch'], [.033, 'jab', 'go'], [.033, 'jab', 'near'], [.167, 'jab', 'contact'], [.067, 'jab', 'back'],
  [.10, 'cross', 'load'], [.133, 'cross', 'launch'], [.033, 'cross', 'go'], [.033, 'cross', 'near'], [.267, 'cross', 'contact'], [.10, 'cross', 'contact', .4], [.133, 'cross', 'back'], [.133, 'cross', 'after'], [.10, 'cross', 'home1'], [.10, 'cross', 'home2'], [.134, 'cross', 'home']]
/** When a named drawing first appears, in seconds. */
export const when = (s: Sheet, name: string) => { let t = 0; for (const [d, n] of s) { if (n === name) return t; t += d } return t }
/** The same for a combination, with `stretch` for a slower or faster rep. Blows keep their own speed; only the waiting before and after gets longer. */
export function combo(list: typeof COMBO, t: number, rep: number): { pose: Pose; id: Strike; name: string; since: number; hits: Partial<Record<Strike, number>> } {
  const spare = Math.max(0, rep - lasts(list as unknown as Sheet)), hits: Partial<Record<Strike, number>> = {}; let at = 0, up = 0, start = 0
  for (let i = 0; i < list.length; i++) { const [d, id, name] = list[i]!; if (name === 'contact') hits[id] ??= at; if (at <= t + 1e-4) { up = i; start = at } at += d + (i === 0 ? spare * .5 : i === list.length - 1 ? spare * .5 : 0) }
  const [, id, name, on = 0] = list[up]!, keys = keysOf(id), k = keys.findIndex(x => x.name === name); return { pose: { bones: on ? mixBones(keys[k]!.bones, keys[k + 1]!.bones, on) : keys[k]!.bones }, id, name, since: t - start, hits }
}
/** The drawing that is up at this moment. */
export function drawn(id: Strike, t: number, sheet: Sheet = SHEETS[id], other = false): { pose: Pose; name: string; since: number } {
  const keys = keysOf(id, other); let at = 0, i = 0; while (i < sheet.length - 1 && at + sheet[i]![0] <= t + 1e-4) at += sheet[i++]![0]
  const [, name, on = 0] = sheet[i]!, k = keys.findIndex(x => x.name === name); return { pose: { bones: on ? mixBones(keys[k]!.bones, keys[Math.min(k + 1, keys.length - 1)]!.bones, on) : keys[k]!.bones }, name, since: t - at }
}
