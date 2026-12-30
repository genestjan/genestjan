import { useEffect, useRef, useState } from 'preact/hooks'
import { PROGRAMS, nameOf } from '../../content.ts'
import { unlockSound } from '../../device/index.ts'
import { EngineError } from '../../engine/client.ts'
import { go, href } from '../../router.ts'
import { ask, deleteRoutine, saveRoutine, startSession, state, useApp } from '../../state.ts'
import { ExercisePicker } from '../../ui/Exercise.tsx'
import { Icon, Sheet } from '../../ui/kit.tsx'
import { BlockCard, type Fault } from './BlockCard.tsx'
import { RowTools } from './fields.tsx'
import { forget, keep, kept } from './keep.ts'
import { KINDS, copyBlock, key, moved, newBlock, newDay, newItem, toDay, toDraft, toProgram, type DBlock, type DDay, type Draft } from './model.ts'
import './builder.css'

/** A routine of the user's, a copy of a ready-made program, or an empty one. */
function open(id?: string): { draft: Draft; saved: string; back?: boolean } | null {
  const edits = kept(id ?? ''); if (edits) return { ...edits, back: true }
  const mine = state.routines.find(r => r.id === id)
  if (mine) { const draft = toDraft(mine); return { draft, saved: JSON.stringify(toProgram(draft)) } }
  const program = PROGRAMS.find(p => p.id === id)
  if (program) return { draft: toDraft({ ...program, id: crypto.randomUUID(), name: `${program.name} (my copy)` }), saved: '' }
  if (id) return null
  const draft: Draft = { id: crypto.randomUUID(), name: '', goal: '', level: 1, daysPerWeek: 0, equipment: [], days: [newDay(1)] }
  return { draft, saved: JSON.stringify(toProgram(draft)) }
}

/** Asks the engine about each block on its own, so every fault shows next to its block. */
function check(day: DDay): { faults: Record<string, Fault>; minutes: number; sets: number } {
  const faults: Record<string, Fault> = {}, plain = toDay(day)
  const refusal = (e: unknown): Fault => {
    if (!(e instanceof EngineError)) throw e
    const item = /items\[(\d+)\]/.exec(e.problem.path)
    return { item: item ? Number(item[1]) : null, message: e.problem.message }
  }
  plain.blocks.forEach((b, i) => { try { ask('session.plan', { day: { name: plain.name, blocks: [b] } }) } catch (e) { faults[day.blocks[i]!.key] = refusal(e) } })
  if (Object.keys(faults).length) return { faults, minutes: 0, sets: 0 }
  const plan = ask('session.plan', { day: plain })
  return { faults, minutes: plan.estimateSec ? Math.max(1, Math.round(plan.estimateSec / 60)) : 0, sets: plan.workSets }
}
const bad = (day: DDay) => Object.keys(check(day).faults).length > 0
/** A backup with a longer routine cannot be restored (the engine's limit). */
const MAX_BLOCKS = 200, TOO_LONG = `A routine can have at most ${MAX_BLOCKS} blocks. Delete some first.`

export default function BuilderScreen({ id }: { id?: string }) {
  const app = useApp()
  const [first] = useState(() => open(id))
  const [draft, setDraft] = useState<Draft | null>(first?.draft ?? null), [savedAs, setSavedAs] = useState(first?.saved ?? '')
  const [at, setAt] = useState(0), [adding, setAdding] = useState<string | null>(null), [undo, setUndo] = useState<{ what: string; draft: Draft; at: number } | null>(null)
  const [sheet, setSheet] = useState<'leave' | 'delete' | 'busy' | null>(null), [said, setSaid] = useState(''), [problem, setProblem] = useState('')
  // edits are kept under the address that brings them back; after the first save that is the routine's own
  const [place, setPlace] = useState(id ?? '')
  useEffect(() => { if (!draft) return; if (JSON.stringify(toProgram(draft)) !== savedAs) keep(place, { draft, saved: savedAs }); else forget(place) }, [draft, savedAs, place])
  const refocus = useRef<string | null>(null)
  useEffect(() => { if (!refocus.current) return; document.querySelector<HTMLElement>(`[data-f="${refocus.current}"]`)?.focus(); refocus.current = null })

  if (!draft) return <main class="page"><h1>Routine not found</h1><p>It may have been deleted.</p><a class="btn main" href={href('builder')}>Make a new routine</a><a class="btn" href="#/">Go back</a></main>

  const stored = app.routines.some(r => r.id === draft.id), dirty = JSON.stringify(toProgram(draft)) !== savedAs
  const dayAt = Math.min(at, draft.days.length - 1), day = draft.days[dayAt]!, checked = check(day)
  const blocks = draft.days.reduce((n, d) => n + d.blocks.length, 0)

  const change = (next: Draft) => { setDraft(next); setUndo(null); setProblem('') }
  const setDay = (next: DDay) => change({ ...draft, days: draft.days.with(dayAt, next) })
  /** A delete keeps the routine as it was, until the next change. */
  const removed = (next: Draft, what: string, nextAt = dayAt) => { setUndo({ what, draft, at: dayAt }); setDraft(next); setAt(nextAt); setProblem(''); setSaid(`${what} deleted.`) }
  const without = (list: DBlock[]) => ({ ...draft, days: draft.days.with(dayAt, { ...day, blocks: list }) })
  const setBlocks = (list: DBlock[]) => change(without(list))

  /** Whether this many more blocks fit; says so when they do not. */
  const room = (more: number) => { if (blocks + more <= MAX_BLOCKS) return true; setProblem(TOO_LONG); return false }
  async function save(): Promise<boolean> {
    const broken = draft!.days.findIndex(bad)
    const fault = blocks > MAX_BLOCKS ? TOO_LONG : !draft!.name.trim() ? 'Give the routine a name.' : broken >= 0 ? `Fix the marked blocks in ${draft!.days[broken]!.name || `day ${broken + 1}`}.` : ''
    if (fault) { setProblem(fault); return false }
    const row = toProgram(draft!)
    if (!await saveRoutine(row)) return false
    forget(place); setPlace(row.id); setSavedAs(JSON.stringify(row)); setUndo(null); setSaid('Routine saved.')
    // the address now names this routine, so a reload opens it and never makes a second copy
    // (replaced quietly: the screen stays where it is)
    history.replaceState(null, '', href('builder', row.id))
    return true
  }
  async function start(replace = false) {
    unlockSound()
    if (state.live && !replace) return setSheet('busy')
    setSheet(null)
    if ((dirty || !stored) && !await save()) return
    const row = toProgram(draft!)
    await startSession(row.days[dayAt]!, row.id, dayAt)
  }

  return <main class={`page wide builder${app.live ? ' busy' : ''}`}>
    <p class="vh" aria-live="polite">{said}</p>
    <div class="top"><button class="btn plain" aria-label="Back" onClick={() => (dirty ? setSheet('leave') : go(''))}><Icon name="back" /></button><h1>{stored ? 'Edit routine' : 'New routine'}</h1><span class="soft small">{dirty ? 'Not saved' : stored ? 'Saved' : ''}</span></div>
    {first?.back && dirty && <p class="soft">Your unsaved changes are back.</p>}
    <div class="cols">
      <div class="col">
        <label class="field">Routine name<input type="text" maxLength={80} value={draft.name} onInput={e => change({ ...draft, name: e.currentTarget.value })} autocomplete="off" /></label>
        <div class="chips" role="group" aria-label="Days">
          {draft.days.map((d, i) => <button class="chip" key={d.key} aria-pressed={i === dayAt} onClick={() => setAt(i)}>{d.name || `Day ${i + 1}`}</button>)}
          <button class="chip" disabled={draft.days.length >= 14} onClick={() => { change({ ...draft, daysPerWeek: 0, days: [...draft.days, newDay(draft.days.length + 1)] }); setAt(draft.days.length) }}>Add day</button>
        </div>
        <section class="panel" aria-label="This day">
          <label class="field">Day name<input type="text" maxLength={40} value={day.name} onInput={e => setDay({ ...day, name: e.currentTarget.value })} autocomplete="off" /></label>
          <RowTools name="day" id={day.key} first={dayAt === 0} last={dayAt === draft.days.length - 1}
            onMove={by => { change({ ...draft, days: moved(draft.days, dayAt, by) }); setAt(dayAt + by); refocus.current = `${day.key}:${by}`; setSaid(`Day moved to place ${dayAt + by + 1} of ${draft.days.length}.`) }}
            onCopy={() => { if (!room(day.blocks.length)) return; change({ ...draft, daysPerWeek: 0, days: draft.days.toSpliced(dayAt + 1, 0, { key: key(), name: `${day.name} copy`, blocks: day.blocks.map(copyBlock) }) }); setAt(dayAt + 1) }}
            onDelete={() => removed({ ...draft, daysPerWeek: 0, days: draft.days.length > 1 ? draft.days.toSpliced(dayAt, 1) : [newDay(1)] }, day.name || 'Day', Math.max(0, dayAt - 1))} />
          <p class="estimate">{Object.keys(checked.faults).length ? 'Fix the marked blocks to see the time.' : checked.sets ? <>About <b class="num">{checked.minutes} min</b>, <b class="num">{checked.sets}</b> {checked.sets === 1 ? 'set' : 'sets'}</> : 'Add a block and an exercise to begin.'}</p>
          <button class="btn main big" disabled={!checked.sets} onClick={() => void start()}>Start {day.name || 'this day'}</button>
        </section>
      </div>
      <div class="col">
        <ol class="blocks">{day.blocks.map((b, i) => <BlockCard key={b.key} block={b} index={i} count={day.blocks.length} fault={checked.faults[b.key]} edit={{
          set: next => setBlocks(day.blocks.with(i, next)),
          move: by => { setBlocks(moved(day.blocks, i, by)); refocus.current = `${b.key}:${by}`; setSaid(`Block moved to place ${i + by + 1} of ${day.blocks.length}.`) },
          copy: () => { if (room(1)) setBlocks(day.blocks.toSpliced(i + 1, 0, copyBlock(b))) },
          remove: () => removed(without(day.blocks.toSpliced(i, 1)), `Block ${i + 1}`),
          removed: (next, what) => removed(without(day.blocks.with(i, next)), what),
          add: () => setAdding(b.key), said: setSaid, focus: f => { refocus.current = f },
        }} />)}</ol>
        <section class="panel" aria-label="Add a block">
          <h2>Add a block</h2>
          <div class="kinds">{KINDS.map(([kind, label]) => <button class="btn" disabled={blocks >= MAX_BLOCKS} onClick={() => { setBlocks([...day.blocks, newBlock(kind, app.settings.restSec)]); setSaid(`${label} block added.`) }}><Icon name="plus" />{label}</button>)}</div>
        </section>
      </div>
    </div>
    {undo && <div class="undo"><span>Deleted {undo.what}.</span><button class="btn" onClick={() => { setDraft(undo.draft); setAt(undo.at); setUndo(null); setSaid(`${undo.what} is back.`) }}>Undo</button></div>}
    <div class="savebar">
      {problem && <p class="fault" role="alert">{problem}</p>}
      <div class="row fill">{stored && <button class="btn" onClick={() => setSheet('delete')}>Delete routine</button>}<button class="btn main" disabled={!dirty && stored} onClick={() => void save()}>Save</button></div>
    </div>
    {adding && <ExercisePicker onClose={() => setAdding(null)} onPick={x => {
      setBlocks(day.blocks.map(b => (b.key === adding ? { ...b, items: [...b.items, newItem(x, b.kind, app.settings.restSec)] } : b)))
      setAdding(null); setSaid(`${nameOf(x)} added.`)
    }} />}
    {sheet === 'leave' && <Sheet title="Leave without saving?" onClose={() => setSheet(null)}><p>Your changes to this routine will be lost.</p><button class="btn big" onClick={() => { forget(place); go('') }}>Leave without saving</button><button class="btn main big" onClick={() => setSheet(null)}>Keep editing</button></Sheet>}
    {sheet === 'delete' && <Sheet title="Delete this routine?" onClose={() => setSheet(null)}><p>Workouts you already logged are kept.</p><button class="btn main big" onClick={() => void deleteRoutine(draft.id).then(ok => { if (ok) { forget(place); go('') } })}>Delete</button></Sheet>}
    {sheet === 'busy' && <Sheet title="A workout is already running" onClose={() => setSheet(null)}><p>Starting this one ends it. The sets you finished stay saved.</p><a class="btn main big" href={href('session')}>Return to that workout</a><button class="btn big" onClick={() => void start(true)}>Start this one</button></Sheet>}
  </main>
}
