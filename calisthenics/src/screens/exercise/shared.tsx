/** Pieces the exercise page and the skill tree both show, so the two never word a thing differently. */
import { useState } from 'preact/hooks'
import type { Node, NodeState } from '../../contract.ts'
import { node } from '../../content.ts'
import { setOverrides, state } from '../../state.ts'
import * as db from '../../storage/db.ts'
import { equipmentName } from '../../ui/Exercise.tsx'
import { amount } from '../../ui/kit.tsx'
import './shared.css'

/** The exact standard that masters an exercise. */
export const standard = (n: Node) => `${n.mastery.sets} sets of ${amount(n.mastery.target, n.measure)}${n.perSide ? ' on each side' : ''} in one session`

/** Equipment the exercise uses that the user has not ticked. */
export const lacking = (n: Node) => n.equipment.filter(q => q !== 'floor' && q !== 'wall' && !state.settings.equipment.includes(q)).map(q => equipmentName(q).toLowerCase())

/** A requirement still holds a node back when it, or a step before it, is in the engine's `missing` list. */
export function blocks(required: string, missing: readonly string[], seen = new Set<string>()): boolean {
  if (missing.includes(required)) return true
  if (seen.has(required)) return false
  seen.add(required)
  return !!node(required)?.requires.some(r => blocks(r, missing, seen))
}

export const Progress = ({ percent, label }: { percent: number; label: string }) =>
  <div class="progress"><div class="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><i style={`width:${percent}%`} /></div><b class="num">{percent}%</b></div>

export async function undoTrainAnyway(id: string): Promise<boolean> {
  try { await db.remove('overrides', id) } catch { return false }
  state.overrides = state.overrides.filter(o => o.exerciseId !== id)
  return setOverrides([]) // saves nothing more; it is how the screens are told to redraw
}

/** "Train anyway" for a locked exercise, with a confirmation, and the way back for one opened early. */
export function TrainAnyway({ id, s }: { id: string; s: NodeState }) {
  const [asking, setAsking] = useState(false), [failed, setFailed] = useState(false)
  const chosen = state.overrides.some(o => o.exerciseId === id && o.state === 'Training' && o.reason === 'User')
  if (chosen && s.state === 'Training') return <div class="anyway">
    <p>You chose to train this before unlocking it.</p>
    <button class="btn" onClick={() => void undoTrainAnyway(id).then(ok => setFailed(!ok))}>Undo train anyway</button>
    {failed && <p role="alert">That could not be undone. Please try again.</p>}
  </div>
  if (s.state !== 'Locked') return null
  if (!asking) return <div class="anyway"><button class="btn" onClick={() => setAsking(true)}>Train anyway</button></div>
  return <div class="anyway confirm" role="group" aria-label="Confirm train anyway">
    <p><b>Train this before you have unlocked it?</b> The earlier steps build the strength and joint tolerance it needs. Start easy and stop if anything hurts.</p>
    <div class="row fill">
      <button class="btn" onClick={() => setAsking(false)}>Not yet</button>
      <button class="btn main" onClick={() => void setOverrides([{ exerciseId: id, state: 'Training', atMs: Date.now(), reason: 'User' }]).then(() => setAsking(false))}>Yes, train it</button>
    </div>
  </div>
}
