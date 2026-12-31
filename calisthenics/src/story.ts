/** The story as data: what is written, who the Keepers are, and the fight with the one in the way. Rules live in the engine. */
import type { Day, Foe } from './contract.ts'
import { exercise } from './content.ts'
import keepers from '../content/keepers.json'
import scenes from '../content/story.json'
import { state, storyNow, treeStates } from './state.ts'

export interface Word {
  as: 'cap' | 'say' | 'shout' | 'think' | 'count' | 'sfx' | 'call' | 'name' | 'sys'; text: string; who?: string; sub?: string; size?: number; tilt?: number; tail?: 'up' | 'down' | 'left' | 'right' | 'top' | 'bottom'
  /** on a drawn shot: percent of the picture */ x?: number; y?: number; w?: number | string
  /** on a finished picture: the edges it holds on to, so that longer text grows into the picture and never out of it */ at?: { t?: string; b?: string; l?: string; r?: string; c?: string }; ink?: string
}
export interface Panel {
  /** a shot the app draws itself, with the player's own character */ shot?: string
  /** or a finished picture, under `media/` */ art?: string; frame?: 'full' | 'narrow' | 'wide' | 'tall' | 'slanted'; /** how the picture arrives */ fx?: 'slam' | 'shake' | 'flash' | 'pulse' | 'push' | 'float'; /** a card in a fight: the move it belongs to, or `last` for the blow that ends it */ move?: string; /** close to the one before it, or slotted into its slanted edge */ tight?: 'near' | 'nest'
  /** height for a width of 1 */ tall: number; gap?: number; cut?: string; page: 'black' | 'white'; sfx?: string; alt: string; words: Word[]
}
export interface Scene { id: string; title: string; music: 'home' | 'prologue' | 'slab'; /** the cover of a chapter */ head?: { kicker: string; title: string; sub: string; tone: string }; panels: Panel[] }
interface Fight { rounds: number; restSec: number; items: { exerciseId: string; target: number; restSec: number }[] }
export interface Keeper { id: string; name: string; place: string; hint: string; gift?: string; end?: string; fight?: Fight }

export const SCENES = scenes as Scene[], KEEPERS = keepers as Keeper[]
/** In the order they are read. The engine counts them. Scenes after a fight are not in it. */
export const EPISODES = ['prologue', 'stairs']
export const sceneOf = (id: string) => SCENES.find(s => s.id === id)
/** The picture a Keeper's fight shows the first time a move comes up. A knee push-up is still a push-up. */
export const cardOf = (keeper: string, move: string) => sceneOf(`${keeper}-cards`)?.panels.find(p => p.move && (move === p.move || move.endsWith(`-${p.move}`)))
/** The set that opens the story, one single push-up, is logged under this workout. */
export const OPENING = 'prologue'
export const PUSHES = ['push-up', 'knee-push-up', 'wall-push-up'] as const

/** What the character wears. */
export const worn = () => (state.settings.relic ? [state.settings.relic] : [])
export interface Now extends Pick<Foe, 'health' | 'left' | 'weak'> { keeper: Keeper; /** its health is gone and it has not been told yet */ fallen: boolean }
/** The Keeper in the way today, or the one that has just gone to its knees. None on the day after a fight is won, and when the season is over. */
export function foeNow(): Now | null {
  const s = storyNow(), kept = state.settings.freed.length, k = s.keeper
  if (s.freed.length > kept) return { keeper: KEEPERS[kept]!, health: 1, left: 0, weak: [], fallen: true }
  const keeper = k?.opens ? KEEPERS.find(x => x.id === k.id) : undefined
  return k && keeper ? { keeper, health: k.health, left: k.left, weak: k.weak, fallen: false } : null
}
/** The next episode that is written, open and not read yet. */
export const unread = () => { const { scenesRead } = state.settings; return scenesRead < Math.min(EPISODES.length, storyNow().episodes) ? EPISODES[scenesRead]! : null }
/** The push-up the player chose at the start; otherwise the hardest one that is open to them. */
export function ownPush(): string {
  const first = state.sets.find(s => s.sessionId === OPENING)?.exerciseId; if (first && (PUSHES as readonly string[]).includes(first)) return first
  const open = treeStates(); return PUSHES.find(id => { const s = open.get(id)?.state; return s && s !== 'Locked' }) ?? 'wall-push-up'
}
/** A Keeper's own fight as a workout like any other. */
export function fightDay(k: Keeper): Day | null {
  if (!k.fight) return null
  const { rounds, restSec, items } = k.fight
  return { name: k.name, blocks: [{ kind: 'Circuit', rounds, durationSec: 0, workSec: 0, restSec, items: items.map(i => { const exerciseId = i.exerciseId === 'push-up' ? ownPush() : i.exerciseId, e = exercise(exerciseId)!; return { exerciseId, measure: e.measure, target: i.target, perSide: e.perSide, tempo: e.tempo, restSec: i.restSec } }) }] }
}
