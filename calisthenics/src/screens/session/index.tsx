import { useEffect, useRef, useState } from 'preact/hooks'
import type { Effect, SessionEvent } from '../../contract.ts'
import { nameOf, offlineClip } from '../../content.ts'
import { buzz, cue, keepAwake, unlockSound } from '../../device/index.ts'
import { go } from '../../router.ts'
import { endSession, logSet, sendEvent, state, useApp } from '../../state.ts'
import { Icon, Ring, Sheet, Stepper, amount, clock } from '../../ui/kit.tsx'
import { LoopPlayer } from '../../video/Player.tsx'

/** The live workout. The engine decides what comes next; this screen shows it, makes the sounds and saves the sets. */
export default function SessionScreen() {
  const app = useApp(), live = app.live, s = live?.session, step = s?.steps[s.index]
  const [now, setNow] = useState(Date.now()), [value, setValue] = useState(0), [video, setVideo] = useState(false), [leaving, setLeaving] = useState(false), [last, setLast] = useState<string | null>(null), [awake, setAwake] = useState(true)
  const played = useRef('')
  const work = s && (step?.kind === 'Work' ? step : s.steps[s.index])
  useEffect(() => { if (work) setValue(work.target) }, [s?.index, work?.exerciseId, work?.target])
  useEffect(() => { keepAwake(true).then(setAwake); return () => { void keepAwake(false) } }, [])

  function record(index: number, amountDone: number) {
    const p = state.live?.session.steps[index]; if (!p || !state.live || amountDone <= 0) return
    const id = crypto.randomUUID(); setLast(id)
    void logSet({ id, sessionId: state.live.sessionId, exerciseId: p.exerciseId, measure: p.measure, value: amountDone, side: p.side, tempo: p.tempo, load: { kind: 'None', amount: 0 }, rpe: 0, form: 'Clean', note: '' })
  }
  function send(e: SessionEvent, done?: number) {
    const effects: Effect[] = sendEvent(e)
    for (const f of effects) if (typeof f === 'object') record(f.WorkEnded.index, done ?? state.live!.session.steps[f.WorkEnded.index]!.target)
    if (effects.some(f => f === 'StepChanged' || f === 'SessionFinished')) { if (state.settings.sound) cue('Go'); if (state.settings.haptics) buzz([60, 40, 60]) }
    setNow(Date.now())
  }
  useEffect(() => {
    if (!s || s.status !== 'Running') return
    const beat = () => {
      const t = Date.now(), p = state.live?.session, q = p?.steps[p.index]; setNow(t); if (!p || !q || p.status !== 'Running') return
      if (p.endsAtMs && t >= p.endsAtMs) return send('Tick')
      const into = q.durationMs ? q.durationMs - (p.endsAtMs - t) : q.repMs ? (t - p.stepStartedAtMs) % q.repMs : 0
      const due = q.cues.findLast(c => c.atMs <= into && into - c.atMs < 250); if (!due) return
      const key = `${p.index}:${due.atMs}:${q.repMs ? Math.floor((t - p.stepStartedAtMs) / q.repMs) : 0}`
      if (key !== played.current) { played.current = key; if (state.settings.sound) cue(due.sound); if (due.sound === 'Tick' && state.settings.haptics) buzz(30) }
    }
    const id = setInterval(beat, 100); document.addEventListener('visibilitychange', beat); return () => { clearInterval(id); document.removeEventListener('visibilitychange', beat) }
  }, [s?.status, s?.index, s?.endsAtMs])

  if (!live || !s || !step) return <main class="page"><h1>No workout running</h1><a class="btn main" href="#/">Go back</a></main>
  const leave = async (status: 'Done' | 'Stopped') => { if (await endSession(status)) go('') }
  if (s.status === 'Finished') return <main class="page"><h1>Workout done</h1><p>{app.sets.filter(x => x.sessionId === live.sessionId).length} sets saved.</p><button class="btn main big" onClick={() => leave('Done')}>Finish</button></main>
  const left = s.status === 'Paused' ? s.leftMs : s.endsAtMs ? s.endsAtMs - now : 0, timed = step.durationMs > 0
  const clip = offlineClip(step.exerciseId), rated = app.sets.find(x => x.id === last)
  return <main class="page session">
    <div class="top"><div style="flex:1"><h1>{step.kind === 'Rest' ? 'Rest' : step.kind === 'GetReady' ? 'Get ready' : nameOf(step.exerciseId)}</h1><p class="soft">{step.kind === 'Work' ? `Set ${step.round + 1} of ${step.rounds}${step.side === 'Both' ? '' : `, ${step.side.toLowerCase()} side`}` : `Next: ${nameOf(step.exerciseId)}, ${amount(step.target, step.measure)}`}</p></div><button class="btn" onClick={() => setLeaving(true)}>End</button></div>
    <Ring value={timed ? left / step.durationMs : s.index / s.steps.length} tone={step.kind === 'Rest' ? 'var(--gold)' : 'var(--red)'}>
      {timed ? <div class="big-num num" role="timer" aria-label="Time left">{clock(left)}</div> : <><div class="big-num num">{value}</div><div class="soft">reps</div></>}
    </Ring>
    {step.kind === 'Work' && !timed && <Stepper label="Reps done" value={value} onChange={setValue} />}
    {step.kind === 'Rest' && rated && <section class="panel"><h2>How hard was that?</h2><div class="rpe" role="group" aria-label="Effort from 5 to 10">{[5, 6, 7, 8, 9, 10].map(n => <button class="btn" aria-pressed={rated.rpe === n} onClick={() => void logSet({ ...rated, rpe: n })}>{n}</button>)}</div><p class="soft small">5 is easy. 10 means not one more rep.</p></section>}
    {step.kind === 'Rest' && <div class="row fill"><button class="btn" onClick={() => send({ AddRest: { sec: -15 } })}>-15 s</button><button class="btn" onClick={() => send({ AddRest: { sec: 15 } })}>+15 s</button></div>}
    <div class="row fill">
      <button class="btn" onClick={() => send('Back')}><Icon name="back" />Back</button>
      {s.status === 'Paused' ? <button class="btn" onClick={() => { unlockSound(); send('Resume') }}><Icon name="play" fill />Resume</button> : <button class="btn" onClick={() => send('Pause')}><Icon name="pause" />Pause</button>}
      <button class="btn" onClick={() => setVideo(!video)} aria-pressed={video} disabled={!clip}><Icon name="video" />Video</button>
    </div>
    {video && clip && <LoopPlayer media={clip} />}
    {!awake && <p class="soft small">Your phone will not let us keep the screen on. Turn off screen lock for this workout, or you may miss the beeps.</p>}
    <div class="dock"><button class="btn main big" disabled={s.status === 'Paused'} onClick={() => { unlockSound(); send(step.kind === 'Work' ? 'Done' : 'Skip', timed ? Math.max(1, Math.round((now - s.stepStartedAtMs) / 1000)) : value) }}>{step.kind === 'Work' ? 'Complete set' : 'Skip'}</button></div>
    {leaving && <Sheet title="End this workout?" onClose={() => setLeaving(false)}><p>The sets you finished are already saved.</p><button class="btn main big" onClick={() => leave('Stopped')}>End workout</button></Sheet>}
  </main>
}
