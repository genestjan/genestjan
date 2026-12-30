import { useEffect, useReducer, useRef, useState } from 'preact/hooks'
import type { SessionEvent, SetLog, Step } from '../../contract.ts'
import { nameOf, node } from '../../content.ts'
import { buzz, cue, keepAwake, unlockSound } from '../../device/index.ts'
import { go } from '../../router.ts'
import { ask, dayOf, deleteSet, endSession, lastActive, logSet, sendEvent, state, useApp } from '../../state.ts'
import { Mark } from '../../ui/Brand.tsx'
import { Icon, Ring, Sheet, Stepper, amount, clock } from '../../ui/kit.tsx'
import { ExerciseMedia } from '../../video/ExerciseMedia.tsx'
import { Finish } from './Finish.tsx'
import { FullLog, QuickLog } from './SetEditor.tsx'
import { SwapSheet } from './SwapSheet.tsx'
import { doneValue, endedAt, isHold, lastOf, loadText, nextRound, phases, setId, workFrom } from './log.ts'
import './session.css'

/** After a step changes, the big button ignores taps for this long, so a double tap cannot skip the next step. */
const GUARD_MS = 400
const rounds = (p: Step) => (p.block === 'Straight' ? `Set ${p.round + 1} of ${p.rounds}` : p.block === 'Emom' ? `Minute ${p.round + 1} of ${p.rounds}` : p.block === 'Amrap' ? 'As many rounds as you can' : `Round ${p.round + 1} of ${p.rounds}`)
const sideText = (p: Step) => (p.side === 'Both' ? (node(p.exerciseId)?.perSide ? ', each side' : '') : `, ${p.side.toLowerCase()} side`)

/** The live workout. The engine decides what comes next; this screen shows it, makes the sounds and saves the sets. */
export default function SessionScreen() {
  const app = useApp(), live = app.live, s = live?.session, step = s?.steps[s.index]
  const [now, setNow] = useState(Date.now()), [, redraw] = useReducer((n: number) => n + 1, 0)
  const [picked, setPicked] = useState<{ key: string; n: number } | null>(null), [saves, setSaves] = useState(0)
  const [video, setVideo] = useState<'shut' | 'open' | 'hidden'>('shut'), drawer = useRef<HTMLDivElement>(null), [sheet, setSheet] = useState<'end' | 'swap' | 'last' | null>(null)
  const [awake, setAwake] = useState(true), [said, setSaid] = useState('')
  const drafts = useRef(new Map<string, SetLog>()), changedAt = useRef(0), played = useRef(''), warned = useRef(-1), anchor = useRef<{ index: number; at: number } | null>(null)

  const current = (id: string) => drafts.current.get(id) ?? state.sets.find(x => x.id === id)
  const mine = () => state.sets.filter(x => x.sessionId === state.live?.sessionId).map(x => drafts.current.get(x.id) ?? x)

  /** Saves one set. Saving the same step again replaces it and keeps what was said about it. */
  function record(p: Step, id: string, exerciseId: string, value: number, atMs: number, more: Partial<SetLog> = {}) {
    const l = state.live; if (!l || value <= 0) return
    const old = current(id), same = old?.exerciseId === exerciseId ? old : undefined
    const before = state.sets.filter(x => x.exerciseId === exerciseId), loaded = lastOf(before.filter(x => x.sessionId === l.sessionId)) ?? lastOf(before)
    drafts.current.delete(id)
    void logSet({ id, sessionId: l.sessionId, exerciseId, measure: p.measure, value, side: p.side, tempo: same ? same.tempo : p.tempo, load: same?.load ?? loaded?.load ?? { kind: 'None', amount: 0 }, rpe: same?.rpe ?? 0, form: same?.form ?? 'Clean', note: same?.note ?? '', atMs, day: dayOf(l.session.startedAtMs), ...more })
    setSaves(n => n + 1)
  }

  /** One event: save any set it finishes first, then move the session on. */
  function apply(e: SessionEvent, t: number, chosen: number | null) {
    const l = state.live; if (!l) return
    const was = l.session
    const { effects } = ask('session.step', { session: was, event: e, nowMs: t })
    for (const f of effects) if (typeof f === 'object') {
      const i = f.WorkEnded.index, p = was.steps[i]!
      // an AMRAP is logged round by round, never when its time runs out
      if (p.block !== 'Amrap') record(p, setId(l.sessionId, p), p.exerciseId, doneValue(was, p, e === 'Done' ? t : null, i === was.index ? chosen : null), e === 'Done' ? t : endedAt(was, i))
    }
    sendEvent(e, t)
    if (e === 'Resume') anchor.current = { index: state.live!.session.index, at: t }
    if (effects.some(f => f === 'StepChanged' || f === 'SessionFinished')) {
      changedAt.current = t
      if (state.settings.sound) cue('Go')
      if (state.settings.haptics) buzz([60, 40, 60])
    }
  }
  /** With automatic rest off, rests are passed over at once. A Tabata rest is part of the interval, so it stays. */
  function passRests(direction: 'Skip' | 'Back') {
    let passed = false
    for (let l = state.live; l && !state.settings.autoRest && l.session.status !== 'Finished'; l = state.live) {
      const p = l.session.steps[l.session.index]
      if (p?.kind !== 'Rest' || p.block === 'Tabata') break
      apply(direction, Date.now(), null); passed = true
    }
    // a hold must not start by itself where the rest was, or it would be logged with nobody doing it
    const q = state.live?.session, p = q?.steps[q.index]
    if (passed && q?.status === 'Running' && p?.kind === 'Work' && p.block !== 'Tabata' && isHold(p)) apply('Pause', Date.now(), null)
  }
  function send(e: SessionEvent, chosen: number | null = null) {
    const t = Date.now(), was = state.live?.session; if (!was) return
    // if the clock ran out before this tap landed, the clock wins and the tap is dropped
    if (e !== 'Tick' && was.status === 'Running' && was.endsAtMs && t >= was.endsAtMs) {
      send('Tick')
      if (state.live?.session.index !== was.index || state.live.session.status !== was.status) return
    }
    const l = state.live!, p = l.session.steps[l.session.index]
    if (e === 'RoundDone' && p?.block === 'Amrap' && p.kind === 'Work' && l.session.status === 'Running') {
      const round = nextRound(mine(), setId(l.sessionId, p), l.session.roundsDone)
      p.items.forEach((item, i) => record({ ...p, measure: item.measure, tempo: item.tempo }, setId(l.sessionId, p, round, i), item.exerciseId, item.target, t))
      changedAt.current = t
      if (state.settings.haptics) buzz(60)
    }
    apply(e, t, chosen)
    passRests(e === 'Back' ? 'Back' : 'Skip')
    setNow(Date.now())
  }

  const into = (p: Step, t: number) => {
    const q = state.live!.session
    if (p.durationMs) return p.durationMs - (q.endsAtMs - t)
    return t - (anchor.current?.index === q.index ? anchor.current.at : q.stepStartedAtMs)
  }
  function beat() {
    const t = Date.now(), p = state.live?.session, q = p?.steps[p.index]; setNow(t); if (!p || !q || p.status !== 'Running') return
    if (p.endsAtMs && t >= p.endsAtMs) return send('Tick')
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
    passRests('Skip'); run()
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', run) }
  }, [])
  useEffect(() => { keepAwake(true).then(setAwake); return () => { void keepAwake(false) } }, [])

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

  if (!live || !s || !step) return <main class="page"><h1>No workout running</h1><a class="btn main" href="#/">Go back</a></main>

  const units = app.settings.units, sets = mine(), last = lastOf(sets)
  const edit = (patch: Partial<SetLog>) => { if (!last) return; const row = { ...last, ...patch }; drafts.current.set(row.id, row); void logSet(row); redraw(0) }
  const remove = () => { if (!last) return; drafts.current.delete(last.id); setSheet(null); void deleteSet(last.id) }
  const roundsSaved = step.block === 'Amrap' ? nextRound(sets, setId(live.sessionId, step), s.roundsDone) : 0
  const announce = <p class="vh" aria-live="polite">{said}</p>
  const lastSheet = sheet === 'last' && last && <Sheet title={`Last set: ${nameOf(last.exerciseId)}`} onClose={() => setSheet(null)}><FullLog key={last.id} set={last} units={units} onEdit={edit} onDelete={remove} /></Sheet>
  const leave = async (status: 'Done' | 'Stopped', note = '') => { if (await endSession(status, note)) go('') }

  if (s.status === 'Finished') {
    return <main class="page session-done">{announce}<Finish sets={sets} tookMs={lastActive(live, sets) - s.startedAtMs} onFinish={note => leave('Done', note)} onEditLast={() => setSheet('last')} />{lastSheet}</main>
  }

  const { kind, block } = step, work = kind === 'Work', paused = s.status === 'Paused', timed = step.durationMs > 0
  const amrap = work && block === 'Amrap', tabata = work && block === 'Tabata', emom = work && block === 'Emom'
  const next = workFrom(s, s.index + (work ? 1 : 0))
  const key = `${s.index}:${step.exerciseId}:${step.target}`, stored = work ? current(setId(live.sessionId, step)) : undefined
  const value = picked?.key === key ? picked.n : stored?.exerciseId === step.exerciseId ? stored.value : step.target
  const counting = work && step.measure === 'Reps' && !amrap && !tabata && !(emom && s.done)
  const tempo = work && step.repMs ? phases(step.cues, step.repMs, paused ? 0 : into(step, now)) : null
  const carried = work && !amrap ? lastOf(sets.filter(x => x.exerciseId === step.exerciseId))?.load ?? lastOf(app.sets.filter(x => x.exerciseId === step.exerciseId))?.load : undefined
  const canSwap = block !== 'Amrap' && workFrom(s, s.index)?.block !== 'Amrap'
  const watching = video === 'open'
  // A closed drawer keeps its place and speed. A YouTube player is taken away instead: it must never play where it cannot be seen.
  const closed = () => (drawer.current?.querySelector('iframe') ? 'shut' : 'hidden')
  const toggleVideo = () => setVideo(watching ? closed() : 'open')
  // the same when a sheet opens, as nothing may cover the player
  const open = (name: 'end' | 'swap' | 'last') => { if (watching && closed() === 'shut') setVideo('shut'); setSheet(name) }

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

  return <main class={`page session${watching ? ' watching' : ''}`} onPointerDown={unlockSound}>
    {announce}
    <div class="top head"><div style="flex:1"><h1>{title}</h1><p class="soft">{about}</p>{after && <p class="soft small">{after}</p>}</div><button class="btn" onClick={() => open('end')}>End</button></div>
    <div class="session-body">
      <div class={`stage ${kind.toLowerCase()}`}>
        <div class="forge"><Mark build={build} beat={saves} size={320} /></div>
        <Ring size={320} value={timed ? left / step.durationMs : s.index / s.steps.length} tone={kind === 'Rest' ? 'var(--gold)' : 'var(--red)'}>
          {timed ? <div class={`big-num num${shown.length > 4 ? ' long' : ''}`} role="timer" aria-label="Time left">{shown}</div> : <div class="big-num num">{shown}</div>}
          <div class="under">{paused ? 'Paused' : timed ? (emom && s.done ? 'to the next minute' : work && step.measure === 'Seconds' ? 'hold' : tabata ? 'work' : '') : 'reps'}</div>
        </Ring>
      </div>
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
        {carried && carried.kind !== 'None' && <p class="center soft">With {loadText(carried, units)}</p>}
        {stored && !(emom && s.done) && <p class="center soft small">Already saved: {amount(stored.value, stored.measure)}. Finishing this step again replaces it.</p>}
        {kind === 'Rest' && <div class="row fill"><button class="btn" onClick={() => send({ AddRest: { sec: -15 } })}>-15 s</button><button class="btn" onClick={() => send({ AddRest: { sec: 15 } })}>+15 s</button></div>}
        {kind === 'Rest' && last && <QuickLog set={last} units={units} onEdit={edit} />}
        {!awake && <p class="soft small">Your phone will not let us keep the screen on. Turn off screen lock for this workout, or you may miss the beeps.</p>}
      </div>
    </div>
    <div class="controls">
      <button class="btn" onClick={() => send('Back')} disabled={s.index === 0}><Icon name="back" />Back</button>
      {tabata || waiting ? <span /> : <button class="btn" onClick={pause}><Icon name={paused ? 'play' : 'pause'} fill={paused} />{paused ? 'Resume' : 'Pause'}</button>}
      {dock.label === 'Skip' ? <span /> : <button class="btn" onClick={tap(() => send('Skip'))}><Icon name="next" />Skip</button>}
      <button class="btn" aria-pressed={watching} onClick={toggleVideo}><Icon name="video" />Video</button>
      <button class="btn" disabled={!canSwap} onClick={() => open('swap')}><Icon name="swap" />Swap</button>
      <button class="btn" disabled={!last} onClick={() => open('last')}>Edit last set</button>
    </div>
    <div class="dock"><button class="btn main big" disabled={dock.off} onClick={dock.run}>{dock.label}</button></div>
    {sheet === 'end' && <Sheet title="End this workout?" onClose={() => setSheet(null)}><p>The sets you finished are already saved.</p><button class="btn main big" onClick={() => leave('Stopped')}>End workout</button></Sheet>}
    {sheet === 'swap' && canSwap && <SwapSheet id={step.exerciseId} tempo={workFrom(s, s.index)?.tempo ?? null} onClose={() => setSheet(null)} onSwap={Swap => { setSheet(null); send({ Swap }) }} />}
    {lastSheet}
  </main>
}
