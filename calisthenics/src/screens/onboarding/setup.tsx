/** The parts of setting up that More uses again: the baseline check, preferences and the result. */
import type { Ops, Override, Settings } from '../../contract.ts'
import { NODES, PROGRAMS, nameOf } from '../../content.ts'
import { href } from '../../router.ts'
import { ask, restore, state } from '../../state.ts'
import { readAll } from '../../storage/db.ts'
import { CATEGORIES } from '../../ui/Exercise.tsx'
import { suggestProgram } from '../today/plan.ts'
import './setup.css'

export type Answers = Record<'pushUps' | 'plankSec' | 'squats', { text: string; unknown: boolean }>
export const noAnswers = (): Answers => ({ pushUps: { text: '', unknown: false }, plankSec: { text: '', unknown: false }, squats: { text: '', unknown: false } })
const QUESTIONS: [keyof Answers, string][] = [['pushUps', 'Full push-ups in a row'], ['plankSec', 'Seconds you can hold a plank'], ['squats', 'Squats in a row']]
/** The labels of the questions still without an answer. */
export const unanswered = (a: Answers) => QUESTIONS.filter(([k]) => !a[k].unknown && !/^\d+$/.test(a[k].text.trim())).map(q => q[1])

export function BaselineFields({ value, onChange }: { value: Answers; onChange(v: Answers): void }) {
  return <>{QUESTIONS.map(([k, label]) => <div class="answer">
    <label class="field">{label}<input type="number" inputMode="numeric" min="0" step="1" disabled={value[k].unknown} value={value[k].unknown ? '' : value[k].text} onInput={e => onChange({ ...value, [k]: { text: e.currentTarget.value, unknown: false } })} /></label>
    <label class="tickbox"><input type="checkbox" aria-label={`I don't know: ${label}`} checked={value[k].unknown} onChange={e => onChange({ ...value, [k]: { ...value[k], unknown: e.currentTarget.checked } })} /><span>I don't know</span></label>
  </div>)}</>
}

export function Segments<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange(v: T): void }) {
  return <fieldset class="segments"><legend>{label}</legend><div>{options.map(([v, text]) => <button type="button" class="btn" aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>)}</div></fieldset>
}
export function Preferences({ value, onChange }: { value: Settings; onChange(p: Partial<Settings>): void }) {
  const onOff = (label: string, key: 'sound' | 'haptics') => <Segments label={label} value={value[key] ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onChange={v => onChange({ [key]: v === 'on' })} />
  return <>
    <Segments label="Theme" value={value.theme} options={[['dark', 'Dark'], ['light', 'Light'], ['system', 'Same as phone']]} onChange={theme => onChange({ theme })} />
    {onOff('Sound', 'sound')}
    {onOff('Vibration', 'haptics')}
  </>
}

/** Where the person starts, worked out by the engine. Nothing is saved yet. */
export function placement(answers: Answers) {
  const n = (k: keyof Answers, max: number) => answers[k].unknown ? 0 : Math.min(max, Number(answers[k].text) || 0)
  const data: Ops['place'][0] = { nodes: NODES, pushUps: n('pushUps', 1000), plankSec: n('plankSec', 3600), squats: n('squats', 1000) }
  return ask('place', data)
}
const baselineRows = (mastered: string[], kept: Override[]): Override[] =>
  mastered.filter(id => !kept.some(o => o.exerciseId === id)).map(exerciseId => ({ exerciseId, state: 'Mastered', atMs: Date.now(), reason: 'Baseline' }))

export function Result({ mastered }: { mastered: string[] }) {
  const kept = state.overrides.filter(o => o.reason === 'User')
  const done = new Set(ask('tree.states', { nodes: NODES, logs: state.sets, overrides: [...kept, ...baselineRows(mastered, kept)] }).states.filter(s => s.state === 'Mastered').map(s => s.id))
  const pick = suggestProgram(PROGRAMS, done)
  return pick && <section class="panel"><h2>A programme for you</h2><h3>{pick.program.name}</h3><p>{pick.reason}</p><p class="soft small">You can change it on the Today screen at any time.</p></section>
}
export function Starts({ starts, onOpen }: { starts: Ops['place'][1]['starts']; onOpen?: (id: string) => void }) {
  return <section class="panel"><h2>Where you start on each path</h2><div class="starts">{starts.map(s => <a class="btn start" href={href('exercise', s.exerciseId)} onClick={e => { if (onOpen) { e.preventDefault(); onOpen(s.exerciseId) } }}>
    <small class="soft">{CATEGORIES.find(c => c[0] === s.category)?.[1]}</small><b>{nameOf(s.exerciseId)}</b>
  </a>)}</div></section>
}

/**
 * Saves the settings, and when `mastered` is given replaces the earlier baseline marks with it.
 * Marks the person set themselves and logged sets stay as they are. All in one write.
 */
export async function saveSetup(patch: Partial<Settings>, mastered: string[] | null): Promise<boolean> {
  const data = await readAll(), settings = { ...state.settings, ...patch }
  const kept = data.overrides.filter(o => o.reason === 'User')
  return restore({ ...data, settings: [settings], overrides: mastered ? [...kept, ...baselineRows(mastered, kept)] : data.overrides })
}
