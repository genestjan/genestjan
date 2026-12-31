import { useState } from 'preact/hooks'
import type { Program, Summary } from '../../contract.ts'
import { NODES, PROGRAMS, nameOf, node } from '../../content.ts'
import { href } from '../../router.ts'
import { treeStates, useApp } from '../../state.ts'
import { Badge } from '../../ui/Brand.tsx'
import { Icon, Sheet } from '../../ui/kit.tsx'
import { CheckInCard } from './CheckInCard.tsx'
import { DayPlan, useDayPlan } from './DayPlan.tsx'
import { Programs } from './Programs.tsx'
import { checkInFor, hasItems, suggestionFor, summaryFor } from './data.ts'
import { addDays, greeting, mondayOf, showDay } from './dates.ts'
import { advice, nextDay, suggestProgram } from './plan.ts'
import { useToday } from './useToday.ts'
import { Tale } from './Tale.tsx'
import { fightDay, foeNow } from '../../story.ts'
import '../onboarding/setup.css'
import './today.css'

export default function Today({ id }: { id?: string }) {
  return id === 'programs' ? <Programs /> : <Home />
}

function Home() {
  const app = useApp(), today = useToday(), programs = [...PROGRAMS, ...app.routines]
  const mastered = new Set(NODES.filter(n => treeStates().get(n.id)?.state === 'Mastered').map(n => n.id))
  const suggested = suggestProgram(PROGRAMS, mastered)
  // A newer workout wins over an earlier choice.
  const { programId, programAt } = app.settings, choice = app.sessions.some(s => s.programId && s.programId !== 'story' && s.startedAtMs > programAt) ? undefined : programs.find(p => p.id === programId)
  const last = nextDay(programs, app.sessions, app.sets)
  const next = choice ? { program: choice, dayIndex: last?.program.id === choice.id ? last.dayIndex : 0 } : last ?? (suggested ? { program: suggested.program, dayIndex: 0 } : null)
  // until a programme is under way, the fight with the first Keeper is the workout of the day
  const foe = foeNow(), lead = !choice && !last && app.settings.scenesRead > 0 && !!foe && !foe.fallen && !!fightDay(foe.keeper)
  const summary = summaryFor(today), checkIn = checkInFor(today)
  return <main class="page wide today">
    <header><div><h1>{greeting(new Date().getHours())}</h1><p class="soft">{showDay(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p></div><Badge size={52} /></header>
    <Tale today={today} lead={lead} />
    <div class="cols">
      <div class="tcol">
        {next && !lead && <NextWorkout key={`${next.program.id}/${next.dayIndex}/${today}`} program={next.program} dayIndex={next.dayIndex} today={today} reason={!choice && !last ? suggested?.reason : undefined} />}
        <MyWorkouts chosen={next?.program} today={today} />
      </div>
      <div class="tcol">
        <Week summary={summary} today={today} />
        <CheckInCard key={today} today={today} saved={checkIn} />
        <NextStep today={today} />
        <Challenges summary={summary} />
      </div>
    </div>
  </main>
}

function NextWorkout({ program, dayIndex, today, reason }: { program: Program; dayIndex: number; today: string; reason?: string }) {
  const plan = useDayPlan(program, dayIndex, today), name = plan.day.name
  return <>
    <section class="panel upnext" aria-label="Next workout">
      <p class="eyebrow">{reason ? 'Suggested for you' : 'Next workout'}</p>
      <h2>{program.name}: {name}</h2>
      {reason && <p>{reason}</p>}
      <DayPlan plan={plan} />
      <a class="btn" href={href('today', 'programs')}>Choose a programme</a>
    </section>
    {plan.can && <div class="start-dock"><button class="btn main big" onClick={() => void plan.start()}><Icon name="play" fill />Start {name}</button></div>}
  </>
}

function MyWorkouts({ chosen, today }: { chosen?: Program; today: string }) {
  const app = useApp(), [open, setOpen] = useState<{ program: Program; dayIndex: number } | null>(null)
  const rows = (program: Program) => program.days.map((d, dayIndex) => <li>
    <span><b>{d.name}</b><small class="soft">{program.name}</small></span>
    <button class="btn" aria-label={`Start ${program.name}, ${d.name}`} disabled={!hasItems(d)} onClick={() => setOpen({ program, dayIndex })}>Start</button>
    {app.routines.some(r => r.id === program.id) && <a class="btn" aria-label={`Edit ${program.name}`} href={href('builder', program.id)}>Edit</a>}
  </li>)
  return <section class="panel mine" aria-label="My workouts">
    <h2>My workouts</h2>
    <ul>{chosen && !app.routines.some(r => r.id === chosen.id) && rows(chosen)}{app.routines.flatMap(rows)}</ul>
    {!app.routines.length && <p class="soft">You have no routines of your own yet.</p>}
    <a class="btn" href={href('builder')}><Icon name="plus" />New routine</a>
    {open && <Sheet title={`${open.program.name}: ${open.program.days[open.dayIndex]!.name}`} onClose={() => setOpen(null)}><StartSheet program={open.program} dayIndex={open.dayIndex} today={today} /></Sheet>}
  </section>
}
function StartSheet({ program, dayIndex, today }: { program: Program; dayIndex: number; today: string }) {
  const app = useApp(), plan = useDayPlan(program, dayIndex, today)
  return <>
    <DayPlan plan={plan} />
    {app.live ? <p>You have a workout running. Finish or end it first.</p> : <button class="btn main big" disabled={!plan.can} onClick={() => void plan.start()}>Start workout</button>}
  </>
}

function Week({ summary, today }: { summary: Summary; today: string }) {
  const monday = mondayOf(today), trained = new Set(summary.days.map(d => d.day))
  return <section class="panel" aria-label="This week">
    <div class="streak"><b class="num">{summary.streak}</b><p><b>{summary.streak === 1 ? 'training day' : 'training days'} in your streak</b><small class="soft">{summary.streakAlive ? 'Two rest days never break it.' : 'Train any day to start one. Two rest days never break it.'}</small></p></div>
    <ol class="week">{[0, 1, 2, 3, 4, 5, 6].map(i => {
      const day = addDays(monday, i), did = trained.has(day), is = day === today
      const word = did ? 'Trained' : day < today ? 'Rest' : ''
      return <li class={`${did ? 'did' : ''} ${is ? 'is' : ''}`} aria-current={is ? 'date' : undefined}>
        <span>{showDay(day, { weekday: 'short' })}</span><b class="num">{Number(day.slice(8))}</b><small>{word}</small><small class="now">{is ? 'Today' : ''}</small></li>
    })}</ol>
  </section>
}

function NextStep({ today }: { today: string }) {
  const app = useApp()
  const latest = app.sets.reduce<typeof app.sets[number] | null>((a, s) => node(s.exerciseId) && (!a || s.atMs > a.atMs) ? s : a, null)
  if (!latest) return <section class="panel" aria-label="Next step"><h2>Next step</h2><p class="soft">After your first set, you will see what to aim for next time and why.</p></section>
  const s = suggestionFor(latest.exerciseId, today)
  return <section class="panel" aria-label="Next step">
    <p class="eyebrow">Next step, {nameOf(latest.exerciseId)}</p>
    <p>{advice(s, nameOf(s.exerciseId))}</p>
    <a class="btn" href={href('exercise', s.exerciseId)}>Open {nameOf(s.exerciseId)}<Icon name="next" /></a>
  </section>
}

function Challenges({ summary }: { summary: Summary }) {
  const rows: [string, string, number, number][] = [
    ['Today', 'mobility set', summary.today.mobilitySets, summary.today.goal],
    ['This week', 'training days', summary.week.trainingDays, summary.week.goal],
  ]
  return <section class="panel challenges" aria-label="Challenges">
    <h2>Challenges</h2>
    {rows.map(([when, what, done, goal]) => <div><p class="row between"><b>{when}: {goal} {what}</b><span class={done >= goal ? 'good' : 'soft'}>{done >= goal ? <><Icon name="check" />Done</> : `${done} of ${goal}`}</span></p><progress max={goal} value={Math.min(done, goal)} aria-label={`${when}: ${Math.min(done, goal)} of ${goal}`} /></div>)}
  </section>
}
