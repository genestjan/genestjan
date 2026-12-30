import { useState } from 'preact/hooks'
import type { Measure, Tempo } from '../../contract.ts'
import { exercise, nameOf, node } from '../../content.ts'
import { ExercisePicker } from '../../ui/Exercise.tsx'
import { Sheet } from '../../ui/kit.tsx'
import { tempoFor } from '../builder/model.ts'
import { startTarget } from './log.ts'

type Swap = { exerciseId: string; measure: Measure; target: number; perSide: boolean; tempo: Tempo | null }

/** Easier and harder are one tap; anything else comes from the picker. */
export function SwapSheet({ id, tempo, onSwap, onClose }: { id: string; tempo: Tempo | null; onSwap(s: Swap): void; onClose(): void }) {
  const [all, setAll] = useState(false), e = exercise(id)
  const pick = (next: string) => { const n = node(next); if (n) onSwap({ exerciseId: next, measure: n.measure, target: startTarget(n.mastery.target), perSide: n.perSide, tempo: tempo && n.measure === 'Reps' ? tempoFor(next, tempo) : null }) }
  if (all) return <ExercisePicker title="Swap for" onPick={pick} onClose={onClose} />
  return <Sheet title={`Swap ${nameOf(id)}`} onClose={onClose}>
    {e?.easier.map(x => <button class="btn big" onClick={() => pick(x)}>Easier: {nameOf(x)}</button>)}
    {e?.harder.map(x => <button class="btn big" onClick={() => pick(x)}>Harder: {nameOf(x)}</button>)}
    <button class="btn big" onClick={() => setAll(true)}>Choose another exercise</button>
    <p class="soft small">This changes the rest of this exercise in today's workout.</p>
  </Sheet>
}
