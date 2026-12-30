/** Pieces the exercise page and the skill tree both show, so the two never word a thing differently. */
import { useState } from 'preact/hooks'
import type { Node, NodeState } from '../../contract.ts'
import { node } from '../../content.ts'
import { removeOverride, setOverrides, state } from '../../state.ts'
import { equipmentName } from '../../ui/Exercise.tsx'
import { amount } from '../../ui/kit.tsx'
import './shared.css'

/** The exact standard that masters an exercise. */
export const standard = (n: Node) => `${n.mastery.sets} sets of ${amount(n.mastery.target, n.measure)}${n.perSide ? ' on each side' : ''} in one session`

/** Equipment the exercise uses that the user has not ticked. */
export const lacking = (n: Node) => n.equipment.filter(q => q !== 'floor' && q !== 'wall' && !state.settings.equipment.includes(q)).map(q => equipmentName(q).toLowerCase())

/** What equipment a needed exercise takes, in plain words. Empty for floor and wall work. */
export const needsKit = (n: Node) => {
  const gear = n.equipment.filter(q => q !== 'floor' && q !== 'wall').map(q => equipmentName(q).toLowerCase())
  const no = lacking(n)
  return gear.length ? `needs ${gear.join(' and ')}${no.length ? `; you have not ticked ${no.join(' and ')}` : ''}` : ''
}

/**
 * Has this requirement been dealt with, as far as the engine's answer tells us? Mastered is. A locked node names what still holds it
 * in `missing`. A node in training has all of them met, unless it was opened early, when only the mastered ones are certain.
 */
export function met(required: string, s: NodeState, states: ReadonlyMap<string, NodeState>): boolean {
  if (states.get(required)?.state === 'Mastered') return true
  return s.state === 'Locked' ? !holds(required, s.missing) : !s.early
}
/** A requirement holds a node back when it, or a step before it, is in the `missing` list. */
function holds(required: string, missing: readonly string[], seen = new Set<string>()): boolean {
  if (missing.includes(required)) return true
  if (seen.has(required)) return false
  seen.add(required)
  return !!node(required)?.requires.some(r => holds(r, missing, seen))
}

export const Progress = ({ percent, label }: { percent: number; label: string }) =>
  <div class="progress"><div class="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><i style={`width:${percent}%`} /></div><b class="num">{percent}%</b></div>

/** "Train anyway" for a locked exercise, with a confirmation, and the way back for one opened early. */
export function TrainAnyway({ id, s }: { id: string; s: NodeState }) {
  const [asking, setAsking] = useState(false), [failed, setFailed] = useState(false)
  const chosen = state.overrides.some(o => o.exerciseId === id && o.state === 'Training' && o.reason === 'User')
  if (chosen && s.state === 'Training') return <div class="anyway">
    <p>You chose to train this before unlocking it.</p>
    <button class="btn" onClick={() => void removeOverride(id).then(ok => setFailed(!ok))}>Undo train anyway</button>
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
