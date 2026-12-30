/** The routine being edited: the saved shape plus a key on each row, so rows keep their place while they move. */
import type { Block, BlockKind, Day, Item, Program, Tempo } from '../../contract.ts'
import { exercise, node } from '../../content.ts'
import { noTempo, startTarget } from '../session/log.ts'

export type DItem = Item & { key: string }
export type DBlock = Omit<Block, 'items'> & { key: string; items: DItem[] }
export interface DDay { key: string; name: string; blocks: DBlock[] }
export type Draft = Omit<Program, 'days'> & { days: DDay[] }

export const KINDS: [BlockKind, string, string][] = [
  ['Straight', 'Straight sets', 'All the sets of one exercise, then the next.'],
  ['Superset', 'Superset', 'Take turns between exercises, round by round.'],
  ['Circuit', 'Circuit', 'Every exercise once a round.'],
  ['Emom', 'EMOM', 'One exercise at the start of each minute.'],
  ['Amrap', 'AMRAP', 'As many rounds as you can in the time.'],
  ['Tabata', 'Tabata', 'Short work and rest intervals on the clock.'],
]
export const kindName = (k: BlockKind) => KINDS.find(x => x[0] === k)![1]
export const byRounds = (k: BlockKind) => k !== 'Emom' && k !== 'Amrap'
export const hasItemRest = (k: BlockKind) => k === 'Straight' || k === 'Superset' || k === 'Circuit'
export const hasBlockRest = (k: BlockKind) => k === 'Superset' || k === 'Circuit' || k === 'Tabata'

export const key = () => crypto.randomUUID()
export const newDay = (n: number): DDay => ({ key: key(), name: `Day ${n}`, blocks: [] })
export function newBlock(kind: BlockKind, restSec: number): DBlock {
  return {
    key: key(), kind, items: [], rounds: kind === 'Tabata' ? 8 : byRounds(kind) ? 3 : 1,
    durationSec: byRounds(kind) ? 0 : 600, workSec: kind === 'Tabata' ? 20 : 0, restSec: kind === 'Tabata' ? 10 : hasBlockRest(kind) ? restSec : 0,
  }
}
export function newItem(exerciseId: string, kind: BlockKind, restSec: number): DItem {
  const n = node(exerciseId)!
  return { key: key(), exerciseId, measure: n.measure, target: startTarget(n.mastery.target), perSide: n.perSide, tempo: null, restSec: kind === 'Straight' ? restSec : 0 }
}

export const PRESETS: [string, Tempo][] = [['Slow lower 3-1-1-0', { down: 3, pause: 1, up: 1, top: 0 }], ['Paused 2-2-1-0', { down: 2, pause: 2, up: 1, top: 0 }], ['Slow both ways 3-0-3-0', { down: 3, pause: 0, up: 3, top: 0 }]]
/** Whether a rep starts by going up belongs to the exercise, not to the numbers picked. */
export function tempoFor(exerciseId: string, t: Tempo): Tempo {
  const { upFirst: _, ...parts } = t
  return exercise(exerciseId)?.tempo?.upFirst ? { ...parts, upFirst: true } : parts
}

export const toDraft = (p: Program): Draft => ({ ...p, days: p.days.map(d => ({ key: key(), name: d.name, blocks: d.blocks.map(b => ({ ...b, key: key(), items: b.items.map(i => ({ ...i, key: key() })) })) })) })

/** Only the fields a kind uses are kept. */
export function toDay(d: DDay): Day {
  return {
    name: d.name.trim() || 'Workout',
    blocks: d.blocks.map(b => ({
      kind: b.kind, rounds: byRounds(b.kind) ? b.rounds : 1, durationSec: byRounds(b.kind) ? 0 : b.durationSec,
      workSec: b.kind === 'Tabata' ? b.workSec : 0, restSec: hasBlockRest(b.kind) ? b.restSec : 0,
      items: b.items.map(({ key: _, ...i }) => ({
        ...i, restSec: hasItemRest(b.kind) ? i.restSec : 0, target: b.kind === 'Tabata' && i.measure === 'Seconds' ? b.workSec : i.target,
        tempo: i.measure === 'Reps' && i.tempo && !noTempo(i.tempo) ? i.tempo : null,
      })),
    })),
  }
}
export function toProgram(d: Draft): Program {
  const days = d.days.map(toDay), nodes = days.flatMap(x => x.blocks.flatMap(b => b.items.map(i => node(i.exerciseId))))
  return {
    id: d.id, name: d.name.trim(), goal: d.goal, level: Math.max(1, ...nodes.map(n => n?.level ?? 1)), daysPerWeek: d.daysPerWeek || Math.min(7, days.length),
    equipment: [...new Set(nodes.flatMap(n => n?.equipment ?? []))].filter(e => e !== 'floor' && e !== 'wall'), days,
  }
}
export const moved = <T>(list: T[], i: number, by: number) => { const j = i + by; if (j < 0 || j >= list.length) return list; const next = list.slice(); [next[i], next[j]] = [next[j]!, next[i]!]; return next }
/** A copy of a row with new keys all the way down. */
export const copyBlock = (b: DBlock): DBlock => ({ ...b, key: key(), items: b.items.map(i => ({ ...i, key: key() })) })
