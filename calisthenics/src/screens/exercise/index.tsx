import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import type { Exercise, Item, Suggestion, Tempo } from '../../contract.ts'
import { NODES, exercise, nameOf, node } from '../../content.ts'
import { unlockSound } from '../../device/index.ts'
import { go, href } from '../../router.ts'
import { ask, cached, dayOf, saveRoutine, startSession, state, toggleFavourite, treeStates, useApp } from '../../state.ts'
import { CATEGORIES, StateTag, equipmentName } from '../../ui/Exercise.tsx'
import { Icon, Sheet, amount } from '../../ui/kit.tsx'
import { ExerciseMedia } from '../../video/ExerciseMedia.tsx'
import { Progress, TrainAnyway, lacking, needsKit, standard } from './shared.tsx'
import { dayWords, reasonSentence, sessionsOf, setWords, tempoWords, type Past } from './words.ts'
import './exercise.css'

/** A section that folds away on a phone. From 768 px there is room, so it is simply there. */
function Fold({ title, open, children }: { title: string; open?: boolean; children: ComponentChildren }) {
  const [wide, set] = useState(() => matchMedia('(min-width:768px)').matches)
  useEffect(() => { const m = matchMedia('(min-width:768px)'), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  return wide ? <section class="panel"><h2>{title}</h2>{children}</section>
    : <details class="panel fold" open={open}><summary><h2>{title}</h2><Icon name="down" /></summary><div>{children}</div></details>
}

const suggestion = (id: string): Suggestion => cached(`suggest:${id}:${dayOf()}`, () => ask('progress.suggest', {
  nodes: NODES, logs: state.sets, overrides: state.overrides, equipment: state.settings.equipment, exerciseId: id, checkIn: state.checkins.find(c => c.day === dayOf()) ?? null, today: dayOf(),
}))
const bestOf = (id: string) => cached(`summary:${dayOf()}`, () => ask('progress.summary', { nodes: NODES, logs: state.sets, today: dayOf() })).bests.find(b => b.exerciseId === id)

/** The suggested seconds, in the exercise's own order: a pull-up still starts by going up. A hold has no tempo, and an exercise written without one gets none. */
function slowed(e: Exercise, s: Suggestion, use: boolean): Tempo | null {
  if (e.measure === 'Seconds' || !e.tempo) return null
  return use && s.tempo ? { ...s.tempo, upFirst: !!e.tempo.upFirst } : e.tempo
}

/** Today's sets, target and tempo: the engine's suggestion. When it points to another exercise, this one stays at its full standard. */
function planFor(e: Exercise, s: Suggestion): { sets: number; item: Item } {
  const use = s.exerciseId === e.id
  return { sets: use ? s.sets : e.mastery.sets, item: { exerciseId: e.id, measure: e.measure, target: use ? s.target : e.mastery.target, perSide: e.perSide, tempo: slowed(e, s, use), restSec: state.settings.restSec } }
}
const block = (p: { sets: number; item: Item }) => ({ kind: 'Straight' as const, rounds: p.sets, durationSec: 0, workSec: 0, restSec: 0, items: [p.item] })

function AddToWorkout({ e, plan, onClose }: { e: Exercise; plan: { sets: number; item: Item }; onClose(): void }) {
  const [done, setDone] = useState('')
  const add = async (routineId: string, dayIndex: number) => {
    const r = state.routines.find(x => x.id === routineId); if (!r) return
    const day = r.days[dayIndex]!
    if (await saveRoutine({ ...r, days: r.days.with(dayIndex, { ...day, blocks: [...day.blocks, block(plan)] }) })) setDone(`Added to ${r.name}, ${day.name}.`)
    else setDone(state.problem ?? 'That was not saved.')
  }
  return <Sheet title="Add to a workout" onClose={onClose}>
    <p class="soft">{e.name}: {plan.sets} x {amount(plan.item.target, plan.item.measure)}</p>
    {done && <p role="status"><b>{done}</b></p>}
    {state.routines.map(r => <section key={r.id} class="routine" aria-label={r.name}><h3>{r.name}</h3>
      {r.days.length ? r.days.map((d, i) => <button class="btn" onClick={() => void add(r.id, i)}><Icon name="plus" />{d.name}</button>) : <p class="soft small">This workout has no days yet.</p>}
    </section>)}
  </Sheet>
}

/** The session that came closest, scored by the engine one session at a time, so it agrees with the percent beside it. */
const bestSession = (e: Exercise, past: Past[]): Past | undefined => cached(`best:${e.id}`, () => {
  const alone = { ...node(e.id)!, requires: [] }
  const scored = past.map(p => ({ p, percent: ask('tree.states', { nodes: [alone], logs: p.sets, overrides: [], equipment: state.settings.equipment }).states[0]!.percent }))
  return scored.reduce<(typeof scored)[number] | undefined>((a, b) => (!a || b.percent > a.percent ? b : a), undefined)?.p
})

function History({ e, past, percent }: { e: Exercise; past: Past[]; percent: number }) {
  const best = bestOf(e.id), top = bestSession(e, past)
  return <>
    <section class="panel ready" aria-label="Ready to progress"><h2>Ready to progress?</h2>
      <div class="versus">
        <div><span class="soft small">The standard</span><b>{standard(e)}</b></div>
        <div><span class="soft small">Your best session</span><b>{top ? top.sets.map(setWords).join(', ') : 'Nothing logged yet'}</b>{top && <span class="soft small">{dayWords(top.day)}</span>}</div>
      </div>
      <Progress percent={percent} label={`How close you are to mastering ${e.name}`} />
      <ul>{e.readyCheck.map(s => <li>{s}</li>)}</ul>
    </section>
    <section class="panel" aria-label="Your history"><h2>Your history</h2>
      {!past.length ? <p class="soft">Your sets will show here after your first workout.</p> : <>
        {best && <p class="pb"><span class="soft small">Personal best</span><b class="num">{amount(best.value, best.measure)}</b><span class="soft small">{best.weight > 0 ? `with ${best.weight} ${state.settings.units}, ` : ''}{dayWords(best.day)}</span></p>}
        <ul class="past">{past.slice(0, 3).map(p => <li key={p.id}><b>{dayWords(p.day)}</b><span>{p.sets.map(setWords).join(', ')}</span></li>)}</ul>
      </>}
    </section>
  </>
}

export default function ExerciseScreen({ id = 'push-up' }: { id?: string }) {
  const app = useApp(), e = exercise(id)
  const [adding, setAdding] = useState(false)
  if (!e) return <main class="page missing">
    <h1>We do not have that exercise</h1>
    <p class="soft">The link may be old or mistyped. Every exercise is in the library.</p>
    <a class="btn main big" href={href('library')}>Open the library</a>
  </main>
  const states = treeStates(), s = states.get(e.id)!, fav = app.favourites.some(f => f.id === id), kit = lacking(e)
  const past = sessionsOf(app.sets, e.id), next = suggestion(e.id), plan = planFor(e, next)
  const start = () => { unlockSound(); void startSession({ name: e.name, blocks: [block(plan)] }) }
  const chips = (ids: string[], label: string) => ids.map(i => <a class="step" href={href('exercise', i)}><small class="soft">{label}</small><b>{nameOf(i)}</b><StateTag id={i} /></a>)
  return <main class={'page wide exercise'}>
    <header>
      <a class="btn plain back" href={href('library')}><Icon name="back" />Library</a>
      <div class="top"><h1>{e.name}</h1><button class="btn plain fav" aria-label="Favourite" aria-pressed={fav} onClick={() => toggleFavourite(id)}><Icon name="star" fill={fav} /></button></div>
      <p class="row"><span class="tag">Level {e.level}</span><span class="tag">{CATEGORIES.find(c => c[0] === e.category)![1]}</span><StateTag id={e.id} /></p>
      <Progress percent={s.percent} label={`Progress on ${e.name}`} />
    </header>

    {s.state === 'Locked' && <section class="panel locked" aria-label="Locked">
      <h2><Icon name="lock" />Not unlocked yet</h2>
      <p>First master:</p>
      <ul>{s.missing.map(m => <li key={m}><a href={href('exercise', m)}>{nameOf(m)}</a>: {standard(exercise(m)!)}.{needsKit(exercise(m)!) && ` It ${needsKit(exercise(m)!)}.`}</li>)}</ul>
      <TrainAnyway id={e.id} s={s} />
    </section>}
    {s.state !== 'Locked' && <TrainAnyway id={e.id} s={s} />}

    <div class="body">
      <ExerciseMedia exerciseId={id} />
      {/* The action bar sticks only inside this box, which starts below the player, so it can never cover it. */}
      <div class="rest">
      <div class="col first">
        <section class="panel safety"><h2>Stay safe</h2><ul>{e.safety.map(x => <li>{x}</li>)}</ul></section>
        <Fold title="How to do it" open>
          <h3>Set up</h3><ol>{e.setup.map(x => <li>{x}</li>)}</ol>
          <h3>Do it</h3><ol>{e.steps.map(x => <li>{x}</li>)}</ol>
          <p><b>Breathing:</b> {e.breathing}</p>
          {e.tempo && <p><b>Tempo:</b> {tempoWords(e.tempo)}.</p>}
        </Fold>
        <Fold title="Common mistakes"><ul>{e.mistakes.map(m => <li><b>{m.fault}.</b> {m.fix}</li>)}</ul></Fold>
      </div>
      <div class="col second">
        <section class="panel next" aria-label="Next step">
          <h2>Next step</h2>
          <p>{reasonSentence(next, e.mastery.target, e.mastery.sets, slowed(e, next, true))}</p>
          {next.exerciseId !== e.id && <a class="btn" href={href('exercise', next.exerciseId)}>{nameOf(next.exerciseId)}<Icon name="next" /></a>}
        </section>
        <History e={e} past={past} percent={s.percent} />
        <section class="panel"><h2>Muscles and equipment</h2>
          <p><b>Primary:</b> {e.muscles.primary.join(', ')}</p>
          {e.muscles.secondary.length > 0 && <p><b>Secondary:</b> {e.muscles.secondary.join(', ')}</p>}
          <p><b>Equipment:</b> {e.equipment.map(equipmentName).join(', ')}</p>
          {kit.length > 0 && <p class="nokit">You have not ticked {kit.join(', ')} in your equipment.</p>}
        </section>
        <section class="panel"><h2>Easier to harder</h2>
          <div class="strip">{chips(e.easier, 'Easier')}<span class="step here" aria-current="true"><small class="soft">This one</small><b>{e.name}</b><StateTag id={e.id} /></span>{chips(e.harder, 'Harder')}</div>
          {e.warmUp.length > 0 && <><h3>Warm up with</h3><div class="row">{e.warmUp.map(w => <a class="btn" href={href('exercise', w)}>{nameOf(w)}</a>)}</div></>}
        </section>
      </div>
      <div class="foot">
        {!app.routines.length && <p class="soft small">To add this to a workout of your own, first <a href={href('builder')}>make one in the builder</a>.</p>}
      </div>
      <div class="actions">
        {app.live ? <button class="btn main big" onClick={() => go('session')}>Return to your workout</button>
          : s.state === 'Locked' ? <a class="btn main big" href={href('exercise', s.missing[0])}>First: {nameOf(s.missing[0]!)}</a>
          : <button class="btn main big" onClick={start}>Start {plan.sets} x {amount(plan.item.target, plan.item.measure)}</button>}
        {app.routines.length > 0 && <button class="btn big" onClick={() => setAdding(true)}>Add to a workout</button>}
      </div>
      </div>
    </div>
    {adding && <AddToWorkout e={e} plan={plan} onClose={() => setAdding(false)} />}
  </main>
}
