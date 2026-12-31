import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'preact/hooks'
import type { SessionEvent, SetLog, Step } from '../../contract.ts'
import { nameOf, node } from '../../content.ts'
import { buzz, cue, keepAwake, unlockSound } from '../../device/index.ts'
import { go } from '../../router.ts'
import { ask, dayOf, deleteSet, endSession, keepNote, lastActive, logSet, logSets, noteSession, sendEvent, state, useApp, type NewSet } from '../../state.ts'
import { Mark } from '../../ui/Brand.tsx'
import { Icon, Ring, Sheet, Stepper, amount, clock } from '../../ui/kit.tsx'
import type { Live } from '../../storage/db.ts'
import { ExerciseMedia, hasMedia } from '../../video/ExerciseMedia.tsx'
import { Arena, SHOWN } from './Arena.tsx'
import { Ending } from './Ending.tsx'
import { Finish } from './Finish.tsx'
import { FullLog, QuickLog } from './SetEditor.tsx'
import { SwapSheet } from './SwapSheet.tsx'
import { doneValue, endedAt, isHold, lastOf, nextRound, phases, setId, stepId, workFrom } from './log.ts'
import './session.css'

/** After a step changes, the big button ignores taps for this long, so a double tap cannot skip the next step. */
const GUARD_MS = 400
const rounds = (p: Step) => (p.block === 'Straight' ? `Set ${p.round + 1} of ${p.rounds}` : p.block === 'Emom' ? `Minute ${p.round + 1} of ${p.rounds}` : p.block === 'Amrap' ? 'As many rounds as you can' : `Round ${p.round + 1} of ${p.rounds}`)
const sideText = (p: Step) => (p.side === 'Both' ? (node(p.exerciseId)?.perSide ? ', each side' : '') : `, ${p.side.toLowerCase()} side`)

/** The live workout. The engine decides what comes next; this screen shows it, makes the sounds and saves the sets. */
export default function SessionScreen() {
  /** ended before the last set. The workout is already closed and saved; this is only what its last page shows. */
  const [stopped, setStopped] = useState<Live | null>(null)
  const app = useApp(), live = app.live ?? stopped, s = live?.session, step = s?.steps[s.index]
  const [now, setNow] = useState(Date.now()), [, redraw] = useReducer((n: number) => n + 1, 0)
  const [picked, setPicked] = useState<{ key: string; n: number } | null>(null), [saves, setSaves] = useState(0)
  const [video, setVideo] = useState<'shut' | 'open' | 'hidden'>('shut'), drawer = useRef<HTMLDivElement>(null), [sheet, setSheet] = useState<'end' | 'swap' | 'last' | null>(null)
  const [awake, setAwake] = useState(true), [said, setSaid] = useState('')
  const [editing, setEditing] = useState(''), busy = useRef(false), failedAt = useRef(0), loads = useRef(app.loads)
  const drafts = useRef(new Map<string, SetLog>()), changedAt = useRef(0), played = useRef(''), warned = useRef(-1), anchor = useRef<{ index: number; at: number } | null>(null)

  const current = (id: string) => drafts.current.get(id) ?? state.sets.find(x => x.id === id)
  const mine = () => state.sets.filter(x => x.sessionId === live?.sessionId).map(x => drafts.current.get(x.id) ?? x)

  // another tab's work replaces what was typed here but never saved
  if (loads.current !== app.loads) { loads.current = app.loads; drafts.current.clear() }

  /** The set to save for a step. Saving the same step again replaces it and keeps what was said about it. */
  function row(p: Step, id: string, exerciseId: string, value: number, atMs: number, more: Partial<SetLog> = {}): NewSet[] {
    const l = state.live; if (!l || value <= 0) return []
    const old = current(id), same = old?.exerciseId === exerciseId ? old : undefined
    return [{ id, sessionId: l.sessionId, exerciseId, measure: p.measure, value, side: p.side, tempo: same ? same.tempo : p.tempo, load: { kind: 'None', amount: 0 }, rpe: same?.rpe ?? 0, form: same?.form ?? 'Clean', note: same?.note ?? '', atMs, day: dayOf(l.session.startedAtMs), ...more }]
  }
  /** False when nothing was saved, so the workout must stay where it is. */
  async function record(rows: NewSet[]): Promise<boolean> {
    if (!rows.length) return true
    if (!await logSets(rows)) { failedAt.current = Date.now(); return false }
    for (const r of rows) drafts.current.delete(r.id!)
    setSaves(n => n + rows.length); return true
  }

  /** One event: save any set it finishes first, then move the session on. */
  async function apply(e: SessionEvent, t: number, chosen: number | null): Promise<boolean> {
    const l = state.live; if (!l) return false
    const was = l.session
    const { effects } = ask('session.step', { session: was, event: e, nowMs: t })
    const rows = effects.flatMap(f => {
      if (typeof f !== 'object') return []
      const i = f.WorkEnded.index, p = was.steps[i]!
      // an AMRAP is logged round by round, never when its time runs out
      return p.block === 'Amrap' ? [] : row(p, setId(state.sets, l.sessionId, p), p.exerciseId, doneValue(was, p, e === 'Done' ? t : null, i === was.index ? chosen : null), e === 'Done' ? t : endedAt(was, i))
    })
    // another tab may have moved the workout on while the set was being saved
    if (!await record(rows) || state.live?.session !== was) return false
    sendEvent(e, t)
    if (e === 'Resume') anchor.current = { index: state.live!.session.index, at: t }
    if (effects.some(f => f === 'StepChanged' || f === 'SessionFinished')) {
      // several steps passed while the phone slept make one sound, not one each
      const quiet = e === 'Tick' && Date.now() - changedAt.current < 500
      changedAt.current = e === 'Tick' ? Date.now() : t
      if (!quiet && state.settings.sound) cue('Go')
      if (!quiet && state.settings.haptics) buzz([60, 40, 60])
    }
    return true
  }
  /** A hold in a plain block, or the time to get ready for one: nobody may be there to do it. */
  const holdAt = (q = state.live?.session) => { const p = q?.steps[q.index]; return q?.status === 'Running' && p && p.kind !== 'Rest' && p.block !== 'Tabata' && isHold(p) ? q : null }
  /** With automatic rest off, rests are passed over at once. A Tabata rest is part of the interval, so it stays. */
  async function passRests(direction: 'Skip' | 'Back') {
    let passed = false
    for (let l = state.live; l && !state.settings.autoRest && l.session.status !== 'Finished'; l = state.live) {
      const p = l.session.steps[l.session.index], coming = workFrom(l.session, l.session.index)?.block
      // a Tabata or an EMOM runs on its own clock, so the rest before it stays, or it would start at once
      if (p?.kind !== 'Rest' || p.block === 'Tabata' || coming === 'Tabata' || coming === 'Emom' || !await apply(direction, Date.now(), null)) break
      passed = true
    }
    // a hold must not start by itself where the rest was, or it would be logged with nobody doing it
    const hold = passed ? holdAt() : null
    if (hold?.steps[hold.index]!.kind === 'Work') await apply('Pause', hold.stepStartedAtMs, null)
  }
  async function act(e: SessionEvent, chosen: number | null) {
    const now = Date.now(), was = state.live?.session; if (!was) return
    // with automatic rest off the clock runs only to the end of this step, so a sleeping phone starts no new hold
    const t = e === 'Tick' && !state.settings.autoRest && was.endsAtMs ? Math.min(now, was.endsAtMs) : now
    // if the clock ran out before this tap landed, the clock wins and the tap is dropped
    if (e !== 'Tick' && was.status === 'Running' && was.endsAtMs && now >= was.endsAtMs) {
      await act('Tick', null)
      if (failedAt.current >= now || state.live?.session.index !== was.index || state.live.session.status !== was.status) return
    }
    const l = state.live!, p = l.session.steps[l.session.index]
    if (e === 'RoundDone' && p?.block === 'Amrap' && p.kind === 'Work' && l.session.status === 'Running') {
      const id = stepId(l.sessionId, p), round = nextRound(mine(), id, l.session.roundsDone)
      if (!await record(p.items.flatMap((item, i) => row({ ...p, measure: item.measure, tempo: item.tempo }, `${id}:${round}:${i}`, item.exerciseId, item.target, t)))) return
      changedAt.current = t
      if (state.settings.haptics) buzz(60)
    }
    if (!await apply(e, t, chosen)) return
    await passRests(e === 'Back' ? 'Back' : 'Skip')
    // a step that was over before it could be seen waits, with its full time, to be started
    const late = !state.settings.autoRest && e === 'Tick' ? holdAt() : null
    if (late?.endsAtMs && now >= late.endsAtMs) await apply('Pause', late.stepStartedAtMs, null)
    setNow(Date.now())
  }
  /** One event at a time: while a set is being saved, further taps and ticks are dropped. */
  async function alone(work: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    try { await work() } finally { busy.current = false }
  }
  const send = (e: SessionEvent, chosen: number | null = null) => void alone(() => act(e, chosen))

  const into = (p: Step, t: number) => {
    const q = state.live!.session
    if (p.durationMs) return p.durationMs - (q.endsAtMs - t)
    return t - (anchor.current?.index === q.index ? anchor.current.at : q.stepStartedAtMs)
  }
  function beat() {
    const t = Date.now(), p = state.live?.session, q = p?.steps[p.index]; setNow(t); if (!p || !q || p.status !== 'Running') return
    // after a failed save the clock waits a little before it tries again
    if (p.endsAtMs && t >= p.endsAtMs) { if (t - failedAt.current >= 3_000) send('Tick'); return }
    const at = into(q, t), inRep = q.repMs && !q.durationMs ? at % q.repMs : at
    const due = q.cues.findLast(c => c.atMs <= inRep && inRep - c.atMs < 250)
    if (!due) return
    const key = `${p.index}:${due.atMs}:${q.repMs ? Math.floor(at / q.repMs) : 0}`
    if (key === played.current) return
    played.current = key
    if (state.settings.sound) cue(due.sound)
    if (due.sound === 'Tick' && state.settings.haptics) buzz(30)
  }
  // one interval for the life of the screen; it always calls the newest beat
  const onBeat = useRef(beat); onBeat.current = beat
  useEffect(() => {
    const run = () => onBeat.current(), id = setInterval(run, 100)
    document.addEventListener('visibilitychange', run)
    void alone(() => passRests('Skip')); run()
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', run) }
  }, [])
  useEffect(() => { keepAwake(true, setAwake).then(setAwake); return () => { void keepAwake(false) } }, [])

  // one polite announcement: each step, 10 seconds left, and the end
  useEffect(() => {
    if (!s || !step) return
    if (s.status === 'Finished') return setSaid('Workout finished.')
    // the number makes two steps alike in everything else sound different, so the second is read out too
    const coming = workFrom(s, s.index), which = coming && coming.block !== 'Amrap' ? `, ${coming.block === 'Straight' ? 'set' : coming.block === 'Emom' ? 'minute' : 'round'} number ${coming.round + 1}` : ''
    const what = step.block === 'Amrap' ? 'as many rounds as you can' : `${nameOf(step.exerciseId)}, ${amount(step.target, step.measure)}${sideText(step)}${which}`
    setSaid(step.kind === 'Rest' ? `Resting. Coming up: ${what}.` : step.kind === 'GetReady' ? `Get ready: ${what}.` : `Go: ${what}.`)
  }, [s?.index, s?.status === 'Finished', step?.exerciseId])
  const left = !s ? 0 : s.status === 'Paused' ? s.leftMs : s.endsAtMs ? Math.max(0, s.endsAtMs - now) : 0
  useEffect(() => {
    if (s?.status !== 'Running' || !step || step.durationMs <= 10_000 || !left || left > 10_000 || warned.current === s.index) return
    warned.current = s.index; setSaid('10 seconds left.')
  }, [left])

  // a swap list opened for one exercise must not change the next one
  useLayoutEffect(() => { setSheet(x => (x === 'swap' ? null : x)) }, [live?.sessionId, step?.blockIndex, step?.itemIndex])

  if (!live || !s || !step) return <main class="page"><h1>No workout running</h1><a class="btn main" href="#/">Go back</a></main>

  const sets = mine(), last = lastOf(sets)
  const edit = (id: string, patch: Partial<SetLog>) => {
    const old = current(id); if (!old) return
    const next = { ...old, ...patch }; drafts.current.set(id, next); redraw(0)
    void logSet(next).then(ok => { if (ok && drafts.current.get(id) === next) drafts.current.delete(id) })
  }
  const remove = () => { drafts.current.delete(editing); setSheet(null); void deleteSet(editing) }
  const roundsSaved = step.block === 'Amrap' ? nextRound(sets, stepId(live.sessionId, step), s.roundsDone) : 0
  const announce = <p class="vh" aria-live="polite">{said}</p>
  // the sheet stays with the set it was opened for, even when a newer one is saved meanwhile
  const edited = sheet === 'last' ? current(editing) : undefined
  const lastSheet = edited && <Sheet title={`Last set: ${nameOf(edited.exerciseId)}`} onClose={() => setSheet(null)}><FullLog key={edited.id} set={edited} onEdit={patch => edit(edited.id, patch)} onDelete={remove} /></Sheet>
  const leave = async (status: 'Done' | 'Stopped', note = '') => { if (await endSession(status, note)) go('') }
  /** Saves and closes the workout at once. If anything was done, it still gets its ending. */
  const stop = async () => { const l = state.live, some = sets.length > 0; if (!l || !await endSession('Stopped', l.note?.trim())) return; if (some) { setSheet(null); setVideo('shut'); setStopped(l) } else go('') }

  // the open drawer stays open from step to step, but a step with nothing to watch has no drawer
  const media = !!step && hasMedia(step.exerciseId), watching = video === 'open' && media
  // A closed drawer keeps its place and speed. A YouTube player is taken away instead: it must never play where it cannot be seen.
  const closed = () => (drawer.current?.querySelector('iframe') ? 'shut' : 'hidden')
  const toggleVideo = () => setVideo(watching ? closed() : 'open')
  // the same when a sheet opens, as nothing may cover the player
  const open = (name: 'end' | 'swap' | 'last') => { if (watching && closed() === 'shut') setVideo('shut'); if (name === 'last' && last) setEditing(last.id); setSheet(name) }

  if (s.status === 'Finished' || stopped) {
    return <Ending><main class="page session-done">{announce}<Finish sets={sets} sessionId={live.sessionId} tookMs={lastActive(live, sets) - s.startedAtMs} note={live.note ?? ''} onNote={note => { if (stopped) setStopped({ ...stopped, note }); else keepNote(note) }} onFinish={note => (stopped ? void noteSession(stopped.sessionId, note).then(ok => { if (ok) go('') }) : leave('Done', note))} onEditLast={() => open('last')} />{lastSheet}</main></Ending>
  }

  const { kind, block } = step, work = kind === 'Work', paused = s.status === 'Paused', timed = step.durationMs > 0
  const amrap = work && block === 'Amrap', tabata = work && block === 'Tabata', emom = work && block === 'Emom'
  const next = workFrom(s, s.index + (work ? 1 : 0))
  const key = `${s.index}:${step.exerciseId}:${step.target}`, stored = work ? current(setId(state.sets, live.sessionId, step)) : undefined
  const value = picked?.key === key ? picked.n : stored?.exerciseId === step.exerciseId ? stored.value : step.target
  const counting = work && step.measure === 'Reps' && !amrap && !tabata && !(emom && s.done)
  const tempo = work && step.repMs ? phases(step.cues, step.repMs, paused ? 0 : into(step, now)) : null
  const canSwap = block !== 'Amrap' && workFrom(s, s.index)?.block !== 'Amrap'

  const works = s.steps.filter(p => p.kind === 'Work').length
  const partDone = work && (block === 'Amrap' || block === 'Tabata') ? 1 - left / step.durationMs : emom && s.done ? 1 : 0
  const build = Math.round(Math.max(.12, (s.steps.slice(0, s.index).filter(p => p.kind === 'Work').length + partDone) / Math.max(1, works)) * 100) / 100

  const title = kind === 'Rest' ? 'Rest' : kind === 'GetReady' ? 'Get ready' : amrap ? 'AMRAP' : nameOf(step.exerciseId)
  const about = work ? `${rounds(step)}${sideText(step)}` : `${next && next.block !== 'Straight' && next.block !== 'Amrap' ? `${rounds(next)}. ` : ''}Next: ${next?.block === 'Amrap' ? 'as many rounds as you can' : `${nameOf(step.exerciseId)}, ${amount(step.target, step.measure)}${sideText(step)}`}`
  const after = work && (block === 'Superset' || block === 'Circuit' || tabata || emom) && next ? `Then ${nameOf(next.exerciseId)}` : ''
  const shown = timed ? clock(left) : String(value)

  const tap = (f: () => void) => () => { unlockSound(); if (Date.now() - changedAt.current >= GUARD_MS) f() }
  const pause = () => { unlockSound(); send(paused ? 'Resume' : 'Pause') }
  // waiting at the start of a hold because the rest before it was passed over
  const waiting = work && paused && !app.settings.autoRest && isHold(step) && s.leftMs === step.durationMs
  const dock = tabata || waiting ? { label: paused ? 'Resume' : 'Pause', off: false, run: pause }
    : amrap ? { label: 'Round done', off: paused, run: tap(() => send('RoundDone')) }
    : emom ? { label: 'Done', off: paused || s.done, run: tap(() => send('Done', value)) }
    : work ? { label: 'Complete set', off: paused, run: tap(() => send('Done', value)) }
    : { label: 'Skip', off: false, run: tap(() => send('Skip')) }

  const number = <>
    {timed ? <div class={`big-num num${shown.length > 4 ? ' long' : ''}`} role="timer" aria-label="Time left">{shown}</div> : <div class="big-num num">{shown}</div>}
    <div class="under">{paused ? 'Paused' : timed ? (emom && s.done ? 'to the next minute' : work && step.measure === 'Seconds' ? 'hold' : tabata ? 'work' : '') : 'reps'}</div>
  </>
  /** What the character does right now. It asks the clock itself, because it draws far more often than this page. */
  const scene = () => {
    const q = state.live?.session, p = q?.steps[q.index]
    if (!q || !p || q.status === 'Finished' || stopped) return { act: 'still' as const, move: '', into: 0, tempo: null }
    const act = p.kind === 'Rest' ? 'rest' as const : p.kind === 'GetReady' || q.status !== 'Running' ? 'ready' as const : SHOWN.has(p.exerciseId) && p.block !== 'Amrap' ? 'move' as const : 'still' as const
    return { act, move: p.exerciseId, into: into(p, Date.now()), tempo: p.tempo }
  }

  return <main class={`page session${watching ? ' watching' : ''}`} onPointerDown={unlockSound}>
    {announce}
    <div class="top head"><div style="flex:1"><h1>{title}</h1><p class="soft">{about}</p>{after && <p class="soft small">{after}</p>}</div><button class="btn" onClick={() => open('end')}>End</button></div>
    <div class="session-body">
      {/* somebody with a character sees the fight, unless a video is open in its place; anybody else sees the ring */}
      {!app.settings.look ? <div class={`stage ${kind.toLowerCase()}`}>
        <div class="forge"><Mark build={build} beat={saves} size={320} /></div>
        <Ring size={320} value={timed ? left / step.durationMs : s.index / s.steps.length} tone={kind === 'Rest' ? 'var(--gold)' : 'var(--red)'}>{number}</Ring>
      </div> : watching ? <div class="count alone">{number}</div> : <Arena now={scene} saves={saves}>{number}</Arena>}
      <div class="info">
        {video !== 'shut' && <div ref={drawer} hidden={!watching}><ExerciseMedia exerciseId={step.exerciseId} compact /></div>}
        {tempo && <div class="tempo" role="group" aria-label="Tempo">{tempo.list.map((p, i) => <span class={i === tempo.at && !paused ? 'on' : ''} aria-current={i === tempo.at && !paused ? 'step' : undefined}>{p.word} <b class="num">{i === tempo.at && !paused ? tempo.now!.count : p.sec}</b></span>)}</div>}
        {counting && <Stepper label="Reps done" value={value} onChange={n => setPicked({ key, n })} />}
        {emom && step.measure === 'Reps' && !s.done && <p class="soft center">Aim for {amount(step.target, step.measure)} inside this minute.</p>}
        {emom && s.done && <p class="center">Done. Breathe until the next minute starts.</p>}
        {tabata && <p class="center">{step.measure === 'Reps' ? `Aim for ${amount(step.target, step.measure)}.` : 'Hold until the time is up.'}</p>}
        {amrap && <section class="panel">
          <p class="rounds">Rounds done: <b class="num">{roundsSaved}</b></p>
          <ul class="round-items">{step.items.map(i => <li><span>{nameOf(i.exerciseId)}{i.perSide ? ', each side' : ''}</span><b class="num">{amount(i.target, i.measure)}</b></li>)}</ul>
        </section>}
        {stored && !(emom && s.done) && <p class="center soft small">Already saved: {amount(stored.value, stored.measure)}. Finishing this step again replaces it.</p>}
        {kind === 'Rest' && <div class="row fill"><button class="btn" onClick={() => send({ AddRest: { sec: -15 } })}>-15 s</button><button class="btn" onClick={() => send({ AddRest: { sec: 15 } })}>+15 s</button></div>}
        {kind === 'Rest' && last && <QuickLog set={last} onEdit={patch => edit(last.id, patch)} />}
        {!awake && <p class="soft small">Your phone will not let us keep the screen on. Turn off screen lock for this workout, or you may miss the beeps.</p>}
      </div>
    </div>
    <div class="controls">
      <button class="btn" onClick={() => send('Back')} disabled={s.index === 0}><Icon name="back" />Back</button>
      {tabata || waiting ? <span /> : <button class="btn" onClick={pause}><Icon name={paused ? 'play' : 'pause'} fill={paused} />{paused ? 'Resume' : 'Pause'}</button>}
      {dock.label === 'Skip' ? <span /> : <button class="btn" onClick={tap(() => send('Skip'))}><Icon name="next" />Skip</button>}
      <button class="btn" disabled={!canSwap} onClick={() => open('swap')}><Icon name="swap" />Swap</button>
      <button class="btn" disabled={!last} onClick={() => open('last')}>Edit last set</button>
      {media ? <button class="btn" aria-pressed={watching} onClick={toggleVideo}><Icon name="video" />Video</button> : <span />}
    </div>
    <div class="dock"><button class="btn main big" disabled={dock.off} onClick={dock.run}>{dock.label}</button></div>
    {sheet === 'end' && <Sheet title="End this workout?" onClose={() => setSheet(null)}><p>The sets you finished are already saved.</p><button class="btn main big" onClick={() => void stop()}>End workout</button></Sheet>}
    {sheet === 'swap' && canSwap && <SwapSheet id={step.exerciseId} tempo={workFrom(s, s.index)?.tempo ?? null} onClose={() => setSheet(null)} onSwap={Swap => { setSheet(null); send({ Swap }) }} />}
    {lastSheet}
  </main>
}
