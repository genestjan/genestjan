import { useState } from 'preact/hooks'
import type { SetLog } from '../../contract.ts'
import { NODES, nameOf, node } from '../../content.ts'
import { href } from '../../router.ts'
import { ask, cached, deleteSet, useApp } from '../../state.ts'
import { Icon, Sheet, amount } from '../../ui/kit.tsx'
import { SCALES } from '../today/CheckInCard.tsx'
import { summaryFor } from '../today/data.ts'
import { addDays, mondayOf, showDay } from '../today/dates.ts'
import { useToday } from '../today/useToday.ts'
import { Calendar } from './Calendar.tsx'
import { Chart } from './Charts.tsx'
import { SetList, sessionName, sessionsOf, setText, weightText } from './sessions.tsx'
import './progress.css'

const short = (day: string) => showDay(day, { day: 'numeric', month: 'short' })
const many = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`

export default function Progress() {
  const app = useApp(), today = useToday(), summary = summaryFor(today), sessions = sessionsOf(app.sets, app.sessions)
  const [month, setMonth] = useState(today.slice(0, 7)), [day, setDay] = useState(today), [removing, setRemoving] = useState<SetLog | null>(null), [shown, setShown] = useState(10)
  const ofDay = sessions.filter(s => s.sets.some(x => x.day === day))
  const look = (d: string) => { setDay(d); setMonth(d.slice(0, 7)); document.getElementById('day')?.scrollIntoView({ block: 'nearest' }) }
  return <main class="page wide stats-page">
    <h1>Progress</h1>
    <Level summary={summary} />
    {!app.sets.length && <section class="panel empty"><h2>Your story starts with one set</h2><p>Log a set and your calendar, streak, bests and charts appear here.</p><a class="btn main" href={href('')}>Go to Today</a></section>}
    <div class="cols">
      {app.sets.length > 0 && <div class="pcol">
        <Calendar month={month} days={summary.days} today={today} selected={day} onMonth={setMonth} onSelect={setDay} />
        <section class="panel" id="day" aria-label="Chosen day" aria-live="polite">
          <h2>{showDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          {!ofDay.length && <p class="soft">No training on this day. Rest counts too.</p>}
          {ofDay.map(s => <><h3>{sessionName(s)}</h3><SetList session={{ ...s, sets: s.sets.filter(x => x.day === day) }} units={app.settings.units} onDelete={setRemoving} /></>)}
        </section>
        <Volume today={today} />
        <BestLine />
      </div>}
      <div class="pcol">
        {app.sets.length > 0 && <Bests />}
        <Readiness />
        <Trophies />
        {sessions.length > 0 && <section class="panel" aria-label="Sessions"><h2>Sessions</h2>
          <ul class="list">{sessions.slice(0, shown).map(s => <li><button class="btn row-btn" onClick={() => look(s.day)}><span><b>{sessionName(s)}</b><small class="soft">{showDay(s.day)} · {many(s.sets.length, 'set')}{s.row?.status === 'Stopped' ? ' · stopped early' : ''}</small></span><Icon name="next" /></button></li>)}</ul>
          {sessions.length > shown && <button class="btn" onClick={() => setShown(shown + 20)}>Show more</button>}
        </section>}
      </div>
    </div>
    {removing && <Sheet title="Delete this set?" onClose={() => setRemoving(null)}>
      <p><b>{nameOf(removing.exerciseId)}</b>: {setText(removing, app.settings.units)}, {showDay(removing.day)}.</p>
      <p class="soft">Your totals, streak and bests are worked out again without it.</p>
      <button class="btn main big" onClick={() => void deleteSet(removing.id).then(ok => { if (ok) setRemoving(null) })}>Delete set</button>
      <button class="btn" onClick={() => setRemoving(null)}>Keep it</button>
    </Sheet>}
  </main>
}

function Level({ summary }: { summary: ReturnType<typeof summaryFor> }) {
  const into = summary.xp - summary.levelXp, span = summary.nextLevelXp - summary.levelXp
  return <section class="panel lvl" aria-label="Level and streak">
    <div class="stats">
      <p><small>Level</small><b class="num">{summary.level}</b></p>
      <p><small>Streak</small><b class="num">{summary.streak}</b></p>
      <p><small>Best streak</small><b class="num">{summary.bestStreak}</b></p>
    </div>
    <div class="xp" role="progressbar" aria-label="Experience towards the next level" aria-valuemin={0} aria-valuemax={span} aria-valuenow={into}><i style={`width:${into / span * 100}%`} /></div>
    <p class="row between small"><span class="num">{summary.xp} XP</span><span class="soft">{summary.nextLevelXp - summary.xp} XP to level {summary.level + 1}</span></p>
    <p class="soft small">Streaks count training days. Two rest days never break one.</p>
  </section>
}

/** The last eight weeks, empty ones included. Reps and hold seconds are never added together. */
function Volume({ today }: { today: string }) {
  const app = useApp(), weeks = summaryFor(today).weeks, this_ = mondayOf(today)
  const mondays = [7, 6, 5, 4, 3, 2, 1, 0].map(i => addDays(this_, -7 * i))
  const points = (key: 'reps' | 'seconds', unit: string) => mondays.map(m => { const v = weeks.find(w => w.monday === m)?.[key] ?? 0; return { label: short(m), value: v, text: `${v} ${unit}` } })
  return <section class="panel" aria-label="Volume per week">
    <h2>Volume per week</h2><p class="soft small">Each week starts on Monday, under its date.</p>
    <Chart key={`r${app.sets.length}`} title="Reps" unit="Reps" kind="bars" points={points('reps', 'reps')} />
    <Chart key={`s${app.sets.length}`} title="Hold seconds" unit="Seconds" kind="bars" points={points('seconds', 's')} />
  </section>
}

function BestLine() {
  const app = useApp(), ids = [...new Set([...app.sets].sort((a, b) => b.atMs - a.atMs).map(s => s.exerciseId))].filter(node)
  const [chosen, setChosen] = useState(''), id = ids.includes(chosen) ? chosen : ids[0]
  if (!id) return null
  // Ask the engine about one session at a time, so its rule for a set that counts applies.
  const points = cached(`line:${id}`, () => sessionsOf(app.sets.filter(s => s.exerciseId === id), app.sessions).slice(0, 20).reverse().flatMap(s => {
    const best = ask('progress.summary', { nodes: NODES, logs: s.sets, today: s.day }).bests[0]
    return best ? [{ label: short(s.day), value: best.value, text: amount(best.value, best.measure) }] : []
  }))
  return <section class="panel" aria-label="Best set per session">
    <h2>Best set per session</h2>
    <label class="field">Exercise<select value={id} onChange={e => setChosen(e.currentTarget.value)}>{ids.map(i => <option value={i}>{nameOf(i)}</option>)}</select></label>
    {points.length ? <Chart key={`${id}-${points.length}`} title={nameOf(id)} unit="Best set" kind="line" points={points} />
      : <p class="soft">No set counts yet. Sets with broken form, very high effort or band help are left out.</p>}
    <p class="soft small">Up to the last 20 sessions.</p>
  </section>
}

function Bests() {
  const app = useApp(), today = useToday(), bests = summaryFor(today).bests
  return <section class="panel" aria-label="Personal bests">
    <h2>Personal bests</h2>
    {!bests.length && <p class="soft">No set counts towards a best yet.</p>}
    <ul class="list bests">{bests.map(b => <li><a href={href('exercise', b.exerciseId)}><span><b>{nameOf(b.exerciseId)}</b><small class="soft">{showDay(b.day, { day: 'numeric', month: 'short', year: 'numeric' })}{b.weight > 0 ? ` · heaviest added ${weightText(b.weight, app.settings.units)}` : ''}</small></span><strong class="num">{amount(b.value, b.measure)}</strong></a></li>)}</ul>
  </section>
}

function Readiness() {
  const app = useApp(), rows = [...app.checkins].sort((a, b) => a.day.localeCompare(b.day)).slice(-30)
  return <section class="panel" aria-label="Readiness">
    <h2>Readiness</h2>
    {!rows.length ? <><p class="soft">Answer the check-in on the Today screen and your sleep, soreness and energy show here.</p><a class="btn" href={href('')}>Check in</a></>
      : <><p class="soft small">From 1 to 5. For soreness, lower is better.</p>{SCALES.map(([k, name, words]) => <Chart key={`${k}${rows.length}`} title={name} unit={name} kind="line" min={1} max={5} height={110} points={rows.map(r => ({ label: short(r.day), value: r[k], text: `${r[k]}, ${words[r[k] - 1]!.toLowerCase()}` }))} />)}</>}
  </section>
}

const standard = (id: string) => { const n = node(id)!; return `Master the ${n.name.toLowerCase()}: ${n.mastery.sets} sets of ${amount(n.mastery.target, n.measure)} in one session.` }
const TROPHIES: Record<string, () => [string, string]> = {
  'first-session': () => ['First session', 'Log your first workout.'],
  'sessions-10': () => ['Ten sessions', 'Log 10 workouts.'],
  'sessions-50': () => ['Fifty sessions', 'Log 50 workouts.'],
  'streak-7': () => ['Week of iron', '7 training days with no more than two days off between them.'],
  'streak-30': () => ['Unbroken', '30 training days with no more than two days off between them.'],
  'iron-grip': () => ['Iron Grip', standard('dead-hang')],
  'first-pull-up': () => ['First Pull-up', 'Do one full pull-up with good form.'],
  'levitator': () => ['Levitator', standard('l-sit')],
  'upside-down': () => ['Upside Down', standard('wall-handstand')],
}
function Trophies() {
  const today = useToday(), list = summaryFor(today).trophies
  return <section class="panel" aria-label="Trophies">
    <h2>Trophies</h2>
    <ul class="trophies">{list.map(t => { const [name, how] = TROPHIES[t.id]?.() ?? [t.id, '']; return <li class={t.earned ? 'won' : ''}>
      <Icon name={t.earned ? 'star' : 'lock'} fill={t.earned} />
      <span><b>{name}</b><small class="soft">{how}</small><small class="state">{t.earned ? `Earned ${showDay(t.day!, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Not yet'}</small></span>
    </li> })}</ul>
  </section>
}
